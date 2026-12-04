const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

test("public guides need no session and reject unsafe or inconsistent document URLs", async () => {
  let reply = {
    terms: { status: "CONFIGURED", url: "https://example.com/terms" },
    privacy: { status: "UNCONFIGURED", url: null },
  };
  const calls = [];
  const api = createLoader({
    "../api": {
      request: async (...args) => {
        calls.push(args);
        return reply;
      },
    },
  })("src/services/api/settings/guidesApi.js");
  assert.equal((await api.getPublicGuides()).terms.url, reply.terms.url);
  assert.equal(calls[0][0], "/api/info/public");
  assert.equal(calls[0][2].authenticated, false);
  for (const url of [
    "javascript:alert(1)",
    "http://example.com",
    "https://user:pass@example.com",
    null,
  ]) {
    reply = { ...reply, terms: { status: "CONFIGURED", url } };
    await assert.rejects(api.getPublicGuides());
  }
  reply = { notices: { status: "INVALID_CONFIGURATION", url: null } };
  assert.equal((await api.getMemberGuides("token")).notices.url, null);
  assert.equal(calls.at(-1)[1], "token");
  assert.equal(calls.at(-1)[0], "/api/info/member");
});
