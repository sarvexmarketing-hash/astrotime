import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';
import { SocketProvider } from '../context/SocketContext';
import { LanguageProvider } from '../context/LanguageContext';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import GlobalIncomingCall from '../components/GlobalIncomingCall';
import LoadingSplash from '../components/LoadingSplash';
import MobileBottomNav from '../components/MobileBottomNav';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://astrotime.in'),
  title: 'AstroTime — Live Vedic Astrology, Kundli, Tarot & Pooja Consultations',
  description: 'Connect live with certified Vedic Astrologers, Tarot Readers, and Pandits. 24x7 instant chat, voice call, video consultation, free Janam Kundli, and Shubh Muhurat.',
  keywords: 'astrology, vedic astrology, kundli, tarot, horoscope, rashifal, astrologers, online pooja, muhurat',
  authors: [{ name: 'AstroTime' }],
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/images/app_logo.png', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: '/images/app_logo.png',
  },
  openGraph: {
    title: 'AstroTime — Live Vedic Astrology Consultations',
    description: 'Instant chat, audio & video consultation with top verified Vedic masters.',
    url: 'https://astrotime.in',
    siteName: 'AstroTime',
    images: [
      {
        url: '/images/app_logo.png',
        width: 512,
        height: 512,
        alt: 'AstroTime Logo',
      },
    ],
    locale: 'en_IN',
    type: 'website',
  },
  robots: {
    index: true,
    follow: true,
  },
  verification: {
    google: 'ymC7axLgV4Eh5t6COouOlr7-HkmwdL5YfaFeSYAurPQ',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <meta name="google-site-verification" content="ymC7axLgV4Eh5t6COouOlr7-HkmwdL5YfaFeSYAurPQ" />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/images/app_logo.png" type="image/png" />
        <link rel="apple-touch-icon" href="/images/app_logo.png" />
      </head>
      <body className="bg-[#F5ECE0] text-[#3B2618] min-h-screen flex flex-col antialiased selection:bg-[#F7C93E] selection:text-[#3B2618]">
        <LoadingSplash />
        <LanguageProvider>
          <AuthProvider>
            <SocketProvider>
              <Navbar />
              <main className="flex-1 w-full pb-16 md:pb-0">
                {children}
              </main>
              <Footer />
              <MobileBottomNav />
              <GlobalIncomingCall />
            </SocketProvider>
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
