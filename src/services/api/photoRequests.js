import { subscribeSession } from "../session";

const pending = new Map();
const photoPath = /^\/(?:api\/errands|lost\/items|community\/posts)\/[1-9]\d*\/photos\/[1-9]\d*$/;

function isPhotoRead(path, options) {
  return (
    (options.responseType === "blob" || options.responseType === "bytes") &&
    photoPath.test(path) &&
    Object.keys(options).every(key => ["signal", "responseType", "method"].includes(key))
  );
}

function aborted() {
  return Object.assign(new Error("사진 요청이 취소되었습니다."), { name: "AbortError" });
}

function forget(entry) {
  if (pending.get(entry.key) === entry) pending.delete(entry.key);
}

function subscribe(entry, signal) {
  entry.readers++;
  return new Promise((resolve, reject) => {
    let active = true;
    const finish = (handler, value) => {
      if (!active) return;
      active = false;
      signal?.removeEventListener("abort", cancel);
      if (--entry.readers === 0 && !entry.settled) {
        forget(entry);
        entry.controller.abort();
      }
      handler(value);
    };
    const cancel = () => finish(reject, aborted());
    signal?.addEventListener("abort", cancel, { once: true });
    entry.promise.then(
      value => finish(resolve, value),
      error => finish(reject, error)
    );
  });
}

// Only concurrent readers share a response. The normal authenticated send still verifies
// the session before delivering it, and each view owns its own web object URL.
export async function sendWithPhotoSharing(path, session, options, send, sessionChanged) {
  if (options.method !== undefined && options.method !== "GET") {
    // Readers starting during or after a write cannot join a pre-write download.
    pending.clear();
    try {
      return await send(path, session, options);
    } finally {
      pending.clear();
    }
  }
  if (!isPhotoRead(path, options)) return send(path, session, options);
  if (options.signal?.aborted) throw aborted();

  const key = options.responseType + path;
  const previous = pending.get(key);
  if (
    previous &&
    previous.revision === session.revision &&
    previous.identityRevision === session.identityRevision &&
    previous.token === session.accessToken
  )
    return subscribe(previous, options.signal);

  const controller = new AbortController();
  const entry = {
    key,
    controller,
    revision: session.revision,
    identityRevision: session.identityRevision,
    token: session.accessToken,
    readers: 0,
    settled: false,
  };
  pending.set(key, entry);
  const unsubscribe = subscribeSession((token, next) => {
    forget(entry);
    if (!token || next.identityRevision !== entry.identityRevision) {
      entry.changed = true;
      controller.abort();
    }
  });
  entry.promise = send(path, session, { ...options, signal: controller.signal })
    .then(
      value => {
        if (!entry.changed) return value;
        if (options.responseType === "blob") value?.close?.();
        throw sessionChanged();
      },
      error => {
        throw entry.changed ? sessionChanged() : error;
      }
    )
    .finally(() => {
      entry.settled = true;
      forget(entry);
      unsubscribe();
    });
  return subscribe(entry, options.signal);
}
