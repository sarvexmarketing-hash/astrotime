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


_VARNA_BY_RASHI = [
    3, 2, 1, 4, 3, 2, 1, 4, 3, 2, 1, 4  # 1:Shudra, 2:Vaishya, 3:Kshatriya, 4:Brahmin
]

_VASHYA_BY_RASHI = [
    "Chatushpada", "Chatushpada", "Manav", "Jalachara",
    "Vanachara", "Manav", "Manav", "Keeta",
    "Manav", "Chatushpada", "Manav", "Jalachara",
]

# 27 Nakshatras -> Yoni (0..13: Horse, Elephant, Sheep, Serpent, Dog, Cat, Rat, Cow, Buffalo, Tiger, Hare, Monkey, Mongoose, Lion)
_NAK_YONI = [
    0, 1, 2, 3, 3, 4, 5, 2, 5,
    6, 6, 7, 8, 9, 8, 9, 10, 10,
    4, 11, 12, 11, 13, 0, 13, 7, 1,
]
_YONI_NAMES = [
    "Ashwa (Horse)", "Gaja (Elephant)", "Mesha (Sheep)", "Sarpa (Serpent)",
    "Shwan (Dog)", "Marjar (Cat)", "Mushak (Rat)", "Gau (Cow)",
    "Mahish (Buffalo)", "Vyaghra (Tiger)", "Mriga (Deer)", "Vanara (Monkey)",
    "Nakula (Mongoose)", "Simha (Lion)",
]
_YONI_SWORN_ENEMIES = {
    frozenset({0, 8}), frozenset({1, 13}), frozenset({2, 11}), frozenset({3, 12}),
    frozenset({4, 10}), frozenset({5, 6}), frozenset({7, 9}),
}
_YONI_FRIENDS = {
    frozenset({0, 1}), frozenset({0, 2}), frozenset({1, 7}), frozenset({2, 7}),
    frozenset({5, 11}), frozenset({6, 10}), frozenset({11, 12}),
}

# 27 Nakshatras -> Gana ("Deva", "Manushya", "Rakshasa")
_NAK_GANA = [
    "Deva", "Manushya", "Rakshasa", "Manushya", "Deva", "Manushya", "Deva", "Deva", "Rakshasa",
    "Rakshasa", "Manushya", "Manushya", "Deva", "Rakshasa", "Deva", "Rakshasa", "Deva", "Rakshasa",
    "Rakshasa", "Manushya", "Manushya", "Deva", "Rakshasa", "Rakshasa", "Manushya", "Manushya", "Deva",
]

# 27 Nakshatras -> Nadi ("Adi", "Madhya", "Antya")
_NAK_NADI = [
    "Adi", "Madhya", "Antya", "Antya", "Madhya", "Adi", "Adi", "Madhya", "Antya",
    "Adi", "Madhya", "Antya", "Antya", "Madhya", "Adi", "Adi", "Madhya", "Antya",
    "Adi", "Madhya", "Antya", "Antya", "Madhya", "Adi", "Adi", "Madhya", "Antya",
]

# Planetary natural relationship (Lord -> friends / neutrals / enemies)
_PLANET_REL: dict[str, tuple[set[str], set[str]]] = {
    "Sun": ({"Moon", "Mars", "Jupiter"}, {"Mercury"}),
    "Moon": ({"Sun", "Mercury"}, {"Mars", "Jupiter", "Venus", "Saturn"}),
    "Mars": ({"Sun", "Moon", "Jupiter"}, {"Venus", "Saturn"}),
    "Mercury": ({"Sun", "Venus"}, {"Mars", "Jupiter", "Saturn"}),
    "Jupiter": ({"Sun", "Moon", "Mars"}, {"Saturn"}),
    "Venus": ({"Mercury", "Saturn"}, {"Mars", "Jupiter"}),
    "Saturn": ({"Mercury", "Venus"}, {"Jupiter"}),
}


def _planet_relation(a: str, b: str) -> str:
    if a == b:
        return "same"
    friends, neutrals = _PLANET_REL[a]
    if b in friends:
        return "friend"
    if b in neutrals:
        return "neutral"
    return "enemy"


def _vashya_group_for_moon(rashi_idx: int, degree_in_sign: float) -> str:
    # Classical split for Sagittarius (8) and Capricorn (9) at 15 degrees
    if rashi_idx == 8:
        return "Manav" if degree_in_sign < 15.0 else "Chatushpada"
    if rashi_idx == 9:
        return "Chatushpada" if degree_in_sign < 15.0 else "Jalachara"
    return _VASHYA_BY_RASHI[rashi_idx]


def compute_ashtakoota_details(chart_a: dict[str, Any], chart_b: dict[str, Any]) -> dict[str, Any]:
    """Compute classical 8-Koota (36 Guna) Ashtakoota + Manglik comparison from deterministic Moon placements.

    person_a is treated as Boy (Groom) and person_b as Girl (Bride) per Ashtakoota convention.
    """
    moon_a = next(p for p in chart_a["planetary_positions"] if p["planet"] == "Moon")
    moon_b = next(p for p in chart_b["planetary_positions"] if p["planet"] == "Moon")

    r_boy = moon_a["rashi"]["number"] - 1  # 0..11
    r_girl = moon_b["rashi"]["number"] - 1
    deg_boy = float(moon_a["rashi"].get("degree_in_sign", 15.0))
    deg_girl = float(moon_b["rashi"].get("degree_in_sign", 15.0))
    n_boy = moon_a["nakshatra"]["number"] - 1  # 0..26
    n_girl = moon_b["nakshatra"]["number"] - 1

    # 1. Varna (max 1)
    varna_names = {1: "Shudra", 2: "Vaishya", 3: "Kshatriya", 4: "Brahmin"}
    v_boy = _VARNA_BY_RASHI[r_boy]
    v_girl = _VARNA_BY_RASHI[r_girl]
    varna_score = 1.0 if v_boy >= v_girl else 0.0

    # 2. Vashya (max 2)
    vg_boy = _vashya_group_for_moon(r_boy, deg_boy)
    vg_girl = _vashya_group_for_moon(r_girl, deg_girl)
    if vg_boy == vg_girl:
        vashya_score = 2.0
    elif {vg_boy, vg_girl} == {"Manav", "Chatushpada"}:
        vashya_score = 1.0
    elif {vg_boy, vg_girl} == {"Manav", "Jalachara"}:
        vashya_score = 0.5
    elif "Vanachara" in {vg_boy, vg_girl} or "Keeta" in {vg_boy, vg_girl}:
        vashya_score = 0.5 if "Manav" in {vg_boy, vg_girl} else 0.0
    else:
        vashya_score = 1.0

    # 3. Tara (max 3)
    tara_boy_from_girl = ((n_boy - n_girl) % 27) % 9 + 1
    tara_girl_from_boy = ((n_girl - n_boy) % 27) % 9 + 1
    inauspicious_taras = {3, 5, 7}
    tara_a_ok = tara_boy_from_girl not in inauspicious_taras
    tara_b_ok = tara_girl_from_boy not in inauspicious_taras
    tara_score = 3.0 if (tara_a_ok and tara_b_ok) else (1.5 if (tara_a_ok or tara_b_ok) else 0.0)

    # 4. Yoni (max 4)
    y_boy = _NAK_YONI[n_boy]
    y_girl = _NAK_YONI[n_girl]
    pair = frozenset({y_boy, y_girl})
    if y_boy == y_girl:
        yoni_score = 4.0
    elif pair in _YONI_SWORN_ENEMIES:
        yoni_score = 0.0
    elif pair in _YONI_FRIENDS:
        yoni_score = 3.0
    else:
        yoni_score = 2.0

    # 5. Graha Maitri (max 5)
    lord_boy = moon_a["rashi"]["lord"]
    lord_girl = moon_b["rashi"]["lord"]
    rel_ab = _planet_relation(lord_boy, lord_girl)
    rel_ba = _planet_relation(lord_girl, lord_boy)
    if lord_boy == lord_girl or (rel_ab == "friend" and rel_ba == "friend"):
        maitri_score = 5.0
    elif {rel_ab, rel_ba} == {"friend", "neutral"}:
        maitri_score = 4.0
    elif rel_ab == "neutral" and rel_ba == "neutral":
        maitri_score = 3.0
    elif {rel_ab, rel_ba} == {"friend", "enemy"}:
        maitri_score = 1.0
    elif {rel_ab, rel_ba} == {"neutral", "enemy"}:
        maitri_score = 0.5
    else:
        maitri_score = 0.0

    # 6. Gana (max 6)
    g_boy = _NAK_GANA[n_boy]
    g_girl = _NAK_GANA[n_girl]
    if g_boy == g_girl:
        gana_score = 6.0
    elif {g_boy, g_girl} == {"Deva", "Manushya"}:
        gana_score = 5.5 if g_boy == "Manushya" else 6.0
    elif g_boy == "Rakshasa" and g_girl == "Deva":
        gana_score = 1.0
    else:
        gana_score = 0.0

    # 7. Bhakoot (max 7)
    sign_dist = ((r_girl - r_boy) % 12) + 1  # 1..12
    good_distances = {1, 3, 4, 7, 10, 11}
    if sign_dist in good_distances:
        bhakoot_score = 7.0
    elif maitri_score >= 4.0:
        # Classical Bhakoot cancellation when Moon lords are mutual friends
        bhakoot_score = 7.0
    else:
        bhakoot_score = 0.0

    # 8. Nadi (max 8)
    nadi_boy = _NAK_NADI[n_boy]
    nadi_girl = _NAK_NADI[n_girl]
    nadi_score = 8.0 if nadi_boy != nadi_girl else 0.0

    total = round(
        varna_score + vashya_score + tara_score + yoni_score + maitri_score + gana_score + bhakoot_score + nadi_score,
        1,
    )

    kootas = [
        {"name": "Varna", "obtained": varna_score, "max": 1, "boy": varna_names[v_boy], "girl": varna_names[v_girl], "description": "Spiritual compatibility & ego balance."},
        {"name": "Vashya", "obtained": vashya_score, "max": 2, "boy": vg_boy, "girl": vg_girl, "description": "Mutual attraction, harmony & influence."},
        {"name": "Tara", "obtained": tara_score, "max": 3, "boy": moon_a["nakshatra"]["name"], "girl": moon_b["nakshatra"]["name"], "description": "Destiny, health & longevity alignment."},
        {"name": "Yoni", "obtained": yoni_score, "max": 4, "boy": _YONI_NAMES[y_boy], "girl": _YONI_NAMES[y_girl], "description": "Temperament, intimacy & mutual comfort."},
        {"name": "Graha Maitri", "obtained": maitri_score, "max": 5, "boy": lord_boy, "girl": lord_girl, "description": "Mental compatibility & friendship of Moon lords."},
        {"name": "Gana", "obtained": gana_score, "max": 6, "boy": g_boy, "girl": g_girl, "description": "Nature, values & day-to-day lifestyle harmony."},
        {"name": "Bhakoot", "obtained": bhakoot_score, "max": 7, "boy": moon_a["rashi"]["english"], "girl": moon_b["rashi"]["english"], "description": "Emotional depth, family growth & prosperity."},
        {"name": "Nadi", "obtained": nadi_score, "max": 8, "boy": nadi_boy, "girl": nadi_girl, "description": "Vital energy, health & progeny vitality."},
    ]

    boy_manglik = bool(chart_a["doshas"]["manglik"])
    girl_manglik = bool(chart_b["doshas"]["manglik"])
    if boy_manglik and girl_manglik:
        manglik_status = "Both Manglik — Dosha mutually neutralized."
        manglik_compatible = True
    elif not boy_manglik and not girl_manglik:
        manglik_status = "Neither chart has Manglik Dosha — Fully compatible."
        manglik_compatible = True
    else:
        affected = "Boy" if boy_manglik else "Girl"
        manglik_status = f"Single-sided Manglik Dosha ({affected} has Mars in house {chart_a['doshas']['mars_house'] if boy_manglik else chart_b['doshas']['mars_house']}). Traditional remedies or Acharya consultation advised."
        manglik_compatible = False

    return {
        "total_points": total,
        "max_score": 36,
        "kootas": kootas,
        "koota_scores": {k["name"].lower().replace(" ", "_"): k for k in kootas},
        "manglik_comparison": {
            "person_a_manglik": boy_manglik,
            "person_b_manglik": girl_manglik,
            "person_a_mars_house": chart_a["doshas"]["mars_house"],
            "person_b_mars_house": chart_b["doshas"]["mars_house"],
            "compatible": manglik_compatible,
            "summary": manglik_status,
        },
    }


async def generate_compatibility(user_id: str, person_a: BirthDetailsRequest, person_b: BirthDetailsRequest, save_report: bool) -> dict[str, Any]:
    """Compute full 8-Koota Ashtakoota (36 Gunas) + Manglik compatibility from deterministic charts."""
    engine = get_astrology_engine()
    chart_a = await engine.compute_kundli(person_a)
    chart_b = await engine.compute_kundli(person_b)

    moon_a = next(p for p in chart_a["planetary_positions"] if p["planet"] == "Moon")
    moon_b = next(p for p in chart_b["planetary_positions"] if p["planet"] == "Moon")
    ashtakoota = compute_ashtakoota_details(chart_a, chart_b)
    total_points = ashtakoota["total_points"]

    if total_points >= 28:
        band = "Excellent Match"
        recommendation = "Highly auspicious Ashtakoota alignment indicating strong emotional, mental, and spiritual harmony."
    elif total_points >= 21:
        band = "Good Match"
        recommendation = "Favorable compatibility across major Gunas with supportive long-term partnership potential."
    elif total_points >= 18:
        band = "Moderate Match"
        recommendation = "Acceptable baseline score (18+ Gunas). Reviewing Bhakoot, Nadi, and Manglik placements with an astrologer is recommended."
    else:
        band = "Needs Astrologer Review"
        recommendation = "Score is below the traditional 18-Guna threshold. Consult an experienced Vedic Acharya for deeper planetary synastry."

    disclaimer = (
        "Traditional Vedic astrology compatibility (Ashtakoota / Guna Milan) is provided as cultural and spiritual "
        "guidance and is not a scientific guarantee of marital success."
    )

    calculated_data = {
        "calculation_source": chart_a["calculation_source"],
        "person_a_name": person_a.name,
        "person_b_name": person_b.name,
        "person_a_chart": {
            "ascendant": chart_a["ascendant"],
            "moon": moon_a,
            "manglik": chart_a["doshas"]["manglik"],
            "mars_house": chart_a["doshas"]["mars_house"],
        },
        "person_b_chart": {
            "ascendant": chart_b["ascendant"],
            "moon": moon_b,
            "manglik": chart_b["doshas"]["manglik"],
            "mars_house": chart_b["doshas"]["mars_house"],
        },
        "person_a_moon": moon_a,
        "person_b_moon": moon_b,
        "guna_milan_score": total_points,
        "max_score": 36,
        "kootas": ashtakoota["kootas"],
        "koota_scores": ashtakoota["koota_scores"],
        "manglik_comparison": ashtakoota["manglik_comparison"],
    }
    interpretation = {
        "interpretation_source": "rule_based_template",
        "compatibility_band": band,
        "summary": f"Ashtakoota Guna Milan score is {total_points}/36 ({band}).",
        "recommendation": recommendation,
        "manglik_guidance": ashtakoota["manglik_comparison"]["summary"],
        "disclaimer": disclaimer,
    }

    report_id = None
    if save_report:
        report = AstrologyReportDoc(
            user_id=user_id,
            report_type="compatibility",
            title=f"Horoscope Match: {person_a.name} & {person_b.name}",
            inputs={
                "person_a": person_a.model_dump(exclude={"save_record"}),
                "person_b": person_b.model_dump(exclude={"save_record"}),
            },
            calculated_data=calculated_data,
            interpretation=interpretation,
            calculation_source=chart_a["calculation_source"],
            interpretation_source="rule_based_template",
        )
        try:
            mongo = get_mongo_db()
            await mongo["astrology_reports"].insert_one(report.model_dump())
        except Exception:
            pass
        report_id = report.report_id

    return {
        "report_id": report_id,
        "calculated_data": calculated_data,
        "interpretation": interpretation,
        "disclaimer": disclaimer,
    }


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
