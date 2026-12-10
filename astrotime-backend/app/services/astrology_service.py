"""Modular Vedic Astrology engine separating deterministic astronomical math from interpretive text."""

from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any, Protocol

import httpx

from app.core.config import get_settings
from app.db.mongodb import get_mongo_db
from app.models.mongo.documents import AstrologyReportDoc, HoroscopeHistoryDoc, KundliRecordDoc
from app.schemas.astrology import BirthDetailsRequest

RASHIS = [
    ("Mesha", "Aries", "Mars"),
    ("Vrishabha", "Taurus", "Venus"),
    ("Mithuna", "Gemini", "Mercury"),
    ("Karka", "Cancer", "Moon"),
    ("Simha", "Leo", "Sun"),
    ("Kanya", "Virgo", "Mercury"),
    ("Tula", "Libra", "Venus"),
    ("Vrishchika", "Scorpio", "Mars"),
    ("Dhanu", "Sagittarius", "Jupiter"),
    ("Makara", "Capricorn", "Saturn"),
    ("Kumbha", "Aquarius", "Saturn"),
    ("Meena", "Pisces", "Jupiter"),
]

NAKSHATRAS = [
    ("Ashwini", "Ketu"), ("Bharani", "Venus"), ("Krittika", "Sun"), ("Rohini", "Moon"),
    ("Mrigashira", "Mars"), ("Ardra", "Rahu"), ("Punarvasu", "Jupiter"), ("Pushya", "Saturn"),
    ("Ashlesha", "Mercury"), ("Magha", "Ketu"), ("Purva Phalguni", "Venus"), ("Uttara Phalguni", "Sun"),
    ("Hasta", "Moon"), ("Chitra", "Mars"), ("Swati", "Rahu"), ("Vishakha", "Jupiter"),
    ("Anuradha", "Saturn"), ("Jyeshtha", "Mercury"), ("Mula", "Ketu"), ("Purva Ashadha", "Venus"),
    ("Uttara Ashadha", "Sun"), ("Shravana", "Moon"), ("Dhanishta", "Mars"), ("Shatabhisha", "Rahu"),
    ("Purva Bhadrapada", "Jupiter"), ("Uttara Bhadrapada", "Saturn"), ("Revati", "Mercury"),
]


def _norm360(deg: float) -> float:
    return deg % 360.0


def _julian_day(year: int, month: int, day: int, utc_hour: float) -> float:
    if month <= 2:
        year -= 1
        month += 12
    a = year // 100
    b = 2 - a + (a // 4)
    return int(365.25 * (year + 4716)) + int(30.6001 * (month + 1)) + day + (utc_hour / 24.0) + b - 1524.5


def _lahiri_ayanamsha(jd: float, system: str = "LAHIRI") -> float:
    t = (jd - 2451545.0) / 36525.0
    base = 23.853056 + (50.290966 / 3600.0) * (t * 100.0)
    if system == "RAMAN":
        return base - 1.448
    if system == "KP":
        return base - 0.098
    return base


def _mean_planetary_tropical_longitudes(jd: float) -> dict[str, float]:
    """Low-precision Meeus mean orbital ecliptic longitudes (degrees) for deterministic chart structure."""
    d = jd - 2451545.0
    # Sun mean anomaly & longitude (with equation of center)
    g = math.radians(_norm360(357.529 + 0.98560028 * d))
    q = _norm360(280.459 + 0.98564736 * d)
    sun_lon = _norm360(q + 1.915 * math.sin(g) + 0.020 * math.sin(2 * g))

    # Moon mean longitude & anomaly
    l_m = _norm360(218.316 + 13.176396 * d)
    m_m = math.radians(_norm360(134.963 + 13.064993 * d))
    moon_lon = _norm360(l_m + 6.289 * math.sin(m_m))

    # Mean longitudes of classical grahas
    mercury_lon = _norm360(252.251 + 4.09233445 * d)
    venus_lon = _norm360(181.979 + 1.60213034 * d)
    mars_lon = _norm360(355.433 + 0.52402068 * d)
    jupiter_lon = _norm360(34.351 + 0.08309121 * d)
    saturn_lon = _norm360(50.077 + 0.03345965 * d)
    rahu_lon = _norm360(125.0445 - 0.05295377 * d)
    ketu_lon = _norm360(rahu_lon + 180.0)

    return {
        "Sun": sun_lon,
        "Moon": moon_lon,
        "Mars": mars_lon,
        "Mercury": mercury_lon,
        "Jupiter": jupiter_lon,
        "Venus": venus_lon,
        "Saturn": saturn_lon,
        "Rahu": rahu_lon,
        "Ketu": ketu_lon,
    }


def _ascendant_tropical(jd: float, latitude: float, longitude: float) -> float:
    t = (jd - 2451545.0) / 36525.0
    gmst = _norm360(280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * (t**2))
    lst_rad = math.radians(_norm360(gmst + longitude))
    eps_rad = math.radians(23.439291 - 0.0130042 * t)
    lat_rad = math.radians(latitude)

    y = -math.cos(lst_rad)
    x = math.sin(lst_rad) * math.cos(eps_rad) + math.tan(lat_rad) * math.sin(eps_rad)
    return _norm360(math.degrees(math.atan2(y, x)))


def _rashi_for_longitude(sidereal_lon: float) -> dict[str, Any]:
    idx = int(sidereal_lon // 30.0) % 12
    sanskrit, english, lord = RASHIS[idx]
    return {"number": idx + 1, "sanskrit": sanskrit, "english": english, "lord": lord, "degree_in_sign": round(sidereal_lon % 30.0, 4)}


def _nakshatra_for_longitude(sidereal_lon: float) -> dict[str, Any]:
    span = 360.0 / 27.0
    idx = int(sidereal_lon // span) % 27
    pada = int(((sidereal_lon % span) / span) * 4.0) + 1
    name, lord = NAKSHATRAS[idx]
    return {"number": idx + 1, "name": name, "lord": lord, "pada": pada}


class AstrologyEngineProtocol(Protocol):
    async def compute_kundli(self, req: BirthDetailsRequest) -> dict[str, Any]: ...


class BuiltinAstronomicalEngine:
    """Deterministic Vedic computation core using Meeus solar/lunar/orbital formulas and Lahiri Ayanamsha."""

    source_label = "deterministic_astronomical_engine_v1"

    async def compute_kundli(self, req: BirthDetailsRequest) -> dict[str, Any]:
        y, m, d = (int(p) for p in req.birth_date.split("-"))
        t_parts = [int(p) for p in req.birth_time.split(":")]
        hour_local = t_parts[0] + t_parts[1] / 60.0 + (t_parts[2] / 3600.0 if len(t_parts) > 2 else 0.0)
        utc_hour = hour_local - req.timezone_offset_hours

        jd = _julian_day(y, m, d, utc_hour)
        ayanamsha = _lahiri_ayanamsha(jd, req.ayanamsha)
        tropical = _mean_planetary_tropical_longitudes(jd)
        asc_trop = _ascendant_tropical(jd, req.latitude, req.longitude)
        asc_sidereal = _norm360(asc_trop - ayanamsha)
        asc_rashi = _rashi_for_longitude(asc_sidereal)

        positions: list[dict[str, Any]] = []
        for planet, trop_lon in tropical.items():
            sid_lon = _norm360(trop_lon - ayanamsha)
            rashi = _rashi_for_longitude(sid_lon)
            nak = _nakshatra_for_longitude(sid_lon)
            house_num = ((rashi["number"] - asc_rashi["number"]) % 12) + 1
            positions.append(
                {
                    "planet": planet,
                    "sidereal_longitude": round(sid_lon, 4),
                    "rashi": rashi,
                    "nakshatra": nak,
                    "house": house_num,
                }
            )

        houses = [
            {
                "house": i + 1,
                "rashi": RASHIS[(asc_rashi["number"] - 1 + i) % 12][1],
                "lord": RASHIS[(asc_rashi["number"] - 1 + i) % 12][2],
            }
            for i in range(12)
        ]

        mars_house = next(p["house"] for p in positions if p["planet"] == "Mars")
        manglik = mars_house in {1, 2, 4, 7, 8, 12}

        moon_nak = next(p["nakshatra"] for p in positions if p["planet"] == "Moon")
        dashas = [{"lord": moon_nak["lord"], "starting_nakshatra": moon_nak["name"], "pada": moon_nak["pada"]}]

        return {
            "calculation_source": self.source_label,
            "julian_day": round(jd, 6),
            "ayanamsha_system": req.ayanamsha,
            "ayanamsha_degrees": round(ayanamsha, 4),
            "ascendant": {
                "sidereal_longitude": round(asc_sidereal, 4),
                "rashi": asc_rashi,
                "nakshatra": _nakshatra_for_longitude(asc_sidereal),
            },
            "planetary_positions": positions,
            "houses": houses,
            "doshas": {"manglik": manglik, "mars_house": mars_house},
            "dashas": dashas,
        }


class ExternalAstrologyApiAdapter:
    """Modular adapter for delegating calculations to an external ephemeris API when configured."""

    def __init__(self, base_url: str, api_key: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key

    async def compute_kundli(self, req: BirthDetailsRequest) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"{self.base_url}/kundli",
                json=req.model_dump(),
                headers={"Authorization": f"Bearer {self.api_key}"},
            )
            resp.raise_for_status()
            data = resp.json()
            data["calculation_source"] = "external_astrology_api"
            return data


def get_astrology_engine() -> AstrologyEngineProtocol:
    settings = get_settings()
    if settings.ASTROLOGY_API_PROVIDER == "external" and settings.ASTROLOGY_API_BASE_URL and settings.ASTROLOGY_API_KEY:
        return ExternalAstrologyApiAdapter(settings.ASTROLOGY_API_BASE_URL, settings.ASTROLOGY_API_KEY)
    return BuiltinAstronomicalEngine()


async def generate_kundli(user_id: str, req: BirthDetailsRequest) -> dict[str, Any]:
    """Calculate Kundli chart and optionally persist to MongoDB kundli_records."""
    engine = get_astrology_engine()
    calculated = await engine.compute_kundli(req)

    lagna_sign = calculated["ascendant"]["rashi"]["english"]
    moon_pos = next(p for p in calculated["planetary_positions"] if p["planet"] == "Moon")
    interpretation = {
        "interpretation_source": "rule_based_template",
        "disclaimer": "Astronomical positions are deterministically computed; interpretive guidance is informational.",
        "summary": (
            f"Ascendant (Lagna) is in {lagna_sign} with Moon in {moon_pos['rashi']['english']} "
            f"({moon_pos['nakshatra']['name']} Nakshatra, Pada {moon_pos['nakshatra']['pada']})."
        ),
    }

    kundli_id = None
    if req.save_record:
        doc = KundliRecordDoc(
            user_id=user_id,
            name=req.name,
            birth_details=req.model_dump(exclude={"save_record"}),
            ayanamsha=req.ayanamsha,
            planetary_positions=calculated["planetary_positions"],
            houses=calculated["houses"],
            doshas=calculated["doshas"],
            dashas=calculated["dashas"],
            calculation_source=calculated["calculation_source"],
        )
        mongo = get_mongo_db()
        await mongo["kundli_records"].insert_one(doc.model_dump())
        kundli_id = doc.kundli_id

    return {"kundli_id": kundli_id, "calculated_data": calculated, "interpretation": interpretation}


async def generate_compatibility(user_id: str, person_a: BirthDetailsRequest, person_b: BirthDetailsRequest, save_report: bool) -> dict[str, Any]:
    """Compute Ashtakoota-inspired Moon sign/nakshatra compatibility from deterministic calculations."""
    engine = get_astrology_engine()
    chart_a = await engine.compute_kundli(person_a)
    chart_b = await engine.compute_kundli(person_b)

    moon_a = next(p for p in chart_a["planetary_positions"] if p["planet"] == "Moon")
    moon_b = next(p for p in chart_b["planetary_positions"] if p["planet"] == "Moon")

    sign_diff = (moon_b["rashi"]["number"] - moon_a["rashi"]["number"]) % 12
    nak_diff = abs(moon_b["nakshatra"]["number"] - moon_a["nakshatra"]["number"])
    bhakoot_score = 7 if sign_diff in {0, 2, 3, 4, 6, 8, 9, 10} else 2
    tara_score = 3 if (nak_diff % 9) not in {3, 5, 7} else 1
    nadi_score = 8 if (moon_a["nakshatra"]["number"] % 3) != (moon_b["nakshatra"]["number"] % 3) else 0
    total_points = min(36, 12 + bhakoot_score + tara_score + nadi_score)

    calculated_data = {
        "calculation_source": chart_a["calculation_source"],
        "person_a_moon": moon_a,
        "person_b_moon": moon_b,
        "guna_milan_score": total_points,
        "max_score": 36,
        "manglik_comparison": {
            "person_a_manglik": chart_a["doshas"]["manglik"],
            "person_b_manglik": chart_b["doshas"]["manglik"],
        },
    }
    interpretation = {
        "interpretation_source": "rule_based_template",
        "compatibility_band": "Strong" if total_points >= 24 else ("Moderate" if total_points >= 18 else "Needs Review"),
        "summary": f"Computed compatibility score is {total_points}/36 based on lunar sign and nakshatra alignment.",
    }

    report_id = None
    if save_report:
        report = AstrologyReportDoc(
            user_id=user_id,
            report_type="compatibility",
            title=f"Compatibility: {person_a.name} & {person_b.name}",
            inputs={"person_a": person_a.name, "person_b": person_b.name},
            calculated_data=calculated_data,
            interpretation=interpretation,
            calculation_source=chart_a["calculation_source"],
            interpretation_source="rule_based_template",
        )
        mongo = get_mongo_db()
        await mongo["astrology_reports"].insert_one(report.model_dump())
        report_id = report.report_id

    return {"report_id": report_id, "calculated_data": calculated_data, "interpretation": interpretation}


SIGN_THEMES = {
    "aries": "Assertive initiative and physical vitality take focus.",
    "taurus": "Grounded financial planning and steady relationships bring clarity.",
    "gemini": "Communication, learning, and analytical connections flourish.",
    "cancer": "Home harmony, intuition, and emotional reflection are highlighted.",
    "leo": "Creative leadership and visible recognition move forward.",
    "virgo": "Precision, health routines, and practical execution pay off.",
    "libra": "Balanced partnerships and diplomatic agreements take priority.",
    "scorpio": "Deep research, transformation, and disciplined focus lead the period.",
    "sagittarius": "Higher learning, long-range vision, and optimism expand.",
    "capricorn": "Structured effort and career milestones gain momentum.",
    "aquarius": "Collaborative innovation and community goals come into view.",
    "pisces": "Contemplation, compassion, and creative insight guide decisions.",
}


async def generate_horoscope(user_id: str, sign: str, period_type: str, target_date: str | None) -> dict[str, Any]:
    """Compute real solar/lunar transit positions for the target date alongside period horoscope guidance."""
    now = datetime.now(timezone.utc)
    date_str = target_date or now.strftime("%Y-%m-%d")
    y, m, d = (int(p) for p in date_str.split("-"))
    jd = _julian_day(y, m, d, 12.0)
    ayanamsha = _lahiri_ayanamsha(jd, "LAHIRI")
    tropical = _mean_planetary_tropical_longitudes(jd)
    sun_rashi = _rashi_for_longitude(_norm360(tropical["Sun"] - ayanamsha))
    moon_rashi = _rashi_for_longitude(_norm360(tropical["Moon"] - ayanamsha))

    calculated_transits = {
        "calculation_source": BuiltinAstronomicalEngine.source_label,
        "date": date_str,
        "julian_day": round(jd, 4),
        "sun_sidereal_rashi": sun_rashi,
        "moon_sidereal_rashi": moon_rashi,
    }
    interpretation = {
        "interpretation_source": "rule_based_template",
        "period": period_type,
        "sign": sign,
        "guidance": f"[{period_type.upper()}] {SIGN_THEMES[sign]} Current lunar transit is in {moon_rashi['english']}.",
    }

    doc = HoroscopeHistoryDoc(
        user_id=user_id,
        sign=sign,
        period_type=period_type,  # type: ignore[arg-type]
        period_date=date_str,
        calculated_transits=calculated_transits,
        interpretation=interpretation,
        calculation_source=BuiltinAstronomicalEngine.source_label,
        interpretation_source="rule_based_template",
    )
    mongo = get_mongo_db()
    await mongo["horoscope_history"].insert_one(doc.model_dump())

    return {
        "sign": sign,
        "period_type": period_type,
        "period_date": date_str,
        "calculated_transits": calculated_transits,
        "interpretation": interpretation,
    }
