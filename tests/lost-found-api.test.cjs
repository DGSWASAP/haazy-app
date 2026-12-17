const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
const contract = require("./fixtures/contracts/lost-found.openapi.json");
const mediaContract = require("./fixtures/contracts/lost-found-media.openapi.json");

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
function harness(platform = "ios") {
  let result = item,
    failure;
  const calls = [];
  const load = createLoader(
    {
      "react-native": { Platform: { OS: platform } },
      "../api": {
        request: async (path, token, options = {}) => {
          calls.push({ path, token, method: "GET", ...options });
          if (failure) throw failure;
          return typeof result === "function" ? result(options) : result;
        },
      },
    },
    {
      FormData: class {
        constructor() {
          this.fields = [];
        }
        append(...field) {
          this.fields.push(field);
        }
      },
    }
  );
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

test("photo upload retries preserve UUID, validate limits, and authenticated download is binary", async () => {
  const h = harness(),
    requestId = "11111111-1111-4111-8111-111111111111";
  const asset = {
    uri: "file:///photo.jpg",
    mimeType: "image/jpeg",
    fileSize: 100,
    width: 100,
    height: 100,
  };
  h.reply({ id: 3, requestId, url: "/lost/items/15/photos/3" });
  await h.api.uploadLostPhoto(15, asset, requestId, "token");
  await h.api.uploadLostPhoto(15, asset, requestId, "token");
  assert.equal(h.calls[0].body.fields[0][1], requestId);
  assert.equal(h.calls[1].body.fields[0][1], requestId);
  assert.equal(h.calls[0].body.fields[1][1].uri, asset.uri);
  assert.ok(
    mediaContract.paths["/lost/items/{itemId}/photos"].post.requestBody.content[
      "multipart/form-data"
    ]
  );
  assert.equal(h.calls[0].path, "/lost/items/15/photos");
  assert.equal(h.calls[0].method, "POST");
  assert.ok(h.calls[0].timeoutMs > 42_000);
  const before = h.calls.length;
  for (const invalid of [
    { mimeType: "image/heic" },
    { fileSize: 5242881 },
    { fileSize: undefined },
    { width: 20000001 },
    { height: 0 },
  ])
    await assert.rejects(() => h.api.uploadLostPhoto(15, { ...asset, ...invalid }, requestId));
  await assert.rejects(() => h.api.uploadLostPhoto(15, asset, "bad"));
  assert.equal(h.calls.length, before);
  h.reply("bytes");
  assert.equal(await h.api.getLostPhoto(15, 3, "token"), "bytes");
  assert.equal(h.calls.at(-1).responseType, "bytes");
  assert.equal(h.calls.at(-1).path, "/lost/items/15/photos/3");
  assert.ok(
    mediaContract.paths["/lost/items/{itemId}/photos/{photoId}"].get.responses[200].content[
      "image/jpeg"
    ]
  );
  h.reply(null);
  await h.api.deleteLostPhoto(15, 3, "token");
  assert.equal(h.calls.at(-1).method, "DELETE");
  assert.ok(mediaContract.paths["/lost/items/{itemId}/photos/{photoId}"].delete.responses[204]);
  assert.ok(h.calls.every(call => call.token === "token"));
  h.reply({ ...item, photos: [{ id: 3, url: "https://other.example/photo" }] });
  await assert.rejects(() => h.api.getLostItem(15));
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

test("completion preserves photo metadata and uses a bodyless PATCH", async () => {
  const h = harness();
  const photo = { id: 3, url: "/lost/items/15/photos/3", requestId: "upload-id" };
  h.reply({
    ...item,
    status: "COMPLETED",
    statusLabel: "찾았어요",
    completedAt: "now",
    photos: [photo],
  });
  const completed = await h.api.completeLostItem(15, "token");
  assert.equal(completed.completedAt, "now");
  assert.equal(completed.statusLabel, "찾았어요");
  assert.equal(completed.photos[0].id, "3");
  assert.equal(h.calls[0].path, "/lost/items/15/complete");
  assert.equal(h.calls[0].method, "PATCH");
  assert.equal(h.calls[0].body, undefined);
  assert.equal(mediaContract.paths["/lost/items/{id}/complete"].patch.requestBody, undefined);
  h.reply(item);
  assert.equal((await h.api.getLostItem(15)).photos.length, 0);
  await assert.rejects(() => h.api.completeLostItem(15));
});

test("web upload sends the selected File and verifies its actual MIME and byte size", async () => {
  const h = harness("web"),
    requestId = "11111111-1111-4111-8111-111111111111";
  const file = { type: "image/png", size: 1024 };
  const asset = { uri: "blob:released-picker-url", file, width: 100, height: 100 };
  h.reply({ id: 3, requestId, url: "/lost/items/15/photos/3" });
  await h.api.uploadLostPhoto(15, asset, requestId, "token");
  assert.equal(h.calls[0].body.fields[1][1], file);
  await assert.rejects(() => h.api.uploadLostPhoto(15, { ...asset, file: undefined }, requestId));
  await assert.rejects(() =>
    h.api.uploadLostPhoto(
      15,
      { ...asset, file: { ...file, size: 5242881 }, fileSize: 100 },
      requestId
    )
  );
  await assert.rejects(() =>
    h.api.uploadLostPhoto(15, { ...asset, file: { ...file, type: "image/heic" } }, requestId)
  );
  assert.equal(h.calls.length, 1);
});

test("binary photo requests refresh 401 and preserve structured permission errors", async () => {
  const calls = [];
  const load = createLoader(
    { "react-native": { Platform: { OS: "ios" } } },
    {
      process: { env: { EXPO_PUBLIC_API_BASE_URL: "https://backend.example.com" } },
      fetch: async (url, options) => {
        calls.push({ url, options });
        if (url.endsWith("/auth/user/refresh"))
          return Response.json({
            accessToken: "rotated",
            refreshToken: "b".repeat(43),
            expiresIn: 3600,
          });
        if (calls.length === 1) return Response.json({}, { status: 401 });
        if (calls.length > 3)
          return Response.json({ message: "사진을 볼 수 없습니다." }, { status: 403 });
        return new Response(Uint8Array.of(255, 216, 255), {
          headers: { "Content-Type": "image/jpeg" },
        });
      },
    }
  );
  await load("src/services/session.js").saveSession({
    accessToken: "original",
    refreshToken: "a".repeat(43),
    expiresIn: 3600,
  });
  const photo = await load("src/services/api/lostFound/lostFoundApi.js").getLostPhoto(15, 3);
  assert.equal(
    load("src/services/api/photoResponse.js").photoDataUri(photo),
    "data:image/jpeg;base64,/9j/"
  );
  assert.equal(photo.type, "image/jpeg");
  assert.equal(photo.size, 3);
  assert.equal(calls.length, 3);
  assert.equal(calls[2].options.headers.Authorization, "Bearer rotated");
  assert.equal(calls[0].options.redirect, "error");
  await assert.rejects(
    () => load("src/services/api/lostFound/lostFoundApi.js").getLostPhoto(15, 3),
    { status: 403, message: "사진을 볼 수 없습니다." }
  );
  const forbidden = Object.assign(new Error("작성자만 삭제할 수 있습니다."), { status: 403 });
  const h = harness();
  h.fail(forbidden);
  await assert.rejects(
    () => h.api.deleteLostPhoto(15, 3),
    error => error === forbidden
  );
});

for (const platform of ["web", "ios"]) {
  test(`binary bytes from an old account are rejected after an account switch on ${platform}`, async () => {
    let start, finish;
    const started = new Promise(resolve => {
      start = resolve;
    });
    const bytes = new Promise(resolve => {
      finish = resolve;
    });
    const load = createLoader(
      { "react-native": { Platform: { OS: platform } } },
      {
        process: { env: { EXPO_PUBLIC_API_BASE_URL: "https://backend.example.com" } },
        fetch: async () => {
          start();
          return {
            ok: true,
            status: 200,
            headers: { get: () => "image/jpeg" },
            arrayBuffer: () => bytes,
            blob: () => bytes,
          };
        },
      }
    );
    const session = load("src/services/session.js");
    await session.saveSession({ accessToken: "account-a", expiresIn: 3600 });
    const photo = load("src/services/api/lostFound/lostFoundApi.js").getLostPhoto(15, 3);
    await started;
    await session.saveSession({ accessToken: "account-b", expiresIn: 3600 });
    finish(platform === "web" ? "private-jpeg" : Uint8Array.of(255, 216, 255).buffer);
    await assert.rejects(
      () => photo,
      error => error.code === "SESSION_CHANGED"
    );
  });
}

test("explore reads a single page per demand with the same size and normalized ids", async () => {
  const h = harness();
  h.reply(Array.from({ length: 100 }, (_, index) => ({ ...item, id: index + 1 })));
  const first = await h.api.listLostPage("token");
  assert.equal(first.items[0].id, "1");
  assert.equal(first.hasMore, true);
  assert.equal(h.calls.length, 1);
  h.reply([{ ...item, id: 101 }]);
  const next = await h.api.listLostPage("token", undefined, { page: 1 });
  assert.equal(next.hasMore, false);
  assert.equal(next.items[0].id, "101");
  assert.deepEqual(
    h.calls.map(({ query }) => [query.page, query.size]),
    [
      [0, 100],
      [1, 100],
    ]
  );
});

test("home stops at three distinct active lost items but search still sees later pages", async () => {
  const calls = [];
  const pages = [
    Array.from({ length: 100 }, (_, i) => ({
      ...item,
      id: i + 1,
      type: i < 4 ? "LOST" : "FOUND",
      status: i === 0 ? "COMPLETED" : i === 1 ? "CLOSED" : "SEARCHING",
    })),
    Array.from({ length: 100 }, (_, i) => ({ ...item, id: 100 + i })),
    [{ ...item, id: 200, title: "맨 끝 검색 결과" }],
  ];
  const load = createLoader({
    "../api": {
      request: async (_path, _token, { query }) => {
        calls.push(query.page);
        return pages[query.page];
      },
    },
  });
  const { listLostItems } = load("src/services/api/lostFound/lostFoundApi.js");
  const preview = await listLostItems("token", undefined, { preview: true });
  assert.deepEqual(calls, [0, 1]);
  assert.deepEqual(
    Array.from(preview, row => row.id),
    ["3", "4", "100"]
  );
  const complete = await listLostItems("token");
  assert.equal(complete.length, 200);
  assert.equal(complete.at(-1).title, "맨 끝 검색 결과");
  assert.deepEqual(calls, [0, 1, 0, 1, 2]);
});

test("lost listing loads every server page before filtering and deduplicates moving entries", async () => {
  const pages = [
    Array.from({ length: 100 }, (_, index) => ({ ...item, id: index + 1 })),
    [
      { ...item, id: 100 },
      { ...item, id: 101, title: "다음 페이지 지갑" },
    ],
  ];
  const calls = [];
  const load = createLoader({
    "react-native": { Platform: { OS: "ios" } },
    "../api": {
      request: async (path, token, options) => {
        calls.push({ path, token, ...options });
        return pages[options.query.page];
      },
    },
  });
  const controller = new AbortController();
  const items = await load("src/services/api/lostFound/lostFoundApi.js").listLostItems(
    "token",
    controller.signal
  );
  assert.equal(items.length, 101);
  assert.equal(items.at(-1).title, "다음 페이지 지갑");
  assert.deepEqual(JSON.parse(JSON.stringify(calls.map(call => call.query))), [
    { page: 0, size: 100 },
    { page: 1, size: 100 },
  ]);
  assert.ok(calls.every(call => call.signal === controller.signal && call.token === "token"));
});

test("lost listing reports a full page that adds no new posts", async () => {
  const batch = Array.from({ length: 100 }, (_, index) => ({ ...item, id: index + 1 }));
  const pages = [];
  const load = createLoader({
    "../api": {
      request: async (_, token, { query }) => {
        pages.push(query.page);
        return query.page < 2 ? batch : [];
      },
    },
  });
  await assert.rejects(
    () => load("src/services/api/lostFound/lostFoundApi.js").listLostItems("token"),
    /다음 페이지/
  );
  assert.deepEqual(pages, [0, 1]);
});

test("lost listing stops requesting later pages after cancellation", async () => {
  const controller = new AbortController();
  let calls = 0;
  const load = createLoader({
    "react-native": { Platform: { OS: "ios" } },
    "../api": {
      request: async () => {
        calls += 1;
        controller.abort();
        return Array.from({ length: 100 }, (_, index) => ({ ...item, id: index + 1 }));
      },
    },
  });
  await assert.rejects(
    load("src/services/api/lostFound/lostFoundApi.js").listLostItems("token", controller.signal),
    /취소/
  );
  assert.equal(calls, 1);
});

test("malformed successful lost-item creation receipts are marked uncertain", async () => {
  const h = harness();
  h.reply({});
  await assert.rejects(
    h.api.createLostItem(payload, "token"),
    error => error.code === "INVALID_CREATE_RESPONSE"
  );
  assert.equal(h.calls.length, 1);
});

test("lost item and photo responses preserve unquoted int64 IDs", async t => {
  const id = "9223372036854775807";
  const photoId = "9007199254740993";
  const requestId = "11111111-1111-4111-8111-111111111111";
  const photo = `{"id":${photoId},"url":"/lost/items/${id}/photos/${photoId}","requestId":"${requestId}"}`;
  const post = `{"id":${id},"type":"LOST","categoryId":9,"title":"지갑","status":"COMPLETED","photos":[${photo}]}`;
  const asset = {
    uri: "file:///photo.jpg",
    mimeType: "image/jpeg",
    fileSize: 100,
    width: 1,
    height: 1,
  };
  for (const [name, raw, invoke] of [
    ["list", `[${post}]`, async api => (await api.listLostItems())[0]],
    ["detail", post, api => api.getLostItem(id)],
    ["update", post, api => api.updateLostItem(id, payload)],
    ["completion", post, api => api.completeLostItem(id)],
    ["upload", photo, api => api.uploadLostPhoto(id, asset, requestId)],
  ]) {
    await t.test(name, async () => {
      const h = harness();
      h.reply(({ json = JSON }) => json.parse(raw));
      const result = await invoke(h.api);
      if (name === "upload") assert.equal(result.id, photoId);
      else {
        assert.equal(result.id, id);
        assert.equal(result.photos[0].id, photoId);
      }
    });
  }
});
