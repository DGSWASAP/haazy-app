import { AppState, Platform } from "react-native";
import { listErrands } from "./api/errand/errandApi";
import { listLostPage } from "./api/lostFound/lostFoundApi";
import { getSession, subscribeSession } from "./session";

let scheduled;

export function cancelScheduledHomePages() {
  if (scheduled === undefined) return;
  clearTimeout(scheduled);
  scheduled = undefined;
}

// If Home mounts immediately, its own read should go first in the secure storage queue.
export function scheduleHomePages(identityRevision) {
  cancelScheduledHomePages();
  if (Platform.OS === "web") return prepareHomePages(identityRevision);
  scheduled = setTimeout(() => {
    scheduled = undefined;
    void prepareHomePages(identityRevision);
  }, 32);
}

// Start only the two default first pages while the authenticated home route mounts.
export async function prepareHomePages(identityRevision) {
  if (AppState.currentState !== "active" || !Number.isSafeInteger(identityRevision)) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  const listener = AppState.addEventListener("change", state => {
    if (state !== "active") controller.abort();
  });
  const unsubscribe = subscribeSession((token, event) => {
    if (!token || event?.identityRevision !== identityRevision) controller.abort();
  });
  try {
    const session = await getSession();
    if (controller.signal.aborted || session?.identityRevision !== identityRevision) return;
    await Promise.allSettled([
      listErrands({ size: 20, reuse: true }, session.accessToken, controller.signal),
      listLostPage(session.accessToken, controller.signal, { reuse: true }),
    ]);
  } catch {
    // The destination handles authentication, errors and retry.
  } finally {
    clearTimeout(timer);
    listener.remove();
    unsubscribe();
  }
}
