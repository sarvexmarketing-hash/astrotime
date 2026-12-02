'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export interface IncomingCallData {
  consultationId: string;
  sessionId: string;
  callerId: string;
  callerName: string;
  type: 'voice' | 'video';
  status: string;
  timestamp: string;
}

export interface ConsultationTickData {
  consultationId: string;
  elapsedSeconds: number;
  billedMinute: number;
  incrementalCharge: number;
  totalCharged: number;
  remainingBalance: number;
  currency: string;
}

interface SocketContextType {
  socket: any;
  isConnected: boolean;
  incomingCall: IncomingCallData | null;
  lastTick: ConsultationTickData | null;
  walletBalance: number | null;
  clearIncomingCall: () => void;
  joinConsultation: (consultationId: string) => void;
  leaveConsultation: (consultationId: string) => void;
  sendMessage: (data: any, callback?: (res: any) => void) => void;
  sendCallInvite: (data: { consultationId: string; type: 'voice' | 'video'; sessionId?: string; callerName?: string }, callback?: (res: any) => void) => void;
  acceptCall: (data: { consultationId: string; sessionId: string }) => void;
  rejectCall: (data: { consultationId: string; sessionId: string; reason?: string }) => void;
  endCall: (data: { consultationId: string; sessionId: string; durationSeconds?: number }) => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const [incomingCall, setIncomingCall] = useState<IncomingCallData | null>(null);
  const [lastTick] = useState<ConsultationTickData | null>(null);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);

  useEffect(() => {
    const onWalletUpdated = (e: Event) => {
      const custom = e as CustomEvent<{ balance: number }>;
      if (typeof custom.detail?.balance === 'number') {
        setWalletBalance(custom.detail.balance);
      }
    };
    window.addEventListener('astro_wallet_updated', onWalletUpdated);
    return () => {
      window.removeEventListener('astro_wallet_updated', onWalletUpdated);
    };
  }, []);

  const clearIncomingCall = () => setIncomingCall(null);
  const joinConsultation = () => {};
  const leaveConsultation = () => {};
  const sendMessage = (_data: any, callback?: (res: any) => void) => {
    callback?.({ success: true });
  };
  const sendCallInvite = (_data: any, callback?: (res: any) => void) => {
    callback?.({ success: true });
  };
  const acceptCall = () => setIncomingCall(null);
  const rejectCall = () => setIncomingCall(null);
  const endCall = () => {};

  return (
    <SocketContext.Provider
      value={{
        socket: null,
        isConnected: false,
        incomingCall,
        lastTick,
        walletBalance,
        clearIncomingCall,
        joinConsultation,
        leaveConsultation,
        sendMessage,
        sendCallInvite,
        acceptCall,
        rejectCall,
        endCall,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
}
