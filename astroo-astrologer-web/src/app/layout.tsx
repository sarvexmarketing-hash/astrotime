'use client';

import React from 'react';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';
import { SocketProvider } from '../context/SocketContext';
import { LanguageProvider } from '../context/LanguageContext';
import PortalGuard from '../components/PortalGuard';

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <title>AstroTime Practitioner Portal — Consultations, Earnings & Payouts</title>
        <meta name="description" content="Dedicated practitioner dashboard for verified Vedic Astrologers on AstroTime." />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/images/app_logo.png" type="image/png" />
        <link rel="apple-touch-icon" href="/images/app_logo.png" />
      </head>
      <body className="bg-[#F5ECE0] text-[#3B2618] min-h-screen selection:bg-[#F7C93E] selection:text-[#3B2618]">
        <LanguageProvider>
          <AuthProvider>
            <SocketProvider>
              <PortalGuard>
                {children}
              </PortalGuard>
            </SocketProvider>
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
