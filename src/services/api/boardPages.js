import { AppState } from "react-native";
import { subscribeSession } from "../session";

// Only the default first pages used by both Home and Explore. Never store a token.
const pages = new Map();
const pageSizes = new Map([
  ["/api/errands", 20],
  ["/lost/items", 100],
]);
const FRESH_MS = 3000;
const now = () => globalThis.performance?.now?.() ?? Date.now();
const inactive = () => AppState?.currentState && AppState.currentState !== "active";
let stopWatching;

export function clearBoardPages() {
  for (const entry of pages.values()) clearTimeout(entry.timer);
  pages.clear();
  stopWatching?.();
  stopWatching = undefined;
}

function watchSession() {
  if (stopWatching) return;
  const unsubscribe = subscribeSession(clearBoardPages);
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
  pages.delete(key);
  if (!pages.size) clearBoardPages();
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
  const age = now() - previous?.at;
  if (
    reuse &&
    previous?.data &&
    previous.identityRevision === identityRevision &&
    previous.revision === revision &&
    age >= 0 &&
    age < FRESH_MS
  )
    return previous.data;

  clearTimeout(previous?.timer);
  const entry = { identityRevision, revision };
  pages.set(key, entry);
  watchSession();
  try {
    const data = parse(await load());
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
    if (!entry.data) discard(key, entry);
  }
}
