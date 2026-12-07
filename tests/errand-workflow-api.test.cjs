const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const contract = require("./fixtures/contracts/errands.openapi.json");

const schemas = contract.components.schemas;
const requestId = "3f1c2b9e-8a4d-4c6e-9b2f-1a2b3c4d5e6f";
const workflow = {
  errandId: 15,
  status: "IN_PROGRESS",
  workflowStatus: "IN_PROGRESS",
  requesterId: 1,
  performerId: 2,
  rewardPoints: 20,
  fundingStatus: "RESERVED",
  currentAction: null,
  permissions: { canRequestCompletion: true, canRequestCancellation: true },
};
const application = {
  id: 7,
  errandId: 15,
  applicantId: 2,
  nickname: "수행자",
  status: "APPLIED",
  createdAt: "2026-11-17T00:00:00Z",
};

function harness(response) {
  const calls = [];
  const load = createLoader({
    "../api": {
      request: async (path, token, options = {}) => {
        calls.push({ path, token, ...options });
        return typeof response === "function" ? response(path) : response;
      },
    },
  });
  return { api: load("src/services/api/errand/errandApi.js"), calls };
}

function operation(path, method) {
  const op = contract.paths[path]?.[method];
  assert.ok(op, `${method.toUpperCase()} ${path} must exist in the contract`);
  return op;
}
function requestSchema(path, method) {
  const ref = Object.values(operation(path, method).requestBody.content)[0].schema.$ref;
  return schemas[ref.split("/").pop()];
}
function assertBodyMatches(body, schema) {
  const sent = JSON.parse(JSON.stringify(body));
  for (const key of Object.keys(sent))
    assert.ok(Object.hasOwn(schema.properties, key), `${key} is not a documented field`);
  for (const key of schema.required || []) assert.ok(Object.hasOwn(sent, key), `${key} missing`);
}

test("workflow_actions_call_documented_paths_methods_and_fields", async () => {
  const { api, calls } = harness(path =>
    path.includes("/applications") && !path.endsWith("/select") ? application : workflow
  );
  await api.applyToErrand(15, { requestId, message: " 제가 할게요 " }, "token");
  await api.withdrawErrandApplication(15, 7, "token");
  await api.selectErrandApplication(15, 7, "token");
  await api.requestErrandCompletion(15, { requestId }, "token");
  await api.requestErrandCancellation(15, { requestId, reason: "일정 변경" }, "token");
  await api.respondToErrandAction(15, 3, { decision: "AGREE" }, "token");

  const expected = [
    ["/api/errands/{id}/applications", "post"],
    ["/api/errands/{id}/applications/{applicationId}/withdraw", "post"],
    ["/api/errands/{id}/applications/{applicationId}/select", "post"],
    ["/api/errands/{id}/completion-requests", "post"],
    ["/api/errands/{id}/cancellation-requests", "post"],
    ["/api/errands/{id}/actions/{actionId}/respond", "post"],
  ];
  const ids = { id: "15", applicationId: "7", actionId: "3" };
  expected.forEach(([path, method], index) => {
    const call = calls[index];
    assert.equal(
      call.path,
      path.replace(/\{(\w+)\}/g, (_, key) => ids[key])
    );
    assert.equal(call.method.toLowerCase(), method);
    assert.equal(call.token, "token");
    const op = operation(path, method);
    if (op.requestBody) assertBodyMatches(call.body, requestSchema(path, method));
    else assert.equal(call.body, undefined);
  });
  assert.equal(calls[0].body.message, "제가 할게요");
  assert.equal(calls[0].body.requestId, requestId);
});

test("workflow_reads_use_documented_paths_and_keep_page_metadata", async () => {
  const page = {
    content: [application],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    hasNext: false,
  };
  const { api, calls } = harness(path => (path.endsWith("/workflow") ? workflow : page));
  const detail = await api.getErrandWorkflow(15, "token");
  const applicants = await api.listErrandApplications(15, { page: 0, size: 20 }, "token");
  const mine = await api.listMyErrandApplications({}, "token");

  assert.equal(calls[0].path, "/api/errands/15/workflow");
  operation("/api/errands/{id}/workflow", "get");
  assert.equal(calls[1].path, "/api/errands/15/applications");
  assert.deepEqual({ ...calls[1].query }, { page: 0, size: 20 });
  operation("/api/errands/{id}/applications", "get");
  assert.equal(calls[2].path, "/api/errands/me/applications");
  operation("/api/errands/me/applications", "get");

  assert.equal(detail.errandId, "15");
  assert.equal(applicants.totalPages, 1);
  assert.equal(applicants.content[0].id, "7");
  assert.equal(applicants.content[0].applicantId, 2);
  assert.equal(mine.page, 0);
});

test("missing_permissions_default_to_false_so_no_action_is_offered", async () => {
  const { api } = harness({ ...workflow, permissions: { canRespond: "yes" } });
  const detail = await api.getErrandWorkflow(15, "token");
  assert.deepEqual(
    Object.keys(detail.permissions).sort(),
    Object.keys(schemas.Permissions.properties).sort()
  );
  assert.ok(Object.values(detail.permissions).every(value => value === false));
});

test("malformed_workflow_and_application_responses_are_rejected", async () => {
  await assert.rejects(() =>
    harness({ ...workflow, workflowStatus: "DONE" }).api.getErrandWorkflow(15, "t")
  );
  await assert.rejects(() =>
    harness({ ...workflow, errandId: null }).api.getErrandWorkflow(15, "t")
  );
  await assert.rejects(() =>
    harness({ ...application, status: "UNKNOWN" }).api.applyToErrand(15, { requestId }, "t")
  );
  await assert.rejects(() => harness({ content: null }).api.listMyErrandApplications({}, "t"));
});

test("documented_enums_match_client_validation", () => {
  assert.deepEqual(schemas.ErrandWorkflowResponse.properties.workflowStatus.enum, [
    "MATCHING",
    "IN_PROGRESS",
    "COMPLETION_PENDING",
    "CANCELLATION_PENDING",
    "UNDER_REVIEW",
    "COMPLETED",
    "CANCELLED",
  ]);
  assert.deepEqual(schemas.ErrandApplicationResponse.properties.status.enum, [
    "APPLIED",
    "WITHDRAWN",
    "SELECTED",
    "REJECTED",
  ]);
  assert.deepEqual(schemas.RespondRequest.properties.decision.enum, ["AGREE", "DISAGREE"]);
});

test("invalid_inputs_are_rejected_before_any_request", async () => {
  const { api, calls } = harness(workflow);
  const invalid = [
    () => api.applyToErrand(15, { requestId: "not-a-uuid" }, "t"),
    () => api.applyToErrand(15, {}, "t"),
    () => api.applyToErrand(15, { requestId, message: "가".repeat(501) }, "t"),
    () => api.applyToErrand("0", { requestId }, "t"),
    () => api.applyToErrand("1/../2", { requestId }, "t"),
    () => api.withdrawErrandApplication(15, -1, "t"),
    () => api.requestErrandCompletion(15, { requestId, reason: "가".repeat(1001) }, "t"),
    () => api.requestErrandCancellation(15, { requestId }, "t"),
    () => api.requestErrandCancellation(15, { requestId, reason: "   " }, "t"),
    () => api.respondToErrandAction(15, 3, { decision: "MAYBE" }, "t"),
    () => api.respondToErrandAction(15, 3, { decision: "DISAGREE" }, "t"),
  ];
  for (const call of invalid) await assert.rejects(call);
  assert.equal(calls.length, 0);
});

test("optional_texts_are_omitted_when_blank", async () => {
  const { api, calls } = harness(path => (path.endsWith("/applications") ? application : workflow));
  await api.applyToErrand(15, { requestId, message: "" }, "t");
  await api.requestErrandCompletion(15, { requestId, reason: "   " }, "t");
  await api.respondToErrandAction(
    15,
    3,
    { decision: "DISAGREE", reason: " 아직 안 받았어요 " },
    "t"
  );
  assert.equal(calls[0].body.message, undefined);
  assert.equal(calls[1].body.reason, undefined);
  assert.equal(calls[2].body.reason, "아직 안 받았어요");
});

test("review_opinions_use_documented_contract_and_require_content", async () => {
  const opinion = { id: 4, actionId: 3, authorId: 1, content: "사진 보냈어요" };
  const { api, calls } = harness(path =>
    calls.at(-1)?.method === "POST" ? opinion : { content: [opinion], page: 0, totalPages: 1 }
  );
  const page = await api.listErrandActionOpinions(15, 3, {}, "token");
  const saved = await api.submitErrandActionOpinion(
    15,
    3,
    { requestId, content: " 사진 보냈어요 " },
    "token"
  );
  const path = "/api/errands/{id}/actions/{actionId}/opinions";
  operation(path, "get");
  assert.equal(calls[0].path, "/api/errands/15/actions/3/opinions");
  assert.equal(calls[1].method, "POST");
  assertBodyMatches(calls[1].body, requestSchema(path, "post"));
  assert.equal(calls[1].body.content, "사진 보냈어요");
  assert.equal(page.content[0].id, "4");
  assert.equal(saved.id, "4");

  const before = calls.length;
  await assert.rejects(() =>
    api.submitErrandActionOpinion(15, 3, { requestId, content: " " }, "t")
  );
  await assert.rejects(() =>
    api.submitErrandActionOpinion(15, 3, { requestId, content: "가".repeat(2001) }, "t")
  );
  await assert.rejects(() => api.submitErrandActionOpinion(15, 3, { content: "의견" }, "t"));
  assert.equal(calls.length, before);
});

test("review requests validate reason and accept only the matching action under review", async () => {
  const reviewed = { ...workflow, workflowStatus: "UNDER_REVIEW", currentAction: { id: 5 } };
  const { api, calls } = harness(reviewed);
  for (const reason of ["", " ", "가".repeat(1001), null]) {
    await assert.rejects(api.requestErrandReview(15, 5, { reason }, "token"));
  }
  assert.equal(calls.length, 0);
  await api.requestErrandReview(15, 5, { reason: " 확인이 필요해요 " }, "token");
  assert.equal(calls[0].path, "/api/errands/15/actions/5/review");
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].token, "token");
  assert.equal(calls[0].body.reason, "확인이 필요해요");
  assert.deepEqual(Object.keys(calls[0].body), ["reason"]);
  for (const invalid of [
    { ...reviewed, errandId: 16 },
    { ...reviewed, currentAction: { id: 6 } },
    { ...reviewed, workflowStatus: "COMPLETED" },
  ]) {
    await assert.rejects(
      harness(invalid).api.requestErrandReview(15, 5, { reason: "검토" }, "token")
    );
  }
});
