import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Eye,
  EyeOff,
  Flag,
  LogOut,
  Mic,
  MicOff,
  Plus,
  ShieldAlert,
  Trash2,
  Trophy,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import {
  SnakesMoveEvent,
  SnakesPlayer,
  SnakesPlayMode,
  SnakesRoomState,
} from '../types';
import { SNAKES_PLAYER_COLORS } from '../data/snakesConfig';
import { Dice3D, SnakesBoard } from '../components/SnakesBoard';
import { PlayerAvatar, ReputationCoinBadge } from '../components/SharedUI';
import { getInitial, playSfx } from '../utils/feedback';
import { useWebRTCPeers } from '../hooks/useWebRTC';
import { moderateVideoFrame } from '../services/cardGenerator';
import { GameRulesModal } from '../components/GameRulesModal';
import { PingBadge } from '../components/PingBadge';

export function SnakesHeader({
  title,
  onBack,
  rightSlot,
}: {
  title: string;
  onBack: () => void;
  rightSlot?: React.ReactNode;
}) {
  return (
    <header className="flex items-center justify-between gap-2 px-4 pt-4 pb-2 shrink-0">
      <button
        type="button"
        onClick={onBack}
        aria-label="رجوع"
        className="w-10 h-10 rounded-full bg-white/[0.06] border border-amber-300/20 flex items-center justify-center text-amber-100/90 hover:bg-white/12 transition active:scale-95 shrink-0"
      >
        <ArrowRight className="w-5 h-5" />
      </button>

      <h1 className="text-lg font-black text-amber-50 truncate text-center flex-1">{title}</h1>

      <div className="min-w-[40px] flex justify-end shrink-0">{rightSlot}</div>
    </header>
  );
}

// =============================================================================
// 1. SNAKES MENU SCREEN
// =============================================================================
export function SnakesMenuScreen({
  onSelectMode,
  onBack,
}: {
  onSelectMode: (mode: SnakesPlayMode) => void;
  onBack: () => void;
}) {
  const [rulesOpen, setRulesOpen] = React.useState(false);

  return (
    <div className="snakes-bg flex flex-col min-h-full px-5 pb-7 text-white">
      <SnakesHeader
        title="السلم والتعبان"
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            aria-label="قواعد اللعبة"
            className="w-10 h-10 rounded-full bg-amber-400/15 border border-amber-300/30 flex items-center justify-center text-amber-200 hover:bg-amber-400/25 transition active:scale-95"
          >
            <BookOpen className="w-4 h-4" />
          </button>
        }
      />

      <div className="flex flex-col items-center mt-5 mb-7">
        <div className="p-3 rounded-3xl bg-amber-400/10 border border-amber-300/25 shadow-[0_20px_50px_-12px_rgba(245,158,11,0.35)]">
          <Dice3D value={6} rolling={false} size="lg" />
        </div>
        <p className="text-xs text-amber-100/65 font-semibold mt-4">
          العب واقعي — لوحة خشب، تعابين حقيقية، ونرد ثلاثي الأبعاد
        </p>
      </div>

      <div className="flex flex-col gap-3.5 max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={() => onSelectMode('ai')}
          className="w-full rounded-2xl p-5 text-right border border-amber-300/35 transition active:scale-[0.98] shadow-[0_14px_30px_-12px_rgba(0,0,0,0.7)]"
          style={{
            background: 'linear-gradient(135deg, #4A311D 0%, #2B1C10 100%)',
          }}
        >
          <h2 className="text-xl font-black text-amber-50 mb-1">ضد الذكاء الاصطناعي</h2>
          <p className="text-xs text-amber-100/75 font-semibold">العب لوحدك ضد الكمبيوتر (بدون كاميرا)</p>
        </button>

        <button
          type="button"
          onClick={() => onSelectMode('online')}
          className="w-full rounded-2xl p-5 text-right border border-emerald-300/35 transition active:scale-[0.98] shadow-[0_14px_30px_-12px_rgba(0,0,0,0.7)]"
          style={{
            background: 'linear-gradient(135deg, #1E5647 0%, #102F27 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <h2 className="text-xl font-black text-emerald-50">أونلاين</h2>
            <span className="text-[10px] font-black bg-black/30 text-amber-200 px-2.5 py-0.5 rounded-full border border-amber-300/25">
              18+
            </span>
          </div>
          <p className="text-xs text-emerald-100/80 font-semibold">من 2 لحد 4 لاعبين بالكاميرا والصوت المباشر</p>
        </button>

        <button
          type="button"
          onClick={() => onSelectMode('local')}
          className="w-full rounded-2xl p-5 text-right border border-rose-300/30 transition active:scale-[0.98] shadow-[0_14px_30px_-12px_rgba(0,0,0,0.7)]"
          style={{
            background: 'linear-gradient(135deg, #4B2027 0%, #2A1115 100%)',
          }}
        >
          <h2 className="text-xl font-black text-rose-50 mb-1">على نفس الموبايل</h2>
          <p className="text-xs text-rose-100/75 font-semibold">1 ضد 1 أو لحد 4 وإنتو قاعدين مع بعض (بدون كاميرا)</p>
        </button>
        <button
          type="button"
          onClick={() => setRulesOpen(true)}
          className="w-full h-12 rounded-2xl bg-white/[0.06] border border-amber-300/25 text-amber-100 font-extrabold text-sm flex items-center justify-center gap-2 hover:bg-white/10 transition active:scale-[0.98]"
        >
          <BookOpen className="w-4 h-4 text-amber-300" />
          <span>قواعد اللعبة</span>
        </button>
      </div>

      <GameRulesModal open={rulesOpen} game="snakes" onClose={() => setRulesOpen(false)} />
    </div>
  );
}

// =============================================================================
// 2. LOCAL PASS-AND-PLAY SETUP SCREEN
// =============================================================================
export function SnakesLocalSetupScreen({
  players,
  onChangePlayers,
  onStart,
  onBack,
}: {
  players: Array<{ name: string; color: string }>;
  onChangePlayers: (next: Array<{ name: string; color: string }>) => void;
  onStart: () => void;
  onBack: () => void;
}) {
  const handleAdd = () => {
    if (players.length >= 4) return;
    const defaultNames = ['أحمد', 'محمود', 'سارة', 'كريم'];
    const usedNames = new Set(players.map((p) => p.name));
    const pickName = defaultNames.find((n) => !usedNames.has(n)) || `لاعب ${players.length + 1}`;
    onChangePlayers([
      ...players,
      {
        name: pickName,
        color: SNAKES_PLAYER_COLORS[players.length % SNAKES_PLAYER_COLORS.length],
      },
    ]);
  };

  const handleRemove = (idx: number) => {
    if (players.length <= 2) return;
    onChangePlayers(players.filter((_, i) => i !== idx));
  };

  const handleRename = (idx: number, val: string) => {
    onChangePlayers(players.map((p, i) => (i === idx ? { ...p, name: val.slice(0, 20) } : p)));
  };

  const canStart = players.length >= 2 && players.every((p) => p.name.trim().length > 0);

  return (
    <div className="snakes-bg flex flex-col min-h-full px-5 pb-7 text-white">
      <SnakesHeader title="على نفس الموبايل" onBack={onBack} />
      <p className="text-center text-xs text-amber-100/65 font-semibold mb-5">من 2 لحد 4 لاعبين</p>

      <div className="flex-1 space-y-3 max-w-md w-full mx-auto">
        {players.map((p, idx) => (
          <div
            key={idx}
            className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-white/[0.06] border border-amber-200/18"
          >
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center font-black text-white text-base shrink-0 border-2 border-white/60 shadow-md"
              style={{ backgroundColor: p.color }}
            >
              {getInitial(p.name || 'ل')}
            </div>
            <input
              type="text"
              value={p.name}
              onChange={(e) => handleRename(idx, e.target.value)}
              placeholder={`اسم اللاعب ${idx + 1}`}
              maxLength={20}
              className="flex-1 bg-transparent text-amber-50 font-extrabold text-sm focus:outline-none placeholder:text-white/35"
            />
            {players.length > 2 && (
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                aria-label="حذف اللاعب"
                className="p-2 rounded-xl bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}

        {players.length < 4 && (
          <button
            type="button"
            onClick={handleAdd}
            className="w-full h-12 rounded-2xl border border-dashed border-amber-300/35 bg-white/[0.03] hover:bg-white/[0.07] text-amber-100/85 font-extrabold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>ضيف لاعب</span>
          </button>
        )}
      </div>

      <div className="max-w-md w-full mx-auto pt-5">
        <button
          type="button"
          disabled={!canStart}
          onClick={onStart}
          className="w-full h-14 rounded-2xl snakes-gold-btn text-base font-black transition active:scale-[0.98] disabled:opacity-45"
        >
          ابدأ اللعب
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// 3. ONLINE PLAYER COUNT SCREEN ("كام لاعب هيلعب؟")
// =============================================================================
export function SnakesOnlineCountScreen({
  selectedCount,
  onSelectCount,
  onCreateLobby,
  onJoinByCode,
  creating,
  onBack,
}: {
  selectedCount: 2 | 3 | 4;
  onSelectCount: (c: 2 | 3 | 4) => void;
  onCreateLobby: () => void;
  onJoinByCode: (code: string) => Promise<void>;
  creating: boolean;
  onBack: () => void;
}) {
  const [joinCode, setJoinCode] = React.useState('');
  const [joining, setJoining] = React.useState(false);

  const options: Array<{ count: 2 | 3 | 4; title: string; badges: Array<{ ch: string; color: string }> }> = [
    {
      count: 2,
      title: 'لاعبين (1 ضد 1)',
      badges: [
        { ch: 'أ', color: SNAKES_PLAYER_COLORS[0] },
        { ch: 'م', color: SNAKES_PLAYER_COLORS[1] },
      ],
    },
    {
      count: 3,
      title: 'لاعبين',
      badges: [
        { ch: 'أ', color: SNAKES_PLAYER_COLORS[0] },
        { ch: 'م', color: SNAKES_PLAYER_COLORS[1] },
        { ch: 'س', color: SNAKES_PLAYER_COLORS[2] },
      ],
    },
    {
      count: 4,
      title: 'لاعبين',
      badges: [
        { ch: 'أ', color: SNAKES_PLAYER_COLORS[0] },
        { ch: 'م', color: SNAKES_PLAYER_COLORS[1] },
        { ch: 'س', color: SNAKES_PLAYER_COLORS[2] },
        { ch: 'ك', color: SNAKES_PLAYER_COLORS[3] },
      ],
    },
  ];

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = joinCode.replace(/\D/g, '').slice(0, 6);
    if (digits.length < 6) return;
    setJoining(true);
    try {
      await onJoinByCode(digits);
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="snakes-bg flex flex-col min-h-full px-5 pb-7 text-white">
      <SnakesHeader title="كام لاعب هيلعب؟" onBack={onBack} />
      <p className="text-center text-xs text-amber-100/65 font-semibold mb-5">
        اختار العدد وبعدين ادع صحابك
      </p>

      <div className="flex-1 flex flex-col gap-3 max-w-md w-full mx-auto">
        {options.map((opt) => {
          const active = selectedCount === opt.count;
          return (
            <button
              key={opt.count}
              type="button"
              onClick={() => onSelectCount(opt.count)}
              className={`w-full rounded-2xl p-4 flex items-center justify-between transition active:scale-[0.99] border ${
                active
                  ? 'bg-emerald-950/60 border-amber-400 shadow-[0_0_24px_-6px_rgba(245,158,11,0.55)]'
                  : 'bg-white/[0.05] border-white/12 hover:bg-white/[0.08]'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="text-3xl font-black text-amber-300 tabular-nums w-8 text-center">
                  {opt.count}
                </span>
                <span className="text-base font-extrabold text-amber-50">{opt.title}</span>
              </div>
              <div className="flex items-center -space-x-2 space-x-reverse">
                {opt.badges.map((b, i) => (
                  <span
                    key={i}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-black text-white border-2 border-[#0b1614]"
                    style={{ backgroundColor: b.color }}
                  >
                    {b.ch}
                  </span>
                ))}
              </div>
            </button>
          );
        })}

        {/* Join existing Snakes room by 6-digit code */}
        <form onSubmit={handleJoin} className="mt-4 p-3.5 rounded-2xl bg-white/[0.045] border border-amber-200/18">
          <p className="text-[11px] font-bold text-amber-100/75 mb-2">معاك كود غرفة سلم وتعبان؟</p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="ادخل الكود (6 أرقام)"
              dir="ltr"
              className="flex-1 h-11 px-3 rounded-xl bg-black/35 border border-white/12 text-center text-sm font-black text-amber-100 tracking-widest placeholder:text-white/35 placeholder:tracking-normal focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={joining || joinCode.length < 6}
              className="h-11 px-4 rounded-xl bg-emerald-600/80 hover:bg-emerald-600 text-white text-xs font-black disabled:opacity-40 shrink-0"
            >
              {joining ? '...' : 'دخول'}
            </button>
          </div>
        </form>
      </div>

      <div className="max-w-md w-full mx-auto pt-5">
        <button
          type="button"
          disabled={creating}
          onClick={onCreateLobby}
          className="w-full h-14 rounded-2xl snakes-gold-btn text-base font-black transition active:scale-[0.98] disabled:opacity-50"
        >
          {creating ? 'جاري إنشاء الغرفة...' : 'ابدأ اللعب'}
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// 4. ONLINE LOBBY SCREEN
// =============================================================================
export function SnakesOnlineLobbyScreen({
  room,
  myUid,
  onInviteByCode,
  onOpenFriends,
  onKickPlayer,
  onStartGame,
  onLeave,
}: {
  room: SnakesRoomState;
  myUid: string;
  onInviteByCode: (code: string) => Promise<void>;
  onOpenFriends: () => void;
  onKickPlayer?: (targetUid: string, targetName: string) => Promise<void>;
  onStartGame: () => void;
  onLeave: () => void;
}) {
  const [inviteCode, setInviteCode] = React.useState('');
  const [copied, setCopied] = React.useState(false);
  const [selectedUid, setSelectedUid] = React.useState<string | null>(null);
  const [kickingUid, setKickingUid] = React.useState<string | null>(null);
  const activePlayers = room.players.filter((p) => !p.left);
  const emptySlots = Math.max(0, room.targetCount - activePlayers.length);
  const isHost = room.hostUid === myUid;

  const handleCopy = () => {
    navigator.clipboard?.writeText(room.roomCode).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    await onInviteByCode(inviteCode);
    setInviteCode('');
  };

  return (
    <div className="snakes-bg flex flex-col min-h-full px-5 pb-7 text-white">
      <SnakesHeader title="غرفة السلم والتعبان" onBack={onLeave} />

      <div className="flex-1 flex flex-col max-w-md w-full mx-auto pt-2">
        {/* Shareable Room Code */}
        <div className="rounded-2xl bg-emerald-950/60 border border-amber-300/35 px-4 py-3 mb-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold text-amber-100/70">كود الغرفة ({activePlayers.length}/{room.targetCount})</p>
            <p className="text-2xl font-black text-amber-300 tracking-widest tabular-nums" dir="ltr">
              {room.roomCode}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="h-9 px-3.5 rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-100 text-xs font-extrabold flex items-center gap-1.5 active:scale-95"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'اتنسخ' : 'نسخ'}</span>
          </button>
        </div>

        {/* 2x2 Slot Grid */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          {activePlayers.map((p) => {
            const isRoomHost = p.uid === room.hostUid;
            const canKick = isHost && p.uid !== myUid && Boolean(onKickPlayer);
            const isSelected = selectedUid === p.uid;
            return (
              <div
                key={p.uid}
                onClick={() => {
                  if (canKick) setSelectedUid((cur) => (cur === p.uid ? null : p.uid));
                }}
                className={`rounded-2xl bg-white/[0.06] border p-4 flex flex-col items-center justify-center text-center aspect-[1.08/1] relative transition ${
                  canKick ? 'cursor-pointer active:scale-[0.98]' : ''
                } ${isSelected ? 'border-rose-400/70' : 'border-amber-200/20'}`}
              >
                <div
                  className="p-0.5 rounded-full mb-2 shadow-lg"
                  style={{ backgroundColor: p.color }}
                >
                  <PlayerAvatar
                    name={p.name}
                    color={p.color}
                    photoUrl={p.photoUrl}
                    size="md"
                    coin={p.reputationCoin}
                    isOnline={p.connected}
                  />
                </div>
                <p className="text-sm font-black text-amber-50 truncate max-w-full">
                  {p.uid === myUid ? `${p.name} (أنت)` : p.name}
                </p>
                {isRoomHost ? (
                  <span className="mt-1 text-[10px] font-black text-amber-200 bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 rounded-full">
                    المضيف
                  </span>
                ) : (
                  <span className="mt-1 text-[10px] font-extrabold text-emerald-300 bg-emerald-500/15 px-2.5 py-0.5 rounded-full">
                    جاهز
                  </span>
                )}

                {isSelected && canKick && (
                  <div
                    className="absolute inset-0 rounded-2xl bg-[#0d1f1b]/95 backdrop-blur-sm flex flex-col items-center justify-center gap-2 p-3 z-10 border border-rose-400/60"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <p className="text-xs font-black text-amber-50 truncate max-w-full">{p.name}</p>
                    <button
                      type="button"
                      disabled={kickingUid === p.uid}
                      onClick={async () => {
                        if (!onKickPlayer) return;
                        setKickingUid(p.uid);
                        try {
                          await onKickPlayer(p.uid, p.name);
                          setSelectedUid(null);
                        } finally {
                          setKickingUid(null);
                        }
                      }}
                      className="w-full h-9 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-black active:scale-95 disabled:opacity-50"
                    >
                      {kickingUid === p.uid ? 'جاري الإزالة...' : 'ازاله'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedUid(null)}
                      className="text-[11px] font-bold text-white/60 hover:text-white"
                    >
                      إلغاء
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {Array.from({ length: emptySlots }).map((_, idx) => (
            <button
              key={`slot-${idx}`}
              type="button"
              onClick={onOpenFriends}
              className="rounded-2xl border border-dashed border-amber-300/30 bg-white/[0.03] hover:bg-white/[0.06] flex flex-col items-center justify-center gap-2 aspect-[1.08/1] transition active:scale-[0.98]"
            >
              <Users className="w-6 h-6 text-amber-200/55" />
              <span className="text-xs font-bold text-amber-100/70">ادع صاحبك</span>
            </button>
          ))}
        </div>

        {/* Invite Friend by Player ID */}
        <form onSubmit={handleInvite} className="flex items-center gap-2 mb-4">
          <input
            type="text"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            placeholder="دعوة بالـ ID (#MO-12345)"
            dir="ltr"
            className="flex-1 h-11 px-3.5 rounded-xl bg-black/35 border border-white/15 text-amber-100 text-center text-xs font-bold placeholder:text-white/35 focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shrink-0"
          >
            دعوة
          </button>
        </form>

        <div className="mt-auto space-y-2">
          {activePlayers.length < 2 && (
            <p className="text-center text-xs font-bold text-amber-300">
              في انتظار لاعب تاني على الأقل عشان تبدأ اللعبة
            </p>
          )}
          <button
            type="button"
            disabled={!isHost || activePlayers.length < 2}
            onClick={onStartGame}
            className="w-full h-14 rounded-2xl snakes-gold-btn text-base font-black transition active:scale-[0.98] disabled:opacity-45"
          >
            {!isHost
              ? 'في انتظار المضيف يبدأ اللعبة...'
              : activePlayers.length < 2
                ? `في انتظار اللاعبين (${activePlayers.length}/${room.targetCount})`
                : 'ابدأ اللعب'}
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// VIDEO TILE HELPER FOR ONLINE SNAKES (LOW-LATENCY WEBRTC + LOCAL MUTE)
// =============================================================================
export function SnakesVideoTile({
  player,
  isMe,
  isTurn,
  localVideoRef,
  remoteStream,
  camOn,
  micOn,
  isMutedLocally,
  isRevealed,
  pingMs,
  onToggleCam,
  onToggleMic,
  onToggleMutePeer,
  onToggleReveal,
}: {
  player: SnakesPlayer | null;
  isMe: boolean;
  isTurn: boolean;
  localVideoRef?: React.RefObject<HTMLVideoElement | null>;
  remoteStream?: MediaStream;
  camOn?: boolean;
  micOn?: boolean;
  isMutedLocally?: boolean;
  isRevealed?: boolean;
  pingMs?: number | null;
  onToggleCam?: () => void;
  onToggleMic?: () => void;
  onToggleMutePeer?: () => void;
  onToggleReveal?: () => void;
}) {
  const remoteVideoRef = React.useRef<HTMLVideoElement>(null);

  React.useEffect(() => {
    if (isMe) return;
    const el = remoteVideoRef.current;
    if (!el || !remoteStream) return;
    if (el.srcObject !== remoteStream) {
      el.srcObject = remoteStream;
    }
    el.play().catch(() => {});
  }, [isMe, remoteStream]);

  if (!player) {
    return (
      <div className="rounded-xl bg-white/[0.04] border border-white/10 h-[92px] flex items-center justify-center text-[11px] font-bold text-white/30">
        مكان فاضي
      </div>
    );
  }

  const effectiveCamOn = isMe ? Boolean(camOn) : player.cameraEnabled !== false;
  const effectiveMicOn = isMe ? Boolean(micOn) : player.micEnabled !== false;
  const hasRemoteVideo = Boolean(
    remoteStream && remoteStream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled),
  );
  const disconnectedSeconds =
    !player.connected && player.disconnectedAt
      ? Math.max(0, 60 - Math.floor((Date.now() - player.disconnectedAt) / 1000))
      : null;

  return (
    <div
      className={`relative rounded-xl overflow-hidden h-[92px] flex items-center justify-center border transition ${
        isTurn
          ? 'border-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.55)]'
          : 'border-white/15'
      } ${player.left ? 'opacity-40 grayscale' : ''}`}
      style={{
        background: 'linear-gradient(135deg, #1b2824 0%, #0f1614 100%)',
      }}
    >
      {/* Video stream or photo/initial fallback */}
      {isMe && effectiveCamOn ? (
        <video
          ref={localVideoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
        />
      ) : !isMe && effectiveCamOn && hasRemoteVideo ? (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          muted={Boolean(isMutedLocally)}
          className={`absolute inset-0 w-full h-full object-cover transition ${
            !isRevealed ? 'blur-lg opacity-65' : ''
          }`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center">
          <div className="p-0.5 rounded-full" style={{ backgroundColor: player.color }}>
            <PlayerAvatar
              name={player.name}
              color={player.color}
              photoUrl={player.photoUrl}
              size="sm"
              coin={player.reputationCoin}
            />
          </div>
        </div>
      )}

      {/* Keep remote audio active even if remote camera is turned off */}
      {!isMe && remoteStream && !hasRemoteVideo && (
        <audio
          autoPlay
          playsInline
          muted={Boolean(isMutedLocally)}
          ref={(el) => {
            if (el && el.srcObject !== remoteStream) {
              el.srcObject = remoteStream;
              el.play().catch(() => {});
            }
          }}
        />
      )}

      {/* Safety Blur Overlay for Remote Video */}
      {!isMe && !player.left && hasRemoteVideo && effectiveCamOn && !isRevealed && (
        <button
          type="button"
          onClick={onToggleReveal}
          className="absolute inset-0 bg-black/45 backdrop-blur-md flex flex-col items-center justify-center text-white text-[10px] font-extrabold gap-1 z-10"
        >
          <Eye className="w-4 h-4 text-amber-300" />
          <span>إظهار</span>
        </button>
      )}

      {/* Compact Live Ping Indicator Badge next to every camera */}
      {!player.left && (
        <div className="absolute top-1.5 right-1.5 z-20">
          <PingBadge pingMs={pingMs ?? player.pingMs} />
        </div>
      )}

      {/* Disconnect Grace Badge */}
      {!player.left && disconnectedSeconds !== null && (
        <div className="absolute inset-x-1 top-1 z-20 flex items-center justify-center gap-1 rounded-md bg-rose-900/90 px-1.5 py-0.5 text-[9px] font-black text-rose-100">
          <WifiOff className="w-3 h-3" />
          <span className="tabular-nums">انقطع • {disconnectedSeconds}ث</span>
        </div>
      )}

      {/* Bottom Scrim: Name + Color Dot + Controls */}
      <div className="absolute inset-x-0 bottom-0 z-20 px-1.5 py-1 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/70"
            style={{ backgroundColor: player.color }}
          />
          <span className="text-[10px] font-black text-white truncate">
            {isMe ? 'أنت' : player.name}
          </span>
          <ReputationCoinBadge coin={player.reputationCoin} size="xs" />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isMe ? (
            <>
              <button
                type="button"
                onClick={onToggleCam}
                aria-label={effectiveCamOn ? 'قفل الكاميرا' : 'فتح الكاميرا'}
                className={`w-6 h-6 rounded-full flex items-center justify-center text-white ${
                  effectiveCamOn ? 'bg-black/60' : 'bg-rose-600/90'
                }`}
              >
                {effectiveCamOn ? <Video className="w-3 h-3" /> : <VideoOff className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={onToggleMic}
                aria-label={effectiveMicOn ? 'كتم المايك' : 'فتح المايك'}
                className={`w-6 h-6 rounded-full flex items-center justify-center text-white ${
                  effectiveMicOn ? 'bg-black/60' : 'bg-rose-600/90'
                }`}
              >
                {effectiveMicOn ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
              </button>
            </>
          ) : (
            <>
              {hasRemoteVideo && effectiveCamOn && (
                <button
                  type="button"
                  onClick={onToggleReveal}
                  aria-label={isRevealed ? 'تغبيش' : 'إظهار'}
                  className="w-6 h-6 rounded-full bg-black/60 flex items-center justify-center text-white"
                >
                  {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </button>
              )}
              <button
                type="button"
                onClick={onToggleMutePeer}
                aria-label={isMutedLocally ? 'إلغاء كتم اللاعب' : 'كتم اللاعب عندك'}
                className={`w-6 h-6 rounded-full flex items-center justify-center text-white ${
                  isMutedLocally || !effectiveMicOn ? 'bg-rose-600/90' : 'bg-black/60'
                }`}
              >
                {isMutedLocally || !effectiveMicOn ? (
                  <VolumeX className="w-3 h-3" />
                ) : (
                  <Volume2 className="w-3 h-3" />
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// 5. MAIN SNAKES GAME SCREEN (AI / LOCAL / ONLINE)
// =============================================================================
export function SnakesGameScreen({
  mode,
  players,
  currentTurnIdx,
  lastDice,
  lastEvent,
  turnDeadline,
  myUid,
  signalRoomId,
  muted,
  vibrationEnabled,
  onRoll,
  onToggleMedia,
  onOpenReport,
  onLeave,
  onSafetyIncident,
}: {
  mode: SnakesPlayMode;
  players: SnakesPlayer[];
  currentTurnIdx: number;
  lastDice: number | null;
  lastEvent: SnakesMoveEvent | null;
  turnDeadline?: number;
  myUid: string;
  signalRoomId?: string;
  muted: boolean;
  vibrationEnabled: boolean;
  onRoll: () => Promise<void> | void;
  onToggleMedia?: (cameraEnabled: boolean, micEnabled: boolean) => void;
  onOpenReport?: () => void;
  onLeave: () => void;
  onSafetyIncident?: (verdict: string, reasonAr: string) => void;
}) {
  const isOnline = mode === 'online';
  const currentPlayer = players[currentTurnIdx] || players[0];
  const isMyTurn =
    mode === 'local'
      ? true
      : mode === 'ai'
        ? currentPlayer?.uid === myUid
        : currentPlayer?.uid === myUid;

  // Step-by-step pawn animation state
  const [displayedPositions, setDisplayedPositions] = React.useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    players.forEach((p) => {
      map[p.uid] = p.position;
    });
    return map;
  });
  const [hoppingUid, setHoppingUid] = React.useState<string | null>(null);
  const [hopTick, setHopTick] = React.useState(0);
  const [glidingUid, setGlidingUid] = React.useState<string | null>(null);
  const [diceRolling, setDiceRolling] = React.useState(false);
  const [rulesOpen, setRulesOpen] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState('ارمي النرد عشان تبدأ!');
  const [secondsLeft, setSecondsLeft] = React.useState(20);
  const lastProcessedSeqRef = React.useRef<number>(0);

  // Online media & WebRTC state (strictly disabled for AI & Local modes!)
  const [camOn, setCamOn] = React.useState(isOnline);
  const [micOn, setMicOn] = React.useState(isOnline);
  const [streamVersion, setStreamVersion] = React.useState(0);
  const [mutedPeerUids, setMutedPeerUids] = React.useState<Set<string>>(() => new Set());
  const [revealedUids, setRevealedUids] = React.useState<Set<string>>(() => new Set([myUid]));
  const [mediaHint, setMediaHint] = React.useState<string | null>(null);
  const [safetyAlert, setSafetyAlert] = React.useState<string | null>(null);
  const localVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const localStreamRef = React.useRef<MediaStream | null>(null);
  const scanCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const lastIncidentAtRef = React.useRef(0);
  const mountedRef = React.useRef(true);
  const onToggleMediaRef = React.useRef(onToggleMedia);
  onToggleMediaRef.current = onToggleMedia;

  const peerUids = React.useMemo(
    () => (isOnline ? players.filter((p) => !p.left && p.uid !== myUid).map((p) => p.uid) : []),
    [isOnline, players, myUid],
  );

  const { remoteStreams, peerPings } = useWebRTCPeers({
    roomId: signalRoomId,
    myUid,
    peerUids,
    localStreamRef,
    streamVersion,
    enabled: isOnline && Boolean(signalRoomId),
  });

  // Sync displayedPositions for brand-new players or resets
  React.useEffect(() => {
    setDisplayedPositions((prev) => {
      let changed = false;
      const next = { ...prev };
      players.forEach((p) => {
        if (next[p.uid] === undefined || (!lastEvent && next[p.uid] !== p.position)) {
          next[p.uid] = p.position;
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [players, lastEvent]);

  // Animate each move event calmly square-by-square + smooth ladder climb / snake slide!
  React.useEffect(() => {
    if (!lastEvent || lastEvent.seq === lastProcessedSeqRef.current) return;
    lastProcessedSeqRef.current = lastEvent.seq;

    let cancelled = false;
    const timers: number[] = [];

    setDiceRolling(true);
    setStatusMessage(lastEvent.messageAr);
    playSfx('dice_roll', muted, vibrationEnabled);

    const STEP_MS = 430;
    const DICE_SETTLE_MS = 580;

    const startAnim = window.setTimeout(() => {
      if (cancelled) return;
      setDiceRolling(false);
      setGlidingUid(null);

      const path = lastEvent.path || [];
      if (path.length === 0) {
        if (lastEvent.outcome === 'triple_six' || lastEvent.outcome === 'overshoot') {
          playSfx('warning', muted, vibrationEnabled);
        }
        setDisplayedPositions((prev) => ({ ...prev, [lastEvent.uid]: lastEvent.finalPos }));
        setHoppingUid(null);
        return;
      }

      setHoppingUid(lastEvent.uid);
      path.forEach((sq, i) => {
        const t = window.setTimeout(() => {
          if (cancelled) return;
          setDisplayedPositions((prev) => ({ ...prev, [lastEvent.uid]: sq }));
          setHopTick((v) => v + 1);
          playSfx('piece_step', muted, vibrationEnabled);
        }, i * STEP_MS);
        timers.push(t);
      });

      const afterPathMs = path.length * STEP_MS + 320;
      const jumpT = window.setTimeout(() => {
        if (cancelled) return;
        const isJump =
          (lastEvent.outcome === 'ladder' || lastEvent.outcome === 'snake') &&
          Boolean(lastEvent.jumpTo);

        if (isJump) {
          setHoppingUid(null);
          setGlidingUid(lastEvent.uid);
          setHopTick((v) => v + 1);
          if (lastEvent.outcome === 'ladder') {
            playSfx('ladder_up', muted, vibrationEnabled);
          } else {
            playSfx('snake_down', muted, vibrationEnabled);
          }
          setDisplayedPositions((prev) => ({ ...prev, [lastEvent.uid]: lastEvent.jumpTo! }));

          const finishGlide = window.setTimeout(() => {
            if (cancelled) return;
            setGlidingUid(null);
          }, 1020);
          timers.push(finishGlide);
          return;
        }

        if (lastEvent.outcome === 'bonus_six') {
          playSfx('bonus_six', muted, vibrationEnabled);
        } else if (lastEvent.outcome === 'win') {
          playSfx('win_fanfare', muted, vibrationEnabled);
        }
        setHoppingUid(null);
      }, afterPathMs);
      timers.push(jumpT);
    }, DICE_SETTLE_MS);
    timers.push(startAnim);

    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [lastEvent, muted, vibrationEnabled]);

  // Turn countdown timer for Online (20s server deadline)
  React.useEffect(() => {
    if (!isOnline || !turnDeadline) return;
    const tick = () => {
      setSecondsLeft(Math.max(0, Math.ceil((turnDeadline - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [isOnline, turnDeadline]);

  // Online Camera/Mic capture with low-latency constraints
  const attachLocalStream = React.useCallback(() => {
    const el = localVideoRef.current;
    const stream = localStreamRef.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.play().catch(() => {});
  }, []);

  React.useEffect(() => {
    if (!isOnline) return;
    mountedRef.current = true;
    async function initMedia() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamOn(false);
        setMicOn(false);
        setMediaHint('المتصفح مش بيدعم الكاميرا والمايك هنا.');
        onToggleMediaRef.current?.(false, false);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 360, max: 480 },
            height: { ideal: 480, max: 640 },
            frameRate: { ideal: 24, max: 30 },
            facingMode: 'user',
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (!mountedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        const gotV = stream.getVideoTracks().length > 0;
        const gotA = stream.getAudioTracks().length > 0;
        setCamOn(gotV);
        setMicOn(gotA);
        setStreamVersion((v) => v + 1);
        onToggleMediaRef.current?.(gotV, gotA);
        attachLocalStream();
      } catch {
        setCamOn(false);
        setMicOn(false);
        setMediaHint('اسمح بالكاميرا والمايك عشان تظهر لصحابك.');
        onToggleMediaRef.current?.(false, false);
      }
    }
    initMedia();
    return () => {
      mountedRef.current = false;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    };
  }, [isOnline, attachLocalStream]);

  React.useEffect(() => {
    if (isOnline && camOn) attachLocalStream();
  }, [isOnline, camOn, attachLocalStream]);

  // On-device nudity sampling monitor for online Snakes cameras
  React.useEffect(() => {
    if (!isOnline || !camOn || !onSafetyIncident) return;
    let consecutiveHigh = 0;
    const id = window.setInterval(async () => {
      const video = localVideoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;
      if (!scanCanvasRef.current) scanCanvasRef.current = document.createElement('canvas');
      const canvas = scanCanvasRef.current;
      canvas.width = 96;
      canvas.height = 96;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, 96, 96);
      const data = ctx.getImageData(0, 0, 96, 96).data;
      let skin = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 18) skin++;
      }
      if (skin / (data.length / 4) > 0.85) consecutiveHigh += 1;
      else consecutiveHigh = 0;
      if (consecutiveHigh >= 2 && Date.now() - lastIncidentAtRef.current > 15_000) {
        consecutiveHigh = 0;
        const result = await moderateVideoFrame(canvas.toDataURL('image/jpeg', 0.5));
        if (result.suspicious) {
          lastIncidentAtRef.current = Date.now();
          setSafetyAlert(result.reasonAr || 'تم تغبيش الفيديو لحماية اللاعبين.');
          setRevealedUids(new Set());
          onSafetyIncident(result.verdict, result.reasonAr);
        }
      }
    }, 2000);
    return () => window.clearInterval(id);
  }, [isOnline, camOn, onSafetyIncident]);

  const handleToggleCam = async () => {
    if (camOn) {
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      if (localVideoRef.current) localVideoRef.current.srcObject = null;
      setCamOn(false);
      setStreamVersion((v) => v + 1);
      onToggleMedia?.(false, micOn);
      return;
    }
    try {
      const vs = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 360, max: 480 },
          height: { ideal: 480, max: 640 },
          frameRate: { ideal: 24, max: 30 },
          facingMode: 'user',
        },
      });
      if (!localStreamRef.current) localStreamRef.current = new MediaStream();
      localStreamRef.current.getVideoTracks().forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      vs.getVideoTracks().forEach((t) => localStreamRef.current?.addTrack(t));
      setCamOn(true);
      setMediaHint(null);
      setStreamVersion((v) => v + 1);
      onToggleMedia?.(true, micOn);
      window.requestAnimationFrame(() => attachLocalStream());
    } catch {
      setMediaHint('تعذر فتح الكاميرا — اتأكد من السماح في المتصفح.');
    }
  };

  const handleToggleMic = async () => {
    if (micOn) {
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
      setMicOn(false);
      onToggleMedia?.(camOn, false);
      return;
    }
    const existing = localStreamRef.current?.getAudioTracks().filter((t) => t.readyState === 'live');
    if (existing && existing.length > 0) {
      existing.forEach((t) => {
        t.enabled = true;
      });
      setMicOn(true);
      onToggleMedia?.(camOn, true);
      return;
    }
    try {
      const as = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (!localStreamRef.current) localStreamRef.current = new MediaStream();
      as.getAudioTracks().forEach((t) => localStreamRef.current?.addTrack(t));
      setMicOn(true);
      setStreamVersion((v) => v + 1);
      onToggleMedia?.(camOn, true);
    } catch {
      setMediaHint('تعذر فتح المايك — اتأكد من السماح في المتصفح.');
    }
  };

  const toggleMutePeer = (peerUid: string) => {
    setMutedPeerUids((prev) => {
      const next = new Set(prev);
      if (next.has(peerUid)) next.delete(peerUid);
      else next.add(peerUid);
      return next;
    });
  };

  const toggleRevealPeer = (peerUid: string) => {
    setRevealedUids((prev) => {
      const next = new Set(prev);
      if (next.has(peerUid)) next.delete(peerUid);
      else next.add(peerUid);
      return next;
    });
  };

  const waitingOffBoard = players.filter((p) => !p.left && (displayedPositions[p.uid] ?? p.position) === 0);

  const onlineSlots: Array<SnakesPlayer | null> = [
    players[0] || null,
    players[1] || null,
    players[2] || null,
    players[3] || null,
  ];

  const handleRollClick = () => {
    if (!isMyTurn || diceRolling || hoppingUid || glidingUid) return;
    onRoll();
  };

  return (
    <div className="snakes-bg flex flex-col min-h-full px-3 pb-4 text-white">
      <SnakesHeader
        title={
          mode === 'ai'
            ? 'ضد الذكاء الاصطناعي'
            : mode === 'local'
              ? 'على نفس الموبايل'
              : 'أونلاين'
        }
        onBack={onLeave}
        rightSlot={
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              aria-label="قواعد اللعبة"
              className="w-9 h-9 rounded-full bg-amber-400/15 border border-amber-300/30 text-amber-200 flex items-center justify-center active:scale-95"
            >
              <BookOpen className="w-4 h-4" />
            </button>
            {isOnline && onOpenReport && (
              <button
                type="button"
                onClick={onOpenReport}
                aria-label="إبلاغ"
                className="w-9 h-9 rounded-full bg-rose-500/20 border border-rose-400/35 text-rose-200 flex items-center justify-center active:scale-95"
              >
                <Flag className="w-4 h-4" />
              </button>
            )}
            {isOnline && (
              <button
                type="button"
                onClick={onLeave}
                aria-label="انسحاب"
                className="w-9 h-9 rounded-full bg-white/8 border border-white/15 text-white/80 flex items-center justify-center active:scale-95"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        }
      />
      <GameRulesModal open={rulesOpen} game="snakes" onClose={() => setRulesOpen(false)} />

      <div className="flex-1 flex flex-col justify-between gap-2 max-w-md w-full mx-auto">
        {/* TOP SECTION: 2 Video Tiles for Online OR Clean Cards for AI / Local */}
        {isOnline ? (
          <div className="grid grid-cols-2 gap-2">
            {[onlineSlots[0], onlineSlots[1]].map((p, idx) => (
              <SnakesVideoTile
                key={p ? p.uid : `top-empty-${idx}`}
                player={p}
                isMe={p?.uid === myUid}
                isTurn={p?.uid === currentPlayer?.uid}
                localVideoRef={p?.uid === myUid ? localVideoRef : undefined}
                remoteStream={p && p.uid !== myUid ? remoteStreams[p.uid] : undefined}
                camOn={camOn}
                micOn={micOn}
                isMutedLocally={p ? mutedPeerUids.has(p.uid) : false}
                isRevealed={p ? revealedUids.has(p.uid) : false}
                pingMs={p ? (p.uid !== myUid ? peerPings[p.uid] ?? p.pingMs : p.pingMs) : undefined}
                onToggleCam={handleToggleCam}
                onToggleMic={handleToggleMic}
                onToggleMutePeer={p ? () => toggleMutePeer(p.uid) : undefined}
                onToggleReveal={p ? () => toggleRevealPeer(p.uid) : undefined}
              />
            ))}
          </div>
        ) : mode === 'ai' ? (
          <div className="grid grid-cols-2 gap-2 px-0.5">
            {players.map((p) => {
              const active = p.uid === currentPlayer?.uid;
              return (
                <div
                  key={p.uid}
                  className={`rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 border transition ${
                    active
                      ? 'bg-emerald-950/60 border-amber-300/80 shadow-[0_0_20px_-6px_rgba(251,191,36,0.5)]'
                      : 'bg-white/[0.05] border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-8 h-8 rounded-full flex items-center justify-center font-black text-white text-xs shrink-0 border-2 border-white/60"
                      style={{ backgroundColor: p.color }}
                    >
                      {getInitial(p.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-amber-50 truncate">{p.name}</p>
                      <p className="text-[10px] font-bold text-amber-200/70 tabular-nums">
                        {(displayedPositions[p.uid] ?? p.position) === 0
                          ? 'برة اللوحة'
                          : `مربع ${displayedPositions[p.uid] ?? p.position}`}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {players.map((p) => {
              const active = p.uid === currentPlayer?.uid;
              return (
                <div
                  key={p.uid}
                  className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border transition ${
                    active
                      ? 'bg-emerald-950/70 border-amber-300 text-amber-50'
                      : 'bg-white/[0.05] border-white/10 text-white/65'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border border-white/70 shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-[11px] font-black">{p.name}</span>
                  <span className="text-[10px] font-bold tabular-nums opacity-75">
                    {displayedPositions[p.uid] ?? p.position}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Media / Safety Alerts */}
        {mediaHint && (
          <div className="px-3 py-1.5 rounded-xl bg-amber-950/90 border border-amber-400/45 text-amber-100 text-[11px] font-bold text-center">
            {mediaHint}
          </div>
        )}
        {safetyAlert && (
          <div className="px-3 py-1.5 rounded-xl bg-rose-950/90 border border-rose-500/50 text-rose-100 text-[11px] font-bold flex items-center justify-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{safetyAlert}</span>
          </div>
        )}

        {/* THE REALISTIC 10x10 WOOD & GOLD BOARD */}
        <div className="relative w-full">
          <SnakesBoard
            players={players}
            displayedPositions={displayedPositions}
            hoppingUid={hoppingUid}
            hopTick={hopTick}
            glidingUid={glidingUid}
            activeTurnUid={currentPlayer?.uid}
          />
          {isOnline && (
            <div
              className={`absolute top-3 left-3 z-30 px-2.5 py-1 rounded-full text-[11px] font-black tabular-nums border backdrop-blur-md ${
                secondsLeft <= 5
                  ? 'bg-rose-950/90 border-rose-400 text-rose-200 animate-pulse'
                  : 'bg-black/70 border-amber-300/45 text-amber-200'
              }`}
            >
              {secondsLeft}ث
            </div>
          )}
        </div>

        {/* Off-board Starting Pawns Tray */}
        {waitingOffBoard.length > 0 && (
          <div className="flex items-center justify-center gap-2 py-1 px-3 rounded-xl bg-black/30 border border-amber-200/12">
            <span className="text-[10px] font-bold text-amber-100/55">في انتظار أول رمية:</span>
            <div className="flex items-center gap-1.5">
              {waitingOffBoard.map((p) => (
                <span
                  key={p.uid}
                  className="inline-flex items-center gap-1 text-[10px] font-black text-white/90"
                >
                  <span
                    className="w-3 h-3 rounded-full border border-white/80"
                    style={{ backgroundColor: p.color }}
                  />
                  {p.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* BOTTOM VIDEO TILES FOR ONLINE (2 below board!) */}
        {isOnline && (
          <div className="grid grid-cols-2 gap-2">
            {[onlineSlots[2], onlineSlots[3]].map((p, idx) => (
              <SnakesVideoTile
                key={p ? p.uid : `bot-empty-${idx}`}
                player={p}
                isMe={p?.uid === myUid}
                isTurn={p?.uid === currentPlayer?.uid}
                localVideoRef={p?.uid === myUid ? localVideoRef : undefined}
                remoteStream={p && p.uid !== myUid ? remoteStreams[p.uid] : undefined}
                camOn={camOn}
                micOn={micOn}
                isMutedLocally={p ? mutedPeerUids.has(p.uid) : false}
                isRevealed={p ? revealedUids.has(p.uid) : false}
                pingMs={p ? (p.uid !== myUid ? peerPings[p.uid] ?? p.pingMs : p.pingMs) : undefined}
                onToggleCam={handleToggleCam}
                onToggleMic={handleToggleMic}
                onToggleMutePeer={p ? () => toggleMutePeer(p.uid) : undefined}
                onToggleReveal={p ? () => toggleRevealPeer(p.uid) : undefined}
              />
            ))}
          </div>
        )}

        {/* Status Message Pill */}
        <div className="px-4 py-2 rounded-2xl bg-white/[0.06] border border-amber-200/15 text-center text-xs font-extrabold text-amber-50/95 min-h-[36px] flex items-center justify-center">
          {statusMessage}
        </div>

        {/* Bottom Roll Control Bar (Metallic Gold Button + 3D Ivory Dice) */}
        <div className="flex items-center gap-3 pt-0.5">
          <button
            type="button"
            disabled={!isMyTurn || diceRolling || Boolean(hoppingUid) || Boolean(glidingUid)}
            onClick={handleRollClick}
            className="flex-1 h-14 rounded-2xl snakes-gold-btn text-base font-black transition active:scale-[0.98] disabled:opacity-45"
          >
            {diceRolling || hoppingUid || glidingUid
              ? 'جاري الحركة...'
              : mode === 'local'
                ? `دور ${currentPlayer?.name}.. ارمي النرد`
                : isMyTurn
                  ? 'ارمي النرد'
                  : `دور ${currentPlayer?.name}...`}
          </button>

          <button
            type="button"
            onClick={handleRollClick}
            disabled={!isMyTurn || diceRolling || Boolean(hoppingUid) || Boolean(glidingUid)}
            aria-label="ارمي النرد"
            className="shrink-0 disabled:opacity-75 active:scale-95 transition"
          >
            <Dice3D value={lastDice} rolling={diceRolling} size="md" />
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// 6. WINNER SCREEN
// =============================================================================
export function SnakesWinnerScreen({
  players,
  winnerUid,
  winReason,
  onPlayAgain,
  onGoHome,
}: {
  players: SnakesPlayer[];
  winnerUid: string | null;
  winReason?: 'reached_100' | 'last_remaining' | null;
  onPlayAgain: () => void;
  onGoHome: () => void;
}) {
  const sorted = [...players].sort((a, b) => {
    if (a.uid === winnerUid) return -1;
    if (b.uid === winnerUid) return 1;
    if (a.left !== b.left) return a.left ? 1 : -1;
    return b.position - a.position;
  });
  const winner = sorted[0];

  return (
    <div className="snakes-bg flex flex-col min-h-full px-6 py-8 text-white items-center justify-between">
      <div className="w-full max-w-md flex-1 flex flex-col items-center justify-center text-center">
        <div
          className="w-28 h-28 rounded-full flex items-center justify-center text-5xl font-black text-white border-4 border-amber-300/80 shadow-[0_0_55px_-8px_rgba(251,191,36,0.65)] mb-5 relative"
          style={{ backgroundColor: winner?.color || '#E53E3E' }}
        >
          {getInitial(winner?.name || 'ف')}
          <span className="absolute -top-3 -right-2 w-10 h-10 rounded-full bg-amber-400 text-amber-950 flex items-center justify-center shadow-lg border-2 border-[#0b1614]">
            <Trophy className="w-5 h-5" />
          </span>
        </div>

        <h1 className="text-3xl font-black text-amber-50 mb-1.5">
          {winner?.name || 'الفايز'} كسب!
        </h1>
        <p className="text-sm font-bold text-amber-200/80 mb-7">
          {winReason === 'last_remaining' ? 'آخر لاعب متبقي في اللعبة' : 'وصل للمربع 100'}
        </p>

        <div className="w-full rounded-3xl bg-white/[0.06] border border-amber-200/20 p-4 space-y-2.5">
          {sorted.map((p, idx) => (
            <div
              key={p.uid}
              className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl bg-black/25"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-6 text-center text-sm font-black tabular-nums ${
                    idx === 0 ? 'text-amber-300' : 'text-white/55'
                  }`}
                >
                  {idx + 1}
                </span>
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-black text-white border border-white/70 shrink-0"
                  style={{ backgroundColor: p.color }}
                >
                  {getInitial(p.name)}
                </span>
                <span className="text-sm font-extrabold text-amber-50 truncate">{p.name}</span>
              </div>
              <span className="text-xs font-bold text-amber-200/80 tabular-nums shrink-0">
                {p.left ? 'انسحب' : `مربع ${p.position}`}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="w-full max-w-md space-y-2.5 pt-6">
        <button
          type="button"
          onClick={onPlayAgain}
          className="w-full h-14 rounded-2xl snakes-gold-btn text-base font-black transition active:scale-[0.98]"
        >
          العب تاني
        </button>
        <button
          type="button"
          onClick={onGoHome}
          className="w-full h-13 rounded-2xl bg-white/[0.07] border border-white/15 hover:bg-white/12 text-amber-50 font-extrabold text-sm transition active:scale-[0.98]"
        >
          الرئيسية
        </button>
      </div>
    </div>
  );
}
