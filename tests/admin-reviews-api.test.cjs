const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

test("admin review resolution validates the reason and refuses a different action result", async () => {
  const calls = [];
  let reply = {
    errandId: 15,
    workflowStatus: "COMPLETED",
    currentAction: { id: 7 },
    permissions: {},
  };
  const api = createLoader({
    "../api": {
      request: async (...args) => {
        calls.push(args);
        return reply;
      },
    },
    "../errand/errandApi": { normalizeWorkflow: value => value },
  })("src/services/api/admin/reviewsApi.js");
  await assert.rejects(api.resolveErrandReview(7, { decision: "COMPLETE", reason: " " }));
  assert.equal(calls.length, 0);
  await api.resolveErrandReview(7, { decision: "COMPLETE", reason: "증빙 확인" }, "token");
  assert.equal(calls[0][0], "/auth/admin/errand-reviews/7/resolve");
  assert.equal(calls[0][2].body.reason, "증빙 확인");
  reply = { ...reply, currentAction: { id: 8 } };
  await assert.rejects(api.resolveErrandReview(7, { decision: "COMPLETE", reason: "확인" }));
  reply = {
    content: [{ actionId: 7, errandId: 15, title: "심부름", kind: "COMPLETION", cause: "TIMEOUT" }],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    hasNext: false,
  };
  assert.equal((await api.listErrandReviews()).content[0].actionId, "7");
  reply = { ...reply, page: 1 };
  await assert.rejects(api.listErrandReviews());
});
