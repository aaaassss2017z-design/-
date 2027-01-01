import React from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import { sendWebRTCSignal } from '../services/firestoreService';

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
  iceCandidatePoolSize: 6,
};

function tuneLocalTrack(track: MediaStreamTrack) {
  try {
    if ('contentHint' in track) {
      (track as MediaStreamTrack & { contentHint?: string }).contentHint =
        track.kind === 'video' ? 'motion' : 'speech';
    }
  } catch {
    // Unsupported browser hint
  }
}

function tuneSenderParams(sender: RTCRtpSender) {
  if (!sender.track || typeof sender.getParameters !== 'function') return;
  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    if (sender.track.kind === 'video') {
      params.encodings[0].maxBitrate = 450_000;
      params.encodings[0].maxFramerate = 30;
      params.encodings[0].networkPriority = 'medium';
      params.degradationPreference = 'maintain-framerate';
    } else if (sender.track.kind === 'audio') {
      params.encodings[0].maxBitrate = 48_000;
      params.encodings[0].networkPriority = 'high';
      params.encodings[0].priority = 'high';
    }
    sender.setParameters(params).catch(() => {});
  } catch {
    // Ignore browsers that reject dynamic RTCRtpSender tuning
  }
}

function tuneReceiverLowLatency(receiver: RTCRtpReceiver) {
  const r = receiver as RTCRtpReceiver & {
    playoutDelayHint?: number;
    jitterBufferTarget?: number;
  };
  try {
    if (typeof r.playoutDelayHint !== 'undefined') {
      r.playoutDelayHint = 0.04;
    }
    if (typeof r.jitterBufferTarget !== 'undefined') {
      r.jitterBufferTarget = 40;
    }
  } catch {
    // Optional WebRTC hint
  }
}

interface SignalDoc {
  fromUid: string;
  toUid: string;
  type: 'offer' | 'answer' | 'ice';
  payload: string;
  createdAt?: unknown;
}

/**
 * Ultra-low-latency WebRTC peer-to-peer mesh (up to 4 players = max 3 peer connections).
 * Optimizes bundle/mux, motion/speech encoding, jitter buffer target, and samples live RTT ping.
 */
export function useWebRTCPeers(params: {
  roomId: string | null | undefined;
  myUid: string;
  peerUids: string[];
  localStreamRef: React.MutableRefObject<MediaStream | null>;
  streamVersion: number;
  enabled: boolean;
}) {
  const { roomId, myUid, peerUids, localStreamRef, streamVersion, enabled } = params;
  const [remoteStreams, setRemoteStreams] = React.useState<Record<string, MediaStream>>({});
  const [peerPings, setPeerPings] = React.useState<Record<string, number>>({});
  const pcsRef = React.useRef<Map<string, RTCPeerConnection>>(new Map());
  const seenSignalIdsRef = React.useRef<Set<string>>(new Set());
  const pendingIceRef = React.useRef<Map<string, RTCIceCandidateInit[]>>(new Map());

  const peerKey = React.useMemo(
    () =>
      peerUids
        .filter((u) => u && u !== myUid)
        .sort()
        .join('|'),
    [peerUids, myUid],
  );

  const ensurePeerConnection = React.useCallback(
    (peerUid: string): RTCPeerConnection | null => {
      if (!roomId || !enabled) return null;
      const existing = pcsRef.current.get(peerUid);
      if (existing && existing.signalingState !== 'closed') {
        return existing;
      }

      const pc = new RTCPeerConnection(ICE_CONFIG);
      pcsRef.current.set(peerUid, pc);

      // Attach current local tracks immediately with low-latency encoding hints
      const localStream = localStreamRef.current;
      if (localStream) {
        localStream.getTracks().forEach((track) => {
          if (track.readyState === 'live') {
            tuneLocalTrack(track);
            const sender = pc.addTrack(track, localStream);
            tuneSenderParams(sender);
          }
        });
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendWebRTCSignal(roomId, myUid, peerUid, 'ice', ev.candidate.toJSON()).catch(() => {});
        }
      };

      pc.ontrack = (ev) => {
        if (ev.receiver) tuneReceiverLowLatency(ev.receiver);
        const inboundStream = ev.streams[0];
        setRemoteStreams((prev) => {
          const stream = inboundStream || new MediaStream([ev.track]);
          if (prev[peerUid] === stream) return prev;
          return { ...prev, [peerUid]: stream };
        });
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          setRemoteStreams((prev) => {
            if (!prev[peerUid]) return prev;
            const copy = { ...prev };
            delete copy[peerUid];
            return copy;
          });
          setPeerPings((prev) => {
            if (prev[peerUid] === undefined) return prev;
            const copy = { ...prev };
            delete copy[peerUid];
            return copy;
          });
        }
      };

      return pc;
    },
    [roomId, myUid, enabled, localStreamRef],
  );

  // Sample real WebRTC RTT (ping in ms) every 2.5s for live per-camera badge
  React.useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(async () => {
      const next: Record<string, number> = {};
      await Promise.all(
        Array.from(pcsRef.current.entries()).map(async ([peerUid, pc]) => {
          if (pc.connectionState !== 'connected') return;
          try {
            const stats = await pc.getStats();
            let bestRttSec: number | null = null;
            stats.forEach((report) => {
              if (
                report.type === 'candidate-pair' &&
                report.nominated &&
                report.state === 'succeeded' &&
                typeof report.currentRoundTripTime === 'number'
              ) {
                bestRttSec = report.currentRoundTripTime;
              }
            });
            if (bestRttSec !== null && bestRttSec >= 0) {
              next[peerUid] = Math.max(1, Math.round(bestRttSec * 1000));
            }
          } catch {
            // Skip stats failure silently
          }
        }),
      );
      if (Object.keys(next).length > 0) {
        setPeerPings((prev) => ({ ...prev, ...next }));
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [enabled]);

  // Sync local track changes cleanly via replaceTrack (zero renegotiation lag!)
  React.useEffect(() => {
    if (!enabled || !roomId) return;
    const localStream = localStreamRef.current;
    if (!localStream) return;

    const videoTrack = localStream.getVideoTracks().find((t) => t.readyState === 'live') || null;
    const audioTrack = localStream.getAudioTracks().find((t) => t.readyState === 'live') || null;
    if (videoTrack) tuneLocalTrack(videoTrack);
    if (audioTrack) tuneLocalTrack(audioTrack);

    pcsRef.current.forEach(async (pc, peerUid) => {
      if (pc.signalingState === 'closed') return;
      const senders = pc.getSenders();
      let needOffer = false;

      const videoSender = senders.find((s) => s.track?.kind === 'video');
      if (videoSender) {
        if (videoSender.track !== videoTrack) {
          await videoSender.replaceTrack(videoTrack).catch(() => {});
          tuneSenderParams(videoSender);
        }
      } else if (videoTrack) {
        const s = pc.addTrack(videoTrack, localStream);
        tuneSenderParams(s);
        needOffer = true;
      }

      const audioSender = senders.find((s) => s.track?.kind === 'audio');
      if (audioSender) {
        if (audioSender.track !== audioTrack) {
          await audioSender.replaceTrack(audioTrack).catch(() => {});
          tuneSenderParams(audioSender);
        }
      } else if (audioTrack) {
        const s = pc.addTrack(audioTrack, localStream);
        tuneSenderParams(s);
        needOffer = true;
      }

      if (needOffer && pc.signalingState === 'stable' && myUid > peerUid) {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await sendWebRTCSignal(roomId, myUid, peerUid, 'offer', {
            type: offer.type,
            sdp: offer.sdp,
          });
        } catch {
          // Best-effort renegotiation
        }
      }
    });
  }, [streamVersion, enabled, roomId, myUid, localStreamRef]);

  // Initiate offers deterministically (higher UID offers to lower UID to prevent glare)
  React.useEffect(() => {
    if (!enabled || !roomId || !myUid) return;
    const targets = peerKey ? peerKey.split('|') : [];

    pcsRef.current.forEach((pc, uid) => {
      if (!targets.includes(uid)) {
        pc.close();
        pcsRef.current.delete(uid);
        setRemoteStreams((prev) => {
          if (!prev[uid]) return prev;
          const copy = { ...prev };
          delete copy[uid];
          return copy;
        });
        setPeerPings((prev) => {
          if (prev[uid] === undefined) return prev;
          const copy = { ...prev };
          delete copy[uid];
          return copy;
        });
      }
    });

    targets.forEach(async (peerUid) => {
      const pc = ensurePeerConnection(peerUid);
      if (!pc) return;
      if (myUid > peerUid && pc.signalingState === 'stable' && !pc.currentLocalDescription) {
        try {
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true,
          });
          await pc.setLocalDescription(offer);
          await sendWebRTCSignal(roomId, myUid, peerUid, 'offer', {
            type: offer.type,
            sdp: offer.sdp,
          });
        } catch {
          // Ignore offer race
        }
      }
    });
  }, [peerKey, enabled, roomId, myUid, ensurePeerConnection]);

  // Subscribe to incoming WebRTC signals from Firestore
  React.useEffect(() => {
    if (!enabled || !roomId || !myUid) return;

    const q = query(
      collection(db, 'rooms', roomId, 'signals'),
      where('toUid', '==', myUid),
      limit(60),
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        snap.docChanges().forEach(async (change) => {
          if (change.type !== 'added') return;
          if (seenSignalIdsRef.current.has(change.doc.id)) return;
          seenSignalIdsRef.current.add(change.doc.id);

          const data = change.doc.data() as SignalDoc;
          if (!data || data.fromUid === myUid) return;
          let payload: unknown = null;
          try {
            payload = JSON.parse(data.payload);
          } catch {
            return;
          }

          const pc = ensurePeerConnection(data.fromUid);
          if (!pc) return;

          try {
            if (data.type === 'offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              await sendWebRTCSignal(roomId, myUid, data.fromUid, 'answer', {
                type: answer.type,
                sdp: answer.sdp,
              });
              const queued = pendingIceRef.current.get(data.fromUid) || [];
              for (const c of queued) {
                await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
              }
              pendingIceRef.current.delete(data.fromUid);
            } else if (data.type === 'answer') {
              if (pc.signalingState === 'have-local-offer') {
                await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
                const queued = pendingIceRef.current.get(data.fromUid) || [];
                for (const c of queued) {
                  await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
                }
                pendingIceRef.current.delete(data.fromUid);
              }
            } else if (data.type === 'ice') {
              const cand = payload as RTCIceCandidateInit;
              if (pc.remoteDescription) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              } else {
                const list = pendingIceRef.current.get(data.fromUid) || [];
                list.push(cand);
                pendingIceRef.current.set(data.fromUid, list);
              }
            }
          } catch {
            // Swallow transient SDP negotiation errors
          }
        });
      },
      () => {
        // Signaling listener best-effort
      },
    );

    return () => unsub();
  }, [enabled, roomId, myUid, ensurePeerConnection]);

  React.useEffect(() => {
    return () => {
      pcsRef.current.forEach((pc) => pc.close());
      pcsRef.current.clear();
      seenSignalIdsRef.current.clear();
      pendingIceRef.current.clear();
    };
  }, []);

  return { remoteStreams, peerPings };
}
