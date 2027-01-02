import React from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Home,
  Users,
  User as UserIcon,
  ShieldAlert,
  Play,
  Flag,
  Sparkles,
} from 'lucide-react';
import { auth, googleProvider, testConnection } from './firebase';
import {
  ADMIN_EMAILS,
  Appeal,
  AVATAR_COLORS,
  DifficultyLevel,
  FriendEntry,
  FriendRequest,
  GameInvite,
  GameMode,
  GenderType,
  GOLD_COIN_MIN_GAMES,
  LEVEL_META,
  LudoColor,
  LudoMoveEvent,
  LudoPlayer,
  LudoRoomState,
  ModerationReport,
  OfflinePlayer,
  OnlinePlayType,
  OnlineRoom,
  PlayerCodeLookup,
  PresenceStatus,
  ReportReason,
  RoomMessage,
  RoomPlayer,
  ScreenId,
  SnakesMoveEvent,
  SnakesPlayer,
  SnakesPlayMode,
  SnakesRoomState,
  UserPrivate,
  UserProfile,
  ViewedProfileData,
} from './types';
import {
  adminSetUserStatus,
  adminUpdateAppealStatus,
  adminUpdateReportStatus,
  blockUser,
  clearInviteCooldown,
  createOnlineRoom,
  ensureUserProfile,
  fetchPublicUserProfile,
  findPlayerByCode,
  findRoomByCode,
  joinOnlineRoom,
  kickOnlineRoomPlayer,
  leaveOnlineRoom,
  loadAdminQueue,
  postRoomMessage,
  removeFriend,
  respondFriendRequest,
  respondGameInvite,
  sendFriendRequest,
  sendGameInvite,
  setInviteCooldown,
  submitAppeal,
  submitReport,
  subscribeFriends,
  subscribeGameInvites,
  subscribeIncomingFriendRequests,
  subscribeMyInviteCooldowns,
  subscribeRoom,
  subscribeRoomMessages,
  subscribeRoomPlayers,
  unblockUser,
  updateMyPrivateSettings,
  updateMyProfile,
  updateRoomPlayer,
  updateRoomState,
} from './services/firestoreService';
import { evaluateStrikeOnServer, fetchGameCard, moderateChatMessage } from './services/cardGenerator';
import { getReputationCoin, playSfx } from './utils/feedback';
import {
  deleteProfileCoverOnServer,
  prepareCoverFile,
  uploadProfileCoverToServer,
} from './utils/coverMedia';
import {
  fetchSeasonalStatus,
  SeasonalConfig,
  SeasonalStatusResponse,
  updateSeasonalConfigOnServer,
} from './utils/seasonal';
import { SeasonalOverlay } from './components/SeasonalOverlay';
import {
  AntiCaptureShield,
  CameraWarningModal,
  ErrorBoundary,
  GoldenCoinBadge,
  IncomingSocialAlert,
  IncomingSocialNotification,
  LeaveConfirmModal,
  MonitoringConsentModal,
  ScoreboardModal,
  SettingsDrawer,
  StrikeWarningModal,
  ToastBanner,
} from './components/SharedUI';
import {
  DifficultyScreen,
  HomeScreen,
  OfflinePlayersScreen,
  OfflineQuestionScreen,
  PunishmentScreen,
} from './screens/CoreScreens';
import {
  FriendsScreen,
  InviteFriendScreen,
  ProfileScreen,
} from './screens/SocialScreens';
import {
  SignupScreen,
  ViewProfileScreen,
} from './screens/AccountScreens';
import {
  OnlineChatScreen,
  OnlineVideoScreen,
  RoomLobbyScreen,
} from './screens/OnlineGameScreens';
import {
  AdminPanelScreen,
  BannedScreen,
  ReportScreen,
  SuspendedScreen,
} from './screens/SafetyScreens';
import {
  SnakesGameScreen,
  SnakesLocalSetupScreen,
  SnakesMenuScreen,
  SnakesOnlineCountScreen,
  SnakesOnlineLobbyScreen,
  SnakesWinnerScreen,
} from './screens/SnakesScreens';
import {
  LudoGameScreen,
  LudoLocalSetupScreen,
  LudoMenuScreen,
  LudoOnlineCountScreen,
  LudoOnlineLobbyScreen,
  LudoWinnerScreen,
} from './screens/LudoScreens';
import { applySnakesMove, SNAKES_PLAYER_COLORS } from './data/snakesConfig';
import {
  applyLudoPieceMove,
  getMovableLudoPieces,
  LUDO_HOUSE_META,
  LUDO_HOUSE_ORDER_FOR_COUNT,
  pickBestLudoAIMove,
} from './data/ludoConfig';

const OFFLINE_STORAGE_KEY = 'saraha_offline_players_v1';
const ADULT_STORAGE_KEY = 'saraha_is_adult18';

const DEFAULT_OFFLINE_PLAYERS: OfflinePlayer[] = [
  { id: 'p1', name: 'أحمد', color: '#4EA8DE', score: 0, skipUsed: false, daresDone: 0 },
  { id: 'p2', name: 'محمود', color: '#5D9CEC', score: 0, skipUsed: false, daresDone: 0 },
  { id: 'p3', name: 'سارة', color: '#38BDF8', score: 0, skipUsed: false, daresDone: 0 },
];

function MainApp() {
  const [screen, setScreen] = React.useState<ScreenId>('home');
  const [mode, setMode] = React.useState<GameMode>('offline');
  const [difficulty, setDifficulty] = React.useState<DifficultyLevel>('normal');

  // Auth & Profile
  const [authUser, setAuthUser] = React.useState<User | null>(null);
  const [profile, setProfile] = React.useState<UserProfile | null>(null);
  const [privSettings, setPrivSettings] = React.useState<UserPrivate | null>(null);
  const isAdmin = Boolean(
    authUser?.email &&
      ADMIN_EMAILS.includes(authUser.email.toLowerCase()) &&
      authUser?.emailVerified,
  );

  // Local Preferences
  const [muted, setMuted] = React.useState(false);
  const [vibrationEnabled, setVibrationEnabled] = React.useState(true);
  const [seasonalEffectsEnabled, setSeasonalEffectsEnabled] = React.useState<boolean>(() => {
    try {
      return localStorage.getItem('mafish_seasonal_effects') !== 'false';
    } catch {
      return true;
    }
  });
  const [seasonalStatus, setSeasonalStatus] = React.useState<SeasonalStatusResponse | null>(null);

  // UI Overlays
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [scoreboardOpen, setScoreboardOpen] = React.useState(false);
  const [consentOpen, setConsentOpen] = React.useState(false);
  const [pendingConsentAction, setPendingConsentAction] = React.useState<(() => void) | null>(null);
  const [cameraWarningOpen, setCameraWarningOpen] = React.useState(false);
  const [pendingCameraAction, setPendingCameraAction] = React.useState<(() => void) | null>(null);
  const [strikeWarning, setStrikeWarning] = React.useState<{
    action: 'warning' | 'skip_turn';
    count: number;
    messageAr: string;
  } | null>(null);
  const [leaveConfirm, setLeaveConfirm] = React.useState<{
    message: string;
    onConfirm: () => void;
  } | null>(null);
  const requestLeave = React.useCallback((message: string, onConfirm: () => void) => {
    setLeaveConfirm({ message, onConfirm });
  }, []);
  const [viewedProfile, setViewedProfile] = React.useState<ViewedProfileData | null>(null);
  const [viewProfileReturn, setViewProfileReturn] = React.useState<ScreenId>('home');
  const [friendsReturnScreen, setFriendsReturnScreen] = React.useState<ScreenId>('home');
  const openFriendsFrom = React.useCallback((source: ScreenId) => {
    setFriendsReturnScreen(source === 'friends' ? 'home' : source);
    setScreen('friends');
  }, []);
  const [guestIsAdult18, setGuestIsAdult18] = React.useState<boolean>(() => {
    try {
      return localStorage.getItem(ADULT_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [localWarningCount, setLocalWarningCount] = React.useState(0);
  const [localSevereCount, setLocalSevereCount] = React.useState(0);
  const [toast, setToast] = React.useState<{
    message: string;
    kind: 'info' | 'success' | 'error' | 'warning';
  } | null>(null);

  const showToast = React.useCallback(
    (message: string, kind: 'info' | 'success' | 'error' | 'warning' = 'info') => {
      setToast({ message, kind });
      window.setTimeout(() => {
        setToast((cur) => (cur?.message === message ? null : cur));
      }, 3600);
    },
    [],
  );

  // Offline Game State
  const [offlinePlayers, setOfflinePlayers] = React.useState<OfflinePlayer[]>(() => {
    try {
      const saved = localStorage.getItem(OFFLINE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as OfflinePlayer[];
        if (Array.isArray(parsed) && parsed.length >= 1) return parsed.slice(0, 10);
      }
    } catch {
      // Ignore storage parse error
    }
    return DEFAULT_OFFLINE_PLAYERS;
  });
  const [offlineRound, setOfflineRound] = React.useState(1);
  const [offlineTurnIdx, setOfflineTurnIdx] = React.useState(0);
  const [currentCardText, setCurrentCardText] = React.useState('');
  const [currentCardSource, setCurrentCardSource] = React.useState<'ai' | 'bank'>('bank');
  const [currentDareSeconds, setCurrentDareSeconds] = React.useState(45);
  const [loadingCard, setLoadingCard] = React.useState(false);
  const usedOfflinePromptsRef = React.useRef<Set<string>>(new Set());
  const usedOnlinePromptsRef = React.useRef<Set<string>>(new Set());
  const playerUsedOfflineRef = React.useRef<Record<string, Set<string>>>({});
  const playerUsedOnlineRef = React.useRef<Record<string, Set<string>>>({});

  // Online Social & Room State
  const [friends, setFriends] = React.useState<FriendEntry[]>([]);
  const [friendRequests, setFriendRequests] = React.useState<FriendRequest[]>([]);
  const [gameInvites, setGameInvites] = React.useState<GameInvite[]>([]);
  const [inviteCooldowns, setInviteCooldowns] = React.useState<Record<string, number>>({});
  const [incomingAlert, setIncomingAlert] = React.useState<IncomingSocialAlert | null>(null);
  const incomingAlertTimerRef = React.useRef<number | null>(null);
  const seenReqIdsRef = React.useRef<Set<string>>(new Set());
  const seenReqReadyRef = React.useRef(false);
  const seenInviteIdsRef = React.useRef<Set<string>>(new Set());
  const seenInviteReadyRef = React.useRef(false);
  const inviteCooldownsRef = React.useRef<Record<string, number>>({});
  const blockedIdsRef = React.useRef<string[]>([]);
  const mutedRef = React.useRef(false);
  const vibrationRef = React.useRef(true);
  const [activeRoomId, setActiveRoomId] = React.useState<string | null>(null);
  const [room, setRoom] = React.useState<OnlineRoom | null>(null);
  const [roomPlayers, setRoomPlayers] = React.useState<RoomPlayer[]>([]);
  const [roomMessages, setRoomMessages] = React.useState<RoomMessage[]>([]);
  const [sendingMsg, setSendingMsg] = React.useState(false);
  const [reportReturnScreen, setReportReturnScreen] = React.useState<ScreenId>('home');
  const [reportInitialDetails, setReportInitialDetails] = React.useState<string>('');
  const [coverStatusText, setCoverStatusText] = React.useState<string | null>(null);

  // Admin Queue
  const [adminReports, setAdminReports] = React.useState<ModerationReport[]>([]);
  const [adminAppeals, setAdminAppeals] = React.useState<Appeal[]>([]);
  const [adminUsers, setAdminUsers] = React.useState<UserProfile[]>([]);
  const lastPresenceRef = React.useRef<PresenceStatus | null>(null);

  // Snakes & Ladders State
  const [snakesMode, setSnakesMode] = React.useState<SnakesPlayMode>('ai');
  const [snakesLocalPlayers, setSnakesLocalPlayers] = React.useState<
    Array<{ name: string; color: string }>
  >([
    { name: 'أحمد', color: SNAKES_PLAYER_COLORS[0] },
    { name: 'محمود', color: SNAKES_PLAYER_COLORS[1] },
  ]);
  const [snakesTargetCount, setSnakesTargetCount] = React.useState<2 | 3 | 4>(2);
  const [snakesCreating, setSnakesCreating] = React.useState(false);
  const [snakesRoom, setSnakesRoom] = React.useState<SnakesRoomState | null>(null);
  const [snakesLocalState, setSnakesLocalState] = React.useState<{
    players: SnakesPlayer[];
    currentTurnIdx: number;
    lastDice: number | null;
    lastEvent: SnakesMoveEvent | null;
    moveSeq: number;
    winnerUid: string | null;
    winReason: 'reached_100' | 'last_remaining' | null;
  }>({
    players: [],
    currentTurnIdx: 0,
    lastDice: null,
    lastEvent: null,
    moveSeq: 0,
    winnerUid: null,
    winReason: null,
  });

  // Ludo State
  const [ludoMode, setLudoMode] = React.useState<SnakesPlayMode>('ai');
  const [ludoLocalPlayers, setLudoLocalPlayers] = React.useState<
    Array<{ name: string; house: LudoColor }>
  >([
    { name: 'أحمد', house: 'blue' },
    { name: 'محمود', house: 'green' },
  ]);
  const [ludoTargetCount, setLudoTargetCount] = React.useState<2 | 3 | 4>(2);
  const [ludoCreating, setLudoCreating] = React.useState(false);
  const [ludoRoom, setLudoRoom] = React.useState<LudoRoomState | null>(null);
  const [ludoLocalState, setLudoLocalState] = React.useState<{
    players: LudoPlayer[];
    currentTurnIdx: number;
    phase: 'roll' | 'move';
    pendingDice: number | null;
    movablePieceIndices: number[];
    lastDice: number | null;
    lastEvent: LudoMoveEvent | null;
    moveSeq: number;
    winnerUid: string | null;
    winReason: 'finished_all' | 'last_remaining' | null;
  }>({
    players: [],
    currentTurnIdx: 0,
    phase: 'roll',
    pendingDice: null,
    movablePieceIndices: [],
    lastDice: null,
    lastEvent: null,
    moveSeq: 0,
    winnerUid: null,
    winReason: null,
  });

  // Persist offline players list
  React.useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(offlinePlayers));
    } catch {
      // Ignore storage quota
    }
  }, [offlinePlayers]);

  // Firestore connectivity check on boot
  React.useEffect(() => {
    testConnection();
  }, []);

  // Auth listener
  React.useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (user) {
        try {
          const { profile: p, priv } = await ensureUserProfile(user);
          setProfile(p);
          setPrivSettings(priv);
          setMuted(Boolean(priv.mutedSounds));
          setVibrationEnabled(priv.vibrationEnabled !== false);
          setLocalWarningCount(p.warningCount || 0);
          setLocalSevereCount(p.severeWarningCount || 0);
          if (typeof p.isAdult18 === 'boolean') {
            setGuestIsAdult18(p.isAdult18);
            try {
              localStorage.setItem(ADULT_STORAGE_KEY, String(p.isAdult18));
            } catch {
              // Ignore storage error
            }
          }
          if (p.moderationStatus === 'banned') {
            setScreen('banned');
          } else if (p.moderationStatus === 'suspended_3d' || p.moderationStatus === 'pending_review') {
            setScreen('suspended');
          } else if (!p.onboardingComplete) {
            setScreen('signup');
          }
        } catch {
          showToast('تعذر تحميل بيانات البروفايل دلوقتي.', 'error');
        }
      } else {
        setProfile(null);
        setPrivSettings(null);
        setFriends([]);
        setFriendRequests([]);
        setGameInvites([]);
        setInviteCooldowns({});
        setIncomingAlert(null);
        seenReqIdsRef.current.clear();
        seenReqReadyRef.current = false;
        seenInviteIdsRef.current.clear();
        seenInviteReadyRef.current = false;
      }
    });
    return unsub;
  }, [showToast]);

  // Keep latest notification prefs/cooldowns readable inside Firestore snapshot callbacks
  React.useEffect(() => {
    inviteCooldownsRef.current = inviteCooldowns;
  }, [inviteCooldowns]);

  React.useEffect(() => {
    blockedIdsRef.current = privSettings?.blockedUserIds || [];
  }, [privSettings?.blockedUserIds]);

  React.useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  React.useEffect(() => {
    vibrationRef.current = vibrationEnabled;
  }, [vibrationEnabled]);

  // Fetch server-controlled seasonal theme status (Cairo + islamic-umalqura)
  React.useEffect(() => {
    let active = true;
    fetchSeasonalStatus().then((status) => {
      if (active) setSeasonalStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleUpdateSeasonalConfig = React.useCallback(
    async (patch: Partial<SeasonalConfig>) => {
      if (!authUser) {
        showToast('سجّل دخولك كأدمن الأول.', 'warning');
        return;
      }
      try {
        const idToken = await authUser.getIdToken();
        const updated = await updateSeasonalConfigOnServer(idToken, patch);
        setSeasonalStatus(updated);
        showToast('تم حفظ إعداد المناسبات على السيرفر!', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'تعذر حفظ إعداد المناسبات.', 'error');
      }
    },
    [authUser, showToast],
  );

  const showIncomingSocialAlert = React.useCallback((next: IncomingSocialAlert) => {
    setIncomingAlert(next);
    if (incomingAlertTimerRef.current) {
      window.clearTimeout(incomingAlertTimerRef.current);
    }
    incomingAlertTimerRef.current = window.setTimeout(() => {
      setIncomingAlert(null);
      incomingAlertTimerRef.current = null;
    }, 12000);
    playSfx('next', mutedRef.current, vibrationRef.current);
  }, []);

  const dismissIncomingAlert = React.useCallback(() => {
    if (incomingAlertTimerRef.current) {
      window.clearTimeout(incomingAlertTimerRef.current);
      incomingAlertTimerRef.current = null;
    }
    setIncomingAlert(null);
  }, []);

  React.useEffect(() => {
    return () => {
      if (incomingAlertTimerRef.current) {
        window.clearTimeout(incomingAlertTimerRef.current);
      }
    };
  }, []);

  // Subscribe to social lists when authenticated
  const uid = authUser?.uid;
  React.useEffect(() => {
    if (!uid) return;
    seenReqIdsRef.current.clear();
    seenReqReadyRef.current = false;
    seenInviteIdsRef.current.clear();
    seenInviteReadyRef.current = false;

    const unsubCooldowns = subscribeMyInviteCooldowns(uid, (map) => {
      inviteCooldownsRef.current = map;
      setInviteCooldowns(map);
    });

    const unsubReq = subscribeIncomingFriendRequests(uid, (list) => {
      setFriendRequests(list);
      const now = Date.now();
      if (!seenReqReadyRef.current) {
        seenReqReadyRef.current = true;
        list.forEach((r) => seenReqIdsRef.current.add(r.id));
      } else {
        const fresh = list.find((r) => !seenReqIdsRef.current.has(r.id));
        list.forEach((r) => seenReqIdsRef.current.add(r.id));
        if (
          fresh &&
          (inviteCooldownsRef.current[fresh.fromUid] || 0) <= now &&
          !blockedIdsRef.current.includes(fresh.fromUid)
        ) {
          showIncomingSocialAlert({ kind: 'friend_request', request: fresh });
        }
      }
      setIncomingAlert((prev) =>
        prev && prev.kind === 'friend_request' && !list.some((r) => r.id === prev.request.id)
          ? null
          : prev,
      );
    });

    const unsubFriends = subscribeFriends(uid, (list) => {
      setFriends(list);
      setProfile((prev) => (prev ? { ...prev, friendsCount: list.length } : prev));
      updateMyPrivateSettings(uid, { friendsCount: list.length }).catch(() => {});
    });

    const unsubInvites = subscribeGameInvites(uid, (list) => {
      setGameInvites(list);
      const now = Date.now();
      if (!seenInviteReadyRef.current) {
        seenInviteReadyRef.current = true;
        list.forEach((i) => seenInviteIdsRef.current.add(i.id));
      } else {
        const fresh = list.find((i) => !seenInviteIdsRef.current.has(i.id));
        list.forEach((i) => seenInviteIdsRef.current.add(i.id));
        if (
          fresh &&
          (inviteCooldownsRef.current[fresh.fromUid] || 0) <= now &&
          !blockedIdsRef.current.includes(fresh.fromUid)
        ) {
          showIncomingSocialAlert({ kind: 'game_invite', invite: fresh });
        }
      }
      setIncomingAlert((prev) =>
        prev && prev.kind === 'game_invite' && !list.some((i) => i.id === prev.invite.id)
          ? null
          : prev,
      );
    });

    return () => {
      unsubCooldowns();
      unsubReq();
      unsubFriends();
      unsubInvites();
    };
  }, [uid, showIncomingSocialAlert]);

  // Live presence tracking (online / busy / offline)
  const isBusyScreen =
    screen === 'room_lobby' ||
    screen === 'online_chat' ||
    screen === 'online_video' ||
    screen === 'offline_question' ||
    screen === 'punishment' ||
    screen === 'snakes_online_lobby' ||
    screen === 'snakes_game' ||
    screen === 'ludo_online_lobby' ||
    screen === 'ludo_game';

  React.useEffect(() => {
    if (!profile) {
      lastPresenceRef.current = null;
      return;
    }
    const nextStatus: PresenceStatus = isBusyScreen ? 'busy' : 'online';
    if (lastPresenceRef.current === nextStatus) return;
    lastPresenceRef.current = nextStatus;
    updateMyProfile(profile.uid, profile.playerCode, {
      isOnline: true,
      presenceStatus: nextStatus,
    }).catch(() => {});
  }, [profile?.uid, profile?.playerCode, isBusyScreen]);

  React.useEffect(() => {
    if (!profile) return;
    const markOffline = () => {
      lastPresenceRef.current = 'offline';
      updateMyProfile(profile.uid, profile.playerCode, {
        isOnline: false,
        presenceStatus: 'offline',
      }).catch(() => {});
    };
    window.addEventListener('pagehide', markOffline);
    window.addEventListener('beforeunload', markOffline);
    return () => {
      window.removeEventListener('pagehide', markOffline);
      window.removeEventListener('beforeunload', markOffline);
    };
  }, [profile?.uid, profile?.playerCode]);

  // Track rooms where the current user was confirmed as a member (to distinguish kick vs initial join)
  const confirmedMemberRoomRef = React.useRef<string | null>(null);
  const voluntaryLeaveRef = React.useRef<string | null>(null);

  const handleKickedFromOnlineRoom = React.useCallback(() => {
    setActiveRoomId(null);
    setRoom(null);
    setRoomPlayers([]);
    setRoomMessages([]);
    confirmedMemberRoomRef.current = null;
    setScreen('home');
    showToast('تم إزالتك من الغرفة بواسطة المضيف.', 'warning');
  }, [showToast]);

  // Subscribe to active online room
  React.useEffect(() => {
    if (!activeRoomId || !uid) return;
    let alive = true;
    const onLost = () => {
      if (!alive) return;
      if (voluntaryLeaveRef.current === activeRoomId) return;
      if (confirmedMemberRoomRef.current === activeRoomId) {
        handleKickedFromOnlineRoom();
      }
    };
    const unsubRoom = subscribeRoom(activeRoomId, (nextRoom) => {
      if (!alive) return;
      setRoom(nextRoom);
      if (nextRoom && (nextRoom.playerUids || []).includes(uid)) {
        confirmedMemberRoomRef.current = activeRoomId;
      } else if (
        confirmedMemberRoomRef.current === activeRoomId &&
        voluntaryLeaveRef.current !== activeRoomId
      ) {
        handleKickedFromOnlineRoom();
      }
    }, onLost);
    const unsubPlayers = subscribeRoomPlayers(activeRoomId, setRoomPlayers, onLost);
    const unsubMsgs = subscribeRoomMessages(activeRoomId, setRoomMessages, onLost);
    return () => {
      alive = false;
      unsubRoom();
      unsubPlayers();
      unsubMsgs();
    };
  }, [activeRoomId, uid, handleKickedFromOnlineRoom]);

  // Auto-transition Truth & Dare Online lobby -> game & chat -> video for ALL players in the room
  React.useEffect(() => {
    if (!activeRoomId || !room || !uid) return;
    if (!(room.playerUids || []).includes(uid)) return;
    if (screen === 'room_lobby' && room.status === 'playing') {
      setScreen(room.mode === 'video' ? 'online_video' : 'online_chat');
    } else if (screen === 'online_chat' && room.status === 'playing' && room.mode === 'video') {
      setScreen('online_video');
    }
  }, [activeRoomId, room?.status, room?.mode, room?.playerUids, uid, screen]);

  // Subscribe to Server-Authoritative Snakes Online Room via SSE + 5s Heartbeat
  const snakesRoomId = snakesRoom?.roomId;
  React.useEffect(() => {
    if (!snakesRoomId || !uid || snakesMode !== 'online') return;
    const es = new EventSource(`/api/snakes/stream/${encodeURIComponent(snakesRoomId)}`);
    es.onmessage = (ev) => {
      try {
        const next = JSON.parse(ev.data) as SnakesRoomState;
        setSnakesRoom(next);
      } catch {
        // Ignore malformed SSE frame
      }
    };
    let lastPingMs: number | undefined;
    const sendHeartbeat = () => {
      const t0 = performance.now();
      fetch('/api/snakes/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: snakesRoomId, uid, pingMs: lastPingMs }),
      })
        .then((r) => {
          if (r.ok) lastPingMs = Math.max(1, Math.round(performance.now() - t0));
        })
        .catch(() => {});
    };
    sendHeartbeat();
    const hb = window.setInterval(sendHeartbeat, 2500);
    return () => {
      es.close();
      window.clearInterval(hb);
    };
  }, [snakesRoomId, uid, snakesMode]);

  // Auto-transition Snakes Online lobby -> game & game -> winner (and handle kicked)
  React.useEffect(() => {
    if (snakesMode !== 'online' || !snakesRoom) return;
    if (uid && (snakesRoom.kickedUids || []).includes(uid)) {
      setSnakesRoom(null);
      setScreen('home');
      showToast('تم إزالتك من الغرفة بواسطة المضيف.', 'warning');
      return;
    }
    if (screen === 'snakes_online_lobby' && snakesRoom.status === 'playing') {
      setScreen('snakes_game');
    } else if (screen === 'snakes_game' && snakesRoom.status === 'finished') {
      const t = window.setTimeout(() => setScreen('snakes_winner'), 1400);
      return () => window.clearTimeout(t);
    }
  }, [snakesMode, snakesRoom?.status, snakesRoom?.kickedUids, uid, screen, showToast]);

  // Snakes Local/AI deterministic dice roll handler
  const handleLocalSnakesRoll = React.useCallback(() => {
    setSnakesLocalState((prev) => {
      if (prev.winnerUid || prev.players.length === 0) return prev;
      const cur = prev.players[prev.currentTurnIdx];
      if (!cur) return prev;
      const roll = Math.floor(Math.random() * 6) + 1;
      const evalRes = applySnakesMove(cur.name, cur.position, cur.consecutiveSixes, roll);
      const nextSeq = prev.moveSeq + 1;
      const nextPlayers = prev.players.map((p, idx) =>
        idx === prev.currentTurnIdx
          ? {
              ...p,
              position: evalRes.finalPos,
              consecutiveSixes: evalRes.nextConsecutiveSixes,
            }
          : p,
      );
      const event: SnakesMoveEvent = {
        seq: nextSeq,
        uid: cur.uid,
        playerName: cur.name,
        roll,
        from: evalRes.from,
        path: evalRes.path,
        finalPos: evalRes.finalPos,
        outcome: evalRes.outcome,
        jumpFrom: evalRes.jumpFrom,
        jumpTo: evalRes.jumpTo,
        messageAr: evalRes.messageAr,
        at: Date.now(),
      };
      const isWin = evalRes.outcome === 'win';
      const nextTurnIdx =
        isWin || evalRes.keepTurn
          ? prev.currentTurnIdx
          : (prev.currentTurnIdx + 1) % prev.players.length;
      return {
        players: nextPlayers,
        currentTurnIdx: nextTurnIdx,
        lastDice: roll,
        lastEvent: event,
        moveSeq: nextSeq,
        winnerUid: isWin ? cur.uid : null,
        winReason: isWin ? 'reached_100' : null,
      };
    });
  }, []);

  // Snakes AI auto-roll after 1 second
  React.useEffect(() => {
    if (screen !== 'snakes_game' || snakesMode !== 'ai') return;
    if (snakesLocalState.winnerUid) {
      const t = window.setTimeout(() => setScreen('snakes_winner'), 1450);
      return () => window.clearTimeout(t);
    }
    const cur = snakesLocalState.players[snakesLocalState.currentTurnIdx];
    if (!cur || cur.uid !== 'ai_bot') return;
    const ev = snakesLocalState.lastEvent;
    const jumpExtra =
      ev && (ev.outcome === 'ladder' || ev.outcome === 'snake') ? 1450 : 0;
    const waitMs = ev ? 1100 + ev.path.length * 430 + jumpExtra : 1100;
    const t = window.setTimeout(() => {
      handleLocalSnakesRoll();
    }, waitMs);
    return () => window.clearTimeout(t);
  }, [
    screen,
    snakesMode,
    snakesLocalState.currentTurnIdx,
    snakesLocalState.moveSeq,
    snakesLocalState.winnerUid,
    snakesLocalState.players,
    snakesLocalState.lastEvent,
    handleLocalSnakesRoll,
  ]);

  // Snakes Local mode winner transition
  React.useEffect(() => {
    if (screen !== 'snakes_game' || snakesMode !== 'local' || !snakesLocalState.winnerUid) return;
    const t = window.setTimeout(() => setScreen('snakes_winner'), 1450);
    return () => window.clearTimeout(t);
  }, [screen, snakesMode, snakesLocalState.winnerUid]);

  // Subscribe to Server-Authoritative Ludo Online Room via SSE + 5s Heartbeat
  const ludoRoomId = ludoRoom?.roomId;
  React.useEffect(() => {
    if (!ludoRoomId || !uid || ludoMode !== 'online') return;
    const es = new EventSource(`/api/ludo/stream/${encodeURIComponent(ludoRoomId)}`);
    es.onmessage = (ev) => {
      try {
        const next = JSON.parse(ev.data) as LudoRoomState;
        setLudoRoom(next);
      } catch {
        // Ignore malformed SSE frame
      }
    };
    let lastPingMs: number | undefined;
    const sendHeartbeat = () => {
      const t0 = performance.now();
      fetch('/api/ludo/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: ludoRoomId, uid, pingMs: lastPingMs }),
      })
        .then((r) => {
          if (r.ok) lastPingMs = Math.max(1, Math.round(performance.now() - t0));
        })
        .catch(() => {});
    };
    sendHeartbeat();
    const hb = window.setInterval(sendHeartbeat, 2500);
    return () => {
      es.close();
      window.clearInterval(hb);
    };
  }, [ludoRoomId, uid, ludoMode]);

  // Auto-transition Ludo Online lobby -> game & game -> winner (and handle kicked)
  React.useEffect(() => {
    if (ludoMode !== 'online' || !ludoRoom) return;
    if (uid && (ludoRoom.kickedUids || []).includes(uid)) {
      setLudoRoom(null);
      setScreen('home');
      showToast('تم إزالتك من الغرفة بواسطة المضيف.', 'warning');
      return;
    }
    if (screen === 'ludo_online_lobby' && ludoRoom.status === 'playing') {
      setScreen('ludo_game');
    } else if (screen === 'ludo_game' && ludoRoom.status === 'finished') {
      const t = window.setTimeout(() => setScreen('ludo_winner'), 1400);
      return () => window.clearTimeout(t);
    }
  }, [ludoMode, ludoRoom?.status, ludoRoom?.kickedUids, uid, screen, showToast]);

  // Ludo Local/AI move & roll helpers
  const executeLocalLudoMove = React.useCallback((pieceIndex: number) => {
    setLudoLocalState((prev) => {
      if (prev.winnerUid || prev.phase !== 'move' || prev.pendingDice === null) return prev;
      const roll = prev.pendingDice;
      const clonedPlayers: LudoPlayer[] = prev.players.map((p) => ({
        ...p,
        pieces: [...p.pieces] as [number, number, number, number],
      }));
      const cur = clonedPlayers[prev.currentTurnIdx];
      if (!cur) return prev;
      const res = applyLudoPieceMove(clonedPlayers, prev.currentTurnIdx, pieceIndex, roll);
      const nextSeq = prev.moveSeq + 1;
      const nextTurnIdx =
        res.won || res.keepTurn
          ? prev.currentTurnIdx
          : (prev.currentTurnIdx + 1) % clonedPlayers.length;
      if (!res.keepTurn) cur.consecutiveSixes = 0;
      const event: LudoMoveEvent = {
        seq: nextSeq,
        uid: cur.uid,
        playerName: cur.name,
        roll,
        pieceIndex,
        fromProgress: res.fromProgress,
        toProgress: res.toProgress,
        captured: res.captured,
        reachedCenter: res.reachedCenter,
        outcome: res.outcome,
        messageAr: res.messageAr,
        at: Date.now(),
      };
      return {
        players: clonedPlayers,
        currentTurnIdx: nextTurnIdx,
        phase: 'roll',
        pendingDice: null,
        movablePieceIndices: [],
        lastDice: roll,
        lastEvent: event,
        moveSeq: nextSeq,
        winnerUid: res.won ? cur.uid : null,
        winReason: res.won ? 'finished_all' : null,
      };
    });
  }, []);

  const handleLocalLudoRoll = React.useCallback(() => {
    setLudoLocalState((prev) => {
      if (prev.winnerUid || prev.phase !== 'roll' || prev.players.length === 0) return prev;
      const clonedPlayers: LudoPlayer[] = prev.players.map((p) => ({
        ...p,
        pieces: [...p.pieces] as [number, number, number, number],
      }));
      const cur = clonedPlayers[prev.currentTurnIdx];
      if (!cur) return prev;
      const roll = Math.floor(Math.random() * 6) + 1;
      const nextSixes = roll === 6 ? cur.consecutiveSixes + 1 : 0;
      const nextSeq = prev.moveSeq + 1;

      if (nextSixes >= 3) {
        cur.consecutiveSixes = 0;
        const nextTurnIdx = (prev.currentTurnIdx + 1) % clonedPlayers.length;
        return {
          ...prev,
          players: clonedPlayers,
          currentTurnIdx: nextTurnIdx,
          phase: 'roll',
          pendingDice: null,
          movablePieceIndices: [],
          lastDice: roll,
          moveSeq: nextSeq,
          lastEvent: {
            seq: nextSeq,
            uid: cur.uid,
            playerName: cur.name,
            roll,
            outcome: 'triple_six',
            messageAr: `${cur.name} رمى 6 تالت مرة ورا بعض.. دوره راح!`,
            at: Date.now(),
          },
        };
      }

      cur.consecutiveSixes = nextSixes;
      const movable = getMovableLudoPieces(cur, roll);
      if (movable.length === 0) {
        cur.consecutiveSixes = 0;
        const nextTurnIdx = (prev.currentTurnIdx + 1) % clonedPlayers.length;
        return {
          ...prev,
          players: clonedPlayers,
          currentTurnIdx: nextTurnIdx,
          phase: 'roll',
          pendingDice: null,
          movablePieceIndices: [],
          lastDice: roll,
          moveSeq: nextSeq,
          lastEvent: {
            seq: nextSeq,
            uid: cur.uid,
            playerName: cur.name,
            roll,
            outcome: 'no_moves',
            messageAr:
              roll === 6
                ? `${cur.name} رمى 6 بس مفيش حركة متاحة`
                : `${cur.name} رمى ${roll}.. مفيش قطعة تتحرك`,
            at: Date.now(),
          },
        };
      }

      // Single movable piece auto-moves immediately!
      if (movable.length === 1) {
        const pieceIndex = movable[0];
        const res = applyLudoPieceMove(clonedPlayers, prev.currentTurnIdx, pieceIndex, roll);
        const nextTurnIdx =
          res.won || res.keepTurn
            ? prev.currentTurnIdx
            : (prev.currentTurnIdx + 1) % clonedPlayers.length;
        if (!res.keepTurn) cur.consecutiveSixes = 0;
        return {
          players: clonedPlayers,
          currentTurnIdx: nextTurnIdx,
          phase: 'roll',
          pendingDice: null,
          movablePieceIndices: [],
          lastDice: roll,
          moveSeq: nextSeq,
          winnerUid: res.won ? cur.uid : null,
          winReason: res.won ? 'finished_all' : null,
          lastEvent: {
            seq: nextSeq,
            uid: cur.uid,
            playerName: cur.name,
            roll,
            pieceIndex,
            fromProgress: res.fromProgress,
            toProgress: res.toProgress,
            captured: res.captured,
            reachedCenter: res.reachedCenter,
            outcome: res.outcome,
            messageAr: res.messageAr,
            at: Date.now(),
          },
        };
      }

      return {
        ...prev,
        players: clonedPlayers,
        phase: 'move',
        pendingDice: roll,
        movablePieceIndices: movable,
        lastDice: roll,
      };
    });
  }, []);

  // Ludo AI auto-roll & smart piece selection
  React.useEffect(() => {
    if (screen !== 'ludo_game' || ludoMode !== 'ai') return;
    if (ludoLocalState.winnerUid) {
      const t = window.setTimeout(() => setScreen('ludo_winner'), 1450);
      return () => window.clearTimeout(t);
    }
    const cur = ludoLocalState.players[ludoLocalState.currentTurnIdx];
    if (!cur || cur.uid !== 'ai_bot') return;
    if (ludoLocalState.phase === 'roll') {
      const t = window.setTimeout(() => handleLocalLudoRoll(), 950);
      return () => window.clearTimeout(t);
    }
    if (ludoLocalState.phase === 'move' && ludoLocalState.pendingDice !== null) {
      const bestIdx = pickBestLudoAIMove(
        ludoLocalState.players,
        ludoLocalState.currentTurnIdx,
        ludoLocalState.pendingDice,
      );
      if (bestIdx >= 0) {
        const t = window.setTimeout(() => executeLocalLudoMove(bestIdx), 650);
        return () => window.clearTimeout(t);
      }
    }
  }, [
    screen,
    ludoMode,
    ludoLocalState.currentTurnIdx,
    ludoLocalState.phase,
    ludoLocalState.pendingDice,
    ludoLocalState.moveSeq,
    ludoLocalState.winnerUid,
    ludoLocalState.players,
    handleLocalLudoRoll,
    executeLocalLudoMove,
  ]);

  // Ludo Local winner transition
  React.useEffect(() => {
    if (screen !== 'ludo_game' || ludoMode !== 'local' || !ludoLocalState.winnerUid) return;
    const t = window.setTimeout(() => setScreen('ludo_winner'), 1450);
    return () => window.clearTimeout(t);
  }, [screen, ludoMode, ludoLocalState.winnerUid]);

  // Countdown timer for punishment screen
  React.useEffect(() => {
    if (screen !== 'punishment' || currentDareSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCurrentDareSeconds((s) => {
        const next = Math.max(0, s - 1);
        if (next <= 5 && next > 0) {
          playSfx('tick', muted, vibrationEnabled);
        } else if (next === 0) {
          playSfx('alert', muted, vibrationEnabled);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [screen, currentDareSeconds, muted, vibrationEnabled]);

  const handleGoogleLogin = async () => {
    try {
      playSfx('tap', muted, vibrationEnabled);
      await signInWithPopup(auth, googleProvider);
      showToast('تم تسجيل الدخول بجوجل بنجاح!', 'success');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
      const isWebView =
        /; wv\)/i.test(ua) ||
        /\bwv\b/i.test(ua) ||
        window.location.protocol === 'file:' ||
        window.location.protocol === 'capacitor:';

      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        showToast('تم إلغاء تسجيل الدخول.', 'warning');
      } else if (code === 'auth/unauthorized-domain') {
        showToast(
          `الدومين (${window.location.hostname || 'غير معروف'}) مش مسموح في Firebase Authentication. ضيفه في Authorized domains.`,
          'error',
        );
      } else if (code === 'auth/network-request-failed') {
        showToast('مشكلة في الاتصال بالإنترنت — اتأكد من النت وحاول تاني.', 'error');
      } else if (
        isWebView ||
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/web-storage-unsupported'
      ) {
        showToast(
          'جوجل بيمنع تسجيل الدخول جوه تطبيق APK (WebView) أو النوافذ المنبثقة. افتح اللعبة من متصفح Chrome أو حوّلها بـ TWA / PWABuilder.',
          'error',
        );
      } else {
        showToast(
          code ? `تعذر تسجيل الدخول (${code}).` : 'تعذر فتح تسجيل الدخول بجوجل.',
          'error',
        );
      }
    }
  };

  const handleSignOut = async () => {
    if (profile) {
      lastPresenceRef.current = 'offline';
      await updateMyProfile(profile.uid, profile.playerCode, {
        isOnline: false,
        presenceStatus: 'offline',
      }).catch(() => {});
    }
    await signOut(auth);
    setActiveRoomId(null);
    setRoom(null);
    setScreen('home');
    showToast('تم تسجيل الخروج.', 'info');
  };

  const isAdult18 =
    profile && typeof profile.isAdult18 === 'boolean' ? profile.isAdult18 : guestIsAdult18;

  React.useEffect(() => {
    if (!isAdult18 && LEVEL_META[difficulty].isAdult) {
      setDifficulty('normal');
    }
  }, [isAdult18, difficulty]);



  const openViewProfile = React.useCallback((target: ViewedProfileData, returnTo: ScreenId) => {
    setViewedProfile(target);
    setViewProfileReturn(returnTo);
    setScreen('view_profile');
    if (authUser && target.uid) {
      fetchPublicUserProfile(target.uid)
        .then((fresh) => {
          if (!fresh) return;
          setViewedProfile((cur) =>
            cur && cur.uid === target.uid
              ? {
                  ...cur,
                  photoUrl: fresh.photoUrl ?? cur.photoUrl,
                  coverUrl: fresh.coverUrl,
                  coverType: fresh.coverType,
                  bio: fresh.bio ?? cur.bio,
                  gender: fresh.gender ?? cur.gender,
                }
              : cur,
          );
        })
        .catch(() => {});
    }
  }, [authUser]);

  const handleUploadProfileCover = React.useCallback(
    async (file: File) => {
      if (!authUser || !profile) {
        showToast('سجّل دخولك الأول عشان تضيف غلاف.', 'warning');
        return;
      }
      try {
        setCoverStatusText('جاري تجهيز وضغط الملف...');
        const prepared = await prepareCoverFile(file);
        setCoverStatusText('جاري الفحص بالذكاء الاصطناعي والرفع...');
        const idToken = await authUser.getIdToken();
        const uploaded = await uploadProfileCoverToServer({
          idToken,
          blob: prepared.blob,
          mimeType: prepared.mimeType,
          duration: prepared.duration,
          frames: prepared.frames,
          previousPublicId: profile.coverPublicId,
          previousType: profile.coverType,
        });
        await updateMyProfile(profile.uid, profile.playerCode, {
          coverUrl: uploaded.coverUrl,
          coverType: uploaded.coverType,
          coverPublicId: uploaded.coverPublicId,
        });
        setProfile((p) =>
          p
            ? {
                ...p,
                coverUrl: uploaded.coverUrl,
                coverType: uploaded.coverType,
                coverPublicId: uploaded.coverPublicId,
              }
            : p,
        );
        showToast('تم نشر غلاف البروفايل بنجاح!', 'success');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'تعذر رفع الغلاف دلوقتي.',
          'error',
        );
      } finally {
        setCoverStatusText(null);
      }
    },
    [authUser, profile, showToast],
  );

  const handleRemoveProfileCover = React.useCallback(async () => {
    if (!authUser || !profile) return;
    try {
      setCoverStatusText('جاري حذف الغلاف...');
      const prevPublicId = profile.coverPublicId;
      const prevType = profile.coverType;
      if (prevPublicId) {
        const idToken = await authUser.getIdToken();
        await deleteProfileCoverOnServer({
          idToken,
          publicId: prevPublicId,
          coverType: prevType,
        });
      }
      await updateMyProfile(profile.uid, profile.playerCode, {
        coverUrl: '',
        coverType: '',
        coverPublicId: '',
      });
      setProfile((p) =>
        p ? { ...p, coverUrl: '', coverType: undefined, coverPublicId: '' } : p,
      );
      showToast('تم حذف الغلاف.', 'info');
    } catch {
      showToast('تعذر حذف الغلاف دلوقتي.', 'error');
    } finally {
      setCoverStatusText(null);
    }
  }, [authUser, profile, showToast]);

  const handleCompleteSignup = async (data: {
    displayName: string;
    gender: GenderType;
    bio: string;
    photoUrl?: string;
    isAdult18: boolean;
  }) => {
    setGuestIsAdult18(data.isAdult18);
    try {
      localStorage.setItem(ADULT_STORAGE_KEY, String(data.isAdult18));
    } catch {
      // Ignore storage error
    }
    if (!data.isAdult18 && LEVEL_META[difficulty].isAdult) {
      setDifficulty('normal');
    }
    if (profile) {
      try {
        await updateMyProfile(profile.uid, profile.playerCode, {
          displayName: data.displayName,
          gender: data.gender,
          bio: data.bio,
          ...(data.photoUrl ? { photoUrl: data.photoUrl } : {}),
          isAdult18: data.isAdult18,
          onboardingComplete: true,
        });
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                displayName: data.displayName,
                gender: data.gender,
                bio: data.bio,
                photoUrl: data.photoUrl || prev.photoUrl,
                isAdult18: data.isAdult18,
                onboardingComplete: true,
              }
            : prev,
        );
        if (authUser) {
          await updateMyPrivateSettings(authUser.uid, {
            isAge18Verified: data.isAdult18,
          }).catch(() => {});
          setPrivSettings((p) => (p ? { ...p, isAge18Verified: data.isAdult18 } : p));
        }
        showToast('تم حفظ حسابك! أهلاً بيك في مفيش هروب.', 'success');
      } catch {
        showToast('تم حفظ الإعدادات محلياً، جرّب تاني بعد شوية.', 'warning');
      }
    } else {
      showToast('تم تأكيد بياناتك للعب الأوفلاين!', 'success');
    }
    setScreen('home');
  };

  const requireConsentAndAuth = (action: () => void) => {
    if (!isAdult18) {
      showToast('الأونلاين للكبار 18+ فقط.', 'warning');
      return;
    }
    if (!authUser || !profile) {
      showToast('سجّل دخولك بجوجل الأول عشان تلعب أونلاين.', 'warning');
      setScreen('signup');
      return;
    }
    if (profile.moderationStatus === 'banned') {
      setScreen('banned');
      return;
    }
    if (profile.moderationStatus === 'suspended_3d' || profile.moderationStatus === 'pending_review') {
      setScreen('suspended');
      return;
    }
    if (!privSettings?.monitoringConsent) {
      setPendingConsentAction(() => action);
      setConsentOpen(true);
      return;
    }
    action();
  };

  const handleAcceptConsent = async () => {
    setConsentOpen(false);
    if (authUser) {
      try {
        await updateMyPrivateSettings(authUser.uid, {
          monitoringConsent: true,
          isAge18Verified: true,
        });
        setPrivSettings((p) => (p ? { ...p, monitoringConsent: true, isAge18Verified: true } : p));
      } catch {
        // Proceed smoothly
      }
    }
    const next = pendingConsentAction;
    setPendingConsentAction(null);
    if (next) next();
  };

  const handleSelectMode = (nextMode: GameMode) => {
    playSfx('tap', muted, vibrationEnabled);
    if (nextMode === 'online' && !isAdult18) {
      showToast('الأونلاين للكبار 18+ فقط.', 'warning');
      return;
    }
    setMode(nextMode);
    if (nextMode === 'online') {
      requireConsentAndAuth(() => setScreen('difficulty'));
    } else {
      setScreen('difficulty');
    }
  };

  // --- OFFLINE GAME HANDLERS ---
  const drawOfflineCard = async (
    type: 'truth' | 'dare',
    playerId: string,
    playerName: string,
    lvl: DifficultyLevel = difficulty,
  ) => {
    setLoadingCard(true);
    if (!playerUsedOfflineRef.current[playerId]) {
      playerUsedOfflineRef.current[playerId] = new Set<string>();
    }
    const card = await fetchGameCard({
      mode: 'offline',
      type,
      level: lvl,
      currentPlayer: playerName,
      playerNames: offlinePlayers.map((p) => p.name),
      usedPrompts: usedOfflinePromptsRef.current,
      playerHistory: playerUsedOfflineRef.current[playerId],
      round: offlineRound,
    });
    usedOfflinePromptsRef.current.add(card.text);
    playerUsedOfflineRef.current[playerId].add(card.text);
    setCurrentCardText(card.text);
    setCurrentCardSource(card.source);
    if (type === 'dare') {
      setCurrentDareSeconds(card.seconds || 45);
    }
    setLoadingCard(false);
  };

  const handleAddOfflinePlayer = (rawName: string): string | null => {
    const clean = rawName.trim();
    if (!clean) return 'اكتب اسم اللاعب الأول.';
    if (offlinePlayers.length >= 10) return 'الحد الأقصى 10 لاعبين في الأوفلاين.';
    if (offlinePlayers.some((p) => p.name === clean)) return 'الاسم ده مضاف قبل كده.';
    const newPlayer: OfflinePlayer = {
      id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: clean,
      color: AVATAR_COLORS[offlinePlayers.length % AVATAR_COLORS.length],
      score: 0,
      skipUsed: false,
      daresDone: 0,
    };
    playSfx('tap', muted, vibrationEnabled);
    setOfflinePlayers((prev) => [...prev, newPlayer]);
    return null;
  };

  const handleRemoveOfflinePlayer = (id: string) => {
    playSfx('tap', muted, vibrationEnabled);
    setOfflinePlayers((prev) => prev.filter((p) => p.id !== id));
  };

  const startOfflineGame = async () => {
    if (offlinePlayers.length < 2) return;
    playSfx('next', muted, vibrationEnabled);
    setOfflineRound(1);
    setOfflineTurnIdx(0);
    setOfflinePlayers((prev) =>
      prev.map((p) => ({ ...p, score: 0, skipUsed: false, daresDone: 0 })),
    );
    setScreen('offline_question');
    await drawOfflineCard('truth', offlinePlayers[0].id, offlinePlayers[0].name, difficulty);
  };

  const advanceOfflineTurn = async (addPoints = 0, completedDare = false) => {
    const current = offlinePlayers[offlineTurnIdx];
    if (current && (addPoints > 0 || completedDare)) {
      setOfflinePlayers((prev) =>
        prev.map((p, idx) =>
          idx === offlineTurnIdx
            ? {
                ...p,
                score: p.score + addPoints,
                daresDone: p.daresDone + (completedDare ? 1 : 0),
              }
            : p,
        ),
      );
    }
    const nextIdx = (offlineTurnIdx + 1) % offlinePlayers.length;
    if (nextIdx === 0) setOfflineRound((r) => r + 1);
    setOfflineTurnIdx(nextIdx);
    const nextPlayer = offlinePlayers[nextIdx];
    setScreen('offline_question');
    playSfx(completedDare ? 'success' : 'next', muted, vibrationEnabled);
    await drawOfflineCard('truth', nextPlayer.id, nextPlayer.name, difficulty);
  };

  const handleOfflineTakeDare = async () => {
    const current = offlinePlayers[offlineTurnIdx];
    if (!current) return;
    playSfx('dare', muted, vibrationEnabled);
    setScreen('punishment');
    await drawOfflineCard('dare', current.id, current.name, difficulty);
  };

  const handleOfflineSkip = async () => {
    const current = offlinePlayers[offlineTurnIdx];
    if (!current || current.skipUsed) return;
    setOfflinePlayers((prev) =>
      prev.map((p, idx) => (idx === offlineTurnIdx ? { ...p, skipUsed: true } : p)),
    );
    showToast(`${current.name} استخدم التخطي الوحيد في اللعبة.`, 'info');
    await advanceOfflineTurn(0, false);
  };

  // --- ONLINE ROOM & GAME HANDLERS ---
  const handleJoinRoomByCode = async (code: string) => {
    if (!isAdult18) {
      showToast('الأونلاين للكبار 18+ فقط.', 'warning');
      return;
    }
    if (!authUser || !profile) {
      showToast('سجّل دخولك بجوجل الأول عشان تدخل غرفة.', 'warning');
      setScreen('signup');
      return;
    }
    const found = await findRoomByCode(code);
    if (!found) {
      showToast('مفيش غرفة بالكود ده — اتأكد من الكود وحاول تاني.', 'warning');
      return;
    }
    if (found.status === 'finished') {
      showToast('الغرفة دي انتهت بالفعل.', 'info');
      return;
    }
    try {
      await joinOnlineRoom(found.roomId, profile);
      voluntaryLeaveRef.current = null;
      confirmedMemberRoomRef.current = found.roomId;
      setActiveRoomId(found.roomId);
      setDifficulty(found.level);
      setMode('online');
      setScreen(
        found.status === 'playing'
          ? found.mode === 'video'
            ? 'online_video'
            : 'online_chat'
          : 'room_lobby',
      );
      showToast(`دخلت غرفة ${found.hostName}!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر الدخول للغرفة.', 'error');
    }
  };

  const handleStartOnlineLobby = async (playType: OnlinePlayType = 'chat', inviteUids: string[] = []) => {
    if (!profile) return;
    const allowedInviteUids = inviteUids.filter((targetUid) => {
      const friend = friends.find((f) => f.uid === targetUid);
      return friend?.presenceStatus !== 'busy';
    });
    if (inviteUids.length > 0 && allowedInviteUids.length === 0) {
      showToast('اللاعب مشغول في لعبة دلوقتي، جرب بعد شوية.', 'warning');
      return;
    }
    try {
      const roomId = await createOnlineRoom(profile, difficulty, playType);
      voluntaryLeaveRef.current = null;
      confirmedMemberRoomRef.current = roomId;
      setActiveRoomId(roomId);
      setMode('online');
      setScreen('room_lobby');
      let sentCount = 0;
      let firstError: string | null = null;
      for (const targetUid of allowedInviteUids.slice(0, 3)) {
        try {
          await sendGameInvite(roomId, profile, targetUid, difficulty, playType);
          sentCount += 1;
        } catch (err) {
          if (!firstError && err instanceof Error) firstError = err.message;
        }
      }
      if (sentCount > 0) {
        showToast(`تم إرسال الدعوة لـ ${sentCount} من صحابك!`, 'success');
      } else if (firstError) {
        showToast(firstError, 'warning');
      }
    } catch {
      showToast('تعذر إنشاء الغرفة دلوقتي.', 'error');
    }
  };

  const handleRespondFriendRequest = async (req: FriendRequest, accept: boolean) => {
    if (!profile) return;
    try {
      await respondFriendRequest(req, accept, profile.uid);
      if (incomingAlert?.kind === 'friend_request' && incomingAlert.request.id === req.id) {
        dismissIncomingAlert();
      }
      showToast(accept ? `بقيتوا صحاب مع ${req.fromName}!` : 'تم رفض الطلب.', accept ? 'success' : 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تنفيذ الطلب دلوقتي.', 'error');
    }
  };

  const handleRespondGameInvite = async (inv: GameInvite, accept: boolean) => {
    if (accept && !isAdult18) {
      showToast('الأونلاين للكبار 18+ فقط.', 'warning');
      return;
    }
    try {
      await respondGameInvite(inv.id, accept);
      if (incomingAlert?.kind === 'game_invite' && incomingAlert.invite.id === inv.id) {
        dismissIncomingAlert();
      }
      if (accept && profile) {
        await joinOnlineRoom(inv.roomId, profile);
        voluntaryLeaveRef.current = null;
        confirmedMemberRoomRef.current = inv.roomId;
        setActiveRoomId(inv.roomId);
        setMode('online');
        setScreen('room_lobby');
        showToast('انضممت للغرفة!', 'success');
      } else if (!accept) {
        showToast('تم رفض الدعوة.', 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر الانضمام للغرفة.', 'error');
    }
  };

  const handleSnoozeUser = async (
    targetUid: string,
    targetName: string,
    dismiss?:
      | { kind: 'friend_request'; req: FriendRequest }
      | { kind: 'game_invite'; inv: GameInvite },
  ) => {
    if (!profile) return;
    try {
      const expiresAtMs = await setInviteCooldown(profile.uid, targetUid, targetName);
      setInviteCooldowns((prev) => ({ ...prev, [targetUid]: expiresAtMs }));
      if (dismiss?.kind === 'friend_request') {
        await respondFriendRequest(dismiss.req, false, profile.uid).catch(() => {});
      } else if (dismiss?.kind === 'game_invite') {
        await respondGameInvite(dismiss.inv.id, false).catch(() => {});
      }
      if (
        (incomingAlert?.kind === 'friend_request' && incomingAlert.request.fromUid === targetUid) ||
        (incomingAlert?.kind === 'game_invite' && incomingAlert.invite.fromUid === targetUid)
      ) {
        dismissIncomingAlert();
      }
      showToast(`تم كتم ${targetName} — مش هيقدر يبعتلك غير بعد 5 دقايق.`, 'warning');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تفعيل الكتم دلوقتي.', 'error');
    }
  };

  const handleClearSnooze = async (targetUid: string, targetName?: string) => {
    if (!profile) return;
    try {
      await clearInviteCooldown(profile.uid, targetUid);
      setInviteCooldowns((prev) => {
        const next = { ...prev };
        delete next[targetUid];
        return next;
      });
      showToast(
        targetName ? `تم إلغاء كتم ${targetName} — يقدر يبعتلك دلوقتي.` : 'تم إلغاء الكتم.',
        'success',
      );
    } catch {
      showToast('تعذر إلغاء الكتم دلوقتي.', 'error');
    }
  };

  const drawOnlineCard = async (targetRoom: OnlineRoom, type: 'truth' | 'dare', turnUid: string) => {
    setLoadingCard(true);
    if (!playerUsedOnlineRef.current[turnUid]) {
      playerUsedOnlineRef.current[turnUid] = new Set<string>();
    }
    const turnPlayer = roomPlayers.find((p) => p.uid === turnUid)?.displayName || profile?.displayName || 'اللاعب';
    const card = await fetchGameCard({
      mode: 'online',
      playType: targetRoom.mode,
      type,
      level: targetRoom.level,
      currentPlayer: turnPlayer,
      playerNames: roomPlayers.map((p) => p.displayName),
      usedPrompts: usedOnlinePromptsRef.current,
      playerHistory: playerUsedOnlineRef.current[turnUid],
      round: targetRoom.round || 1,
    });
    usedOnlinePromptsRef.current.add(card.text);
    playerUsedOnlineRef.current[turnUid].add(card.text);
    await updateRoomState(targetRoom.roomId, {
      status: 'playing',
      currentTurnUid: turnUid,
      currentCardType: type,
      currentCardText: card.text,
      currentCardSource: card.source,
      dareSeconds: card.seconds || 45,
    });
    setCurrentCardText(card.text);
    setCurrentCardSource(card.source);
    if (type === 'dare') setCurrentDareSeconds(card.seconds || 45);
    setLoadingCard(false);
  };

  const skipCurrentOnlineTurn = async () => {
    if (!room || !profile) return;
    const currentIdx = roomPlayers.findIndex((p) => p.uid === room.currentTurnUid);
    const nextIdx = roomPlayers.length > 0 ? (currentIdx + 1) % roomPlayers.length : 0;
    const nextTurnUid = roomPlayers[nextIdx]?.uid || profile.uid;
    await drawOnlineCard(room, 'truth', nextTurnUid);
  };

  const handleModerationViolation = async (
    verdict: string,
    source: 'ai_chat' | 'ai_camera',
    targetRoomId?: string,
  ) => {
    if (!profile) return;
    const decision = await evaluateStrikeOnServer({
      verdict,
      warningCount: localWarningCount,
      severeWarningCount: localSevereCount,
    });

    // Uncertain cases go to human admin review WITHOUT penalizing the player or assigning Black Coin
    if (decision.action === 'review_only') {
      await submitReport({
        reporterUid: profile.uid,
        reportedUid: profile.uid,
        reportedName: profile.displayName,
        roomId: targetRoomId || activeRoomId || undefined,
        reason: 'other',
        details:
          source === 'ai_camera'
            ? 'حالة اشتباه غير مؤكدة من الكاميرا — محولة للمراجعة البشرية بدون عقوبة تلقائية (بدون حفظ أي صورة).'
            : 'حالة اشتباه غير مؤكدة من الشات — محولة للمراجعة البشرية بدون عقوبة تلقائية.',
        source,
      }).catch(() => {});
      showToast(decision.messageAr, 'info');
      return;
    }

    setLocalWarningCount(decision.nextWarningCount);
    setLocalSevereCount(decision.nextSevereCount);

    // Only confirmed violations assign the Black Coin persistently
    await updateMyProfile(profile.uid, profile.playerCode, {
      warningCount: decision.nextWarningCount,
      severeWarningCount: decision.nextSevereCount,
      respectScore: Math.min(profile.respectScore ?? 100, 40),
      reputationBadge: false,
      reputationCoin: 'black',
    }).catch(() => {});
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            warningCount: decision.nextWarningCount,
            severeWarningCount: decision.nextSevereCount,
            respectScore: Math.min(prev.respectScore ?? 100, 40),
            reputationBadge: false,
            reputationCoin: 'black',
          }
        : prev,
    );

    await submitReport({
      reporterUid: profile.uid,
      reportedUid: profile.uid,
      reportedName: profile.displayName,
      roomId: targetRoomId || activeRoomId || undefined,
      reason:
        verdict === 'threat'
          ? 'threat'
          : verdict === 'underage' || verdict === 'underage_risk'
            ? 'underage'
            : verdict === 'nudity' || verdict === 'sexual'
              ? 'nudity'
              : 'profanity',
      details:
        source === 'ai_camera'
          ? 'اشتباه تلقائي من فحص الكاميرا (بدون حفظ أي صورة).'
          : 'تم رصد الرسالة بواسطة فلتر الذكاء الاصطناعي في السيرفر.',
      source,
    }).catch(() => {});

    playSfx('warning', muted, vibrationEnabled);

    if (decision.action === 'warning') {
      setStrikeWarning({
        action: 'warning',
        count: Math.min(3, decision.nextWarningCount),
        messageAr: decision.messageAr,
      });
      return;
    }

    if (decision.action === 'skip_turn') {
      setStrikeWarning({
        action: 'skip_turn',
        count: Math.min(3, decision.nextWarningCount),
        messageAr: decision.messageAr,
      });
      await skipCurrentOnlineTurn().catch(() => {});
      return;
    }

    if (decision.action === 'permanent_ban_review') {
      await handleLeaveOnlineRoom();
      showToast(decision.messageAr, 'warning');
      setScreen('suspended');
      return;
    }

    // suspend_3d or underage_hold
    await handleLeaveOnlineRoom();
    showToast(decision.messageAr, 'error');
    setScreen('suspended');
  };

  const handleStartRoomGame = async () => {
    if (!room || !profile) return;
    if (roomPlayers.length < 2) {
      showToast('لازم يكون فيه من 2 لـ 4 لاعبين عشان تبدأ الأونلاين.', 'warning');
      return;
    }
    if (roomPlayers.length > 4) {
      showToast('الحد الأقصى في الأونلاين 4 لاعبين فقط.', 'warning');
      return;
    }
    const firstTurn = roomPlayers[0]?.uid || profile.uid;
    playSfx('next', muted, vibrationEnabled);
    await drawOnlineCard(room, 'truth', firstTurn);
    if (room.mode === 'video') {
      setScreen('online_video');
    } else {
      setScreen('online_chat');
    }
  };

  const handleSendRoomChat = async (text: string) => {
    if (!room || !profile) return;
    setSendingMsg(true);
    const recentContext = roomMessages.slice(-6).map((m) => `${m.senderName}: ${m.text}`);
    const mod = await moderateChatMessage(text, recentContext);
    if (!mod.allowed) {
      await handleModerationViolation(mod.verdict, 'ai_chat', room.roomId);
      setSendingMsg(false);
      return;
    }
    await postRoomMessage(room.roomId, profile, text, 'chat');
    setSendingMsg(false);
  };

  const handleOnlineAnswered = async () => {
    if (!room || !profile) return;
    const currentIdx = roomPlayers.findIndex((p) => p.uid === room.currentTurnUid);
    const nextIdx = roomPlayers.length > 0 ? (currentIdx + 1) % roomPlayers.length : 0;
    const nextTurnUid = roomPlayers[nextIdx]?.uid || profile.uid;
    const currentP = roomPlayers[currentIdx];
    if (currentP) {
      await updateRoomPlayer(room.roomId, currentP.uid, { score: (currentP.score || 0) + 10 });
    }
    const nextPoints = (profile.points || 0) + 10;
    const nextGames = (profile.gamesPlayed || 0) + 1;
    const prevCoin = getReputationCoin(profile);
    const shouldAwardGold =
      prevCoin === 'none' &&
      nextGames >= GOLD_COIN_MIN_GAMES &&
      (profile.warningCount || 0) === 0 &&
      (profile.severeWarningCount || 0) === 0 &&
      (profile.moderationStatus || 'active') === 'active' &&
      (profile.respectScore ?? 100) >= 60;

    await updateMyProfile(profile.uid, profile.playerCode, {
      points: nextPoints,
      gamesPlayed: nextGames,
      ...(shouldAwardGold ? { reputationBadge: true, reputationCoin: 'gold' as const } : {}),
    }).catch(() => {});
    setProfile((p) =>
      p
        ? {
            ...p,
            points: nextPoints,
            gamesPlayed: nextGames,
            ...(shouldAwardGold ? { reputationBadge: true, reputationCoin: 'gold' as const } : {}),
          }
        : p,
    );
    if (shouldAwardGold) {
      showToast('مبروك! كسبت عملة الاحترام الذهبية بعد 5 ألعاب نظيفة!', 'success');
    }
    playSfx('success', muted, vibrationEnabled);
    await drawOnlineCard(room, 'truth', nextTurnUid);
  };

  const handleOnlineTakeDare = async () => {
    if (!room) return;
    playSfx('dare', muted, vibrationEnabled);
    // Keep both active player and observer right on online_chat/online_video so the observer sees the exact dare text!
    await drawOnlineCard(room, 'dare', room.currentTurnUid);
  };

  const handleOnlineSkip = async () => {
    if (!room || !profile) return;
    const myP = roomPlayers.find((p) => p.uid === profile.uid);
    if (!myP || myP.skipUsed || room.currentTurnUid !== profile.uid) return;
    playSfx('tap', muted, vibrationEnabled);
    await updateRoomPlayer(room.roomId, profile.uid, { skipUsed: true });
    showToast('استخدمت التخطي الوحيد في اللعبة — جالك سؤال جديد!', 'info');
    await drawOnlineCard(room, 'truth', profile.uid);
  };

  const handleOnlineDareDone = async () => {
    if (!room || !profile) return;
    await updateMyProfile(profile.uid, profile.playerCode, {
      daresCompleted: (profile.daresCompleted || 0) + 1,
      points: (profile.points || 0) + 15,
    }).catch(() => {});
    setProfile((p) =>
      p ? { ...p, daresCompleted: p.daresCompleted + 1, points: p.points + 15 } : p,
    );
    await handleOnlineAnswered();
    if (screen === 'punishment') {
      setScreen(room.mode === 'video' ? 'online_video' : 'online_chat');
    }
  };

  // --- SNAKES & LADDERS HANDLERS ---
  const startSnakesAiGame = () => {
    playSfx('next', muted, vibrationEnabled);
    setSnakesMode('ai');
    setSnakesLocalState({
      players: [
        {
          uid: profile?.uid || 'me_local',
          name: profile?.displayName || 'أنت',
          color: SNAKES_PLAYER_COLORS[0],
          position: 0,
          consecutiveSixes: 0,
          connected: true,
          disconnectedAt: null,
          left: false,
          cameraEnabled: false,
          micEnabled: false,
        },
        {
          uid: 'ai_bot',
          name: 'الكمبيوتر',
          color: SNAKES_PLAYER_COLORS[1],
          position: 0,
          consecutiveSixes: 0,
          connected: true,
          disconnectedAt: null,
          left: false,
          cameraEnabled: false,
          micEnabled: false,
        },
      ],
      currentTurnIdx: 0,
      lastDice: null,
      lastEvent: null,
      moveSeq: 0,
      winnerUid: null,
      winReason: null,
    });
    setScreen('snakes_game');
  };

  const startSnakesLocalGame = () => {
    playSfx('next', muted, vibrationEnabled);
    setSnakesMode('local');
    setSnakesLocalState({
      players: snakesLocalPlayers.map((p, idx) => ({
        uid: `local_${idx}`,
        name: p.name.trim() || `لاعب ${idx + 1}`,
        color: p.color,
        position: 0,
        consecutiveSixes: 0,
        connected: true,
        disconnectedAt: null,
        left: false,
        cameraEnabled: false,
        micEnabled: false,
      })),
      currentTurnIdx: 0,
      lastDice: null,
      lastEvent: null,
      moveSeq: 0,
      winnerUid: null,
      winReason: null,
    });
    setScreen('snakes_game');
  };

  const handleCreateSnakesOnlineRoom = async () => {
    if (!isAdult18) {
      showToast('الأونلاين للكبار 18+ فقط.', 'warning');
      return;
    }
    if (!authUser || !profile) {
      showToast('سجّل دخولك بجوجل الأول عشان تلعب أونلاين.', 'warning');
      setScreen('signup');
      return;
    }
    setSnakesCreating(true);
    try {
      // Create companion Firestore room purely for WebRTC signaling & friend invites
      const signalRoomId = await createOnlineRoom(profile, 'normal', 'video').catch(() => undefined);
      const res = await fetch('/api/snakes/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostUid: profile.uid,
          hostName: profile.displayName,
          hostPhoto: profile.photoUrl,
          hostCode: profile.playerCode,
          hostCoin: getReputationCoin(profile),
          targetCount: snakesTargetCount,
          signalRoomId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر إنشاء الغرفة.');
      setSnakesMode('online');
      setSnakesRoom(data as SnakesRoomState);
      setScreen('snakes_online_lobby');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إنشاء غرفة السلم والتعبان.', 'error');
    } finally {
      setSnakesCreating(false);
    }
  };

  const handleJoinSnakesByCode = async (code: string) => {
    if (!isAdult18) {
      showToast('الأونلاين للكبار 18+ فقط.', 'warning');
      return;
    }
    if (!authUser || !profile) {
      showToast('سجّل دخولك بجوجل الأول.', 'warning');
      setScreen('signup');
      return;
    }
    try {
      const lookRes = await fetch(`/api/snakes/by-code/${encodeURIComponent(code)}`);
      const lookData = await lookRes.json();
      if (!lookRes.ok) throw new Error(lookData.error || 'مفيش غرفة بالكود ده.');
      const joinRes = await fetch('/api/snakes/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: lookData.roomId,
          uid: profile.uid,
          name: profile.displayName,
          photoUrl: profile.photoUrl,
          playerCode: profile.playerCode,
          reputationCoin: getReputationCoin(profile),
        }),
      });
      const joined = await joinRes.json();
      if (!joinRes.ok) throw new Error(joined.error || 'تعذر الدخول للغرفة.');
      setSnakesMode('online');
      setSnakesRoom(joined as SnakesRoomState);
      setScreen(joined.status === 'playing' ? 'snakes_game' : 'snakes_online_lobby');
      showToast('دخلت غرفة السلم والتعبان!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر الدخول للغرفة.', 'error');
    }
  };

  const handleStartSnakesOnline = async () => {
    if (!snakesRoom || !profile) return;
    try {
      const res = await fetch('/api/snakes/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: snakesRoom.roomId, uid: profile.uid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر بدء اللعبة.');
      setSnakesRoom(data as SnakesRoomState);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر بدء اللعبة.', 'error');
    }
  };

  const handleRollSnakesOnline = async () => {
    if (!snakesRoom || !profile) return;
    try {
      const res = await fetch('/api/snakes/roll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: snakesRoom.roomId, uid: profile.uid }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.error) showToast(data.error, 'warning');
        return;
      }
      if (data.room) setSnakesRoom(data.room as SnakesRoomState);
    } catch {
      showToast('حصلت مشكلة في الاتصال بالسيرفر.', 'warning');
    }
  };

  const handleLeaveSnakesOnline = async () => {
    if (snakesRoom && profile) {
      await fetch('/api/snakes/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: snakesRoom.roomId, uid: profile.uid }),
      }).catch(() => {});
    }
    setSnakesRoom(null);
    setScreen('home');
  };

  // --- LUDO HANDLERS ---
  const startLudoAiGame = () => {
    playSfx('next', muted, vibrationEnabled);
    setLudoMode('ai');
    setLudoLocalState({
      players: [
        {
          uid: profile?.uid || 'me_local',
          name: profile?.displayName || 'أنت',
          house: 'blue',
          color: LUDO_HOUSE_META.blue.hex,
          pieces: [0, 0, 0, 0],
          consecutiveSixes: 0,
          connected: true,
          disconnectedAt: null,
          left: false,
          cameraEnabled: false,
          micEnabled: false,
        },
        {
          uid: 'ai_bot',
          name: 'الكمبيوتر',
          house: 'green',
          color: LUDO_HOUSE_META.green.hex,
          pieces: [0, 0, 0, 0],
          consecutiveSixes: 0,
          connected: true,
          disconnectedAt: null,
          left: false,
          cameraEnabled: false,
          micEnabled: false,
        },
      ],
      currentTurnIdx: 0,
      phase: 'roll',
      pendingDice: null,
      movablePieceIndices: [],
      lastDice: null,
      lastEvent: null,
      moveSeq: 0,
      winnerUid: null,
      winReason: null,
    });
    setScreen('ludo_game');
  };

  const startLudoLocalGame = () => {
    playSfx('next', muted, vibrationEnabled);
    setLudoMode('local');
    const order = LUDO_HOUSE_ORDER_FOR_COUNT[Math.max(2, Math.min(4, ludoLocalPlayers.length))];
    setLudoLocalState({
      players: ludoLocalPlayers.map((p, idx) => {
        const house = order[idx];
        return {
          uid: `local_${idx}`,
          name: p.name.trim() || `لاعب ${idx + 1}`,
          house,
          color: LUDO_HOUSE_META[house].hex,
          pieces: [0, 0, 0, 0],
          consecutiveSixes: 0,
          connected: true,
          disconnectedAt: null,
          left: false,
          cameraEnabled: false,
          micEnabled: false,
        };
      }),
      currentTurnIdx: 0,
      phase: 'roll',
      pendingDice: null,
      movablePieceIndices: [],
      lastDice: null,
      lastEvent: null,
      moveSeq: 0,
      winnerUid: null,
      winReason: null,
    });
    setScreen('ludo_game');
  };

  const handleCreateLudoOnlineRoom = async () => {
    if (!isAdult18) {
      showToast('الأونلاين للكبار 18+ فقط.', 'warning');
      return;
    }
    if (!authUser || !profile) {
      showToast('سجّل دخولك بجوجل الأول عشان تلعب أونلاين.', 'warning');
      setScreen('signup');
      return;
    }
    setLudoCreating(true);
    try {
      const signalRoomId = await createOnlineRoom(profile, 'normal', 'video').catch(() => undefined);
      const res = await fetch('/api/ludo/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostUid: profile.uid,
          hostName: profile.displayName,
          hostPhoto: profile.photoUrl,
          hostCode: profile.playerCode,
          hostCoin: getReputationCoin(profile),
          targetCount: ludoTargetCount,
          signalRoomId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر إنشاء الغرفة.');
      setLudoMode('online');
      setLudoRoom(data as LudoRoomState);
      setScreen('ludo_online_lobby');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إنشاء غرفة اللودو.', 'error');
    } finally {
      setLudoCreating(false);
    }
  };

  const handleJoinLudoByCode = async (code: string) => {
    if (!isAdult18) {
      showToast('الأونلاين للكبار 18+ فقط.', 'warning');
      return;
    }
    if (!authUser || !profile) {
      showToast('سجّل دخولك بجوجل الأول.', 'warning');
      setScreen('signup');
      return;
    }
    try {
      const lookRes = await fetch(`/api/ludo/by-code/${encodeURIComponent(code)}`);
      const lookData = await lookRes.json();
      if (!lookRes.ok) throw new Error(lookData.error || 'مفيش غرفة بالكود ده.');
      const joinRes = await fetch('/api/ludo/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId: lookData.roomId,
          uid: profile.uid,
          name: profile.displayName,
          photoUrl: profile.photoUrl,
          playerCode: profile.playerCode,
          reputationCoin: getReputationCoin(profile),
        }),
      });
      const joined = await joinRes.json();
      if (!joinRes.ok) throw new Error(joined.error || 'تعذر الدخول للغرفة.');
      setLudoMode('online');
      setLudoRoom(joined as LudoRoomState);
      setScreen(joined.status === 'playing' ? 'ludo_game' : 'ludo_online_lobby');
      showToast('دخلت غرفة اللودو!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر الدخول للغرفة.', 'error');
    }
  };

  const handleStartLudoOnline = async () => {
    if (!ludoRoom || !profile) return;
    try {
      const res = await fetch('/api/ludo/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: ludoRoom.roomId, uid: profile.uid }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر بدء اللعبة.');
      setLudoRoom(data as LudoRoomState);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر بدء اللعبة.', 'error');
    }
  };

  const handleRollLudoOnline = async () => {
    if (!ludoRoom || !profile) return;
    try {
      const res = await fetch('/api/ludo/roll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: ludoRoom.roomId, uid: profile.uid }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.error) showToast(data.error, 'warning');
        return;
      }
      if (data.room) setLudoRoom(data.room as LudoRoomState);
    } catch {
      showToast('حصلت مشكلة في الاتصال بالسيرفر.', 'warning');
    }
  };

  const handleMoveLudoOnline = async (pieceIndex: number) => {
    if (!ludoRoom || !profile) return;
    try {
      const res = await fetch('/api/ludo/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: ludoRoom.roomId, uid: profile.uid, pieceIndex }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.error) showToast(data.error, 'warning');
        return;
      }
      if (data.room) setLudoRoom(data.room as LudoRoomState);
    } catch {
      showToast('حصلت مشكلة في الاتصال بالسيرفر.', 'warning');
    }
  };

  const handleLeaveLudoOnline = async () => {
    if (ludoRoom && profile) {
      await fetch('/api/ludo/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: ludoRoom.roomId, uid: profile.uid }),
      }).catch(() => {});
    }
    setLudoRoom(null);
    setScreen('home');
  };

  const handleLeaveOnlineRoom = async () => {
    if (activeRoomId && uid) {
      voluntaryLeaveRef.current = activeRoomId;
      await leaveOnlineRoom(activeRoomId, uid);
    }
    confirmedMemberRoomRef.current = null;
    setActiveRoomId(null);
    setRoom(null);
    setRoomPlayers([]);
    setRoomMessages([]);
    setScreen('home');
  };

  const handleOpenReportFrom = (from: ScreenId, initialDetails = '') => {
    setReportReturnScreen(from);
    setReportInitialDetails(initialDetails);
    setScreen('report');
  };

  const handleSubmitReport = async (
    target: RoomPlayer,
    reason: ReportReason,
    details: string,
  ) => {
    if (!profile) {
      showToast('تم إرسال البلاغ وحظره.', 'success');
      setScreen('home');
      return;
    }
    await submitReport({
      reporterUid: profile.uid,
      reportedUid: target.uid,
      reportedName: target.displayName,
      roomId: activeRoomId || undefined,
      reason,
      details,
      source: 'user',
    });
    await blockUser(profile.uid, target.uid).catch(() => {});
    setPrivSettings((p) =>
      p
        ? { ...p, blockedUserIds: Array.from(new Set([...(p.blockedUserIds || []), target.uid])) }
        : p,
    );
    await handleLeaveOnlineRoom();
    showToast('تم إرسال البلاغ وحظر المستخدم والخروج من الغرفة.', 'success');
  };

  const handleAppeal = async (message: string) => {
    if (!profile) return;
    await submitAppeal({
      user: profile,
      moderationStatus:
        profile.moderationStatus === 'banned'
          ? 'banned'
          : profile.moderationStatus === 'pending_review'
            ? 'pending_review'
            : 'suspended_3d',
      message,
    });
    showToast('تم إرسال الاعتراض لمراجعة الإدارة.', 'success');
  };

  const handleOpenAdmin = async () => {
    setScreen('admin');
    try {
      const data = await loadAdminQueue();
      setAdminReports(data.reports);
      setAdminAppeals(data.appeals);
      setAdminUsers(data.users || []);
    } catch {
      showToast('تعذر تحميل قائمة المراجعة.', 'error');
    }
  };

  const currentOfflinePlayer = offlinePlayers[offlineTurnIdx] || offlinePlayers[0];
  const isOnlineProtectedScreen =
    screen === 'room_lobby' ||
    screen === 'online_chat' ||
    screen === 'online_video' ||
    screen === 'report' ||
    screen === 'view_profile' ||
    screen === 'snakes_online_lobby' ||
    (screen === 'snakes_game' && snakesMode === 'online') ||
    screen === 'ludo_online_lobby' ||
    (screen === 'ludo_game' && ludoMode === 'online');

  const desktopNavItems: Array<{ id: ScreenId; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'الرئيسية', icon: <Home className="w-4 h-4" /> },
    { id: 'difficulty', label: 'صراحة وعقاب', icon: <Play className="w-4 h-4" /> },
    { id: 'snakes_menu', label: 'السلم والتعبان', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'ludo_menu', label: 'لودو', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'friends', label: 'أصدقائي', icon: <Users className="w-4 h-4" /> },
    { id: 'profile', label: 'بروفايلي', icon: <UserIcon className="w-4 h-4" /> },
    { id: 'report', label: 'الإبلاغ', icon: <Flag className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen app-bg flex flex-col lg:flex-row text-white" dir="rtl">
      {/* Desktop Navigation Rail (keeps desktop 1440px viewport balanced & navigable) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 shrink-0 border-l border-white/10 bg-[#120724]/80 backdrop-blur-xl p-6 justify-between">
        <div>
          <div className="flex items-center gap-3 mb-8">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg shrink-0"
              style={{
                background: 'linear-gradient(135deg, #FF3D81 0%, #8B5CF6 100%)',
                transform: 'rotate(-6deg)',
              }}
            >
              <span className="text-xl font-black text-white" style={{ transform: 'rotate(6deg)' }} dir="ltr">
                ?!
              </span>
            </div>
            <div>
              <h2 className="text-xl font-black text-white leading-none">مفيش هروب</h2>
              <p className="text-[11px] text-white/55 mt-1">اللهجة المصرية</p>
            </div>
          </div>

          <nav className="space-y-1.5">
            {desktopNavItems.map((item) => {
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    const go = () => {
                      if (item.id === 'friends' && !authUser) {
                        showToast('سجّل دخولك بجوجل للوصول لقائمة الأصدقاء.', 'warning');
                        setScreen('profile');
                        return;
                      }
                      setScreen(item.id);
                    };
                    if (item.id === screen) return;
                    if (screen === 'room_lobby' || screen === 'online_chat' || screen === 'online_video') {
                      requestLeave('هتطلع من الغرفة الحالية، متأكد؟', () => {
                        handleLeaveOnlineRoom().then(go);
                      });
                      return;
                    }
                    if (screen === 'snakes_online_lobby' || (screen === 'snakes_game' && snakesMode === 'online')) {
                      requestLeave('هتطلع من لعبة السلم والتعبان الحالية؟', () => {
                        handleLeaveSnakesOnline().then(go);
                      });
                      return;
                    }
                    if (screen === 'ludo_online_lobby' || (screen === 'ludo_game' && ludoMode === 'online')) {
                      requestLeave('هتطلع من لعبة اللودو الحالية؟', () => {
                        handleLeaveLudoOnline().then(go);
                      });
                      return;
                    }
                    if (
                      screen === 'offline_question' ||
                      screen === 'punishment' ||
                      screen === 'snakes_game' ||
                      screen === 'ludo_game'
                    ) {
                      requestLeave('هتطلع من الدور الحالي، متأكد؟', go);
                      return;
                    }
                    go();
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition ${
                    active
                      ? 'btn-gradient-primary text-white'
                      : 'text-white/70 hover:text-white hover:bg-white/6'
                  }`}
                >
                  {item.icon}
                  <span className="flex-1 text-right">{item.label}</span>
                  {item.id === 'friends' && friendRequests.length + gameInvites.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#FF3D81] text-white text-[11px] font-black tabular-nums leading-none">
                      {friendRequests.length + gameInvites.length}
                    </span>
                  )}
                </button>
              );
            })}

            {isAdmin && (
              <button
                type="button"
                onClick={handleOpenAdmin}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition ${
                  screen === 'admin'
                    ? 'bg-rose-600 text-white'
                    : 'text-rose-300 hover:bg-rose-500/15'
                }`}
              >
                <ShieldAlert className="w-4 h-4" />
                <span>لوحة الأدمن</span>
              </button>
            )}
          </nav>

          <div className="mt-8 p-4 rounded-2xl bg-amber-500/10 border border-amber-400/25 space-y-2">
            <div className="flex items-center gap-2">
              <GoldenCoinBadge size="xs" variant="gold" />
              <span className="text-xs font-extrabold text-amber-200">العملة الذهبية</span>
            </div>
            <p className="text-[11px] text-amber-100/80 leading-relaxed">
              تُمنح تلقائياً بعد 5 ألعاب نظيفة بدون أي تحذير أو مخالفة.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <GoldenCoinBadge size="xs" variant="black" />
              <span className="text-xs font-extrabold text-rose-300">العملة السوداء</span>
            </div>
            <p className="text-[11px] text-white/70 leading-relaxed">
              تظهر للحسابات اللي عليها تحذيرات أو مخالفات سلوكية.
            </p>
          </div>
        </div>

        <div className="space-y-3 pt-6 border-t border-white/10">
          <div className="flex items-center gap-2 text-xs text-white/60">
            <Sparkles className="w-4 h-4 text-[#FF3D81]" />
            <span>2000+ سؤال و2000+ عقاب أوفلاين</span>
          </div>
          {profile ? (
            <div className="flex items-center gap-2.5 text-xs">
              <span className="font-bold text-white truncate">{profile.displayName}</span>
              {getReputationCoin(profile) !== 'none' && (
                <GoldenCoinBadge
                  size="xs"
                  variant={getReputationCoin(profile) === 'black' ? 'black' : 'gold'}
                />
              )}
              <span className="text-white/45 mr-auto tabular-nums" dir="ltr">{profile.playerCode}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full h-10 rounded-xl btn-gradient-primary text-xs font-extrabold text-white"
            >
              تسجيل الدخول بجوجل
            </button>
          )}
        </div>
      </aside>

      {/* Main App Stage */}
      <main className="flex-1 flex items-center justify-center lg:py-6 lg:px-8 min-h-screen">
        <div
          key={screen}
          className="w-full min-h-screen lg:min-h-[760px] lg:max-h-[860px] lg:h-[88vh] lg:max-w-[440px] lg:rounded-[38px] lg:border lg:border-white/12 lg:shadow-[0_30px_90px_-20px_rgba(0,0,0,0.85)] app-bg flex flex-col overflow-y-auto animate-screen-enter relative"
        >
          <AntiCaptureShield active={isOnlineProtectedScreen}>
            {screen === 'signup' && (
              <SignupScreen
                profile={profile}
                isSignedIn={Boolean(authUser)}
                onGoogleLogin={handleGoogleLogin}
                onComplete={handleCompleteSignup}
                onSkipToOffline={() => setScreen('home')}
              />
            )}

            {screen === 'home' && (
              <HomeScreen
                profile={profile}
                isSignedIn={Boolean(authUser)}
                onSelectMode={handleSelectMode}
                onOpenProfile={() => setScreen('profile')}
                onOpenFriends={() => {
                  if (!authUser) {
                    showToast('سجّل دخولك بجوجل الأول.', 'warning');
                    setScreen('signup');
                    return;
                  }
                  openFriendsFrom('home');
                }}
                onOpenSettings={() => setSettingsOpen(true)}
                onGoogleLogin={handleGoogleLogin}
                onOpenSnakes={() => {
                  playSfx('tap', muted, vibrationEnabled);
                  setScreen('snakes_menu');
                }}
                onOpenLudo={() => {
                  playSfx('tap', muted, vibrationEnabled);
                  setScreen('ludo_menu');
                }}
                incomingInvitesCount={gameInvites.length + friendRequests.length}
              />
            )}

            {screen === 'difficulty' && (
              <DifficultyScreen
                selected={difficulty}
                mode={mode}
                isAdult18={isAdult18}
                onSelect={(lvl) => {
                  playSfx('tap', muted, vibrationEnabled);
                  setDifficulty(lvl);
                }}
                onStart={() => {
                  if (mode === 'offline') {
                    setScreen('offline_players');
                  } else {
                    requireConsentAndAuth(() => handleStartOnlineLobby('chat'));
                  }
                }}
                onJoinRoomByCode={handleJoinRoomByCode}
                onBack={() => setScreen('home')}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}

          {screen === 'offline_players' && (
            <OfflinePlayersScreen
              players={offlinePlayers}
              onAddPlayer={handleAddOfflinePlayer}
              onRemovePlayer={handleRemoveOfflinePlayer}
              onStartGame={startOfflineGame}
              onBack={() => setScreen('difficulty')}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}

          {screen === 'offline_question' && currentOfflinePlayer && (
            <OfflineQuestionScreen
              round={offlineRound}
              player={currentOfflinePlayer}
              level={difficulty}
              questionText={currentCardText}
              questionSource={currentCardSource}
              loading={loadingCard}
              onAnswered={() => advanceOfflineTurn(10, false)}
              onTakeDare={handleOfflineTakeDare}
              onSkip={handleOfflineSkip}
              onQuit={() => requestLeave('هتطلع من الدور الحالي وتوقف اللعبة؟', () => setScreen('home'))}
              onOpenScoreboard={() => setScoreboardOpen(true)}
              onBack={() =>
                requestLeave('هتطلع من الدور الحالي وترجع لقائمة اللاعبين؟', () =>
                  setScreen('offline_players'),
                )
              }
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}

          {screen === 'punishment' && (
            <PunishmentScreen
              playerName={
                mode === 'online'
                  ? roomPlayers.find((p) => p.uid === room?.currentTurnUid)?.displayName ||
                    profile?.displayName ||
                    'اللاعب'
                  : currentOfflinePlayer?.name || 'اللاعب'
              }
              dareText={currentCardText}
              secondsLeft={currentDareSeconds}
              isOnline={mode === 'online'}
              confirmCount={mode === 'online' ? 1 : undefined}
              neededConfirms={mode === 'online' ? Math.max(1, roomPlayers.length - 1) : undefined}
              onDone={() => {
                if (mode === 'online') {
                  handleOnlineDareDone();
                } else {
                  advanceOfflineTurn(15, true);
                }
              }}
              onQuit={() => {
                if (mode === 'online') {
                  requestLeave('هتطلع من الدور والغرفة الحالية؟', () => {
                    handleLeaveOnlineRoom();
                  });
                } else {
                  requestLeave('هتطلع من الدور الحالي وتوقف اللعبة؟', () => setScreen('home'));
                }
              }}
              onReport={mode === 'online' ? () => handleOpenReportFrom('punishment') : undefined}
              onBack={() => {
                if (mode === 'online') {
                  setScreen(room?.mode === 'video' ? 'online_video' : 'online_chat');
                } else {
                  setScreen('offline_question');
                }
              }}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}

          {screen === 'profile' && (
            <ProfileScreen
              profile={profile}
              isSignedIn={Boolean(authUser)}
              isAdmin={isAdmin}
              friendsCount={friends.length}
              onlineFriendsCount={
                friends.filter((f) => (f.presenceStatus || (f.isOnline ? 'online' : 'offline')) !== 'offline').length
              }
              onGoogleLogin={handleGoogleLogin}
              onSignOut={handleSignOut}
              onSaveProfile={async (name, color, bio) => {
                if (!profile) return;
                await updateMyProfile(profile.uid, profile.playerCode, {
                  displayName: name,
                  avatarColor: color,
                  ...(bio !== undefined ? { bio } : {}),
                });
                setProfile((p) =>
                  p
                    ? {
                        ...p,
                        displayName: name,
                        avatarColor: color,
                        ...(bio !== undefined ? { bio } : {}),
                      }
                    : p,
                );
                showToast('تم حفظ تعديلات البروفايل!', 'success');
              }}
              onChangePhoto={async (dataUrl) => {
                if (!profile) return;
                await updateMyProfile(profile.uid, profile.playerCode, { photoUrl: dataUrl });
                setProfile((p) => (p ? { ...p, photoUrl: dataUrl } : p));
                showToast('تم تغيير صورة البروفايل!', 'success');
              }}
              onRemovePhoto={async () => {
                if (!profile) return;
                await updateMyProfile(profile.uid, profile.playerCode, { photoUrl: '' });
                setProfile((p) => (p ? { ...p, photoUrl: '' } : p));
                showToast('تم مسح صورة البروفايل.', 'info');
              }}
              onChangeCover={handleUploadProfileCover}
              onRemoveCover={handleRemoveProfileCover}
              coverStatusText={coverStatusText}
              onOpenFriends={() => openFriendsFrom('profile')}
              onOpenInvite={() => setScreen('invite')}
              onOpenAdmin={handleOpenAdmin}
              onBack={() => setScreen('home')}
              onOpenSettings={() => setSettingsOpen(true)}
              onCopyId={(code) => {
                navigator.clipboard?.writeText(code).catch(() => {});
                showToast(`اتنسخ الـ ID: ${code}`, 'success');
              }}
            />
          )}

          {screen === 'view_profile' && viewedProfile && (
            <ViewProfileScreen
              player={viewedProfile}
              isFriend={friends.some((f) => f.uid === viewedProfile.uid)}
              onAddFriend={async () => {
                if (!profile) {
                  showToast('سجّل دخولك بجوجل الأول.', 'warning');
                  return;
                }
                try {
                  await sendFriendRequest(profile, {
                    uid: viewedProfile.uid,
                    displayName: viewedProfile.displayName,
                    playerCode: viewedProfile.playerCode || '#PL-00000',
                    avatarColor: viewedProfile.avatarColor,
                    photoUrl: viewedProfile.photoUrl,
                    gender: viewedProfile.gender,
                    bio: viewedProfile.bio,
                    reputationBadge: viewedProfile.reputationBadge,
                    reputationCoin: viewedProfile.reputationCoin,
                    isOnline: Boolean(viewedProfile.isOnline),
                  });
                  showToast(`تم إرسال طلب صداقة لـ ${viewedProfile.displayName}.`, 'success');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'تعذر إرسال طلب الصداقة.', 'warning');
                }
              }}
              onRemoveFriend={async () => {
                if (!profile) return;
                await removeFriend(profile.uid, viewedProfile.uid);
                showToast(`تم حذف ${viewedProfile.displayName} من الأصدقاء.`, 'info');
              }}
              onInviteToPlay={async () => {
                const friend = friends.find((f) => f.uid === viewedProfile.uid);
                if (friend?.presenceStatus === 'busy' || viewedProfile.presenceStatus === 'busy') {
                  showToast('اللاعب مشغول في لعبة دلوقتي، جرب بعد شوية.', 'warning');
                  return;
                }
                requireConsentAndAuth(() => handleStartOnlineLobby('chat', [viewedProfile.uid]));
              }}
              onReport={() => handleOpenReportFrom('view_profile')}
              onReportCover={() =>
                handleOpenReportFrom(
                  'view_profile',
                  `إبلاغ عن ${viewedProfile.coverType === 'video' ? 'فيديو' : 'صورة'} غلاف البروفايل.`,
                )
              }
              onBlock={async () => {
                if (!profile) return;
                await blockUser(profile.uid, viewedProfile.uid);
                await removeFriend(profile.uid, viewedProfile.uid).catch(() => {});
                setPrivSettings((p) =>
                  p
                    ? {
                        ...p,
                        blockedUserIds: Array.from(new Set([...(p.blockedUserIds || []), viewedProfile.uid])),
                      }
                    : p,
                );
                showToast(`تم حظر ${viewedProfile.displayName}.`, 'warning');
                setScreen(viewProfileReturn);
              }}
              onBack={() => setScreen(viewProfileReturn)}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}

          {screen === 'invite' && (
            <InviteFriendScreen
              incomingInvites={gameInvites}
              onSearchCode={findPlayerByCode}
              onJoinRoomByCode={handleJoinRoomByCode}
              onViewProfile={(target) => openViewProfile(target, 'invite')}
              onSendInvite={async (target: PlayerCodeLookup) => {
                if (!profile) return;
                if (target.presenceStatus === 'busy') {
                  showToast('اللاعب مشغول في لعبة دلوقتي، جرب بعد شوية.', 'warning');
                  return;
                }
                let rId = activeRoomId;
                if (!rId) {
                  rId = await createOnlineRoom(profile, difficulty, 'chat');
                  voluntaryLeaveRef.current = null;
                  confirmedMemberRoomRef.current = rId;
                  setActiveRoomId(rId);
                }
                try {
                  await sendGameInvite(rId, profile, target.uid, difficulty, room?.mode || 'chat');
                  showToast(`اتبعتت دعوة لـ ${target.displayName}!`, 'success');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'تعذر إرسال الدعوة.', 'warning');
                }
              }}
              onRespondInvite={handleRespondGameInvite}
              onBack={() => setScreen('profile')}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}

          {screen === 'friends' && (
            <FriendsScreen
              friends={friends}
              friendRequests={friendRequests}
              gameInvites={gameInvites}
              onRespondGameInvite={handleRespondGameInvite}
              inviteCooldowns={inviteCooldowns}
              onSnoozeUser={handleSnoozeUser}
              onClearSnooze={handleClearSnooze}
              blockedIds={privSettings?.blockedUserIds || []}
              onViewFriendProfile={(f) => openViewProfile(f, 'friends')}
              onAddByCode={async (code) => {
                if (!profile) return;
                const found = await findPlayerByCode(code);
                if (!found) {
                  showToast('مفيش لاعب بالـ ID ده.', 'warning');
                  return;
                }
                if (found.uid === profile.uid) {
                  showToast('ده الـ ID بتاعك إنت!', 'warning');
                  return;
                }
                try {
                  await sendFriendRequest(profile, found);
                  showToast(`تم إرسال طلب صداقة لـ ${found.displayName}.`, 'success');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'تعذر إرسال طلب الصداقة.', 'warning');
                }
              }}
              onRespondRequest={handleRespondFriendRequest}
              onRemoveFriend={async (friendUid) => {
                if (!profile) return;
                await removeFriend(profile.uid, friendUid);
                showToast('تم حذف الصديق.', 'info');
              }}
              onBlockFriend={async (targetUid, name) => {
                if (!profile) return;
                await blockUser(profile.uid, targetUid);
                await removeFriend(profile.uid, targetUid).catch(() => {});
                setPrivSettings((p) =>
                  p
                    ? { ...p, blockedUserIds: Array.from(new Set([...(p.blockedUserIds || []), targetUid])) }
                    : p,
                );
                showToast(`تم حظر ${name}.`, 'warning');
              }}
              onUnblockUser={async (targetUid) => {
                if (!profile) return;
                await unblockUser(profile.uid, targetUid);
                setPrivSettings((p) =>
                  p
                    ? { ...p, blockedUserIds: (p.blockedUserIds || []).filter((id) => id !== targetUid) }
                    : p,
                );
                showToast('تم فك الحظر.', 'success');
              }}
              onPlayWithFriends={async (uids) => {
                requireConsentAndAuth(() => handleStartOnlineLobby('chat', uids));
              }}
              onJoinRoomByCode={handleJoinRoomByCode}
              activeRoomCode={room && profile && activeRoomId ? room.roomCode : undefined}
              onBackToRoom={
                room && profile && activeRoomId
                  ? () => setScreen('room_lobby')
                  : undefined
              }
              onInviteToActiveRoom={
                room && profile && activeRoomId
                  ? async (friend) => {
                      try {
                        await sendGameInvite(room.roomId, profile, friend.uid, room.level, room.mode);
                        showToast(`اتبعتت دعوة لـ ${friend.displayName} للغرفة!`, 'success');
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'تعذر إرسال الدعوة.', 'warning');
                      }
                    }
                  : undefined
              }
              onBack={() => {
                if (friendsReturnScreen === 'room_lobby' && room && activeRoomId) {
                  setScreen('room_lobby');
                } else {
                  setScreen(friendsReturnScreen === 'friends' ? 'home' : friendsReturnScreen);
                }
              }}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}

          {screen === 'room_lobby' && room && profile && (
            <RoomLobbyScreen
              room={room}
              players={roomPlayers}
              myUid={profile.uid}
              onViewPlayerProfile={(pl) => openViewProfile(pl, 'room_lobby')}
              onInviteByCode={async (code) => {
                const found = await findPlayerByCode(code);
                if (!found) {
                  showToast('مفيش لاعب بالـ ID ده.', 'warning');
                  return;
                }
                if (found.presenceStatus === 'busy') {
                  showToast('اللاعب مشغول في لعبة دلوقتي، جرب بعد شوية.', 'warning');
                  return;
                }
                try {
                  await sendGameInvite(room.roomId, profile, found.uid, room.level, room.mode);
                  showToast(`اتبعتت دعوة لـ ${found.displayName}.`, 'success');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'تعذر إرسال الدعوة.', 'warning');
                }
              }}
              onToggleMode={async (nextMode) => {
                await updateRoomState(room.roomId, { mode: nextMode });
              }}
              onToggleAdultConsent={async () => {
                const list = new Set(room.adultConsentUids || []);
                if (list.has(profile.uid)) list.delete(profile.uid);
                else list.add(profile.uid);
                await updateRoomState(room.roomId, { adultConsentUids: Array.from(list) });
              }}
              onStartRoomGame={handleStartRoomGame}
              onKickPlayer={async (targetUid, targetName) => {
                if (!room || !profile || room.hostUid !== profile.uid) return;
                try {
                  const remaining = roomPlayers.filter((p) => p.uid !== targetUid);
                  const nextTurn =
                    room.currentTurnUid === targetUid ? remaining[0]?.uid || profile.uid : undefined;
                  await kickOnlineRoomPlayer(room.roomId, targetUid, nextTurn);
                  showToast(`تم إزالة ${targetName} من الغرفة.`, 'info');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'تعذر إزالة اللاعب.', 'error');
                }
              }}
              onLeaveRoom={() =>
                requestLeave('هتطلع من غرفة اللعب الحالية؟', () => {
                  handleLeaveOnlineRoom();
                })
              }
              onOpenSettings={() => setSettingsOpen(true)}
              onOpenFriends={() => openFriendsFrom('room_lobby')}
            />
          )}

          {screen === 'online_chat' && room && profile && (
            <OnlineChatScreen
              room={room}
              players={roomPlayers}
              messages={roomMessages}
              myUid={profile.uid}
              loadingCard={loadingCard}
              sendingMsg={sendingMsg}
              onViewPlayerProfile={(pl) => openViewProfile(pl, 'online_chat')}
              onSendMessage={handleSendRoomChat}
              onAnswered={handleOnlineAnswered}
              onTakeDare={handleOnlineTakeDare}
              onSkip={handleOnlineSkip}
              onDareDone={handleOnlineDareDone}
              onSwitchToVideo={() => {
                updateRoomState(room.roomId, { mode: 'video' }).catch(() => {});
                setScreen('online_video');
              }}
              onOpenReport={() => handleOpenReportFrom('online_chat')}
              onQuit={() =>
                requestLeave('هتطلع من الدور والغرفة الحالية؟', () => {
                  handleLeaveOnlineRoom();
                })
              }
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}

          {screen === 'online_video' && room && profile && (
            <OnlineVideoScreen
              room={room}
              players={roomPlayers}
              myUid={profile.uid}
              loadingCard={loadingCard}
              onViewPlayerProfile={(pl) => openViewProfile(pl, 'online_video')}
              onAnswered={handleOnlineAnswered}
              onTakeDare={handleOnlineTakeDare}
              onSkip={handleOnlineSkip}
              onDareDone={handleOnlineDareDone}
              onOpenReport={() => handleOpenReportFrom('online_video')}
              onQuit={() =>
                requestLeave('هتقطع المكالمة وتطلع من الغرفة الحالية؟', () => {
                  handleLeaveOnlineRoom();
                })
              }
              onToggleMedia={(cameraEnabled, micEnabled) => {
                updateRoomPlayer(room.roomId, profile.uid, { cameraEnabled, micEnabled }).catch(() => {});
              }}
              onSafetyIncident={async (verdict, reasonAr) => {
                showToast(reasonAr || 'تم تفعيل الحماية وتغبيش الفيديو.', 'warning');
                await handleModerationViolation(verdict, 'ai_camera', room.roomId);
              }}
            />
          )}

          {/* ================= SNAKES & LADDERS SCREENS ================= */}
          {screen === 'snakes_menu' && (
            <SnakesMenuScreen
              onSelectMode={(next) => {
                playSfx('tap', muted, vibrationEnabled);
                if (next === 'ai') {
                  startSnakesAiGame();
                } else if (next === 'local') {
                  setSnakesMode('local');
                  setScreen('snakes_local_setup');
                } else {
                  if (!isAdult18) {
                    showToast('الأونلاين للكبار 18+ فقط.', 'warning');
                    return;
                  }
                  requireConsentAndAuth(() => {
                    setSnakesMode('online');
                    setScreen('snakes_online_count');
                  });
                }
              }}
              onBack={() => setScreen('home')}
            />
          )}

          {screen === 'snakes_local_setup' && (
            <SnakesLocalSetupScreen
              players={snakesLocalPlayers}
              onChangePlayers={setSnakesLocalPlayers}
              onStart={startSnakesLocalGame}
              onBack={() => setScreen('snakes_menu')}
            />
          )}

          {screen === 'snakes_online_count' && (
            <SnakesOnlineCountScreen
              selectedCount={snakesTargetCount}
              onSelectCount={(c) => {
                playSfx('tap', muted, vibrationEnabled);
                setSnakesTargetCount(c);
              }}
              onCreateLobby={handleCreateSnakesOnlineRoom}
              onJoinByCode={handleJoinSnakesByCode}
              creating={snakesCreating}
              onBack={() => setScreen('snakes_menu')}
            />
          )}

          {screen === 'snakes_online_lobby' && snakesRoom && profile && (
            <SnakesOnlineLobbyScreen
              room={snakesRoom}
              myUid={profile.uid}
              onInviteByCode={async (code) => {
                const found = await findPlayerByCode(code);
                if (!found) {
                  showToast('مفيش لاعب بالـ ID ده.', 'warning');
                  return;
                }
                if (found.presenceStatus === 'busy') {
                  showToast('اللاعب مشغول في لعبة دلوقتي، جرب بعد شوية.', 'warning');
                  return;
                }
                try {
                  if (snakesRoom.signalRoomId) {
                    await sendGameInvite(
                      snakesRoom.signalRoomId,
                      profile,
                      found.uid,
                      'normal',
                      'video',
                    );
                  }
                  showToast(
                    `اتبعتت دعوة لـ ${found.displayName}! شاركه كود الغرفة: ${snakesRoom.roomCode}`,
                    'success',
                  );
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'تعذر إرسال الدعوة.', 'warning');
                }
              }}
              onOpenFriends={() => openFriendsFrom('snakes_online_lobby')}
              onKickPlayer={async (targetUid, targetName) => {
                if (!snakesRoom || !profile || snakesRoom.hostUid !== profile.uid) return;
                try {
                  const res = await fetch('/api/snakes/kick', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      roomId: snakesRoom.roomId,
                      uid: profile.uid,
                      targetUid,
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok) throw new Error(data.error || 'تعذر إزالة اللاعب.');
                  if (data.room) setSnakesRoom(data.room as SnakesRoomState);
                  showToast(`تم إزالة ${targetName} من الغرفة.`, 'info');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'تعذر إزالة اللاعب.', 'error');
                }
              }}
              onStartGame={handleStartSnakesOnline}
              onLeave={() =>
                requestLeave('هتطلع من غرفة السلم والتعبان؟', () => {
                  void handleLeaveSnakesOnline();
                })
              }
            />
          )}

          {screen === 'snakes_game' && (
            <SnakesGameScreen
              mode={snakesMode}
              players={snakesMode === 'online' ? snakesRoom?.players || [] : snakesLocalState.players}
              currentTurnIdx={
                snakesMode === 'online'
                  ? snakesRoom?.currentTurnIdx ?? 0
                  : snakesLocalState.currentTurnIdx
              }
              lastDice={
                snakesMode === 'online' ? snakesRoom?.lastDice ?? null : snakesLocalState.lastDice
              }
              lastEvent={
                snakesMode === 'online'
                  ? snakesRoom?.lastEvent ?? null
                  : snakesLocalState.lastEvent
              }
              turnDeadline={snakesMode === 'online' ? snakesRoom?.turnDeadline : undefined}
              myUid={
                snakesMode === 'local'
                  ? snakesLocalState.players[snakesLocalState.currentTurnIdx]?.uid || 'local_0'
                  : profile?.uid || 'me_local'
              }
              signalRoomId={snakesMode === 'online' ? snakesRoom?.signalRoomId : undefined}
              muted={muted}
              vibrationEnabled={vibrationEnabled}
              onRoll={
                snakesMode === 'online' ? handleRollSnakesOnline : handleLocalSnakesRoll
              }
              onToggleMedia={
                snakesMode === 'online' && snakesRoom && profile
                  ? (cameraEnabled, micEnabled) => {
                      fetch('/api/snakes/media', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          roomId: snakesRoom.roomId,
                          uid: profile.uid,
                          cameraEnabled,
                          micEnabled,
                        }),
                      }).catch(() => {});
                    }
                  : undefined
              }
              onOpenReport={
                snakesMode === 'online' ? () => handleOpenReportFrom('snakes_game') : undefined
              }
              onSafetyIncident={
                snakesMode === 'online'
                  ? async (verdict, reasonAr) => {
                      showToast(reasonAr || 'تم تفعيل الحماية وتغبيش الفيديو.', 'warning');
                      await handleModerationViolation(
                        verdict,
                        'ai_camera',
                        snakesRoom?.signalRoomId,
                      );
                    }
                  : undefined
              }
              onLeave={() => {
                if (snakesMode === 'online') {
                  requestLeave('هتطلع من لعبة السلم والتعبان وتنسحب؟', () => {
                    void handleLeaveSnakesOnline();
                  });
                } else {
                  requestLeave('هتطلع من اللعبة الحالية؟', () => setScreen('snakes_menu'));
                }
              }}
            />
          )}

          {screen === 'snakes_winner' && (
            <SnakesWinnerScreen
              players={snakesMode === 'online' ? snakesRoom?.players || [] : snakesLocalState.players}
              winnerUid={
                snakesMode === 'online'
                  ? snakesRoom?.winnerUid ?? null
                  : snakesLocalState.winnerUid
              }
              winReason={
                snakesMode === 'online'
                  ? snakesRoom?.winReason
                  : snakesLocalState.winReason
              }
              onPlayAgain={() => {
                if (snakesMode === 'ai') {
                  startSnakesAiGame();
                } else if (snakesMode === 'local') {
                  startSnakesLocalGame();
                } else if (snakesRoom) {
                  fetch('/api/snakes/rematch', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ roomId: snakesRoom.roomId }),
                  })
                    .then((r) => r.json())
                    .then((data) => {
                      if (data?.roomId) {
                        setSnakesRoom(data as SnakesRoomState);
                        setScreen('snakes_game');
                      } else {
                        showToast('محتاجين لاعبين على الأقل لإعادة اللعب.', 'warning');
                        setScreen('snakes_online_count');
                      }
                    })
                    .catch(() => setScreen('snakes_online_count'));
                } else {
                  setScreen('snakes_menu');
                }
              }}
              onGoHome={() => {
                if (snakesMode === 'online') {
                  void handleLeaveSnakesOnline();
                } else {
                  setScreen('home');
                }
              }}
            />
          )}

          {/* ================= LUDO SCREENS ================= */}
          {screen === 'ludo_menu' && (
            <LudoMenuScreen
              onSelectMode={(next) => {
                playSfx('tap', muted, vibrationEnabled);
                if (next === 'ai') {
                  startLudoAiGame();
                } else if (next === 'local') {
                  setLudoMode('local');
                  setScreen('ludo_local_setup');
                } else {
                  if (!isAdult18) {
                    showToast('الأونلاين للكبار 18+ فقط.', 'warning');
                    return;
                  }
                  requireConsentAndAuth(() => {
                    setLudoMode('online');
                    setScreen('ludo_online_count');
                  });
                }
              }}
              onBack={() => setScreen('home')}
            />
          )}

          {screen === 'ludo_local_setup' && (
            <LudoLocalSetupScreen
              players={ludoLocalPlayers}
              onChangePlayers={setLudoLocalPlayers}
              onStart={startLudoLocalGame}
              onBack={() => setScreen('ludo_menu')}
            />
          )}

          {screen === 'ludo_online_count' && (
            <LudoOnlineCountScreen
              selectedCount={ludoTargetCount}
              onSelectCount={(c) => {
                playSfx('tap', muted, vibrationEnabled);
                setLudoTargetCount(c);
              }}
              onCreateLobby={handleCreateLudoOnlineRoom}
              onJoinByCode={handleJoinLudoByCode}
              creating={ludoCreating}
              onBack={() => setScreen('ludo_menu')}
            />
          )}

          {screen === 'ludo_online_lobby' && ludoRoom && profile && (
            <LudoOnlineLobbyScreen
              room={ludoRoom}
              myUid={profile.uid}
              onInviteByCode={async (code) => {
                const found = await findPlayerByCode(code);
                if (!found) {
                  showToast('مفيش لاعب بالـ ID ده.', 'warning');
                  return;
                }
                if (found.presenceStatus === 'busy') {
                  showToast('اللاعب مشغول في لعبة دلوقتي، جرب بعد شوية.', 'warning');
                  return;
                }
                try {
                  if (ludoRoom.signalRoomId) {
                    await sendGameInvite(
                      ludoRoom.signalRoomId,
                      profile,
                      found.uid,
                      'normal',
                      'video',
                    );
                  }
                  showToast(
                    `اتبعتت دعوة لـ ${found.displayName}! شاركه كود الغرفة: ${ludoRoom.roomCode}`,
                    'success',
                  );
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'تعذر إرسال الدعوة.', 'warning');
                }
              }}
              onOpenFriends={() => openFriendsFrom('ludo_online_lobby')}
              onKickPlayer={async (targetUid, targetName) => {
                if (!ludoRoom || !profile || ludoRoom.hostUid !== profile.uid) return;
                try {
                  const res = await fetch('/api/ludo/kick', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      roomId: ludoRoom.roomId,
                      uid: profile.uid,
                      targetUid,
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok) throw new Error(data.error || 'تعذر إزالة اللاعب.');
                  if (data.room) setLudoRoom(data.room as LudoRoomState);
                  showToast(`تم إزالة ${targetName} من الغرفة.`, 'info');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'تعذر إزالة اللاعب.', 'error');
                }
              }}
              onStartGame={handleStartLudoOnline}
              onLeave={() =>
                requestLeave('هتطلع من غرفة اللودو؟', () => {
                  void handleLeaveLudoOnline();
                })
              }
            />
          )}

          {screen === 'ludo_game' && (
            <LudoGameScreen
              mode={ludoMode}
              players={ludoMode === 'online' ? ludoRoom?.players || [] : ludoLocalState.players}
              currentTurnIdx={
                ludoMode === 'online'
                  ? ludoRoom?.currentTurnIdx ?? 0
                  : ludoLocalState.currentTurnIdx
              }
              phase={
                ludoMode === 'online'
                  ? ludoRoom?.phase || 'roll'
                  : ludoLocalState.phase
              }
              movablePieceIndices={
                ludoMode === 'online'
                  ? ludoRoom?.movablePieceIndices || []
                  : ludoLocalState.movablePieceIndices
              }
              lastDice={
                ludoMode === 'online' ? ludoRoom?.lastDice ?? null : ludoLocalState.lastDice
              }
              lastEvent={
                ludoMode === 'online' ? ludoRoom?.lastEvent ?? null : ludoLocalState.lastEvent
              }
              turnDeadline={ludoMode === 'online' ? ludoRoom?.turnDeadline : undefined}
              myUid={
                ludoMode === 'local'
                  ? ludoLocalState.players[ludoLocalState.currentTurnIdx]?.uid || 'local_0'
                  : profile?.uid || 'me_local'
              }
              signalRoomId={ludoMode === 'online' ? ludoRoom?.signalRoomId : undefined}
              muted={muted}
              vibrationEnabled={vibrationEnabled}
              onRoll={ludoMode === 'online' ? handleRollLudoOnline : handleLocalLudoRoll}
              onSelectPiece={
                ludoMode === 'online' ? handleMoveLudoOnline : executeLocalLudoMove
              }
              onToggleMedia={
                ludoMode === 'online' && ludoRoom && profile
                  ? (cameraEnabled, micEnabled) => {
                      fetch('/api/ludo/media', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          roomId: ludoRoom.roomId,
                          uid: profile.uid,
                          cameraEnabled,
                          micEnabled,
                        }),
                      }).catch(() => {});
                    }
                  : undefined
              }
              onOpenReport={
                ludoMode === 'online' ? () => handleOpenReportFrom('ludo_game') : undefined
              }
              onSafetyIncident={
                ludoMode === 'online'
                  ? async (verdict, reasonAr) => {
                      showToast(reasonAr || 'تم تفعيل الحماية وتغبيش الفيديو.', 'warning');
                      await handleModerationViolation(
                        verdict,
                        'ai_camera',
                        ludoRoom?.signalRoomId,
                      );
                    }
                  : undefined
              }
              onLeave={() => {
                if (ludoMode === 'online') {
                  requestLeave('هتطلع من لعبة اللودو وتنسحب؟', () => {
                    void handleLeaveLudoOnline();
                  });
                } else {
                  requestLeave('هتطلع من اللعبة الحالية؟', () => setScreen('ludo_menu'));
                }
              }}
            />
          )}

          {screen === 'ludo_winner' && (
            <LudoWinnerScreen
              players={ludoMode === 'online' ? ludoRoom?.players || [] : ludoLocalState.players}
              winnerUid={
                ludoMode === 'online' ? ludoRoom?.winnerUid ?? null : ludoLocalState.winnerUid
              }
              winReason={
                ludoMode === 'online' ? ludoRoom?.winReason : ludoLocalState.winReason
              }
              onPlayAgain={() => {
                if (ludoMode === 'ai') {
                  startLudoAiGame();
                } else if (ludoMode === 'local') {
                  startLudoLocalGame();
                } else if (ludoRoom) {
                  fetch('/api/ludo/rematch', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ roomId: ludoRoom.roomId }),
                  })
                    .then((r) => r.json())
                    .then((data) => {
                      if (data?.roomId) {
                        setLudoRoom(data as LudoRoomState);
                        setScreen('ludo_game');
                      } else {
                        showToast('محتاجين لاعبين على الأقل لإعادة اللعب.', 'warning');
                        setScreen('ludo_online_count');
                      }
                    })
                    .catch(() => setScreen('ludo_online_count'));
                } else {
                  setScreen('ludo_menu');
                }
              }}
              onGoHome={() => {
                if (ludoMode === 'online') {
                  void handleLeaveLudoOnline();
                } else {
                  setScreen('home');
                }
              }}
            />
          )}

          {screen === 'report' && (
            <ReportScreen
              targets={(() => {
                const others = roomPlayers.filter((p) => p.uid !== profile?.uid);
                if (
                  reportReturnScreen === 'view_profile' &&
                  viewedProfile &&
                  viewedProfile.uid !== profile?.uid &&
                  !others.some((p) => p.uid === viewedProfile.uid)
                ) {
                  return [
                    {
                      uid: viewedProfile.uid,
                      displayName: viewedProfile.displayName,
                      playerCode: viewedProfile.playerCode || '#PL-00000',
                      avatarColor: viewedProfile.avatarColor,
                      photoUrl: viewedProfile.photoUrl,
                      gender: viewedProfile.gender,
                      bio: viewedProfile.bio,
                      reputationBadge: viewedProfile.reputationBadge,
                      reputationCoin: viewedProfile.reputationCoin,
                      ready: true,
                      score: 0,
                      skipUsed: false,
                      adultConsent: true,
                    },
                    ...others,
                  ];
                }
                return others;
              })()}
              initialDetails={reportInitialDetails}
              onSubmitReport={handleSubmitReport}
              onQuitWithoutReport={async () => {
                requestLeave('هتطلع من الغرفة بدون إرسال بلاغ؟', () => {
                  handleLeaveOnlineRoom();
                });
              }}
              onBack={() => setScreen(reportReturnScreen)}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}

          {screen === 'suspended' && (
            <SuspendedScreen
              onAppeal={handleAppeal}
              onPlayOffline={() => {
                setMode('offline');
                setScreen('difficulty');
              }}
            />
          )}

          {screen === 'banned' && (
            <BannedScreen
              onAppeal={handleAppeal}
              onPlayOffline={() => {
                setMode('offline');
                setScreen('difficulty');
              }}
            />
          )}

          {screen === 'admin' && (
            <AdminPanelScreen
              reports={adminReports}
              appeals={adminAppeals}
              users={adminUsers}
              seasonalStatus={seasonalStatus}
              onUpdateSeasonalConfig={handleUpdateSeasonalConfig}
              onRefresh={handleOpenAdmin}
              onSetUserStatus={async (targetUid, status) => {
                await adminSetUserStatus(targetUid, status, status === 'active');
                showToast(
                  status === 'active'
                    ? 'تم فتح الحساب وإعادة تفعيله.'
                    : status === 'suspended_3d'
                      ? 'تم إيقاف الحساب 3 أيام.'
                      : 'تم قفل الحساب نهائياً.',
                  status === 'active' ? 'success' : status === 'suspended_3d' ? 'warning' : 'error',
                );
                handleOpenAdmin();
              }}
              onSetUserCoin={async (targetUid, coin) => {
                const nextStatus = coin === 'black' ? 'warned' : 'active';
                await adminSetUserStatus(targetUid, nextStatus, coin === 'gold', coin);
                showToast(
                  coin === 'gold'
                    ? 'تم منح اللاعب العملة الذهبية.'
                    : coin === 'black'
                      ? 'تم منح اللاعب العملة السوداء.'
                      : 'تم سحب العملة من الحساب.',
                  coin === 'gold' ? 'success' : 'warning',
                );
                handleOpenAdmin();
              }}
              onActionReport={async (rep, action) => {
                if (action === 'suspend_3d') {
                  await adminSetUserStatus(rep.reportedUid, 'suspended_3d', false, 'black');
                  await adminUpdateReportStatus(rep.id, 'action_taken');
                  showToast('تم إيقاف الحساب 3 أيام ومنحه العملة السوداء.', 'warning');
                } else if (action === 'ban') {
                  await adminSetUserStatus(rep.reportedUid, 'banned', false, 'black');
                  await adminUpdateReportStatus(rep.id, 'action_taken');
                  showToast('تم قفل الحساب نهائياً ومنحه العملة السوداء.', 'error');
                } else if (action === 'restore_coin') {
                  await adminSetUserStatus(rep.reportedUid, 'active', true, 'gold');
                  await adminUpdateReportStatus(rep.id, 'reviewed');
                  showToast('تم تفعيل الحساب ومنحه العملة الذهبية.', 'success');
                } else {
                  await adminUpdateReportStatus(rep.id, 'dismissed');
                  showToast('تم تجاهل البلاغ.', 'info');
                }
                handleOpenAdmin();
              }}
              onActionAppeal={async (appItem, approve) => {
                await adminUpdateAppealStatus(appItem.id, approve ? 'approved' : 'rejected');
                if (approve) {
                  await adminSetUserStatus(appItem.userUid, 'active', true);
                }
                showToast(approve ? 'تم قبول الاعتراض ورفع الإيقاف.' : 'تم رفض الاعتراض.', approve ? 'success' : 'info');
                handleOpenAdmin();
              }}
              onBack={() => setScreen('profile')}
            />
          )}
          </AntiCaptureShield>
        </div>
      </main>

      {/* Seasonal Atmosphere & Lightweight Opening Fireworks */}
      <SeasonalOverlay
        season={seasonalStatus?.activeEvent || null}
        enabled={seasonalEffectsEnabled}
        muted={muted}
        isHomeScreen={screen === 'home'}
        isGameplayScreen={
          screen === 'online_video' ||
          screen === 'online_chat' ||
          screen === 'snakes_game' ||
          screen === 'ludo_game'
        }
      />

      {/* Modals & Toasts */}
      <IncomingSocialNotification
        alert={incomingAlert}
        onAccept={() => {
          if (!incomingAlert) return;
          if (incomingAlert.kind === 'friend_request') {
            void handleRespondFriendRequest(incomingAlert.request, true);
          } else {
            void handleRespondGameInvite(incomingAlert.invite, true);
          }
        }}
        onReject={() => {
          if (!incomingAlert) return;
          if (incomingAlert.kind === 'friend_request') {
            void handleRespondFriendRequest(incomingAlert.request, false);
          } else {
            void handleRespondGameInvite(incomingAlert.invite, false);
          }
        }}
        onSnooze={() => {
          if (!incomingAlert) return;
          if (incomingAlert.kind === 'friend_request') {
            void handleSnoozeUser(incomingAlert.request.fromUid, incomingAlert.request.fromName, {
              kind: 'friend_request',
              req: incomingAlert.request,
            });
          } else {
            void handleSnoozeUser(incomingAlert.invite.fromUid, incomingAlert.invite.fromName, {
              kind: 'game_invite',
              inv: incomingAlert.invite,
            });
          }
        }}
        onClose={dismissIncomingAlert}
      />
      <ToastBanner toast={incomingAlert ? null : toast} onClose={() => setToast(null)} />

      <MonitoringConsentModal
        open={consentOpen}
        onAccept={handleAcceptConsent}
        onDecline={() => {
          setConsentOpen(false);
          setPendingConsentAction(null);
        }}
      />

      <CameraWarningModal
        open={cameraWarningOpen}
        onAccept={() => {
          setCameraWarningOpen(false);
          const next = pendingCameraAction;
          setPendingCameraAction(null);
          if (next) next();
        }}
        onBack={() => {
          setCameraWarningOpen(false);
          setPendingCameraAction(null);
        }}
      />

      <StrikeWarningModal
        warning={strikeWarning}
        onClose={() => setStrikeWarning(null)}
      />

      <LeaveConfirmModal
        open={Boolean(leaveConfirm)}
        message={leaveConfirm?.message}
        onCancel={() => setLeaveConfirm(null)}
        onConfirm={() => {
          const action = leaveConfirm?.onConfirm;
          setLeaveConfirm(null);
          if (action) action();
        }}
      />

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        muted={muted}
        onToggleMuted={() => {
          const next = !muted;
          setMuted(next);
          if (authUser) updateMyPrivateSettings(authUser.uid, { mutedSounds: next }).catch(() => {});
        }}
        vibrationEnabled={vibrationEnabled}
        onToggleVibration={() => {
          const next = !vibrationEnabled;
          setVibrationEnabled(next);
          if (authUser) updateMyPrivateSettings(authUser.uid, { vibrationEnabled: next }).catch(() => {});
        }}
        seasonalEffectsEnabled={seasonalEffectsEnabled}
        onToggleSeasonalEffects={() => {
          setSeasonalEffectsEnabled((prev) => {
            const next = !prev;
            try {
              localStorage.setItem('mafish_seasonal_effects', String(next));
            } catch {
              // ignore
            }
            return next;
          });
        }}
        isAdmin={isAdmin}
        onOpenAdmin={handleOpenAdmin}
        onOpenModerationPreview={(target) => setScreen(target)}
        blockedCount={privSettings?.blockedUserIds?.length || 0}
        onOpenFriends={() => {
          if (!authUser) {
            setScreen('profile');
            return;
          }
          openFriendsFrom(screen);
        }}
      />

      <ScoreboardModal
        open={scoreboardOpen}
        onClose={() => setScoreboardOpen(false)}
        title="ترتيب اللاعبين"
        entries={
          mode === 'online'
            ? roomPlayers.map((p) => ({
                id: p.uid,
                name: p.displayName,
                color: p.avatarColor,
                score: p.score,
                photoUrl: p.photoUrl,
                coin: getReputationCoin(p),
              }))
            : offlinePlayers.map((p) => ({
                id: p.id,
                name: p.name,
                color: p.color,
                score: p.score,
              }))
        }
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
