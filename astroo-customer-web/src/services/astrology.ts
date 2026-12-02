import { api } from '../lib/api-client';
import { calculateKundli } from '../lib/astrology/vedic-engine';
import { calculatePanchang } from '../lib/astrology/muhurat';

export const astrologyService = {
  async generateKundli(data: {
    name: string;
    gender: 'male' | 'female' | 'other';
    birth_date: string;
    birth_time: string;
    birth_place: string;
    latitude: number;
    longitude: number;
    timezone?: string;
    ayanamsha?: string;
  }) {
    const result = calculateKundli(
      {
        name: data.name,
        gender: data.gender,
        birthDate: data.birth_date,
        birthTime: data.birth_time,
        birthPlace: data.birth_place,
        latitude: data.latitude ?? 28.6139,
        longitude: data.longitude ?? 77.209,
        timezone: data.timezone || 'Asia/Kolkata',
        utcOffsetHours: 5.5,
      },
      (data.ayanamsha as any) || 'LAHIRI'
    );
    return result;
  },

  async interpretChart(data: any) {
    return {
      summary: 'Your Lagna and Moon placements indicate steady spiritual growth and balanced career momentum.',
      chart: data,
    };
  },

  async calculateMuhurat(data: { date: string; latitude?: number; longitude?: number }) {
    const panchang = calculatePanchang(
      data.date,
      data.latitude ?? 28.6139,
      data.longitude ?? 77.209,
      5.5
    );
    return {
      ...panchang,
      abhijit_muhurat: panchang.muhurats.abhijitMuhurat,
      rahu_kaal: panchang.muhurats.rahuKalam,
    };
  },

  async getDailyHoroscope(sign: string) {
    const signDescriptions: Record<string, string> = {
      aries: "Dynamic day ahead! Mars enhances your courage, enabling breakthrough decisions in career and personal goals.",
      taurus: "Financial stability and warmth at home. Venus fosters harmonious conversations and creative problem-solving.",
      gemini: "High mental agility today. Communication channels open up opportunities for collaborative projects.",
      cancer: "Emotional intuition is at its peak. Deepen bonds with loved ones and focus on peaceful domestic reflection.",
      leo: "Solar radiance brings leadership recognition. Trust your instincts when presenting ideas or managing responsibilities.",
      virgo: "Meticulous organization pays dividends. Health and wellness efforts initiated today will yield long-term gains.",
      libra: "Balance returns to interpersonal dynamics. A favorable time for signing contracts or making mutual agreements.",
      scorpio: "Transformative planetary transits highlight spiritual focus and insight. Meditation brings tremendous peace.",
      sagittarius: "Optimism and expansive thinking define your day. Learning, higher studies, or spiritual discussions inspire you.",
      capricorn: "Disciplined effort brings material clarity. Professional achievements align with your long-term roadmap.",
      aquarius: "Inventive ideas and visionary thinking. Connect with community or friends for impactful brainstorming.",
      pisces: "Spiritual resonance and compassionate connections. Trust your inner guidance for meaningful progress.",
    };

    return {
      sign,
      prediction:
        signDescriptions[sign.toLowerCase()] ||
        "Planetary positions align favorably today. Chant the Gayatri Mantra for clarity and harmony.",
      lucky_number: ((sign.length * 3) % 9) + 1,
      lucky_color: ["Yellow", "Gold", "Saffron", "Emerald Green", "Royal White"][sign.length % 5],
    };
  },

  async getSavedKundlis() {
    const res = await api.get('/users/kundlis');
    return res.data || [];
  },

  async saveKundli(data: any) {
    const res = await api.post('/users/kundlis', data);
    return res.data;
  },
};
