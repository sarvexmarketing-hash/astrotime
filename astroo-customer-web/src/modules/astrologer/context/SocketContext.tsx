'use client';

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';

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

interface SocketLike {
  connected: boolean;
  on: (event: string, fn: (payload: any) => void) => void;
  off: (event: string, fn?: (payload: any) => void) => void;
  emit: (event: string, data?: any) => void;
}

interface SocketContextType {
  socket: SocketLike | null;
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
  const [incomingRequest, setIncomingRequest] = useState<IncomingConsultationRequest | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCallData | null>(null);
  const [waitingSeekers, setWaitingSeekers] = useState<WaitingSeeker[]>([]);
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
        console.warn('Module astrologer socket handler error:', err);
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
    const userId = user?.id || 'deecc343-302f-41a2-8aa0-d2a5509dc1bd';
    let closedByEffect = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closedByEffect || typeof window === 'undefined') return;
      try {
        const ws = new WebSocket(`${WS_BASE}/ws?role=astrologer&userId=${encodeURIComponent(userId)}`);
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
            const eventName = parsed?.event;
            const data = parsed?.data;
            if (!eventName) return;

            if (eventName === 'incoming_consultation' || eventName === 'consultation_requested') {
              if (data?.consultationId) {
                setIncomingRequest({
                  id: data.id || data.consultationId,
                  consultationId: data.consultationId,
                  userId: data.userId || data.customerId || '',
                  customerId: data.customerId || data.userId || '',
                  customerName: data.customerName || 'Seeker',
                  type: data.type || 'chat',
                  ratePerMinute: Number(data.ratePerMinute || 25),
                  createdAt: data.createdAt || new Date().toISOString(),
                });
              }
            }
            if (eventName === 'consultation_ended' && data?.consultationId) {
              setIncomingRequest((prev) =>
                prev?.consultationId === data.consultationId ? null : prev
              );
            }

            dispatchLocal(eventName, data);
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

  const clearIncomingRequest = () => setIncomingRequest(null);
  const clearIncomingCall = () => setIncomingCall(null);
  const dismissWaitingSeeker = (consultationId: string) => {
    setWaitingSeekers((prev) => prev.filter((s) => s.consultationId !== consultationId));
  };

  const joinConsultation = (consultationId: string) => sendRaw('join_consultation', { consultationId });
  const leaveConsultation = (consultationId: string) => sendRaw('leave_consultation', { consultationId });
  const sendMessage = (data: any, callback?: (res: any) => void) => {
    sendRaw('send_message', data);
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
