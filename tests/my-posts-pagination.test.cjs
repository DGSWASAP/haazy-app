const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

test("my posts include older pages and keep partial failures from looking like an empty history", async () => {
  const calls = [];
  let fail = false;
  const posts = Array.from({ length: 101 }, (_, index) => ({
    id: index + 1,
    title: "글",
    content: "내용",
    authorId: index === 100 ? 2 : 1,
  }));
  const request = async (path, token, options) => {
    assert.equal(token, "token");
    if (path === "/api/users/me") return { id: 2, email: "me@example.com", nickname: "나" };
    const { page = 0, size = 20 } = options.query || {};
    calls.push(page);
    if (fail && page === 1) throw new Error("page failed");
    return posts.slice(page * size, (page + 1) * size);
  };
  const api = createLoader({
    "./api": { request, getValidAccessToken: async () => "token" },
    "../api": { request },
  })("src/services/api/mypageApi.js");
  assert.equal((await api.getMyPosts())[0]?.authorId, 2);
  assert.deepEqual(calls, [0, 1]);
  fail = true;
  await assert.rejects(api.getMyPosts("token"), /page failed/);
});
