const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const spec = require("./fixtures/openapi.json");
const item = {
  id: "9007199254740993",
  title: "공지",
  content: "본문",
  createdAt: "2026-12-02T00:00:00Z",
  updatedAt: "2026-12-02T00:00:00Z",
};

test("notice operations follow the deployed contract, validate drafts, and preserve exact IDs", async () => {
  const calls = [];
  let response = item;
  const api = createLoader({
    "../api": {
      request: async (...args) => {
        calls.push(args);
        return response;
      },
    },
  })("src/services/api/settings/noticesApi.js");
  await assert.rejects(api.createNotice({ title: " ", content: "본문" }));
  assert.equal(calls.length, 0);
  assert.equal(
    (await api.createNotice({ title: " 공지 ", content: " 본문 " }, "owner")).id,
    item.id
  );
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0][2].body)), {
    title: "공지",
    content: "본문",
  });
  await api.updateNotice(item.id, { title: "공지", content: "본문" }, "owner");
  await api.getNotice(item.id, "owner");
  response = {
    content: [item],
    page: 1,
    size: 20,
    totalElements: 21,
    totalPages: 2,
    hasNext: false,
  };
  assert.equal((await api.listNotices({ page: 1 }, "owner")).content[0].id, item.id);
  response = null;
  await api.deleteNotice(item.id, "owner");
  const templates = [
    "/api/admin/notices",
    "/api/admin/notices/{id}",
    "/api/notices/{id}",
    "/api/notices",
    "/api/admin/notices/{id}",
  ];
  for (const [index, [path, token, options]] of calls.entries()) {
    const template = templates[index],
      method = (options.method || "GET").toLowerCase();
    assert.ok(spec.paths[template][method]);
    assert.equal(token, "owner");
    assert.equal(options.json.parse('{"id":9007199254740993}').id, item.id);
    assert.equal(path, template.replace("{id}", item.id));
  }
});

test("notice reads reject stale pages, wrong details and malformed receipts", async () => {
  let response = {
    content: [item],
    page: 1,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    hasNext: false,
  };
  const api = createLoader({ "../api": { request: async () => response } })(
    "src/services/api/settings/noticesApi.js"
  );
  await assert.rejects(api.listNotices());
  response = { ...item, id: 7 };
  await assert.rejects(api.getNotice(item.id));
  await assert.rejects(api.updateNotice(item.id, { title: "공지", content: "본문" }));
  response = { ...item, updatedAt: "invalid" };
  await assert.rejects(api.getNotice(item.id));
  response = { ...item, content: "다른 본문" };
  await assert.rejects(api.createNotice({ title: "공지", content: "본문" }));
});
