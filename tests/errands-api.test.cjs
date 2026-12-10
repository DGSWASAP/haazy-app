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

test("recommendation uses every page and skips ineligible, changed, and removed errands", async () => {
  const active = (id, requesterId = 3) => ({
    ...item,
    id,
    requesterId,
    status: "MATCHING",
    performerId: null,
  });
  const longId = "9007199254740993";
  const calls = [];
  const load = createLoader(
    {
      "../api": {
        request: async (path, token, options) => {
          calls.push({ path, token, ...options });
          const page = options.query?.page;
          if (path === "/api/users/me/blocks")
            return {
              page,
              size: 100,
              hasNext: page === 0,
              totalPages: 2,
              totalElements: 1,
              content: page === 0 ? [] : [{ userId: 9, nickname: "차단된 회원" }],
            };
          if (path === "/api/errands/me/applications")
            return {
              page,
              totalPages: 2,
              content: page === 0 ? [] : [{ id: 30, errandId: 19, status: "APPLIED" }],
            };
          if (path === "/api/errands")
            return {
              number: page,
              totalPages: 2,
              content:
                page === 0
                  ? [
                      item,
                      active(16, 1),
                      active(17, 9),
                      { ...active(18), performerId: 4 },
                      active(19),
                      { ...active(20), status: "COMPLETED" },
                      active(21),
                      active(22),
                    ]
                  : [
                      active(22),
                      options.json.parse(
                        `{"id":${longId},"requesterId":3,"title":"물","price":100,"status":"MATCHING","performerId":null}`
                      ),
                    ],
            };
          if (path === "/api/errands/21") return { ...active(21), status: "IN_PROGRESS" };
          if (path === "/api/errands/22")
            throw Object.assign(new Error("removed"), { status: 404 });
          if (path === `/api/errands/${longId}`) {
            return options.json.parse(
              JSON.stringify(active(longId)).replace(`"${longId}"`, longId)
            );
          }
          throw new Error(`Unexpected path: ${path}`);
        },
      },
    },
    { Math: { random: () => 0, min: Math.min, floor: Math.floor } }
  );
  const api = load("src/services/api/errand/errandApi.js");
  const { signal } = new AbortController();
  assert.equal((await api.recommendErrand(1, "token", signal)).id, longId);
  assert.deepEqual(
    calls.filter(call => call.query === undefined).map(call => call.path),
    ["/api/errands/21", "/api/errands/22", `/api/errands/${longId}`]
  );
  assert.ok(calls.every(call => call.token === "token" && call.signal === signal && !call.method));
});

test("a nonzero random draw chooses a later candidate and checks its latest state", async () => {
  const second = { ...item, id: 16, performerId: null, status: "MATCHING" };
  const load = createLoader(
    {
      "../api": {
        request: async (path, token, { query }) => {
          if (path === "/api/users/me/blocks")
            return { ...query, totalPages: 0, totalElements: 0, hasNext: false, content: [] };
          if (path === "/api/errands/me/applications")
            return { page: 0, totalPages: 0, content: [] };
          if (path === "/api/errands")
            return {
              number: 0,
              totalPages: 1,
              content: [{ ...second, id: 15 }, second],
            };
          assert.equal(path, "/api/errands/16");
          return second;
        },
      },
    },
    { Math: { random: () => 0.75, floor: Math.floor } }
  );
  const api = load("src/services/api/errand/errandApi.js");
  assert.equal((await api.recommendErrand(2, "token")).id, "16");
});

test("an empty recommendation is distinct from a failed listing", async () => {
  let failure = false;
  const load = createLoader({
    "../api": {
      request: async path => {
        if (path === "/api/users/me/blocks") {
          return {
            page: 0,
            size: 100,
            hasNext: false,
            totalPages: 0,
            totalElements: 0,
            content: [],
          };
        }
        if (path === "/api/errands/me/applications") return { page: 0, totalPages: 0, content: [] };
        if (failure) throw new Error("offline");
        return { number: 0, totalPages: 1, content: [item] };
      },
    },
  });
  const api = load("src/services/api/errand/errandApi.js");
  assert.equal(await api.recommendErrand(1, "token"), null);
  failure = true;
  await assert.rejects(api.recommendErrand(1, "token"), /offline/);
});

test("a recommendation rejects a repeated application page before looking for candidates", async () => {
  const requestedPages = [];
  const load = createLoader({
    "../api": {
      request: async (path, token, { query }) => {
        if (path === "/api/users/me/blocks") {
          return { ...query, hasNext: false, totalPages: 0, totalElements: 0, content: [] };
        }
        assert.equal(path, "/api/errands/me/applications");
        requestedPages.push(query.page);
        return { page: 0, totalPages: 2, content: [] };
      },
    },
  });
  const api = load("src/services/api/errand/errandApi.js");
  await assert.rejects(api.recommendErrand(1, "token"), /심부름 신청 목록 응답/);
  assert.deepEqual(requestedPages, [0, 1]);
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
