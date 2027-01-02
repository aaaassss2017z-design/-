import React from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Flag,
  LogOut,
  Plus,
  ShieldAlert,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import {
  LudoColor,
  LudoMoveEvent,
  LudoPlayer,
  LudoRoomState,
  SnakesPlayMode,
} from '../types';
import {
  LUDO_FINISH_STEP,
  LUDO_HOUSE_META,
  LUDO_HOUSE_ORDER_FOR_COUNT,
} from '../data/ludoConfig';
import { LudoBoard } from '../components/LudoBoard';
import { Dice3D } from '../components/SnakesBoard';
import { PlayerAvatar } from '../components/SharedUI';
import { GameRulesModal } from '../components/GameRulesModal';
import { SnakesHeader, SnakesVideoTile } from './SnakesScreens';
import { getInitial, playSfx } from '../utils/feedback';
import { useWebRTCPeers } from '../hooks/useWebRTC';
import { moderateVideoFrame } from '../services/cardGenerator';

// =============================================================================
// 1. LUDO MENU SCREEN
// =============================================================================
export function LudoMenuScreen({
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
        title="لودو"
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
          4 بيوت، قطع مجسّمة واقعية، وذكاء اصطناعي ذكي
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

      <GameRulesModal open={rulesOpen} game="ludo" onClose={() => setRulesOpen(false)} />
    </div>
  );
}

// =============================================================================
// 2. LOCAL PASS-AND-PLAY SETUP
// =============================================================================
export function LudoLocalSetupScreen({
  players,
  onChangePlayers,
  onStart,
  onBack,
}: {
  players: Array<{ name: string; house: LudoColor }>;
  onChangePlayers: (next: Array<{ name: string; house: LudoColor }>) => void;
  onStart: () => void;
  onBack: () => void;
}) {
  const reassignHouses = (list: Array<{ name: string; house: LudoColor }>) => {
    const order = LUDO_HOUSE_ORDER_FOR_COUNT[Math.max(2, Math.min(4, list.length))];
    return list.map((p, idx) => ({ ...p, house: order[idx] }));
  };

  const handleAdd = () => {
    if (players.length >= 4) return;
    const defaults = ['أحمد', 'محمود', 'سارة', 'كريم'];
    const used = new Set(players.map((p) => p.name));
    const pick = defaults.find((n) => !used.has(n)) || `لاعب ${players.length + 1}`;
    onChangePlayers(reassignHouses([...players, { name: pick, house: 'yellow' }]));
  };

  const handleRemove = (idx: number) => {
    if (players.length <= 2) return;
    onChangePlayers(reassignHouses(players.filter((_, i) => i !== idx)));
  };

  const handleRename = (idx: number, val: string) => {
    onChangePlayers(players.map((p, i) => (i === idx ? { ...p, name: val.slice(0, 20) } : p)));
  };

  const canStart = players.length >= 2 && players.every((p) => p.name.trim().length > 0);

  return (
    <div className="snakes-bg flex flex-col min-h-full px-5 pb-7 text-white">
      <SnakesHeader title="لودو على نفس الموبايل" onBack={onBack} />
      <p className="text-center text-xs text-amber-100/65 font-semibold mb-5">من 2 لحد 4 لاعبين</p>

      <div className="flex-1 space-y-3 max-w-md w-full mx-auto">
        {players.map((p, idx) => {
          const meta = LUDO_HOUSE_META[p.house];
          return (
            <div
              key={idx}
              className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-white/[0.06] border border-amber-200/18"
            >
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center font-black text-white text-base shrink-0 border-2 border-white/65 shadow-md"
                style={{ backgroundColor: meta.hex }}
              >
                {getInitial(p.name || 'ل')}
              </div>
              <div className="flex-1 min-w-0">
                <input
                  type="text"
                  value={p.name}
                  onChange={(e) => handleRename(idx, e.target.value)}
                  placeholder={`اسم اللاعب ${idx + 1}`}
                  maxLength={20}
                  className="w-full bg-transparent text-amber-50 font-extrabold text-sm focus:outline-none placeholder:text-white/35"
                />
                <span className="text-[10px] font-bold opacity-70" style={{ color: meta.light }}>
                  بيت {meta.label}
                </span>
              </div>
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
          );
        })}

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
export function LudoOnlineCountScreen({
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

  const options: Array<{ count: 2 | 3 | 4; title: string; houses: LudoColor[] }> = [
    { count: 2, title: 'لاعبين (1 ضد 1)', houses: ['blue', 'green'] },
    { count: 3, title: 'لاعبين', houses: ['blue', 'red', 'green'] },
    { count: 4, title: 'لاعبين', houses: ['blue', 'red', 'green', 'yellow'] },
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
                {opt.houses.map((h) => (
                  <span
                    key={h}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-black text-white border-2 border-[#0b1614]"
                    style={{ backgroundColor: LUDO_HOUSE_META[h].hex }}
                  >
                    {LUDO_HOUSE_META[h].label[0]}
                  </span>
                ))}
              </div>
            </button>
          );
        })}

        <form onSubmit={handleJoin} className="mt-4 p-3.5 rounded-2xl bg-white/[0.045] border border-amber-200/18">
          <p className="text-[11px] font-bold text-amber-100/75 mb-2">معاك كود غرفة لودو؟</p>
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
export function LudoOnlineLobbyScreen({
  room,
  myUid,
  onInviteByCode,
  onOpenFriends,
  onKickPlayer,
  onStartGame,
  onLeave,
}: {
  room: LudoRoomState;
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
      <SnakesHeader title="غرفة اللودو" onBack={onLeave} />

      <div className="flex-1 flex flex-col max-w-md w-full mx-auto pt-2">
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
                }`}
                style={{ borderColor: isSelected ? 'rgba(251, 113, 133, 0.85)' : `${p.color}90` }}
              >
                <div className="p-0.5 rounded-full mb-2 shadow-lg" style={{ backgroundColor: p.color }}>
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
                  <span className="mt-1 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-black/35 text-amber-100">
                    بيت {LUDO_HOUSE_META[p.house].label}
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
// 5. MAIN LUDO GAME SCREEN (AI / LOCAL / ONLINE)
// =============================================================================
export function LudoGameScreen({
  mode,
  players,
  currentTurnIdx,
  phase,
  movablePieceIndices,
  lastDice,
  lastEvent,
  turnDeadline,
  myUid,
  signalRoomId,
  muted,
  vibrationEnabled,
  onRoll,
  onSelectPiece,
  onToggleMedia,
  onOpenReport,
  onLeave,
  onSafetyIncident,
}: {
  mode: SnakesPlayMode;
  players: LudoPlayer[];
  currentTurnIdx: number;
  phase: 'roll' | 'move';
  movablePieceIndices: number[];
  lastDice: number | null;
  lastEvent: LudoMoveEvent | null;
  turnDeadline?: number;
  myUid: string;
  signalRoomId?: string;
  muted: boolean;
  vibrationEnabled: boolean;
  onRoll: () => Promise<void> | void;
  onSelectPiece: (pieceIndex: number) => Promise<void> | void;
  onToggleMedia?: (cameraEnabled: boolean, micEnabled: boolean) => void;
  onOpenReport?: () => void;
  onLeave: () => void;
  onSafetyIncident?: (verdict: string, reasonAr: string) => void;
}) {
  const isOnline = mode === 'online';
  const currentPlayer = players[currentTurnIdx] || players[0];
  const isMyTurn = mode === 'local' ? true : currentPlayer?.uid === myUid;

  const [diceRolling, setDiceRolling] = React.useState(false);
  const [rulesOpen, setRulesOpen] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState('ارمي النرد عشان تبدأ — لازم 6 عشان تطلّع قطعة!');
  const [secondsLeft, setSecondsLeft] = React.useState(20);
  const lastSeqRef = React.useRef(0);

  // Online media & WebRTC (strictly OFF for AI & Local modes!)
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

  // React to server/local move events with rich SFX + status text
  React.useEffect(() => {
    if (!lastEvent || lastEvent.seq === lastSeqRef.current) return;
    lastSeqRef.current = lastEvent.seq;
    setStatusMessage(lastEvent.messageAr);
    if (lastEvent.outcome === 'capture') playSfx('warning', muted, vibrationEnabled);
    else if (lastEvent.outcome === 'home') playSfx('ladder_up', muted, vibrationEnabled);
    else if (lastEvent.outcome === 'win') playSfx('win_fanfare', muted, vibrationEnabled);
    else if (lastEvent.outcome === 'triple_six' || lastEvent.outcome === 'no_moves') playSfx('alert', muted, vibrationEnabled);
    else if (lastEvent.outcome === 'enter') playSfx('bonus_six', muted, vibrationEnabled);
    else playSfx('piece_step', muted, vibrationEnabled);
  }, [lastEvent, muted, vibrationEnabled]);

  React.useEffect(() => {
    if (isMyTurn && phase === 'move' && movablePieceIndices.length > 1) {
      setStatusMessage(`رميت ${lastDice}.. اختار القطعة اللي هتتحرك`);
    }
  }, [isMyTurn, phase, movablePieceIndices.length, lastDice]);

  // 20s server turn timer
  React.useEffect(() => {
    if (!isOnline || !turnDeadline) return;
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((turnDeadline - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [isOnline, turnDeadline]);

  // Camera & Mic capture (low-latency WebRTC)
  const attachLocalStream = React.useCallback(() => {
    const el = localVideoRef.current;
    const stream = localStreamRef.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) el.srcObject = stream;
    el.play().catch(() => {});
  }, []);

  React.useEffect(() => {
    if (!isOnline) return;
    mountedRef.current = true;
    async function initMedia() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamOn(false);
        setMicOn(false);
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
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (!mountedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        setCamOn(stream.getVideoTracks().length > 0);
        setMicOn(stream.getAudioTracks().length > 0);
        setStreamVersion((v) => v + 1);
        onToggleMediaRef.current?.(stream.getVideoTracks().length > 0, stream.getAudioTracks().length > 0);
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

  // Safety monitor for online cameras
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
        video: { width: { ideal: 360, max: 480 }, height: { ideal: 480, max: 640 }, frameRate: { ideal: 24, max: 30 }, facingMode: 'user' },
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
      localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = false; });
      setMicOn(false);
      onToggleMedia?.(camOn, false);
      return;
    }
    const existing = localStreamRef.current?.getAudioTracks().filter((t) => t.readyState === 'live');
    if (existing && existing.length > 0) {
      existing.forEach((t) => { t.enabled = true; });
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

  const handleRollClick = async () => {
    if (!isMyTurn || phase !== 'roll' || diceRolling) return;
    setDiceRolling(true);
    playSfx('dice_roll', muted, vibrationEnabled);
    try {
      await onRoll();
    } finally {
      window.setTimeout(() => setDiceRolling(false), 360);
    }
  };

  // Match each online video tile strictly to its house quadrant color!
  // Blue = top-left, Red = top-right, Yellow = bottom-left, Green = bottom-right
  const byHouse = (h: LudoColor) => {
    const p = players.find((pl) => pl.house === h);
    if (!p) return null;
    return {
      uid: p.uid,
      name: p.name,
      color: p.color,
      photoUrl: p.photoUrl,
      position: p.pieces.filter((x) => x >= LUDO_FINISH_STEP).length,
      consecutiveSixes: p.consecutiveSixes,
      cameraEnabled: p.cameraEnabled,
      micEnabled: p.micEnabled,
      connected: p.connected,
      disconnectedAt: p.disconnectedAt,
      left: p.left,
      reputationCoin: p.reputationCoin,
      pingMs: p.uid !== myUid ? peerPings[p.uid] ?? p.pingMs : p.pingMs,
    };
  };

  return (
    <div className="snakes-bg flex flex-col min-h-full px-3 pb-4 text-white">
      <SnakesHeader
        title={
          mode === 'ai'
            ? 'ضد الذكاء الاصطناعي'
            : mode === 'local'
              ? 'لودو على نفس الموبايل'
              : 'لودو أونلاين'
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
      <GameRulesModal open={rulesOpen} game="ludo" onClose={() => setRulesOpen(false)} />

      <div className="flex-1 flex flex-col justify-between gap-2 max-w-md w-full mx-auto">
        {/* TOP ROW: Blue (top-left) & Red (top-right) matching board houses! */}
        {isOnline ? (
          <div className="grid grid-cols-2 gap-2" dir="ltr">
            {(['blue', 'red'] as LudoColor[]).map((house) => {
              const p = byHouse(house);
              return (
                <SnakesVideoTile
                  key={house}
                  player={p}
                  isMe={p?.uid === myUid}
                  isTurn={p?.uid === currentPlayer?.uid}
                  localVideoRef={p?.uid === myUid ? localVideoRef : undefined}
                  remoteStream={p && p.uid !== myUid ? remoteStreams[p.uid] : undefined}
                  camOn={camOn}
                  micOn={micOn}
                  isMutedLocally={p ? mutedPeerUids.has(p.uid) : false}
                  isRevealed={p ? revealedUids.has(p.uid) : false}
                  pingMs={p?.pingMs}
                  onToggleCam={handleToggleCam}
                  onToggleMic={handleToggleMic}
                  onToggleMutePeer={
                    p
                      ? () =>
                          setMutedPeerUids((prev) => {
                            const next = new Set(prev);
                            if (next.has(p.uid)) next.delete(p.uid);
                            else next.add(p.uid);
                            return next;
                          })
                      : undefined
                  }
                  onToggleReveal={
                    p
                      ? () =>
                          setRevealedUids((prev) => {
                            const next = new Set(prev);
                            if (next.has(p.uid)) next.delete(p.uid);
                            else next.add(p.uid);
                            return next;
                          })
                      : undefined
                  }
                />
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {players.map((p) => {
              const active = p.uid === currentPlayer?.uid;
              const doneCount = p.pieces.filter((x) => x >= LUDO_FINISH_STEP).length;
              return (
                <div
                  key={p.uid}
                  className={`flex-1 min-w-[96px] flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-2xl border transition ${
                    active
                      ? 'bg-emerald-950/65 border-amber-300 text-amber-50'
                      : 'bg-white/[0.05] border-white/10 text-white/70'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center font-black text-white text-[10px] shrink-0 border border-white/65"
                      style={{ backgroundColor: p.color }}
                    >
                      {getInitial(p.name)}
                    </span>
                    <span className="text-[11px] font-black truncate">{p.name}</span>
                  </div>
                  <span className="text-[10px] font-black tabular-nums text-amber-200/90 shrink-0">
                    {doneCount}/4
                  </span>
                </div>
              );
            })}
          </div>
        )}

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

        {/* THE REALISTIC 15x15 GOLD-FRAMED LUDO BOARD */}
        <div className="relative w-full">
          <LudoBoard
            players={players}
            activeTurnUid={currentPlayer?.uid}
            movablePieceIndices={movablePieceIndices}
            canSelectPieces={isMyTurn && phase === 'move'}
            onSelectPiece={(idx) => void onSelectPiece(idx)}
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

        {/* BOTTOM ROW: Yellow (bottom-left) & Green (bottom-right) matching board houses! */}
        {isOnline && (
          <div className="grid grid-cols-2 gap-2" dir="ltr">
            {(['yellow', 'green'] as LudoColor[]).map((house) => {
              const p = byHouse(house);
              return (
                <SnakesVideoTile
                  key={house}
                  player={p}
                  isMe={p?.uid === myUid}
                  isTurn={p?.uid === currentPlayer?.uid}
                  localVideoRef={p?.uid === myUid ? localVideoRef : undefined}
                  remoteStream={p && p.uid !== myUid ? remoteStreams[p.uid] : undefined}
                  camOn={camOn}
                  micOn={micOn}
                  isMutedLocally={p ? mutedPeerUids.has(p.uid) : false}
                  isRevealed={p ? revealedUids.has(p.uid) : false}
                  pingMs={p?.pingMs}
                  onToggleCam={handleToggleCam}
                  onToggleMic={handleToggleMic}
                  onToggleMutePeer={
                    p
                      ? () =>
                          setMutedPeerUids((prev) => {
                            const next = new Set(prev);
                            if (next.has(p.uid)) next.delete(p.uid);
                            else next.add(p.uid);
                            return next;
                          })
                      : undefined
                  }
                  onToggleReveal={
                    p
                      ? () =>
                          setRevealedUids((prev) => {
                            const next = new Set(prev);
                            if (next.has(p.uid)) next.delete(p.uid);
                            else next.add(p.uid);
                            return next;
                          })
                      : undefined
                  }
                />
              );
            })}
          </div>
        )}

        {/* Status Message Pill */}
        <div className="px-4 py-2 rounded-2xl bg-white/[0.06] border border-amber-200/15 text-center text-xs font-extrabold text-amber-50/95 min-h-[36px] flex items-center justify-center">
          {statusMessage}
        </div>

        {/* Bottom Gold Action Button + 3D Dice */}
        <div className="flex items-center gap-3 pt-0.5">
          <button
            type="button"
            disabled={!isMyTurn || phase !== 'roll' || diceRolling}
            onClick={handleRollClick}
            className="flex-1 h-14 rounded-2xl snakes-gold-btn text-base font-black transition active:scale-[0.98] disabled:opacity-50"
          >
            {diceRolling
              ? 'جاري الرمي...'
              : !isMyTurn
                ? `دور ${currentPlayer?.name}...`
                : phase === 'move'
                  ? 'اختار القطعة المنوّرة'
                  : mode === 'local'
                    ? `دور ${currentPlayer?.name}.. ارمي النرد`
                    : 'ارمي النرد'}
          </button>

          <button
            type="button"
            onClick={handleRollClick}
            disabled={!isMyTurn || phase !== 'roll' || diceRolling}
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
export function LudoWinnerScreen({
  players,
  winnerUid,
  winReason,
  onPlayAgain,
  onGoHome,
}: {
  players: LudoPlayer[];
  winnerUid: string | null;
  winReason?: 'finished_all' | 'last_remaining' | null;
  onPlayAgain: () => void;
  onGoHome: () => void;
}) {
  const sorted = [...players].sort((a, b) => {
    if (a.uid === winnerUid) return -1;
    if (b.uid === winnerUid) return 1;
    if (a.left !== b.left) return a.left ? 1 : -1;
    const da = a.pieces.filter((x) => x >= LUDO_FINISH_STEP).length;
    const db = b.pieces.filter((x) => x >= LUDO_FINISH_STEP).length;
    if (db !== da) return db - da;
    return b.pieces.reduce((s, v) => s + v, 0) - a.pieces.reduce((s, v) => s + v, 0);
  });
  const winner = sorted[0];

  return (
    <div className="snakes-bg flex flex-col min-h-full px-6 py-8 text-white items-center justify-between">
      <div className="w-full max-w-md flex-1 flex flex-col items-center justify-center text-center">
        <div
          className="w-28 h-28 rounded-full flex items-center justify-center text-5xl font-black text-white border-4 border-amber-300/80 shadow-[0_0_55px_-8px_rgba(251,191,36,0.65)] mb-5 relative"
          style={{ backgroundColor: winner?.color || '#DC2626' }}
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
          {winReason === 'last_remaining' ? 'آخر لاعب متبقي في اللعبة' : 'دخّل الـ4 قطع'}
        </p>

        <div className="w-full rounded-3xl bg-white/[0.06] border border-amber-200/20 p-4 space-y-2.5">
          {sorted.map((p, idx) => {
            const done = p.pieces.filter((x) => x >= LUDO_FINISH_STEP).length;
            return (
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
                <span className="text-xs font-bold text-amber-200/85 tabular-nums shrink-0">
                  {p.left ? 'انسحب' : `${done} من 4`}
                </span>
              </div>
            );
          })}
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
