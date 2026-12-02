'use client';

import React from 'react';
import { AuthProvider } from '@/modules/astrologer/context/AuthContext';
import { SocketProvider } from '@/modules/astrologer/context/SocketContext';
import PortalGuard from '@/modules/astrologer/components/PortalGuard';

export default function AstrologerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <SocketProvider>
        <PortalGuard>{children}</PortalGuard>
      </SocketProvider>
    </AuthProvider>
  );
}
