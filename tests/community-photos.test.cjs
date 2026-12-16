const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

const red = "/community/posts/12/photos/34";
const blue = "/community/posts/12/photos/35";
const post = { id: 12, title: "제목", content: "내용", imageUrls: [red, blue] };
const selected = (name, content) => ({
  uri: `blob:${name}`,
  file: new File([content], name, { type: "image/png" }),
});
const base = "https://haazy.example.test";
const create = api =>
  api.createPostWithPhotos("제목", "내용", "session", 4, [
    selected("red.png", "red"),
    selected("blue.png", "blue"),
  ]);

function harness(handler, { mobile = false, ...globals } = {}) {
  const calls = [];
  const loader = createLoader(
    {
      "../../constants/api": { BASE_URL: base },
      ...(mobile
        ? {
            "react-native": { Platform: { OS: "ios" } },
            "expo-file-system": {
              File: function ExpoFile(uri) {
                return new File([uri], uri.slice("blob:".length), { type: "image/png" });
              },
            },
          }
        : {
            "../session": {
              subscribeSession: () => () => {},
              getSession: async () => ({
                accessToken: "session",
                revision: 1,
                identityRevision: 1,
              }),
            },
          }),
    },
    {
      Blob,
      FormData,
      fetch: async (url, options) => {
        calls.push({ url, ...options });
        return handler(url, options);
      },
      ...globals,
    }
  );
  return {
    api: loader("src/services/api/community/communityApi.js"),
    calls,
    ...(mobile ? { session: loader("src/services/session.js") } : {}),
  };
}

test("sends the typed post JSON and ordered files once, and keeps the existing JSON API", async () => {
  const { api, calls } = harness(() => Response.json(post, { status: 201 }));
  assert.deepEqual(await create(api), post);
  assert.equal(calls.length, 1);
  const request = calls[0];
  assert.equal(request.url, base + "/community/posts/with-photos");
  assert.equal(request.method, "POST");
  assert.equal(request.headers["Content-Type"], undefined);
  assert.equal(request.redirect, "error");
  assert.deepEqual([...request.body.keys()], ["post", "photos", "photos"]);
  assert.equal(request.body.get("post").type, "application/json");
  assert.deepEqual(JSON.parse(await request.body.get("post").text()), {
    categoryId: 4,
    title: "제목",
    content: "내용",
  });
  assert.deepEqual(await Promise.all(request.body.getAll("photos").map(file => file.text())), [
    "red",
    "blue",
  ]);
  await api.createPost("제목", "내용", "session", 4);
  assert.equal(calls[1].url, base + "/community/posts");
  assert.equal(calls[1].headers["Content-Type"], "application/json");
});

test("retains only this post's server photo paths and sends authenticated same-origin binary requests", async () => {
  const { api, calls } = harness(
    () => new Response("jpeg", { headers: { "Content-Type": "image/jpeg" } })
  );
  const invalid = [
    "//elsewhere.example/community/posts/12/photos/34",
    "https://elsewhere.example/community/posts/12/photos/34",
    "/community/posts/13/photos/34",
    red + "?query=yes",
    red + "\n",
    red + "/../x",
  ];
  assert.deepEqual(api.normalizePost({ ...post, imageUrls: [...invalid, red, blue] }).imageUrls, [
    red,
    blue,
  ]);
  for (const path of invalid) await assert.rejects(api.getCommunityPhoto(12, path), /주소/);
  assert.equal(calls.length, 0);
  assert.equal((await api.getCommunityPhoto(12, red)).type, "image/jpeg");
  assert.equal(calls[0].url, base + red);
  assert.equal(calls[0].headers.Authorization, "Bearer session");
  assert.equal(calls[0].redirect, "error");
});

test("surfaces old server errors and never falls back to a text-only create", async () => {
  for (const status of [405, 415]) {
    const { api, calls } = harness(() => new Response(null, { status }));
    await assert.rejects(create(api), /사진 첨부 등록을 사용할 수 없습니다/);
    assert.deepEqual(
      calls.map(request => request.url),
      [base + "/community/posts/with-photos"]
    );
  }
});

test("preserves a category error from the photo upload endpoint", async () => {
  const { api, calls } = harness(() =>
    Response.json({ message: "카테고리를 찾을 수 없습니다." }, { status: 404 })
  );
  await assert.rejects(create(api), /카테고리를 찾을 수 없습니다/);
  assert.equal(calls.length, 1);
});

test("a definitive photo authentication rejection refreshes the mobile session and submits the same draft once", async () => {
  const refreshToken = "a".repeat(43);
  const authRejection = { code: "UNAUTHORIZED", message: "토큰이 만료되었습니다." };
  let created = 0;
  const { api, calls, session } = harness(
    (url, options) => {
      if (url === base + "/auth/user/refresh")
        return Response.json({
          accessToken: "rotated",
          refreshToken: "b".repeat(43),
          expiresIn: 3600,
        });
      if (options.headers.Authorization === "Bearer session")
        return Response.json(authRejection, { status: 401 });
      created += 1;
      return Response.json(post, { status: 201 });
    },
    { mobile: true }
  );
  await session.saveSession({ accessToken: "session", refreshToken, expiresIn: 3600 });
  const original = await session.getSession();

  assert.deepEqual(await create(api), post);
  assert.deepEqual(
    calls.map(request => [new URL(request.url).pathname, request.headers.Authorization]),
    [
      ["/community/posts/with-photos", "Bearer session"],
      ["/auth/user/refresh", undefined],
      ["/community/posts/with-photos", "Bearer rotated"],
    ]
  );
  assert.deepEqual(JSON.parse(calls[1].body), { refreshToken });
  assert.equal(calls[0].body, calls[2].body);
  assert.equal(created, 1);
  const refreshed = await session.getSession();
  assert.equal(refreshed.accessToken, "rotated");
  assert.equal(refreshed.identityRevision, original.identityRevision);
});

test("a timed-out photo upload never replays even with a refreshable mobile session", async () => {
  let started, timeOut;
  const requestStarted = new Promise(resolve => {
    started = resolve;
  });
  const { api, calls, session } = harness(
    (_url, { signal }) =>
      new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        started();
      }),
    {
      mobile: true,
      setTimeout: callback => {
        timeOut = callback;
        return 1;
      },
      clearTimeout: () => {},
    }
  );
  await session.saveSession({
    accessToken: "session",
    refreshToken: "a".repeat(43),
    expiresIn: 3600,
  });

  const outcome = assert.rejects(create(api), error => api.isUncertainCreate(error));
  await requestStarted;
  timeOut();
  await outcome;
  assert.deepEqual(
    calls.map(call => call.url),
    [base + "/community/posts/with-photos"]
  );
  assert.equal((await session.getSession()).accessToken, "session");
});

test("lost responses, HTTP 5xx and incomplete success are uncertain without replay", async () => {
  for (const response of [
    () => {
      throw new TypeError("synthetic network error");
    },
    () => new Response(null, { status: 503 }),
    () => Response.json({ ...post, imageUrls: [red] }, { status: 201 }),
  ]) {
    const { api, calls } = harness(response);
    await assert.rejects(create(api), error => api.isUncertainCreate(error));
    assert.equal(calls.length, 1);
  }
});

test("invalid or over-limit photo selections never start an upload", async () => {
  const { api, calls } = harness(() => Response.json(post));
  const photo = {
    uri: "blob:large",
    file: new File([new Uint8Array(3 * 1024 * 1024)], "x.png", { type: "image/png" }),
  };
  await assert.rejects(
    api.createPostWithPhotos("제목", "글", "session", 4, [photo, photo]),
    /전체 크기/
  );
  await assert.rejects(
    api.createPostWithPhotos("제목", "글", "session", 4, Array(6).fill(photo)),
    /최대 5장/
  );
  assert.equal(calls.length, 0);
});
