import { AppState } from "react-native";
import { subscribeSession } from "../session";

// Only the default first pages used by both Home and Explore. Never store a token.
const pages = new Map();
const pageSizes = new Map([
  ["/api/errands", 20],
  ["/lost/items", 100],
]);
const FRESH_MS = 3000;
const HANDOFF_MS = 500;
const now = () => globalThis.performance?.now?.() ?? Date.now();
const inactive = () => AppState?.currentState && AppState.currentState !== "active";
let stopWatching;

function release(entry) {
  clearTimeout(entry.timer);
  clearTimeout(entry.handoff);
  if (!entry.readers) entry.controller?.abort();
}

export function clearBoardPages(identityRevision) {
  for (const [key, entry] of pages) {
    if (identityRevision !== undefined && identityRevision !== entry.identityRevision) continue;
    release(entry);
    pages.delete(key);
  }
  if (pages.size) return;
  stopWatching?.();
  stopWatching = undefined;
}

function watchSession() {
  if (stopWatching) return;
  const unsubscribe = subscribeSession(() => clearBoardPages());
  const app = AppState?.addEventListener("change", state => {
    if (state !== "active") clearBoardPages();
  });
  stopWatching = () => {
    app?.remove();
    unsubscribe();
  };
}

function discard(key, entry) {
  if (pages.get(key) !== entry) return;
  release(entry);
  pages.delete(key);
  if (!pages.size) clearBoardPages();
}

function joinPage(key, entry, signal) {
  clearTimeout(entry.handoff);
  entry.readers++;
  return new Promise((resolve, reject) => {
    let active = true;
    function finish(handler, value) {
      if (!active) return;
      active = false;
      signal?.removeEventListener("abort", cancel);
      if (--entry.readers === 0 && entry.pending) {
        // The old tab can blur before the new tab starts its first read.
        if (pages.get(key) === entry && !inactive()) {
          entry.handoff = setTimeout(() => discard(key, entry), HANDOFF_MS);
          entry.handoff?.unref?.();
        } else entry.controller?.abort();
      }
      handler(value);
    }
    const cancel = () => finish(reject, new Error("목록 조회가 취소되었습니다."));
    signal?.addEventListener("abort", cancel, { once: true });
    entry.pending.then(
      data => finish(resolve, data),
      error => finish(reject, error)
    );
  });
}

export async function readBoardPage(key, session, { boardPage, signal, query, method }, load) {
  const { reuse, parse } = boardPage;
  if (signal?.aborted) throw new Error("목록 조회가 취소되었습니다.");
  if (
    inactive() ||
    (method && method !== "GET") ||
    !pageSizes.has(key) ||
    query?.size !== pageSizes.get(key) ||
    query.page !== 0 ||
    Object.keys(query).some(name => !["page", "size"].includes(name) && query[name] != null)
  )
    return parse(await load());

  const { identityRevision, revision } = session;
  const previous = pages.get(key);
  if (
    reuse &&
    previous &&
    previous.identityRevision === identityRevision &&
    previous.revision === revision
  ) {
    if (previous.pending) return joinPage(key, previous, signal);
    const age = now() - previous.at;
    if (previous.data && age >= 0 && age < FRESH_MS) {
      clearTimeout(previous.handoff);
      return previous.data;
    }
  }

  if (previous) release(previous);
  const entry = { identityRevision, revision, readers: 0 };
  pages.set(key, entry);
  watchSession();
  if (!reuse) return loadPage(key, entry, query, load, parse, signal);
  entry.controller = new AbortController();
  entry.pending = loadPage(key, entry, query, load, parse, entry.controller.signal);
  return joinPage(key, entry, signal);
}

async function loadPage(key, entry, query, load, parse, signal) {
  try {
    const data = parse(await load(signal));
    // A manual refresh, mutation or account change can supersede an older request.
    if (signal?.aborted) throw new Error("목록 조회가 취소되었습니다.");
    const count = Array.isArray(data) ? data.length : data.content.length;
    if (pages.get(key) !== entry || inactive() || count > query.size || (data.number ?? 0) !== 0)
      return data;
    entry.data = data;
    entry.at = now();
    entry.timer = setTimeout(() => discard(key, entry), FRESH_MS);
    entry.timer?.unref?.();
    return data;
  } finally {
    entry.pending = undefined;
    entry.controller = undefined;
    if (!entry.data) discard(key, entry);
  }
}
