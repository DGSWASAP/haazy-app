import { createRequestId } from "./requestId";
import { subscribeSession } from "./session";

let owner;
const attempts = new Map();

subscribeSession((_token, event) => {
  if (event.reason === "refresh") return;
  attempts.clear();
  owner = event.identityRevision;
});

// A picker can unmount while the server's result is still unknown.
export function getSharedPostAttempt(identityRevision, conversationId, content) {
  if (owner !== identityRevision) {
    attempts.clear();
    owner = identityRevision;
  }
  const key = JSON.stringify([conversationId, content]);
  if (!attempts.has(key)) attempts.set(key, { key, content, requestId: createRequestId() });
  return attempts.get(key);
}

export function confirmSharedPostAttempt(attempt) {
  if (attempts.get(attempt.key) === attempt) attempts.delete(attempt.key);
}
