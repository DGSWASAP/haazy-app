import {
  clearChatHistory,
  resetChatOwner,
  refreshSavedRooms,
  subscribeChatState,
  supportsHistory,
  temporarilyUnavailable,
  verifyChatOwner,
} from "../services/offlineChat";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { changePassword, getMyProfile, updateProfile } from "../services/api/mypageApi";
import { getSession, subscribeSession } from "../services/session";
import {
  clearCachedUserStats,
  clearDisplayCache,
  getCachedUserStats,
  setPreviewPointsDelta,
} from "../services/userStatsCache";

const CurrentUserContext = createContext(null);
const IdentityRevisionContext = createContext(null);
const RESTORE_FOCUS_MS = 500;
const unavailableStats = { points: null, heldPoints: null, errandsCount: null, postsCount: null };
const statsFromProfile = profile => ({
  ...unavailableStats,
  points: Number.isSafeInteger(profile?.pointBalance) ? profile.pointBalance : null,
  errandsCount: profile?.completedErrandCount ?? null,
  postsCount: profile?.communityPostCount ?? null,
});
const initialState = { status: "restoring", profile: null, error: null };

export function CurrentUserProvider({ children }) {
  const [state, setState] = useState(initialState);
  const generation = useRef(0);
  const disconnected = useRef(false);
  const recovery = useRef(null);
  const active = useRef(false);
  const verified = useRef(null);
  const restoredAt = useRef(null);

  const refreshProfile = useCallback(async (reset = false, { onFocus = false } = {}) => {
    // 복원 직후 마이페이지의 첫 포커스만 같은 응답을 쓴다. 재방문과 수동 갱신은 항상 조회한다.
    const restored = restoredAt.current;
    restoredAt.current = null;
    if (onFocus && !reset && restored !== null && verified.current) {
      const age = Date.now() - restored;
      if (age >= 0 && age < RESTORE_FOCUS_MS) return;
    }
    const requestId = ++generation.current;
    if (reset) {
      verified.current = null;
      setState(initialState);
    }
    const current = () => active.current && requestId === generation.current;
    let snapshot;
    try {
      snapshot = await getSession();
      if (!current()) return;
      if (!snapshot) {
        verified.current = null;
        setState({ ...initialState, status: "anonymous" });
        return;
      }
      const profile = await getMyProfile(snapshot.accessToken);
      const receivedAt = Date.now();
      if (!Number.isSafeInteger(profile?.id) || profile.id <= 0)
        throw new Error("사용자 정보를 확인하지 못했습니다. 다시 시도해주세요.");
      if (!current()) return;
      if (verified.current && profile.id !== verified.current.id)
        throw Object.assign(
          new Error("현재 로그인한 회원의 정보를 확인하지 못했습니다. 다시 시도해주세요."),
          { status: 403 }
        );
      const latest = await getSession();
      if (!current() || latest?.identityRevision !== snapshot.identityRevision) return;
      void verifyChatOwner(latest.identityRevision, profile.id);
      if (disconnected.current) {
        disconnected.current = false;
        const controller = new AbortController();
        recovery.current = controller;
        void refreshSavedRooms(
          latest.accessToken,
          controller.signal,
          require("../services/api/chat/chatApi").fetchChatHistoryPage
        ).catch(() => {});
      }
      // 첫 포커스에서 재사용할 수 있는 시간은 프로필이 도착한 시점부터 센다.
      if (reset) restoredAt.current = receivedAt;
      verified.current = { id: profile.id, identityRevision: latest.identityRevision };
      setState({
        status: "authenticated",
        identityRevision: latest.identityRevision,
        profile,
        error: null,
      });
      return profile;
    } catch (error) {
      if (!current()) return;
      if (snapshot && supportsHistory()) {
        if (error.status === 401 || error.status === 403) {
          verified.current = null;
          setState({ ...initialState, error });
          await clearChatHistory(snapshot.identityRevision).catch(() => {});
          return;
        }
        if (temporarilyUnavailable(error)) {
          const latest = await getSession().catch(() => null);
          if (!current()) return;
          verified.current = null;
          if (latest && latest.identityRevision === snapshot.identityRevision) {
            disconnected.current = true;
            setState({
              ...initialState,
              status: "offline",
              identityRevision: latest.identityRevision,
              error,
            });
          } else setState({ ...initialState, status: "anonymous" });
          return;
        }
      }
      setState(previous => ({ ...previous, error }));
    }
  }, []);

  useEffect(() => {
    active.current = true;
    const unsubscribe = subscribeSession((token, event) => {
      if (event?.reason === "refresh") return;
      recovery.current?.abort();
      disconnected.current = false;
      resetChatOwner();
      const previous = verified.current;
      if (!token && previous) clearCachedUserStats(previous.id).catch(() => {});
      refreshProfile(true);
    });
    refreshProfile(true);
    return () => {
      recovery.current?.abort();
      active.current = false;
      generation.current += 1;
      unsubscribe();
    };
  }, [refreshProfile]);

  useEffect(() => {
    if (!supportsHistory()) return;
    function disconnect() {
      if (!verified.current) return;
      const identityRevision = verified.current.identityRevision;
      recovery.current?.abort();
      disconnected.current = true;
      generation.current++;
      verified.current = null;
      setState({ ...initialState, status: "offline", identityRevision });
    }
    const unsubscribe = subscribeChatState(event => {
      if (event === "offline") disconnect();
      if (event === "failed") setState(previous => ({ ...previous, chatStorageFailed: true }));
    });
    let subscription;
    let reconnecting = false;
    try {
      subscription = require("expo-network").addNetworkStateListener(
        ({ isConnected, isInternetReachable }) => {
          if (isConnected === false || isInternetReachable === false) {
            disconnect();
          } else if (isConnected && disconnected.current && !reconnecting) {
            reconnecting = true;
            void refreshProfile(true).finally(() => {
              reconnecting = false;
            });
          }
        }
      );
    } catch {
      // Clients without a native network monitor still handle HTTP transport failures.
    }
    return () => {
      unsubscribe();
      subscription?.remove();
    };
  }, [refreshProfile]);

  const saveProfile = useCallback(async changes => {
    restoredAt.current = null;
    const owner = verified.current;
    const snapshot = await getSession();
    if (!owner || snapshot?.identityRevision !== owner.identityRevision)
      throw new Error("로그인 정보를 다시 확인해주세요.");
    const profile = await updateProfile(changes, snapshot.accessToken);
    const latest = await getSession();
    if (
      !active.current ||
      latest?.identityRevision !== owner.identityRevision ||
      profile.id !== owner.id
    )
      throw new Error("로그인 세션이 변경되었습니다. 다시 확인해주세요.");
    generation.current += 1;
    setState(previous => ({ ...previous, profile, error: null }));
    return profile;
  }, []);

  // 포인트 화면에서만 사용한다. 로그인 복원과 서버 잔액 갱신은 체험 잔액을 기다리지 않는다.
  const readPreviewPoints = useCallback(async () => {
    const owner = verified.current;
    if (!owner) throw new Error("로그인 정보를 다시 확인해주세요.");
    const cached = await getCachedUserStats(owner.id, owner.identityRevision, { strict: true });
    if (
      !active.current ||
      verified.current?.identityRevision !== owner.identityRevision ||
      verified.current?.id !== owner.id
    )
      throw new Error("로그인 세션이 변경되었습니다. 다시 확인해주세요.");
    return cached?.previewPointsDelta ?? 0;
  }, []);

  const updatePreviewPoints = useCallback(async delta => {
    restoredAt.current = null;
    const owner = verified.current;
    const snapshot = await getSession();
    if (!owner || snapshot?.identityRevision !== owner.identityRevision)
      throw new Error("로그인 정보를 다시 확인해주세요.");
    const saved = await setPreviewPointsDelta(owner.id, delta, snapshot.identityRevision);
    const latest = await getSession();
    if (!saved || !active.current || latest?.identityRevision !== owner.identityRevision)
      throw new Error("체험 포인트 저장에 실패했습니다. 다시 시도해주세요.");
  }, []);

  const changeCurrentPassword = useCallback(async changes => {
    const owner = verified.current;
    const snapshot = await getSession();
    if (
      !active.current ||
      !owner ||
      verified.current?.identityRevision !== owner.identityRevision ||
      snapshot?.identityRevision !== owner.identityRevision
    )
      throw new Error("로그인 정보를 다시 확인해주세요.");
    await changePassword(changes, snapshot.accessToken);
    const latest = await getSession();
    if (!active.current || latest?.identityRevision !== owner.identityRevision)
      throw new Error("로그인 세션이 변경되었습니다. 다시 확인해주세요.");
  }, []);

  // shortcut: 미제공 보관액은 거래 합계나 캐시로 추정하지 않는다.
  const refreshStats = useCallback(
    async () => statsFromProfile(await refreshProfile()),
    [refreshProfile]
  );
  const clearLocalCache = useCallback(async () => {
    restoredAt.current = null;
    const owner = verified.current;
    const snapshot = await getSession();
    if (!active.current || !owner || snapshot?.identityRevision !== owner.identityRevision)
      throw new Error("로그인 정보를 다시 확인해주세요.");
    await Promise.all([
      clearDisplayCache(owner.id, owner.identityRevision),
      clearChatHistory(owner.identityRevision),
    ]);
  }, []);
  return (
    <CurrentUserContext.Provider
      value={{
        ...state,
        stats: statsFromProfile(state.profile),
        refreshProfile,
        refreshStats,
        readPreviewPoints,
        updatePreviewPoints,
        saveProfile,
        changeCurrentPassword,
        clearLocalCache,
      }}
    >
      <IdentityRevisionContext.Provider value={state.identityRevision}>
        {children}
      </IdentityRevisionContext.Provider>
    </CurrentUserContext.Provider>
  );
}

export function useCurrentUser() {
  const value = useContext(CurrentUserContext);
  if (!value) throw new Error("CurrentUserProvider가 필요합니다.");
  return value;
}

export function useIdentityRevision() {
  const revision = useContext(IdentityRevisionContext);
  if (revision === null) throw new Error("CurrentUserProvider가 필요합니다.");
  return revision;
}
