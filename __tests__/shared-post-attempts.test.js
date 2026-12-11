const createLoader = require("../tests/helpers/load-module.cjs");

function harness() {
  let listener;
  let next = 0;
  const service = createLoader({
    "./requestId": { createRequestId: () => `request-${++next}` },
    "./session": { subscribeSession: callback => (listener = callback) },
  })("src/services/sharedPostAttempts.js");
  return { ...service, event: event => listener(null, event) };
}

test("unknown sends reuse IDs while confirmed sends allow a new intentional share", () => {
  const h = harness();
  const first = h.getSharedPostAttempt(1, "15", "post A");
  expect(h.getSharedPostAttempt(1, "15", "post A")).toBe(first);
  expect(h.getSharedPostAttempt(1, "28", "post A").requestId).not.toBe(first.requestId);
  expect(h.getSharedPostAttempt(1, "15", "post B").requestId).not.toBe(first.requestId);
  h.confirmSharedPostAttempt(first);
  expect(h.getSharedPostAttempt(1, "15", "post A").requestId).not.toBe(first.requestId);
});

test("token refresh preserves attempts, logout and a new account discard them", () => {
  const h = harness();
  const first = h.getSharedPostAttempt(1, "15", "post A");
  h.event({ reason: "refresh", identityRevision: 1 });
  expect(h.getSharedPostAttempt(1, "15", "post A")).toBe(first);
  h.event({ reason: "logout", identityRevision: 2 });
  const next = h.getSharedPostAttempt(3, "15", "post A");
  expect(next.requestId).not.toBe(first.requestId);
  h.confirmSharedPostAttempt(first);
  expect(h.getSharedPostAttempt(3, "15", "post A")).toBe(next);
});
