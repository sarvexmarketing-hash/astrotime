'use client';

import React, { createContext, useContext, useState } from 'react';

export interface IncomingConsultationRequest {
  id: string;
  consultationId: string;
  userId: string;
  customerId: string;
  customerName: string;
  type: 'chat' | 'call' | 'video';
  ratePerMinute: number;
  createdAt: string;
}

export interface IncomingCallData {
  consultationId: string;
  sessionId: string;
  callerId: string;
  callerName: string;
  type: 'voice' | 'video';
  status: string;
  timestamp: string;
}

export interface WaitingSeeker {
  consultationId: string;
  customerId: string;
  customerName: string;
  type: string;
  waitingNotice?: string;
  activeType?: string;
  createdAt: string;
}

interface SocketContextType {
  socket: any;
  isConnected: boolean;
  incomingRequest: IncomingConsultationRequest | null;
  incomingCall: IncomingCallData | null;
  waitingSeekers: WaitingSeeker[];
  clearIncomingRequest: () => void;
  clearIncomingCall: () => void;
  dismissWaitingSeeker: (consultationId: string) => void;
  joinConsultation: (consultationId: string) => void;
  leaveConsultation: (consultationId: string) => void;
  sendMessage: (data: any, callback?: (res: any) => void) => void;
  acceptCall: (data: { consultationId: string; sessionId: string }) => void;
  rejectCall: (data: { consultationId: string; sessionId: string; reason?: string }) => void;
  endCall: (data: { consultationId: string; sessionId: string; durationSeconds?: number }) => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const [incomingRequest, setIncomingRequest] = useState<IncomingConsultationRequest | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCallData | null>(null);
  const [waitingSeekers, setWaitingSeekers] = useState<WaitingSeeker[]>([]);

  const clearIncomingRequest = () => setIncomingRequest(null);
  const clearIncomingCall = () => setIncomingCall(null);
  const dismissWaitingSeeker = (consultationId: string) => {
    setWaitingSeekers((prev) => prev.filter((s) => s.consultationId !== consultationId));
  };

  const joinConsultation = () => {};
  const leaveConsultation = () => {};
  const sendMessage = (_data: any, callback?: (res: any) => void) => {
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
        incomingRequest,
        incomingCall,
        waitingSeekers,
        clearIncomingRequest,
        clearIncomingCall,
        dismissWaitingSeeker,
        joinConsultation,
        leaveConsultation,
        sendMessage,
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
