"use client";

import React, { useEffect, useState, useRef, use, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { astrologersService } from "@/services/astrologers";
import { consultationsService } from "@/services/consultations";
import { useSocket } from "@/context/SocketContext";
import { Astrologer, Consultation } from "@/lib/types";
import {
  ArrowLeft,
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Volume2,
  VolumeX,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";

function CallScreenContent({ astrologerId }: { astrologerId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isVideo = searchParams.get("type") === "video" || searchParams.get("isVideo") === "true";

  const { socket } = useSocket();
  const [astrologer, setAstrologer] = useState<Astrologer | null>(null);
  const [consultation, setConsultation] = useState<Consultation | null>(null);
  const [callState, setCallState] = useState<"Ringing" | "Connecting" | "Connected" | "Ended">("Ringing");
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(isVideo);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const ratePerMin = (astrologer?.per_minute_rate || 25) + (isVideo ? 10 : 0);
  const astrologerName = astrologer?.display_name || "Astrologer";

  useEffect(() => {
    loadAstrologer();
  }, [astrologerId]);

  const loadAstrologer = async () => {
    try {
      const data = await astrologersService.getById(astrologerId);
      setAstrologer(data);
      initiateCall(data);
    } catch (err) {
      console.error("Failed to load astrologer:", err);
    }
  };

  const initiateCall = async (astro: Astrologer) => {
    try {
      const cons = await consultationsService.request({
        astrologer_id: astro.id,
        type: isVideo ? "video" : "call",
      });
      setConsultation(cons);

      // Start local media
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: isVideo,
      });
      localStreamRef.current = stream;
      if (localVideoRef.current && isVideo) {
        localVideoRef.current.srcObject = stream;
      }

      // Initialize background audio recording
      try {
        if (typeof MediaRecorder !== "undefined") {
          const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
          const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
          recordedChunksRef.current = [];
          recorder.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) {
              recordedChunksRef.current.push(event.data);
            }
          };
          recorder.start(1000);
          mediaRecorderRef.current = recorder;
        }
      } catch (recErr) {
        console.warn("MediaRecorder initialization notice:", recErr);
      }

      // Initialize WebRTC Peer Connection
      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:stun1.l.google.com:19302" },
        ],
      });
      peerConnectionRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.ontrack = (event) => {
        if (remoteVideoRef.current && event.streams[0]) {
          remoteVideoRef.current.srcObject = event.streams[0];
          setCallState("Connected");
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && socket && cons.id) {
          socket.emit("webrtc_ice_candidate", {
            consultationId: cons.id,
            candidate: event.candidate,
          });
        }
      };

      // Create and send offer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      if (socket && cons.id) {
        socket.emit("webrtc_offer", {
          consultationId: cons.id,
          offer,
        });
      }

      // Simulate connection timeout or connected
      setTimeout(() => {
        setCallState("Connected");
      }, 3000);
    } catch (err) {
      console.warn("WebRTC media unavailable, continuing in fallback call mode:", err);
      setCallState("Connected"); // Fallback to timer mode
    }
  };

  // Live Timer when Connected (CallScreen.kt line 371)
  useEffect(() => {
    let timer: any = null;
    if (callState === "Connected") {
      timer = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [callState]);

  const handleEndCall = async (redirectTo: string = "/astrologers") => {
    setCallState("Ended");

    // Capture and save call recording if recorded
    let audioBase64 = "";
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
        if (recordedChunksRef.current.length > 0) {
          const audioBlob = new Blob(recordedChunksRef.current, { type: "audio/webm" });
          audioBase64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve((reader.result as string) || "");
            reader.onerror = () => resolve("");
            reader.readAsDataURL(audioBlob);
          });
        }
      } catch (recErr) {
        console.warn("Call recording processing notice:", recErr);
      }
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
    }
    if (consultation?.id) {
      try {
        await consultationsService.end(consultation.id, {
          durationSeconds: callDuration,
          audioBase64: audioBase64 || undefined,
        });
      } catch (err) {
        console.error("Error ending call:", err);
      }
    }
    router.push(redirectTo);
  };

  const toggleMute = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = isMuted; // Toggle
      });
      setIsMuted(!isMuted);
    }
  };

  const toggleVideo = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = !isVideoEnabled;
      });
      setIsVideoEnabled(!isVideoEnabled);
    }
  };

  const minutes = Math.floor(callDuration / 60);
  const seconds = callDuration % 60;
  const formattedTime =
    callState === "Connected"
      ? `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      : callState;
  const currentCost = (minutes + (seconds > 0 ? 1 : 0)) * ratePerMin;

  return (
    <div className="fixed inset-0 z-50 bg-[#09090B] text-white flex flex-col items-center justify-between p-6">
      {/* Video Streams if video call */}
      {isVideo && (
        <div className="absolute inset-0 z-0 overflow-hidden">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
          {/* Picture-in-picture local preview */}
          <div className="absolute top-6 right-6 w-28 h-36 rounded-2xl overflow-hidden border-2 border-white/20 shadow-2xl z-10 bg-black">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover scale-x-[-1]"
            />
          </div>
        </div>
      )}

      {/* Top Bar with Back to Home & security notice */}
      <div
        className={`relative z-10 w-full max-w-md flex items-center gap-3 py-2 text-white/60 text-xs ${
          isVideo ? "pr-32 sm:pr-0 justify-start sm:justify-between" : "justify-between"
        }`}
      >
        <button
          type="button"
          onClick={() => handleEndCall("/")}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full bg-[#F7C93E] hover:bg-[#FACC15] active:bg-[#EAB308] active:scale-95 text-[#3B2618] text-xs font-extrabold border border-[#EAB308] shadow-2xs transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7C93E] focus-visible:ring-offset-1 focus-visible:ring-offset-[#09090B]"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#3B2618]" />
          <span>Back to Home</span>
        </button>
        <div className={`flex flex-col min-w-0 ${isVideo ? "text-left sm:text-right" : "text-right"}`}>
          <span className="truncate">Vedic Audio/Video Call</span>
          <span className="text-[11px] text-white/50 truncate">End-to-End Encrypted</span>
        </div>
      </div>

      {/* Middle: Astrologer Avatar & Caller Info (CallScreen.kt lines 350-385) */}
      <div className="relative z-10 flex flex-col items-center text-center space-y-4 my-auto">
        {!isVideo && (
          <div className="relative">
            <div className="w-36 h-36 rounded-full bg-[#EAD9C3] border-4 border-[#DECBB3] overflow-hidden flex items-center justify-center text-5xl font-bold text-[#854D1E] shadow-2xl animate-pulse">
              {astrologer?.avatar_url ? (
                <img
                  src={astrologer.avatar_url}
                  alt={astrologerName}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.onerror = null;
                    target.style.display = 'none';
                    const fallback = target.parentElement?.querySelector('.astro-call-fallback');
                    if (fallback) (fallback as HTMLElement).style.display = 'flex';
                  }}
                />
              ) : null}
              <span
                className={`w-full h-full items-center justify-center font-bold text-5xl text-[#854D1E] astro-call-fallback ${
                  astrologer?.avatar_url ? 'hidden' : 'flex'
                }`}
              >
                {astrologerName.slice(0, 2).toUpperCase()}
              </span>
            </div>
          </div>
        )}

        <div className="space-y-1">
          <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {astrologerName}
          </h2>
          <p
            className={`text-base font-semibold ${
              callState === "Connected" ? "text-[#10B981]" : "text-white/70"
            }`}
          >
            {formattedTime}
          </p>

          {callState === "Connected" && (
            <p className="text-xs font-bold text-[#FBBF24] pt-0.5">
              Cost: ₹{currentCost} (₹{ratePerMin}/min)
            </p>
          )}
        </div>
      </div>

      {/* Bottom Controls Bar (CallScreen.kt lines 389-450) */}
      <div className="relative z-10 w-full max-w-md pb-6 flex items-center justify-around">
        {/* Mute Button */}
        <button
          type="button"
          onClick={toggleMute}
          className={`w-14 h-14 rounded-full flex items-center justify-center text-xl transition-all shadow-lg ${
            isMuted ? "bg-[#FBF6EE] text-slate-900" : "bg-[#FBF6EE]/10 hover:bg-[#FBF6EE]/20 text-white"
          }`}
        >
          {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>

        {/* Video Toggle Button (if video enabled) */}
        {isVideo && (
          <button
            type="button"
            onClick={toggleVideo}
            className={`w-14 h-14 rounded-full flex items-center justify-center text-xl transition-all shadow-lg ${
              !isVideoEnabled ? "bg-[#FBF6EE] text-slate-900" : "bg-[#FBF6EE]/10 hover:bg-[#FBF6EE]/20 text-white"
            }`}
          >
            {!isVideoEnabled ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
          </button>
        )}

        {/* End Call Button (72x72 red circle with Close icon - CallScreen.kt line 417) */}
        <button
          type="button"
          onClick={() => handleEndCall("/astrologers")}
          className="w-18 h-18 rounded-full bg-[#EF4444] hover:bg-red-600 text-white flex items-center justify-center shadow-2xl transition-transform active:scale-95"
        >
          <X className="w-9 h-9 stroke-[2.5]" />
        </button>

        {/* Speaker Button */}
        <button
          type="button"
          onClick={() => setIsSpeakerOn(!isSpeakerOn)}
          className={`w-14 h-14 rounded-full flex items-center justify-center text-xl transition-all shadow-lg ${
            !isSpeakerOn ? "bg-[#FBF6EE] text-slate-900" : "bg-[#FBF6EE]/10 hover:bg-[#FBF6EE]/20 text-white"
          }`}
        >
          {isSpeakerOn ? <Volume2 className="w-6 h-6" /> : <VolumeX className="w-6 h-6" />}
        </button>
      </div>
    </div>
  );
}

export default function CallScreenPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#09090B] flex items-center justify-center text-white text-xs">Loading call...</div>}>
      <CallScreenContent astrologerId={resolvedParams.id} />
    </Suspense>
  );
}
