import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  arrayRemove,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AVATAR_COLORS,
  Appeal,
  DifficultyLevel,
  FriendEntry,
  FriendRequest,
  GameInvite,
  ModerationReport,
  ModerationStatus,
  OnlinePlayType,
  OnlineRoom,
  PlayerCodeLookup,
  ReportReason,
  ReputationCoin,
  RoomCodeLookup,
  RoomMessage,
  RoomPlayer,
  UserPrivate,
  UserProfile,
} from '../types';
import {
  formatTimer,
  generatePlayerCode,
  generateRoomCode,
  getReputationCoin,
  normalizePlayerCodeDocId,
  normalizeRoomCodeDocId,
} from '../utils/feedback';

export const INVITE_COOLDOWN_MS = 5 * 60 * 1000;

export async function setInviteCooldown(
  myUid: string,
  senderUid: string,
  senderName?: string,
  durationMs = INVITE_COOLDOWN_MS,
): Promise<number> {
  const expiresAtMs = Date.now() + durationMs;
  const docId = `${myUid}_${senderUid}`;
  try {
    await setDoc(doc(db, 'invite_cooldowns', docId), {
      toUid: myUid,
      fromUid: senderUid,
      ...(senderName ? { fromName: senderName.slice(0, 50) } : {}),
      expiresAtMs,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `invite_cooldowns/${docId}`);
  }
  return expiresAtMs;
}

export async function clearInviteCooldown(myUid: string, senderUid: string): Promise<void> {
  const docId = `${myUid}_${senderUid}`;
  try {
    await deleteDoc(doc(db, 'invite_cooldowns', docId));
  } catch {
    // Non-fatal if already expired/removed
  }
}

export async function checkInviteCooldownRemainingSec(
  toUid: string,
  fromUid: string,
): Promise<number> {
  const docId = `${toUid}_${fromUid}`;
  try {
    const snap = await getDoc(doc(db, 'invite_cooldowns', docId));
    if (!snap.exists()) return 0;
    const expiresAtMs = Number(snap.data()?.expiresAtMs || 0);
    const diffMs = expiresAtMs - Date.now();
    return diffMs > 0 ? Math.ceil(diffMs / 1000) : 0;
  } catch {
    return 0;
  }
}

export function subscribeMyInviteCooldowns(
  myUid: string,
  cb: (map: Record<string, number>) => void,
) {
  const q = query(
    collection(db, 'invite_cooldowns'),
    where('toUid', '==', myUid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const map: Record<string, number> = {};
      for (const d of snap.docs) {
        const data = d.data() as { fromUid?: string; expiresAtMs?: number };
        if (data.fromUid && typeof data.expiresAtMs === 'number' && data.expiresAtMs > now) {
          map[data.fromUid] = data.expiresAtMs;
        }
      }
      cb(map);
    },
    () => {
      // Non-fatal cooldown listener fallback
    },
  );
}

export async function ensureUserProfile(user: User): Promise<{
  profile: UserProfile;
  priv: UserPrivate;
}> {
  const userRef = doc(db, 'users', user.uid);
  const privRef = doc(db, 'users_private', user.uid);

  let profileSnap;
  try {
    profileSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
  }

  let profile: UserProfile;
  if (!profileSnap.exists()) {
    const displayName = (user.displayName || 'لاعب جديد').slice(0, 50);
    const playerCode = generatePlayerCode(displayName);
    const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    profile = {
      uid: user.uid,
      displayName,
      playerCode,
      photoUrl: user.photoURL || undefined,
      avatarColor,
      gallery: ['#F97316', '#38BDF8', '#A855F7'],
      gamesPlayed: 0,
      friendsCount: 0,
      daresCompleted: 0,
      points: 0,
      reputationBadge: false, // Earned only after 5 clean games without violations
      reputationCoin: 'none',
      respectScore: 100,
      isOnline: true,
      presenceStatus: 'online',
      moderationStatus: 'active',
      warningCount: 0,
    };

    try {
      await setDoc(userRef, {
        uid: profile.uid,
        displayName: profile.displayName,
        playerCode: profile.playerCode,
        ...(profile.photoUrl ? { photoUrl: profile.photoUrl } : {}),
        avatarColor: profile.avatarColor,
        gallery: profile.gallery,
        gamesPlayed: 0,
        friendsCount: 0,
        daresCompleted: 0,
        points: 0,
        reputationBadge: false,
        reputationCoin: 'none',
        respectScore: 100,
        isOnline: true,
        presenceStatus: 'online',
        moderationStatus: 'active',
        warningCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
    }

    const codeId = normalizePlayerCodeDocId(playerCode);
    try {
      await setDoc(doc(db, 'player_codes', codeId), {
        uid: profile.uid,
        displayName: profile.displayName,
        playerCode: profile.playerCode,
        avatarColor: profile.avatarColor,
        ...(profile.photoUrl ? { photoUrl: profile.photoUrl } : {}),
        reputationBadge: false,
        reputationCoin: 'none',
        isOnline: true,
        presenceStatus: 'online',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `player_codes/${codeId}`);
    }
  } else {
    profile = profileSnap.data() as UserProfile;
    try {
      await updateDoc(userRef, {
        isOnline: true,
        presenceStatus: 'online',
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'player_codes', normalizePlayerCodeDocId(profile.playerCode)), {
        isOnline: true,
        presenceStatus: 'online',
      }).catch(() => {});
    } catch {
      // Non-fatal presence update
    }
  }

  let privSnap;
  try {
    privSnap = await getDoc(privRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users_private/${user.uid}`);
  }

  let priv: UserPrivate;
  if (!privSnap.exists()) {
    priv = {
      uid: user.uid,
      email: user.email || undefined,
      isAge18Verified: false,
      monitoringConsent: false,
      blockedUserIds: [],
      friendsCount: 0,
      mutedSounds: false,
      vibrationEnabled: true,
    };
    try {
      await setDoc(privRef, {
        uid: user.uid,
        ...(user.email ? { email: user.email } : {}),
        isAge18Verified: false,
        monitoringConsent: false,
        blockedUserIds: [],
        friendsCount: 0,
        mutedSounds: false,
        vibrationEnabled: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users_private/${user.uid}`);
    }
  } else {
    priv = privSnap.data() as UserPrivate;
  }

  return { profile, priv };
}

export async function updateMyProfile(
  uid: string,
  playerCode: string,
  updates: {
    displayName?: string;
    avatarColor?: string;
    photoUrl?: string;
    coverUrl?: string;
    coverType?: 'image' | 'video' | '';
    coverPublicId?: string;
    gender?: 'male' | 'female';
    bio?: string;
    isAdult18?: boolean;
    onboardingComplete?: boolean;
    gallery?: string[];
    isOnline?: boolean;
    presenceStatus?: 'online' | 'busy' | 'offline';
    gamesPlayed?: number;
    daresCompleted?: number;
    points?: number;
    reputationBadge?: boolean;
    reputationCoin?: ReputationCoin;
    respectScore?: number;
    warningCount?: number;
    severeWarningCount?: number;
  },
) {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }

  if (
    updates.displayName ||
    updates.avatarColor ||
    updates.photoUrl !== undefined ||
    updates.coverUrl !== undefined ||
    updates.coverType !== undefined ||
    updates.gender ||
    updates.bio !== undefined ||
    updates.reputationBadge !== undefined ||
    updates.reputationCoin !== undefined ||
    updates.isOnline !== undefined ||
    updates.presenceStatus !== undefined
  ) {
    const codeId = normalizePlayerCodeDocId(playerCode);
    try {
      const codeUpdates: Record<string, unknown> = {};
      if (updates.displayName) codeUpdates.displayName = updates.displayName;
      if (updates.avatarColor) codeUpdates.avatarColor = updates.avatarColor;
      if (updates.photoUrl !== undefined) codeUpdates.photoUrl = updates.photoUrl;
      if (updates.coverUrl !== undefined) codeUpdates.coverUrl = updates.coverUrl;
      if (updates.coverType !== undefined) codeUpdates.coverType = updates.coverType;
      if (updates.gender) codeUpdates.gender = updates.gender;
      if (updates.bio !== undefined) codeUpdates.bio = updates.bio;
      if (updates.reputationBadge !== undefined) codeUpdates.reputationBadge = updates.reputationBadge;
      if (updates.reputationCoin !== undefined) codeUpdates.reputationCoin = updates.reputationCoin;
      if (updates.isOnline !== undefined) codeUpdates.isOnline = updates.isOnline;
      if (updates.presenceStatus !== undefined) codeUpdates.presenceStatus = updates.presenceStatus;
      if (Object.keys(codeUpdates).length > 0) {
        await updateDoc(doc(db, 'player_codes', codeId), codeUpdates);
      }
    } catch {
      // Lookup sync is best-effort
    }
  }
}

export async function fetchPublicUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch {
    return null;
  }
}

export async function updateMyPrivateSettings(
  uid: string,
  updates: Partial<
    Pick<
      UserPrivate,
      | 'isAge18Verified'
      | 'monitoringConsent'
      | 'blockedUserIds'
      | 'friendsCount'
      | 'mutedSounds'
      | 'vibrationEnabled'
    >
  >,
) {
  const privRef = doc(db, 'users_private', uid);
  try {
    await updateDoc(privRef, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users_private/${uid}`);
  }
}

export async function blockUser(myUid: string, targetUid: string) {
  try {
    await updateDoc(doc(db, 'users_private', myUid), {
      blockedUserIds: arrayUnion(targetUid),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users_private/${myUid}`);
  }
}

export async function unblockUser(myUid: string, targetUid: string) {
  try {
    await updateDoc(doc(db, 'users_private', myUid), {
      blockedUserIds: arrayRemove(targetUid),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users_private/${myUid}`);
  }
}

export async function findPlayerByCode(code: string): Promise<PlayerCodeLookup | null> {
  const codeId = normalizePlayerCodeDocId(code);
  if (!codeId || codeId.length < 4) return null;
  try {
    const snap = await getDoc(doc(db, 'player_codes', codeId));
    if (!snap.exists()) return null;
    return snap.data() as PlayerCodeLookup;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `player_codes/${codeId}`);
  }
}

export async function sendFriendRequest(from: UserProfile, to: PlayerCodeLookup) {
  const remainingSec = await checkInviteCooldownRemainingSec(to.uid, from.uid);
  if (remainingSec > 0) {
    throw new Error(`استنى ${formatTimer(remainingSec)} قبل ما تبعت طلب صداقة تاني لـ ${to.displayName}.`);
  }
  const path = 'friend_requests';
  try {
    await addDoc(collection(db, path), {
      fromUid: from.uid,
      fromName: from.displayName,
      fromCode: from.playerCode,
      fromColor: from.avatarColor,
      fromBadge: getReputationCoin(from) === 'gold',
      fromCoin: getReputationCoin(from),
      toUid: to.uid,
      toName: to.displayName,
      toCode: to.playerCode,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function respondFriendRequest(req: FriendRequest, accept: boolean, myUid: string) {
  try {
    await updateDoc(doc(db, 'friend_requests', req.id), {
      status: accept ? 'accepted' : 'rejected',
      updatedAt: serverTimestamp(),
    });
    if (accept) {
      const members = [req.fromUid, myUid].sort();
      const fid = `${members[0]}_${members[1]}`;
      await setDoc(doc(db, 'friendships', fid), {
        members,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friend_requests/${req.id}`);
  }
}

export async function removeFriend(myUid: string, friendUid: string) {
  const members = [myUid, friendUid].sort();
  const fid = `${members[0]}_${members[1]}`;
  try {
    await deleteDoc(doc(db, 'friendships', fid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friendships/${fid}`);
  }
}

export function subscribeIncomingFriendRequests(myUid: string, cb: (list: FriendRequest[]) => void) {
  const q = query(
    collection(db, 'friend_requests'),
    where('toUid', '==', myUid),
    where('status', '==', 'pending'),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'friend_requests'),
  );
}

export function subscribeFriends(myUid: string, cb: (friends: FriendEntry[]) => void) {
  const q = query(
    collection(db, 'friendships'),
    where('members', 'array-contains', myUid),
    limit(50),
  );
  return onSnapshot(
    q,
    async (snap) => {
      const friendUids = snap.docs
        .map((d) => ((d.data().members as string[]) || []).find((id) => id !== myUid))
        .filter((x): x is string => Boolean(x));

      const entries: FriendEntry[] = [];
      for (const uid of friendUids) {
        try {
          const pSnap = await getDoc(doc(db, 'users', uid));
          if (pSnap.exists()) {
            const p = pSnap.data() as UserProfile;
            const status = p.presenceStatus || (p.isOnline ? 'online' : 'offline');
            const isFemale = p.gender === 'female';
            const lastSeenLabel =
              status === 'busy'
                ? isFemale
                  ? 'مشغولة (بتلعب)'
                  : 'مشغول (بيلعب)'
                : status === 'online'
                  ? 'متصل'
                  : isFemale
                    ? 'غير متصلة'
                    : 'غير متصل';
            entries.push({
              uid: p.uid,
              displayName: p.displayName,
              playerCode: p.playerCode,
              avatarColor: p.avatarColor,
              photoUrl: p.photoUrl,
              coverUrl: p.coverUrl,
              coverType: p.coverType,
              gender: p.gender,
              bio: p.bio,
              reputationBadge: getReputationCoin(p) === 'gold',
              reputationCoin: getReputationCoin(p),
              isOnline: status !== 'offline',
              presenceStatus: status,
              lastSeenLabel,
            });
          }
        } catch {
          // Skip unavailable friend docs
        }
      }
      cb(entries);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'friendships'),
  );
}

export function subscribeGameInvites(myUid: string, cb: (invites: GameInvite[]) => void) {
  const q = query(
    collection(db, 'game_invites'),
    where('toUid', '==', myUid),
    where('status', '==', 'pending'),
    limit(15),
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GameInvite, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'game_invites'),
  );
}

export async function createOnlineRoom(
  host: UserProfile,
  level: DifficultyLevel,
  mode: OnlinePlayType,
): Promise<string> {
  const roomId = `room-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
  const roomCode = generateRoomCode();
  const roomRef = doc(db, 'rooms', roomId);

  try {
    await setDoc(roomRef, {
      roomId,
      roomCode,
      hostUid: host.uid,
      level,
      mode,
      status: 'lobby',
      round: 1,
      currentTurnUid: host.uid,
      currentCardType: 'none',
      currentCardText: '',
      currentCardSource: 'bank',
      dareSeconds: 45,
      playerUids: [host.uid],
      adultConsentUids: level === 'very_embarrassing_18' || level === 'married_18' ? [host.uid] : [],
      usedPromptsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}`);
  }

  // Publish exact-match room code lookup so friends can search & join by code
  try {
    const codeId = normalizeRoomCodeDocId(roomCode);
    await setDoc(doc(db, 'room_codes', codeId), {
      roomId,
      roomCode,
      hostUid: host.uid,
      hostName: host.displayName.slice(0, 50),
      level,
      mode,
      status: 'lobby',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if code doc write fails
  }

  // Create player doc AFTER room doc exists so isRoomMember() passes in rules
  try {
    await setDoc(doc(db, 'rooms', roomId, 'players', host.uid), {
      uid: host.uid,
      displayName: host.displayName,
      playerCode: host.playerCode,
      avatarColor: host.avatarColor,
      ...(host.photoUrl ? { photoUrl: host.photoUrl } : {}),
      ...(host.coverUrl ? { coverUrl: host.coverUrl } : {}),
      ...(host.coverType ? { coverType: host.coverType } : {}),
      ...(host.gender ? { gender: host.gender } : {}),
      ...(host.bio ? { bio: host.bio } : {}),
      reputationBadge: getReputationCoin(host) === 'gold',
      reputationCoin: getReputationCoin(host),
      ready: true,
      score: 0,
      skipUsed: false,
      adultConsent: level === 'very_embarrassing_18' || level === 'married_18',
      dareConfirmedBy: [],
      cameraEnabled: mode === 'video',
      micEnabled: mode === 'video',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}/players/${host.uid}`);
  }

  return roomId;
}

export async function findRoomByCode(code: string): Promise<RoomCodeLookup | null> {
  const codeId = normalizeRoomCodeDocId(code);
  if (!codeId || codeId.length < 4) return null;
  try {
    const snap = await getDoc(doc(db, 'room_codes', codeId));
    if (!snap.exists()) return null;
    return snap.data() as RoomCodeLookup;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `room_codes/${codeId}`);
  }
}

export async function joinOnlineRoom(roomId: string, user: UserProfile) {
  const roomRef = doc(db, 'rooms', roomId);
  try {
    const roomSnap = await getDoc(roomRef);
    let roomMode: OnlinePlayType = 'chat';
    if (roomSnap.exists()) {
      const data = roomSnap.data();
      const existingUids = (data.playerUids as string[]) || [];
      if (!existingUids.includes(user.uid) && existingUids.length >= 4) {
        throw new Error('الغرفة مكتملة (الحد الأقصى 4 لاعبين).');
      }
      if (data.mode === 'video') roomMode = 'video';
    }
    await updateDoc(roomRef, {
      playerUids: arrayUnion(user.uid),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'rooms', roomId, 'players', user.uid), {
      uid: user.uid,
      displayName: user.displayName,
      playerCode: user.playerCode,
      avatarColor: user.avatarColor,
      ...(user.photoUrl ? { photoUrl: user.photoUrl } : {}),
      ...(user.coverUrl ? { coverUrl: user.coverUrl } : {}),
      ...(user.coverType ? { coverType: user.coverType } : {}),
      ...(user.gender ? { gender: user.gender } : {}),
      ...(user.bio ? { bio: user.bio } : {}),
      reputationBadge: getReputationCoin(user) === 'gold',
      reputationCoin: getReputationCoin(user),
      ready: true,
      score: 0,
      skipUsed: false,
      adultConsent: false,
      dareConfirmedBy: [],
      cameraEnabled: roomMode === 'video',
      micEnabled: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function sendGameInvite(
  roomId: string,
  from: UserProfile,
  toUid: string,
  level: DifficultyLevel,
  mode: OnlinePlayType,
) {
  const remainingSec = await checkInviteCooldownRemainingSec(toUid, from.uid);
  if (remainingSec > 0) {
    throw new Error(`اللاعب عاملك كتم مؤقت — استنى ${formatTimer(remainingSec)} قبل ما تبعتله تاني.`);
  }
  try {
    await addDoc(collection(db, 'game_invites'), {
      roomId,
      fromUid: from.uid,
      fromName: from.displayName,
      fromCode: from.playerCode,
      fromColor: from.avatarColor,
      fromBadge: getReputationCoin(from) === 'gold',
      fromCoin: getReputationCoin(from),
      toUid,
      level,
      mode,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'game_invites');
  }
}

export async function respondGameInvite(inviteId: string, accept: boolean) {
  try {
    await updateDoc(doc(db, 'game_invites', inviteId), {
      status: accept ? 'accepted' : 'rejected',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `game_invites/${inviteId}`);
  }
}

export function subscribeRoom(
  roomId: string,
  cb: (room: OnlineRoom | null) => void,
  onAccessLost?: () => void,
) {
  return onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      cb(snap.exists() ? (snap.data() as OnlineRoom) : null);
    },
    (err) => {
      if ((err as { code?: string })?.code === 'permission-denied' && onAccessLost) {
        onAccessLost();
        return;
      }
      handleFirestoreError(err, OperationType.GET, `rooms/${roomId}`);
    },
  );
}

export function subscribeRoomPlayers(
  roomId: string,
  cb: (players: RoomPlayer[]) => void,
  onAccessLost?: () => void,
) {
  const q = query(collection(db, 'rooms', roomId, 'players'), limit(4));
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => d.data() as RoomPlayer));
    },
    (err) => {
      if ((err as { code?: string })?.code === 'permission-denied' && onAccessLost) {
        onAccessLost();
        return;
      }
      handleFirestoreError(err, OperationType.LIST, `rooms/${roomId}/players`);
    },
  );
}

export function subscribeRoomMessages(
  roomId: string,
  cb: (messages: RoomMessage[]) => void,
  onAccessLost?: () => void,
) {
  const q = query(
    collection(db, 'rooms', roomId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(80),
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoomMessage, 'id'>) })));
    },
    (err) => {
      if ((err as { code?: string })?.code === 'permission-denied' && onAccessLost) {
        onAccessLost();
        return;
      }
      handleFirestoreError(err, OperationType.LIST, `rooms/${roomId}/messages`);
    },
  );
}

export async function postRoomMessage(
  roomId: string,
  sender: UserProfile,
  text: string,
  kind: 'chat' | 'system' | 'answer' | 'dare' = 'chat',
) {
  try {
    await addDoc(collection(db, 'rooms', roomId, 'messages'), {
      senderUid: sender.uid,
      senderName: sender.displayName,
      senderColor: sender.avatarColor,
      senderBadge: getReputationCoin(sender) === 'gold',
      senderCoin: getReputationCoin(sender),
      text: text.slice(0, 500),
      kind,
      moderationVerdict: 'safe',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}/messages`);
  }
}

export async function updateRoomState(roomId: string, patch: Record<string, unknown>) {
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function updateRoomPlayer(roomId: string, playerUid: string, patch: Record<string, unknown>) {
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'players', playerUid), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}/players/${playerUid}`);
  }
}

export async function leaveOnlineRoom(roomId: string, uid: string) {
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'players', uid)).catch(() => {});
    await updateDoc(doc(db, 'rooms', roomId), {
      playerUids: arrayRemove(uid),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal leave
  }
}

export async function kickOnlineRoomPlayer(
  roomId: string,
  targetUid: string,
  nextTurnUid?: string,
) {
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'players', targetUid));
    await updateDoc(doc(db, 'rooms', roomId), {
      playerUids: arrayRemove(targetUid),
      ...(nextTurnUid ? { currentTurnUid: nextTurnUid } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function sendWebRTCSignal(
  roomId: string,
  fromUid: string,
  toUid: string,
  type: 'offer' | 'answer' | 'ice',
  payloadObj: unknown,
) {
  const payload = JSON.stringify(payloadObj);
  if (payload.length > 7900) return;
  try {
    await addDoc(collection(db, 'rooms', roomId, 'signals'), {
      fromUid,
      toUid,
      type,
      payload,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Signaling best-effort
  }
}

export async function submitReport(params: {
  reporterUid: string;
  reportedUid: string;
  reportedName: string;
  roomId?: string;
  reason: ReportReason;
  details?: string;
  source?: 'user' | 'ai_camera' | 'ai_chat';
}) {
  const urgent =
    params.reason === 'nudity' || params.reason === 'underage' || params.reason === 'threat';
  try {
    await addDoc(collection(db, 'reports'), {
      reporterUid: params.reporterUid,
      reportedUid: params.reportedUid,
      reportedName: params.reportedName.slice(0, 50),
      ...(params.roomId ? { roomId: params.roomId } : {}),
      reason: params.reason,
      ...(params.details ? { details: params.details.slice(0, 500) } : {}),
      urgent,
      source: params.source || 'user',
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'reports');
  }
}

export async function submitAppeal(params: {
  user: UserProfile;
  moderationStatus: 'suspended_3d' | 'banned' | 'pending_review';
  message: string;
}) {
  try {
    await addDoc(collection(db, 'appeals'), {
      userUid: params.user.uid,
      userName: params.user.displayName,
      userCode: params.user.playerCode,
      moderationStatus: params.moderationStatus,
      message: params.message.slice(0, 1000),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'appeals');
  }
}

export async function loadAdminQueue(): Promise<{
  reports: ModerationReport[];
  appeals: Appeal[];
  users: UserProfile[];
}> {
  const [reportsSnap, appealsSnap, usersSnap] = await Promise.all([
    getDocs(query(collection(db, 'reports'), limit(80))),
    getDocs(query(collection(db, 'appeals'), limit(80))),
    getDocs(query(collection(db, 'users'), limit(200))),
  ]);
  return {
    reports: reportsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ModerationReport, 'id'>),
    })),
    appeals: appealsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Appeal, 'id'>),
    })),
    users: usersSnap.docs.map((d) => d.data() as UserProfile),
  };
}

export async function adminSetUserStatus(
  targetUid: string,
  status: ModerationStatus,
  reputationBadge: boolean,
  explicitCoin?: ReputationCoin,
) {
  const coin: ReputationCoin =
    explicitCoin || (status === 'active' ? (reputationBadge ? 'gold' : 'none') : 'black');
  const nextBadge = coin === 'gold';
  const userRef = doc(db, 'users', targetUid);
  const snap = await getDoc(userRef).catch(() => null);
  await updateDoc(userRef, {
    moderationStatus: status,
    reputationBadge: nextBadge,
    reputationCoin: coin,
    respectScore: status === 'active' ? 100 : status === 'warned' ? 45 : 15,
    ...(status === 'active' ? { warningCount: 0, severeWarningCount: 0 } : {}),
    updatedAt: serverTimestamp(),
  });
  const playerCode = snap?.exists() ? (snap.data() as UserProfile).playerCode : null;
  if (playerCode) {
    await updateDoc(doc(db, 'player_codes', normalizePlayerCodeDocId(playerCode)), {
      reputationBadge: nextBadge,
      reputationCoin: coin,
    }).catch(() => {});
  }
}

export async function adminUpdateReportStatus(
  reportId: string,
  status: ModerationReport['status'],
) {
  await updateDoc(doc(db, 'reports', reportId), { status });
}

export async function adminUpdateAppealStatus(
  appealId: string,
  status: Appeal['status'],
) {
  await updateDoc(doc(db, 'appeals', appealId), { status });
}
