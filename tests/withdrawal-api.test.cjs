const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

test("withdrawal requires explicit consent and a valid session-bound preview token", async () => {
  let reply = { pointBalance: 100, blockers: [], confirmationToken: "confirmation" };
  const calls = [];
  const api = createLoader({
    "../api": {
      request: async (...args) => {
        calls.push(args);
        return reply;
      },
    },
  })("src/services/api/settings/withdrawalApi.js");
  assert.equal((await api.previewWithdrawal()).pointBalance, 100);
  await assert.rejects(
    api.confirmWithdrawal({ consent: false, confirmationToken: "confirmation" })
  );
  await assert.rejects(api.confirmWithdrawal({ consent: true, confirmationToken: "" }));
  assert.equal(calls.length, 1);
  reply = null;
  await api.confirmWithdrawal({ consent: true, confirmationToken: "confirmation" }, "token");
  assert.equal(calls.at(-1)[2].method, "POST");
  reply = { pointBalance: 100, blockers: [], confirmationToken: null };
  await assert.rejects(api.previewWithdrawal());
});

test("withdrawal cleanup follows token rotation but never clears a replacement login", async () => {
  const session = createLoader()("src/services/session.js");
  await session.saveSession({ accessToken: "owner" });
  const owner = await session.getSession();
  await session.replaceSession(owner.revision, { accessToken: "rotated" });
  assert.equal(await session.clearSessionForIdentity(owner.identityRevision), true);
  assert.equal(await session.getSession(), null);
  await session.saveSession({ accessToken: "other" });
  assert.equal(await session.clearSessionForIdentity(owner.identityRevision), false);
  assert.equal((await session.getSession()).accessToken, "other");
});
