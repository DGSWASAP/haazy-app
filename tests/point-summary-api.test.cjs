const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const contract = require("./fixtures/contracts/points.openapi.json");

const summary = {
  confirmedBalance: 1500,
  reservedPoints: 300,
  availableBalance: 1200,
  pendingRewardPoints: 200,
  balanceConsistent: true,
  pendingRewardPointsKnown: true,
  completedErrandCount: 4,
  communityPostCount: 2,
  unfundedRequestedErrandCount: 0,
  unfundedAssignedErrandCount: 0,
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

test("point_summary_uses_documented_path_and_fields", async () => {
  const { api, calls } = harness(summary);
  const result = await api.getMyPointSummary("token");
  assert.ok(contract.paths["/api/points/me/summary"].get);
  assert.equal(calls[0].path, "/api/points/me/summary");
  assert.equal(calls[0].method, undefined);
  const documented = Object.keys(contract.components.schemas.PointSummaryResponse.properties);
  for (const key of Object.keys(result)) assert.ok(documented.includes(key), key);
  assert.equal(result.availableBalance, 1200);
  assert.equal(result.pendingRewardPoints, 200);
});

test("point_summary_keeps_server_unknowns_unknown_and_rejects_invalid_balance", async () => {
  const unknown = await harness({
    ...summary,
    availableBalance: 1200,
    balanceConsistent: false,
    pendingRewardPoints: null,
    pendingRewardPointsKnown: false,
  }).api.getMyPointSummary("t");
  assert.equal(unknown.availableBalance, null);
  assert.equal(unknown.pendingRewardPoints, null);
  await assert.rejects(() =>
    harness({ ...summary, confirmedBalance: null }).api.getMyPointSummary("t")
  );
});

test("profile_activity_counts_come_only_from_documented_server_fields", async () => {
  const me = {
    id: 1,
    email: "a@school.example",
    nickname: "별명",
    completedErrandCount: 4,
    communityPostCount: 2,
  };
  const documented = Object.keys(contract.components.schemas.UserMeResponse.properties);
  assert.ok(documented.includes("completedErrandCount"));
  assert.ok(documented.includes("communityPostCount"));
  const profile = await harness(me).api.getMyProfile("t");
  assert.equal(profile.completedErrandCount, 4);
  assert.equal(profile.communityPostCount, 2);
  const missing = await harness({
    ...me,
    completedErrandCount: -1,
    communityPostCount: "2",
  }).api.getMyProfile("t");
  assert.equal(missing.completedErrandCount, null);
  assert.equal(missing.communityPostCount, null);
});
