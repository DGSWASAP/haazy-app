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

function authoredPosts(counts, authorIndexes, { total = 302, failAt = -1 } = {}) {
  let me = 0;
  const calls = [];
  const posts = Array.from({ length: total }, (_, index) => ({
    id: index + 1,
    title: "일상",
    content: "내용",
    authorId: authorIndexes.includes(index) ? 2 : 1,
  }));
  const request = async (path, token, options) => {
    assert.equal(token, "token");
    if (path === "/api/users/me") {
      calls.push("me");
      const count = counts[Math.min(me++, counts.length - 1)];
      return { id: 2, email: "author@example.invalid", nickname: "나", communityPostCount: count };
    }
    const { page, size } = options.query;
    calls.push(page);
    if (page === failAt) throw new Error("다음 페이지 실패");
    return posts.slice(page * size, (page + 1) * size);
  };
  const api = createLoader({
    "./api": { request },
    "../api": { request },
  })("src/services/api/mypageApi.js");
  return { calls, get: () => api.getMyPosts("token") };
}

test("fresh personal counts avoid empty-board scans and stop only after all own rows", async () => {
  const empty = authoredPosts([0], []);
  assert.equal((await empty.get()).length, 0);
  assert.deepEqual(empty.calls, ["me"]);
  const several = authoredPosts([3], [2, 44, 108]);
  assert.deepEqual(
    Array.from(await several.get(), p => p.id),
    ["3", "45", "109"]
  );
  assert.deepEqual(several.calls, ["me", 0, 1, "me"]);
});

test("invalid, outdated or changing totals keep scanning and still surface page failures", async () => {
  for (const counts of [[null], [-1], [5], [1, 2], [1, null]]) {
    const all = authoredPosts(counts, [4, 251]);
    assert.deepEqual(
      Array.from(await all.get(), p => p.id),
      ["5", "252"]
    );
    assert.deepEqual(all.calls.filter(Number.isInteger), [0, 1, 2, 3]);
  }
  const exceeded = authoredPosts([1], [1, 5, 231]);
  assert.deepEqual(
    Array.from(await exceeded.get(), p => p.id),
    ["2", "6", "232"]
  );
  assert.deepEqual(exceeded.calls, ["me", 0, 1, 2, 3]);
  const failed = authoredPosts([2], [1, 201], { failAt: 1 });
  await assert.rejects(failed.get(), /다음 페이지 실패/);
});
