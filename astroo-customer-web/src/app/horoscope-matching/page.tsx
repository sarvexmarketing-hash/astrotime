'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api-client';
import { useLanguage } from '@/context/LanguageContext';
import {
  Heart,
  Sparkles,
  Calendar,
  Clock,
  MapPin,
  User,
  Share2,
  Bookmark,
  Check,
  AlertTriangle,
  ShieldCheck,
  Loader2,
  ArrowLeft,
} from 'lucide-react';

interface CityPreset {
  name: string;
  lat: number;
  lon: number;
  tz: number;
}

const POPULAR_CITIES: CityPreset[] = [
  { name: 'Hyderabad, India', lat: 17.385, lon: 78.4867, tz: 5.5 },
  { name: 'New Delhi, India', lat: 28.6139, lon: 77.209, tz: 5.5 },
  { name: 'Mumbai, India', lat: 19.076, lon: 72.8777, tz: 5.5 },
  { name: 'Bengaluru, India', lat: 12.9716, lon: 77.5946, tz: 5.5 },
  { name: 'Chennai, India', lat: 13.0827, lon: 80.2707, tz: 5.5 },
  { name: 'Kolkata, India', lat: 22.5726, lon: 88.3639, tz: 5.5 },
  { name: 'Varanasi, India', lat: 25.3176, lon: 82.9739, tz: 5.5 },
  { name: 'Jaipur, India', lat: 26.9124, lon: 75.7873, tz: 5.5 },
  { name: 'Pune, India', lat: 18.5204, lon: 73.8567, tz: 5.5 },
  { name: 'Ahmedabad, India', lat: 23.0225, lon: 72.5714, tz: 5.5 },
  { name: 'London, UK', lat: 51.5072, lon: -0.1276, tz: 0.0 },
  { name: 'New York, USA', lat: 40.7128, lon: -74.006, tz: -5.0 },
];

interface PersonForm {
  name: string;
  birth_date: string;
  birth_time: string;
  birth_place: string;
  latitude: number;
  longitude: number;
  timezone_offset_hours: number;
}

interface KootaItem {
  name: string;
  obtained: number;
  maximum: number;
  boy_attribute?: string;
  girl_attribute?: string;
  description?: string;
}

interface MatchReport {
  report_id?: string | null;
  calculated_data: {
    person_a_name: string;
    person_b_name: string;
    guna_milan_score: number;
    max_score: number;
    kootas: KootaItem[];
    manglik_comparison: {
      boy_manglik: boolean;
      girl_manglik: boolean;
      boy_mars_house?: number;
      girl_mars_house?: number;
      compatible: boolean;
      summary: string;
    };
    person_a_moon?: { rashi?: { name?: string }; nakshatra?: { name?: string } };
    person_b_moon?: { rashi?: { name?: string }; nakshatra?: { name?: string } };
  };
  interpretation: {
    compatibility_band: string;
    summary: string;
    recommendation: string;
    manglik_guidance: string;
  };
  disclaimer: string;
}

function HoroscopeMatchingInner() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const sharedReportId = searchParams.get('report');

  const [boy, setBoy] = useState<PersonForm>({
    name: '',
    birth_date: '1996-05-14',
    birth_time: '08:30',
    birth_place: 'Hyderabad, India',
    latitude: 17.385,
    longitude: 78.4867,
    timezone_offset_hours: 5.5,
  });

  const [girl, setGirl] = useState<PersonForm>({
    name: '',
    birth_date: '1998-09-21',
    birth_time: '14:15',
    birth_place: 'Bengaluru, India',
    latitude: 12.9716,
    longitude: 77.5946,
    timezone_offset_hours: 5.5,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<MatchReport | null>(null);
  const [savedReports, setSavedReports] = useState<any[]>([]);
  const [copiedShare, setCopiedShare] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const resolveCityPreset = (place: string, target: 'boy' | 'girl') => {
    const found = POPULAR_CITIES.find((c) => c.name.toLowerCase() === place.trim().toLowerCase());
    const setter = target === 'boy' ? setBoy : setGirl;
    setter((prev) => ({
      ...prev,
      birth_place: place,
      ...(found ? { latitude: found.lat, longitude: found.lon, timezone_offset_hours: found.tz } : {}),
    }));
  };

  useEffect(() => {
    if (sharedReportId) {
      setLoading(true);
      api
        .get(`/horoscope-matching/${encodeURIComponent(sharedReportId)}`)
        .then((res) => {
          if (res?.data) {
            setReport(res.data);
          }
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }
    api
      .get('/horoscope-matching/saved')
      .then((res) => {
        if (Array.isArray(res?.data)) setSavedReports(res.data);
      })
      .catch(() => {});
  }, [sharedReportId]);

  const handleCheckCompatibility = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!boy.name.trim() || !girl.name.trim()) {
      setError("Please enter both the Boy's and Girl's full names.");
      return;
    }
    try {
      setLoading(true);
      const res = await api.post('/horoscope-matching', {
        boy: { ...boy, name: boy.name.trim(), gender: 'male' },
        girl: { ...girl, name: girl.name.trim(), gender: 'female' },
        save_report: true,
      });
      if (res?.data) {
        setReport(res.data);
        setSavedToast(true);
        setTimeout(() => setSavedToast(false), 3000);
        const listRes = await api.get('/horoscope-matching/saved').catch(() => null);
        if (Array.isArray(listRes?.data)) setSavedReports(listRes.data);
      }
    } catch (err: any) {
      setError(err?.message || t('common.error'));
    } finally {
      setLoading(false);
    }
  };

  const handleShare = async () => {
    if (!report?.report_id) return;
    const url = `${window.location.origin}/horoscope-matching?report=${encodeURIComponent(report.report_id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 3000);
    } catch {
      window.prompt('Copy Compatibility Report Link:', url);
    }
  };

  const scorePct = report
    ? Math.min(100, Math.round((report.calculated_data.guna_milan_score / report.calculated_data.max_score) * 100))
    : 0;

  return (
    <div className="min-h-screen bg-[#F5ECE0] text-[#3B2618] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9A5B25] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t('chat.back_home')}
            </Link>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#3B2618] text-[#F7C93E] text-[11px] font-extrabold uppercase tracking-wider ml-3">
              <Heart className="w-3.5 h-3.5 fill-[#F7C93E]" />
              HOROSCOPE MATCHING
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#3B2618]">
              {t('hm.title')}
            </h1>
            <p className="text-sm text-[#5A3E2B] max-w-2xl">{t('hm.subtitle')}</p>
          </div>
        </div>

        {/* Form Cards: Boy's Details & Girl's Details */}
        <form onSubmit={handleCheckCompatibility} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Boy's Details */}
            <div className="rounded-3xl bg-[#FBF6EE] border-2 border-[#DECBB3] p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-3 pb-3 border-b border-[#DECBB3]/60">
                <div className="w-10 h-10 rounded-full bg-[#EFE3D3] border border-[#DECBB3] flex items-center justify-center text-[#9A5B25]">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-[#3B2618]">{t('hm.boy_details')}</h2>
                  <p className="text-xs text-[#7A5E4B]">Vedic Groom Birth Chart Inputs</p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-[#5A3E2B] block mb-1">{t('hm.full_name')}</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Arjun Mehta"
                    value={boy.name}
                    onChange={(e) => setBoy({ ...boy, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5ECE0] border border-[#DECBB3] text-sm font-semibold focus:outline-none focus:border-[#9A5B25]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-[#5A3E2B] flex items-center gap-1 mb-1">
                      <Calendar className="w-3.5 h-3.5" /> {t('hm.dob')}
                    </label>
                    <input
                      type="date"
                      required
                      value={boy.birth_date}
                      onChange={(e) => setBoy({ ...boy, birth_date: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F5ECE0] border border-[#DECBB3] text-sm font-semibold focus:outline-none focus:border-[#9A5B25]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#5A3E2B] flex items-center gap-1 mb-1">
                      <Clock className="w-3.5 h-3.5" /> {t('hm.tob')}
                    </label>
                    <input
                      type="time"
                      required
                      value={boy.birth_time}
                      onChange={(e) => setBoy({ ...boy, birth_time: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F5ECE0] border border-[#DECBB3] text-sm font-semibold focus:outline-none focus:border-[#9A5B25]"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold text-[#5A3E2B] flex items-center gap-1 mb-1">
                    <MapPin className="w-3.5 h-3.5" /> {t('hm.pob')}
                  </label>
                  <input
                    list="astro-cities-list"
                    required
                    placeholder="City, State, Country"
                    value={boy.birth_place}
                    onChange={(e) => resolveCityPreset(e.target.value, 'boy')}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5ECE0] border border-[#DECBB3] text-sm font-semibold focus:outline-none focus:border-[#9A5B25]"
                  />
                </div>
              </div>
            </div>

            {/* Girl's Details */}
            <div className="rounded-3xl bg-[#FBF6EE] border-2 border-[#DECBB3] p-6 shadow-sm space-y-4">
              <div className="flex items-center gap-3 pb-3 border-b border-[#DECBB3]/60">
                <div className="w-10 h-10 rounded-full bg-[#FEF08A] border border-[#EAB308] flex items-center justify-center text-[#3B2618]">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-[#3B2618]">{t('hm.girl_details')}</h2>
                  <p className="text-xs text-[#7A5E4B]">Vedic Bride Birth Chart Inputs</p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-[#5A3E2B] block mb-1">{t('hm.full_name')}</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Priya Nair"
                    value={girl.name}
                    onChange={(e) => setGirl({ ...girl, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5ECE0] border border-[#DECBB3] text-sm font-semibold focus:outline-none focus:border-[#9A5B25]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-[#5A3E2B] flex items-center gap-1 mb-1">
                      <Calendar className="w-3.5 h-3.5" /> {t('hm.dob')}
                    </label>
                    <input
                      type="date"
                      required
                      value={girl.birth_date}
                      onChange={(e) => setGirl({ ...girl, birth_date: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F5ECE0] border border-[#DECBB3] text-sm font-semibold focus:outline-none focus:border-[#9A5B25]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#5A3E2B] flex items-center gap-1 mb-1">
                      <Clock className="w-3.5 h-3.5" /> {t('hm.tob')}
                    </label>
                    <input
                      type="time"
                      required
                      value={girl.birth_time}
                      onChange={(e) => setGirl({ ...girl, birth_time: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F5ECE0] border border-[#DECBB3] text-sm font-semibold focus:outline-none focus:border-[#9A5B25]"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold text-[#5A3E2B] flex items-center gap-1 mb-1">
                    <MapPin className="w-3.5 h-3.5" /> {t('hm.pob')}
                  </label>
                  <input
                    list="astro-cities-list"
                    required
                    placeholder="City, State, Country"
                    value={girl.birth_place}
                    onChange={(e) => resolveCityPreset(e.target.value, 'girl')}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5ECE0] border border-[#DECBB3] text-sm font-semibold focus:outline-none focus:border-[#9A5B25]"
                  />
                </div>
              </div>
            </div>
          </div>

          <datalist id="astro-cities-list">
            {POPULAR_CITIES.map((c) => (
              <option key={c.name} value={c.name} />
            ))}
          </datalist>

          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
              {error}
            </div>
          )}

          <div className="flex justify-center">
            <button
              type="submit"
              disabled={loading}
              className="px-8 py-4 rounded-2xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] border-2 border-[#EAB308] font-extrabold text-base shadow-md hover:shadow-lg transition-all cursor-pointer flex items-center gap-2.5 disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Heart className="w-5 h-5 fill-[#3B2618]" />}
              <span>{loading ? t('hm.calculating') : t('hm.check_btn')}</span>
            </button>
          </div>
        </form>

        {/* Results Section */}
        {report && (
          <section className="space-y-6 animate-in fade-in duration-300">
            {/* Total Guna Score Hero Banner */}
            <div className="rounded-3xl bg-gradient-to-br from-[#3B2618] via-[#4E3220] to-[#6B4423] text-[#FBF6EE] p-6 sm:p-8 shadow-xl border-2 border-[#EAB308]/50">
              <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="space-y-2 text-center md:text-left">
                  <span className="inline-block px-3 py-1 rounded-full bg-[#F7C93E] text-[#3B2618] text-xs font-extrabold uppercase tracking-wider">
                    {report.interpretation.compatibility_band}
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-extrabold">
                    {report.calculated_data.person_a_name} &amp; {report.calculated_data.person_b_name}
                  </h2>
                  <p className="text-sm text-[#F3DFBA] max-w-xl">
                    {report.interpretation.summary}
                  </p>
                  {report.calculated_data.person_a_moon && report.calculated_data.person_b_moon && (
                    <div className="text-xs text-[#FDE68A] pt-1 flex flex-wrap gap-3 justify-center md:justify-start">
                      <span>
                        Boy Moon: {report.calculated_data.person_a_moon.rashi?.name} ({report.calculated_data.person_a_moon.nakshatra?.name})
                      </span>
                      <span>&bull;</span>
                      <span>
                        Girl Moon: {report.calculated_data.person_b_moon.rashi?.name} ({report.calculated_data.person_b_moon.nakshatra?.name})
                      </span>
                    </div>
                  )}
                </div>

                {/* Big 36 Guna Score Circle */}
                <div className="flex flex-col items-center justify-center w-36 h-36 rounded-full bg-[#FBF6EE] text-[#3B2618] border-4 border-[#F7C93E] shadow-lg shrink-0">
                  <span className="text-3xl font-black text-[#9A5B25]">
                    {report.calculated_data.guna_milan_score}
                  </span>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#5A3E2B]">
                    / {report.calculated_data.max_score} Gunas
                  </span>
                  <span className="text-[11px] font-bold text-emerald-700 mt-0.5">{scorePct}% Match</span>
                </div>
              </div>

              {/* Save / Share Actions */}
              <div className="mt-6 pt-5 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[#F3DFBA]">
                  <Bookmark className="w-4 h-4 text-[#F7C93E]" />
                  <span>{savedToast ? t('hm.saved_badge') : `Report ID: ${report.report_id || 'Saved'}`}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleShare}
                    className="px-4 py-2 rounded-xl bg-[#F7C93E] hover:bg-[#FACC15] text-[#3B2618] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedShare ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                    <span>{copiedShare ? t('hm.copied_link') : t('hm.share_report')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 8-Koota Ashtakoota Table */}
            <div className="rounded-3xl bg-[#FBF6EE] border-2 border-[#DECBB3] p-6 shadow-sm space-y-4">
              <h3 className="text-xl font-extrabold text-[#3B2618]">{t('hm.report_title')} — Ashtakoota Milan</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {report.calculated_data.kootas.map((k) => {
                  const pct = k.maximum > 0 ? Math.round((k.obtained / k.maximum) * 100) : 0;
                  return (
                    <div
                      key={k.name}
                      className="p-4 rounded-2xl bg-[#F5ECE0] border border-[#DECBB3] space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-extrabold text-[#3B2618]">{k.name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#9A5B25] text-xs font-black">
                          {k.obtained} / {k.maximum}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#DECBB3]/60 overflow-hidden">
                        <div
                          className="h-full bg-[#9A5B25] rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {(k.boy_attribute || k.girl_attribute) && (
                        <p className="text-[11px] font-semibold text-[#5A3E2B]">
                          {k.boy_attribute || '—'} &harr; {k.girl_attribute || '—'}
                        </p>
                      )}
                      {k.description && <p className="text-[11px] text-[#7A5E4B]">{k.description}</p>}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Manglik Dosha & Marriage Interpretation */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-3xl bg-[#FBF6EE] border-2 border-[#DECBB3] p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-[#3B2618]">{t('hm.manglik_status')}</h3>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                      report.calculated_data.manglik_comparison.compatible
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-amber-100 text-amber-900 border border-amber-300'
                    }`}
                  >
                    {report.calculated_data.manglik_comparison.compatible ? 'Compatible' : 'Remedial Advice Suggested'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#F5ECE0] border border-[#DECBB3]">
                    <span className="text-[#7A5E4B] block">Boy Manglik</span>
                    <span className="font-extrabold text-[#3B2618]">
                      {report.calculated_data.manglik_comparison.boy_manglik ? 'Yes (Present)' : 'No (Non-Manglik)'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F5ECE0] border border-[#DECBB3]">
                    <span className="text-[#7A5E4B] block">Girl Manglik</span>
                    <span className="font-extrabold text-[#3B2618]">
                      {report.calculated_data.manglik_comparison.girl_manglik ? 'Yes (Present)' : 'No (Non-Manglik)'}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[#5A3E2B] leading-relaxed">
                  {report.interpretation.manglik_guidance}
                </p>
              </div>

              <div className="rounded-3xl bg-[#FBF6EE] border-2 border-[#DECBB3] p-6 space-y-3">
                <h3 className="text-base font-extrabold text-[#3B2618] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#9A5B25]" />
                  {t('hm.interpretation_title')}
                </h3>
                <p className="text-sm text-[#5A3E2B] leading-relaxed">
                  {report.interpretation.recommendation}
                </p>
                <div className="pt-2">
                  <Link
                    href="/astrologers?channel=chat"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#3B2618] hover:bg-[#5A3A22] text-[#F7C93E] text-xs font-extrabold"
                  >
                    Consult Verified Marriage Astrologer ➔
                  </Link>
                </div>
              </div>
            </div>

            {/* Traditional Guidance Disclaimer */}
            <div className="rounded-2xl bg-[#EFE3D3] border border-[#DECBB3] p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#9A5B25] shrink-0 mt-0.5" />
              <div className="text-xs text-[#5A3E2B] leading-relaxed">
                <strong className="font-extrabold text-[#3B2618]">{t('hm.disclaimer_title')}: </strong>
                {report.disclaimer}
              </div>
            </div>
          </section>
        )}

        {/* Previously Saved Reports */}
        {savedReports.length > 0 && (
          <section className="rounded-3xl bg-[#FBF6EE] border border-[#DECBB3] p-6 space-y-3">
            <h3 className="text-base font-extrabold text-[#3B2618]">Recent Compatibility Reports</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {savedReports.slice(0, 6).map((item) => (
                <button
                  key={item.report_id}
                  type="button"
                  onClick={() => setReport(item)}
                  className="p-3.5 rounded-2xl bg-[#F5ECE0] hover:bg-[#EFE3D3] border border-[#DECBB3] text-left transition-colors cursor-pointer"
                >
                  <div className="text-xs font-extrabold text-[#3B2618]">
                    {item.calculated_data?.person_a_name} &amp; {item.calculated_data?.person_b_name}
                  </div>
                  <div className="text-xs font-bold text-[#9A5B25] mt-1">
                    {item.calculated_data?.guna_milan_score} / 36 Gunas &bull; {item.interpretation?.compatibility_band}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default function HoroscopeMatchingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5ECE0] flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#9A5B25]" />
        </div>
      }
    >
      <HoroscopeMatchingInner />
    </Suspense>
  );
}
