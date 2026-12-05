const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

function harness() {
  const calls = [];
  const load = createLoader({
    "../api": {
      request: async (...args) => {
        calls.push(args);
        return {};
      },
    },
  });
  return { api: load("src/services/api/community/communityApi.js"), calls };
}

test("community create and update preserve server-supported long content", async () => {
  const { api, calls } = harness();
  for (const length of [3001, 10000]) {
    const content = "가".repeat(length);
    await api.createPost("제목", content, "token", 4);
    await api.updatePost("15", "제목", content, "token");
    for (const [, token, options] of calls.slice(-2)) {
      assert.equal(token, "token");
      assert.equal(options.body.content, content);
    }
  }
  assert.equal(calls[0][0], "/community/posts");
  assert.equal(calls[1][0], "/community/posts/15");
  assert.equal(calls[0][2].method, "POST");
  assert.equal(calls[1][2].method, "PATCH");
});

test("community invalid content is rejected before create or update reaches the server", () => {
  const { api, calls } = harness();
  for (const content of ["", "  ", "가".repeat(10001), null, undefined]) {
    assert.throws(() => api.createPost("제목", content, "token", 4), /10,000/);
    assert.throws(() => api.updatePost("15", "제목", content, "token"), /10,000/);
  }
  assert.equal(calls.length, 0);
});
