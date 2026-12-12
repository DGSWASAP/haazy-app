const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const contract = require("./fixtures/contracts/profile.openapi.json");

const profile = {
  id: 3,
  nickname: "작성자",
  grade: "SILVER",
  avatarId: "star",
  introduction: "",
  pointBalance: 120,
  completedErrandCount: 4,
  communityPostCount: 2,
  recruitingErrands: {
    content: [],
    page: 0,
    size: 1,
    totalPages: 0,
    totalElements: 0,
    hasNext: false,
  },
};

function harness(response) {
  const calls = [];
  const load = createLoader({
    "./api": {
      request: async (path, token, options = {}) => {
        calls.push({ path, token, ...options });
        return response;
      },
    },
  });
  return { api: load("src/services/api/mypageApi.js"), calls };
}

test("public_profile_uses_documented_path_and_keeps_only_public_fields", async () => {
  const { api, calls } = harness(profile);
  const result = await api.getPublicProfile(3, { size: 1 }, "token");
  assert.ok(contract.paths["/api/users/{userId}/profile"].get);
  assert.equal(calls[0].path, "/api/users/3/profile");
  assert.deepEqual({ ...calls[0].query }, { page: 0, size: 1 });
  assert.equal(calls[0].method, undefined);
  assert.equal(result.nickname, "작성자");
  assert.equal(result.tier, "실버");
  assert.equal(result.completedErrandCount, 4);
  const documented = Object.keys(contract.components.schemas.PublicUserProfileResponse.properties);
  assert.ok(Object.keys(result).every(key => documented.includes(key) || key === "tier"));
});

test("public_profile_rejects_mismatched_or_invalid_responses", async () => {
  await assert.rejects(() =>
    harness({ ...profile, id: 4 }).api.getPublicProfile(3, { size: 1 }, "t")
  );
  await assert.rejects(() =>
    harness({ ...profile, nickname: " " }).api.getPublicProfile(3, { size: 1 }, "t")
  );
  const { api, calls } = harness(profile);
  await assert.rejects(() => api.getPublicProfile("03", { size: 1 }, "t"));
  await assert.rejects(() => api.getPublicProfile(0, { size: 1 }, "t"));
  assert.equal(calls.length, 0);
  const unknown = await harness({
    ...profile,
    grade: "NEW",
    completedErrandCount: null,
  }).api.getPublicProfile(3, { size: 1 }, "t");
  assert.equal(unknown.tier, "미등급");
  assert.equal(unknown.completedErrandCount, null);
});
