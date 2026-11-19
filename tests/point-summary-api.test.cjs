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
