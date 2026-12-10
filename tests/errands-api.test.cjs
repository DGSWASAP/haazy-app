const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const contract = require("./fixtures/contracts/errands.openapi.json");

const body = { categoryId: 1, title: "물 가져다 주세요", content: "본관 앞", price: 20 };
const item = {
  ...body,
  id: 15,
  requesterId: 1,
  performerId: 2,
  status: "IN_PROGRESS",
  createdAt: "2026-11-07T00:00:00Z",
};
function harness(response) {
  const calls = [];
  const load = createLoader({
    "../api": {
      request: async (path, token, options = {}) => {
        calls.push({ path, token, ...options });
        return response;
      },
    },
  });
  return { api: load("src/services/api/errand/errandApi.js"), calls };
}

test("errand_creator_comes_from_JWT_and_only_documented_fields_are_sent", async () => {
  const { api, calls } = harness(15);
  await api.createErrand({ ...body, requesterId: 18, photos: ["local-only"] }, "token");
  await api.updateErrand(15, { ...body, requesterId: 99 }, "token");
  for (const call of calls) {
    assert.deepEqual(JSON.parse(JSON.stringify(call.body)), body);
    assert.ok(
      Object.keys(call.body).every(key =>
        Object.hasOwn(contract.components.schemas.ErrandDto.properties, key)
      )
    );
  }
  assert.equal(calls[0].path, "/api/errands");
  assert.equal(calls[1].path, "/api/errands/15");
});

test("invalid_errand_amount_title_and_category_are_rejected_before_request", () => {
  const { api, calls } = harness(15);
  for (const invalid of [
    { price: -1 },
    { price: 0.5 },
    { price: 2147483648 },
    { price: NaN },
    { categoryId: -1 },
    { categoryId: 1.5 },
    { categoryId: "1" },
    { title: " " },
    { title: "가".repeat(101) },
    { content: {} },
  ])
    assert.throws(() => api.createErrand({ ...body, ...invalid }));
  assert.equal(calls.length, 0);
});

test("errand_history_retains_page_metadata_and_rejects_malformed_pages", async () => {
  const response = { content: [item], totalPages: 2, number: 0, totalElements: 2 };
  const { api, calls } = harness(response);
  const page = await api.listMyErrandsHistory({ page: 0, size: 1 }, "token");
  assert.equal(calls[0].path, "/api/errands/me/history");
  assert.equal(calls[0].query.size, 1);
  assert.equal(page.totalPages, 2);
  assert.equal(page.content[0].id, "15");
  const invalid = harness({ content: null, totalPages: 2 });
  await assert.rejects(() => invalid.api.listErrands());
});

test("my_history_role_compares_current_identity_and_does_not_invent_status_or_swallow_failure", async () => {
  let failed = false;
  const load = createLoader({
    "./api": {
      request: async path => {
        if (path === "/api/users/me")
          return {
            id: 1,
            nickname: "별명",
            name: "사용자",
            email: "student@school.example",
            grade: null,
          };
        if (failed) throw new Error("offline");
        return {
          content: [
            item,
            { ...item, id: 16, requesterId: 2, performerId: 1, status: undefined },
            { ...item, id: 17, requesterId: 3, performerId: 4 },
          ],
        };
      },
    },
  });
  const api = load("src/services/api/mypageApi.js");
  const history = await api.getMyErrandsHistory({}, "token");
  assert.deepEqual(
    Array.from(history, row => [row.id, row.role]),
    [
      ["15", "requested"],
      ["16", "performed"],
    ]
  );
  assert.equal(history[1].status, undefined);
  failed = true;
  await assert.rejects(() => api.getMyErrandsHistory({}, "token"), /offline/);
  await assert.rejects(() => api.getMyErrands({}, "token"), /offline/);
});

test("random matching posts no body and accepts new and already matched outcomes", async () => {
  for (const newlyMatched of [true, false]) {
    const result = {
      errandId: 15,
      performerId: 2,
      nickname: "도우미",
      status: "IN_PROGRESS",
      workflowStatus: "IN_PROGRESS",
      newlyMatched,
    };
    const { api, calls } = harness(result);
    const controller = new AbortController();
    assert.deepEqual(
      JSON.parse(JSON.stringify(await api.randomMatchErrand(15, "token", controller.signal))),
      {
        ...result,
        errandId: "15",
        performerId: "2",
      }
    );
    assert.equal(calls[0].path, "/api/errands/15/random-match");
    assert.equal(calls[0].method, "POST");
    assert.equal(calls[0].body, undefined);
    assert.equal(calls[0].signal, controller.signal);
  }
  const { api } = harness({ errandId: 16 });
  await assert.rejects(api.randomMatchErrand(15, "token"));
});

test("errand supports server point and content limits including encoded location", async () => {
  const { api, calls } = harness(15);
  await api.createErrand({ ...body, price: 2147483647, content: "가".repeat(10000) }, "token");
  assert.equal(calls[0].body.price, 2147483647);
  assert.equal(calls[0].body.content.length, 10000);
  assert.throws(() => api.createErrand({ ...body, content: "가".repeat(10001) }), /10,000/);
  assert.throws(
    () => api.createErrand({ ...body, location: "본관", content: "가".repeat(10000) }),
    /10,000/
  );
  assert.equal(calls.length, 1);
});
