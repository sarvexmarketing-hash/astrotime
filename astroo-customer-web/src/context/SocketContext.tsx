'use client';

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';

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

interface SocketLike {
  connected: boolean;
  on: (event: string, fn: (payload: any) => void) => void;
  off: (event: string, fn?: (payload: any) => void) => void;
  emit: (event: string, data?: any) => void;
}

interface SocketContextType {
  socket: SocketLike | null;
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

function resolveWsBase(): string {
  const explicit = (process.env.NEXT_PUBLIC_CHAT_WS_URL || '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const api = (process.env.NEXT_PUBLIC_API_URL || '').trim();
  if (api) {
    const withProto = /^https?:\/\//i.test(api)
      ? api
      : api.startsWith('localhost') || api.startsWith('127.0.0.1')
      ? `http://${api}`
      : `https://${api}`;
    return withProto.replace(/\/+$/, '').replace(/\/api\/v1$/i, '').replace(/^http/i, 'ws');
  }
  return 'ws://localhost:5005';
}

const WS_BASE = resolveWsBase();

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [incomingCall, setIncomingCall] = useState<IncomingCallData | null>(null);
  const [lastTick] = useState<ConsultationTickData | null>(null);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const listenersRef = useRef<Map<string, Set<(payload: any) => void>>>(new Map());
  const joinedRoomsRef = useRef<Set<string>>(new Set());

  const dispatchLocal = (event: string, data: any) => {
    const handlers = listenersRef.current.get(event);
    if (!handlers) return;
    handlers.forEach((fn) => {
      try {
        fn(data);
      } catch (err) {
        console.warn('Socket handler error:', err);
      }
    });
  };

  const sendRaw = (event: string, data: any) => {
    if (event === 'join_consultation' && data?.consultationId) {
      joinedRoomsRef.current.add(String(data.consultationId));
    }
    if (event === 'leave_consultation' && data?.consultationId) {
      joinedRoomsRef.current.delete(String(data.consultationId));
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ event, data: data || {} }));
    }
  };

  const socketShim = useMemo<SocketLike>(
    () => ({
      get connected() {
        return wsRef.current?.readyState === WebSocket.OPEN;
      },
      on(event: string, fn: (payload: any) => void) {
        if (!listenersRef.current.has(event)) {
          listenersRef.current.set(event, new Set());
        }
        listenersRef.current.get(event)!.add(fn);
      },
      off(event: string, fn?: (payload: any) => void) {
        if (!fn) {
          listenersRef.current.delete(event);
          return;
        }
        listenersRef.current.get(event)?.delete(fn);
      },
      emit(event: string, data?: any) {
        sendRaw(event, data);
      },
    }),
    []
  );

  useEffect(() => {
    const userId = user?.id || 'demo-seeker-001';
    let closedByEffect = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closedByEffect || typeof window === 'undefined') return;
      try {
        const ws = new WebSocket(`${WS_BASE}/ws?role=customer&userId=${encodeURIComponent(userId)}`);
        wsRef.current = ws;

        ws.onopen = () => {
          setIsConnected(true);
          dispatchLocal('connect', {});
          joinedRoomsRef.current.forEach((cid) => {
            ws.send(JSON.stringify({ event: 'join_consultation', data: { consultationId: cid } }));
          });
        };

        ws.onmessage = (evt) => {
          try {
            const parsed = JSON.parse(evt.data);
            if (parsed?.event) {
              dispatchLocal(parsed.event, parsed.data);
            }
          } catch {
            // ignore malformed frame
          }
        };

        ws.onclose = () => {
          setIsConnected(false);
          if (!closedByEffect) {
            reconnectTimer = setTimeout(connect, 2000);
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        reconnectTimer = setTimeout(connect, 2000);
      }
    };

    connect();

    return () => {
      closedByEffect = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
      setIsConnected(false);
    };
  }, [user?.id]);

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
  const joinConsultation = (consultationId: string) => sendRaw('join_consultation', { consultationId });
  const leaveConsultation = (consultationId: string) => sendRaw('leave_consultation', { consultationId });
  const sendMessage = (data: any, callback?: (res: any) => void) => {
    sendRaw('send_message', data);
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
        socket: socketShim,
        isConnected,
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
