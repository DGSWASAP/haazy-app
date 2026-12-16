import { AppState } from "react-native";
import { getSession, subscribeSession } from "../session";

// Only the next foreground screen can claim a tap's GET. Never keep a history of routes.
const HANDOFF_MS = 1500;
let pending;

export function cancelNavigationRead() {
  pending?.cancel();
}

function changedSession() {
  return Object.assign(new Error("로그인 세션이 변경되었습니다."), { code: "SESSION_CHANGED" });
}

export function prepareRead(path, expectedIdentity, send) {
  cancelNavigationRead();
  if (AppState?.currentState !== "active") return;

  const controller = new AbortController();
  const entry = { path, controller, expiresAt: Date.now() + HANDOFF_MS, cancel, release, detach };
  pending = entry;
  const timer = setTimeout(cancel, HANDOFF_MS);
  const appState = AppState.addEventListener("change", state => {
    if (state !== "active") cancel();
  });
  const unsubscribe = subscribeSession((token, change) => {
    if (!token || change?.reason !== "refresh") cancel();
  });

  function detach() {
    if (pending === entry) pending = undefined;
    clearTimeout(timer);
  }
  function release() {
    detach();
    unsubscribe();
    appState.remove();
  }
  function cancel() {
    controller.abort();
    release();
  }

  const request = getSession().then(session => {
    if (
      !session ||
      controller.signal.aborted ||
      (expectedIdentity !== undefined && session.identityRevision !== expectedIdentity)
    ) {
      cancel();
      throw changedSession();
    }
    entry.identityRevision = session.identityRevision;
    return send(session.accessToken, controller.signal);
  });
  // The request can fail before the screen mounts or the user can navigate away.
  entry.promise = request.then(
    value => ({ value }),
    error => ({ error })
  );
}

export function takeRead(path, accessToken, signal) {
  if (!accessToken) return;
  return takeSessionRead(path, signal, accessToken)?.then(result => result.value);
}

// A screen without a token can use the session verified at delivery, including after refresh.
export function takeSessionRead(path, signal, expectedToken) {
  const entry = pending;
  if (!entry || entry.path !== path || !signal) return;
  if (signal.aborted || Date.now() >= entry.expiresAt || AppState.currentState !== "active") {
    entry.cancel();
    return;
  }

  entry.detach();
  signal.addEventListener("abort", entry.cancel, { once: true });
  return entry.promise
    .then(async result => {
      const session = await getSession(expectedToken);
      if (signal.aborted)
        throw Object.assign(new Error("조회가 취소되었습니다."), { name: "AbortError" });
      if (
        entry.controller.signal.aborted ||
        !session ||
        session.identityRevision !== entry.identityRevision
      )
        throw changedSession();
      if ("error" in result) throw result.error;
      return { value: result.value, accessToken: session.accessToken };
    })
    .finally(() => {
      signal.removeEventListener("abort", entry.cancel);
      entry.release();
    });
}
