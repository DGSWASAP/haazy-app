const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const contract = require("./fixtures/contracts/lost-found.openapi.json");

const payload = {
  type: "LOST",
  categoryId: 9,
  title: "검은 지갑",
  content: "학생증이 있습니다.",
  location: "본관 1층",
  occurredDate: "2026-11-07",
  occurredTime: "15:30",
  characteristics: "검은색",
};
const item = {
  ...payload,
  id: 15,
  authorId: 1,
  status: "SEARCHING",
  occurredTime: "15:30:00",
  createdAt: "2026-11-07T00:00:00Z",
  updatedAt: "2026-11-07T00:00:00Z",
};
function harness() {
  let result = item,
    failure;
  const calls = [];
  const load = createLoader({
    "../api": {
      request: async (path, token, options = {}) => {
        calls.push({ path, token, method: "GET", ...options });
        if (failure) throw failure;
        return result;
      },
    },
  });
  return {
    api: load("src/services/api/lostFound/lostFoundApi.js"),
    calls,
    reply: value => {
      result = value;
    },
    fail: error => {
      failure = error;
    },
  };
}

test("all_six_lost_operations_match_published_fields_without_points_or_status_mutation", async () => {
  const h = harness();
  h.reply([item]);
  assert.equal((await h.api.listLostItems("token"))[0].id, "15");
  h.reply(item);
  await h.api.getLostItem(15, "token");
  await h.api.createLostItem(
    { ...payload, authorId: 99, status: "COMPLETED", price: 100 },
    "token"
  );
  await h.api.updateLostItem(15, { ...payload, type: "FOUND", status: "COMPLETED" }, "token");
  h.reply(null);
  assert.equal(await h.api.deleteLostItem(15, "token"), null);
  h.reply([{ id: 9, name: "지갑" }]);
  assert.equal((await h.api.getLostCategories("token"))[0].name, "지갑");
  const operations = h.calls.map(call => `${call.method} ${call.path}`);
  const expected = Object.entries(contract.paths).flatMap(([path, methods]) =>
    Object.keys(methods).map(method => `${method.toUpperCase()} ${path.replace("{id}", "15")}`)
  );
  assert.deepEqual(operations.sort(), expected.sort());
  for (const call of h.calls.filter(call => call.body)) {
    const schema =
      contract.components.schemas[
        call.method === "POST" ? "LostItemCreateRequest" : "LostItemUpdateRequest"
      ];
    assert.ok(Object.keys(call.body).every(key => Object.hasOwn(schema.properties, key)));
    assert.ok(schema.required.every(key => Object.hasOwn(call.body, key)));
    assert.equal(call.body.occurredTime, "15:30:00");
    assert.equal(call.body.location, "본관 1층");
  }
  assert.ok(h.calls.every(call => call.path.startsWith("/lost/items")));
});

test("invalid_calendar_dates_times_and_lengths_stop_before_request", async () => {
  const h = harness();
  for (const invalid of [
    { occurredDate: "2026-02-29" },
    { occurredDate: "2026-04-31" },
    { occurredDate: "2026-1-01" },
    { occurredTime: "24:00" },
    { occurredTime: "12:60" },
    { occurredTime: "12:30:60" },
    { occurredTime: 0 },
    { categoryId: -1 },
    { categoryId: 1.5 },
    { type: "OTHER" },
    { title: " " },
    { title: "가".repeat(101) },
    { location: "가".repeat(256) },
    { content: " " },
    { characteristics: "가".repeat(1001) },
  ])
    await assert.rejects(() => h.api.createLostItem({ ...payload, ...invalid }));
  assert.equal(h.calls.length, 0);
  await h.api.createLostItem({ ...payload, occurredDate: "2028-02-29", occurredTime: "" });
  assert.equal(h.calls[0].body.occurredDate, "2028-02-29");
  assert.equal(Object.hasOwn(h.calls[0].body, "occurredTime"), false);
});

test("empty_lists_and_authorization_failures_are_not_fake_success", async () => {
  const h = harness();
  h.reply([]);
  assert.equal((await h.api.listLostItems()).length, 0);
  const forbidden = Object.assign(new Error("작성자가 아닙니다."), { status: 403 });
  h.fail(forbidden);
  await assert.rejects(
    () => h.api.updateLostItem(15, payload),
    error => error === forbidden
  );
  await assert.rejects(
    () => h.api.deleteLostItem(15),
    error => error === forbidden
  );
});

test("malformed_or_different_item_responses_are_rejected", async () => {
  const h = harness();
  h.reply({});
  await assert.rejects(() => h.api.listLostItems());
  h.reply({ ...item, id: 16 });
  await assert.rejects(() => h.api.getLostItem(15));
  await assert.rejects(() => h.api.updateLostItem(15, payload));
  const before = h.calls.length;
  await assert.rejects(() => h.api.getLostItem(Number.MAX_SAFE_INTEGER + 1));
  assert.equal(h.calls.length, before);
});
