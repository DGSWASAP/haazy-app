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
  const legacy = await api.getPublicGuides();
  assert.equal(legacy.terms.url, reply.terms.url);
  assert.equal(legacy.termsVersion, null);
  assert.equal(calls[0][0], "/api/info/public");
  assert.equal(calls[0][2].authenticated, false);
  for (const termsVersion of ["child-safety-v1", "a".repeat(64)]) {
    reply = { ...reply, termsVersion };
    assert.equal((await api.getPublicGuides()).termsVersion, termsVersion);
  }
  for (const termsVersion of [0, {}, [], "", " v1", "v1\n", "v/1", "a".repeat(65)]) {
    reply = { ...reply, termsVersion };
    assert.equal((await api.getPublicGuides()).termsVersion, null);
  }
  const configured = reply.terms;
  reply = { ...reply, terms: { status: "UNCONFIGURED", url: null }, termsVersion: "v1" };
  assert.equal((await api.getPublicGuides()).termsVersion, null);
  reply = { ...reply, terms: configured };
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
