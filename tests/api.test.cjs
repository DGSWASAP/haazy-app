/* global __dirname */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const babel = require("@babel/core");
const spec = require("./fixtures/openapi.json");
function harness() {
  const storage = new Map();
  const asyncStore = new Map();
  const cache = new Map();
  const calls = [];
  const platform = { OS: "web" };
  let reply = { status: 200, body: {} };
  const context = {
    console,
    AbortController,
    setTimeout,
    clearTimeout,
    Date,
    Object,
    Error,
    Number,
    JSON,
    URL,
    encodeURIComponent,
    process: { env: { EXPO_PUBLIC_API_BASE_URL: spec.servers[0].url } },
    globalThis: {
      localStorage: {
        getItem: k => storage.get(k) || null,
        setItem: (k, v) => storage.set(k, v),
        removeItem: k => storage.delete(k),
      },
    },
    fetch: async (url, options) => {
      calls.push({ url, options });
      return {
        ok: reply.status >= 200 && reply.status < 300,
        status: reply.status,
        text: async () =>
          typeof reply.body === "string"
            ? reply.body
            : reply.body === null
              ? ""
              : JSON.stringify(reply.body),
      };
    },
  };
  function load(relative) {
    const filename = path.resolve(__dirname, "..", relative);
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} };
    cache.set(filename, module);
    const source = babel.transformSync(fs.readFileSync(filename, "utf8"), {
      babelrc: false,
      configFile: false,
      plugins: ["@babel/plugin-transform-modules-commonjs"],
    }).code;
    const requireFile = name => {
      if (name === "react-native") return { Platform: platform };
      if (name === "expo-file-system") return {};
      if (name === "expo-secure-store")
        return {
          getItemAsync: async key => {
            assert.notEqual(platform.OS, "web", "Web must not use SecureStore");
            return storage.get(key) || null;
          },
          setItemAsync: async (key, value) => {
            assert.notEqual(platform.OS, "web", "Web must not use SecureStore");
            storage.set(key, value);
          },
          deleteItemAsync: async key => {
            assert.notEqual(platform.OS, "web", "Web must not use SecureStore");
            storage.delete(key);
          },
        };
      if (name === "@react-native-async-storage/async-storage") {
        const asyncMock = {
          getItem: async k => asyncStore.get(k) || null,
          setItem: async (k, v) => asyncStore.set(k, String(v)),
          removeItem: async k => asyncStore.delete(k),
          clear: async () => asyncStore.clear(),
        };
        return { ...asyncMock, default: asyncMock };
      }
      if (name.startsWith("@/") || name.startsWith("~/")) {
        const rest = name.slice(2);
        const resolved = fs.existsSync(path.resolve(__dirname, "..", "src", rest + ".js"))
          ? `src/${rest}.js`
          : `${rest}.js`;
        return load(resolved);
      }
      if (name.startsWith("@constants/"))
        return load(`src/constants/${name.slice("@constants/".length)}.js`);
      if (name.startsWith("@services/"))
        return load(`src/services/${name.slice("@services/".length)}.js`);
      if (name.startsWith("@routes/"))
        return load(`src/routes/${name.slice("@routes/".length)}.js`);
      if (name.startsWith("@components/"))
        return load(`src/components/${name.slice("@components/".length)}.js`);
      if (!name.startsWith(".")) return require(name);
      return load(
        path.relative(
          path.resolve(__dirname, ".."),
          path.resolve(path.dirname(filename), name + ".js")
        )
      );
    };
    vm.runInNewContext(`(function(require,module,exports){${source}\n})`, context, {
      filename,
    })(requireFile, module, module.exports);
    return module.exports;
  }
  return {
    load,
    calls,
    storage,
    platform,
    setReply: (status, body) => {
      reply = { status, body };
    },
  };
}
const h = harness();
const auth = h.load("src/services/api/auth/auth.js"),
  community = h.load("src/services/api/community/communityApi.js"),
  errands = h.load("src/services/api/errand/errandApi.js"),
  admin = h.load("src/services/api/admin/adminApi.js"),
  mypage = h.load("src/services/api/mypageApi.js"),
  lost = h.load("src/services/api/lostFound/lostFoundApi.js"),
  chat = h.load("src/services/api/chat/chatApi.js");
const post = {
  id: 1,
  authorId: 2,
  categoryId: 4,
  title: "title",
  content: "content",
  createdAt: "2026-10-13T00:00:00Z",
};
const comment = { id: 3, postId: 1, parentId: null, authorId: 2, content: "comment" };
const signup = {
  email: "user@example.com",
  emailVerificationToken: "verified",
  password: "Password1!",
  name: "Name",
  nickname: "Nick",
};
const errand = { categoryId: 4, title: "title", content: "content", price: 100 };
const user = {
  email: "user@example.com",
  password: "Password1!",
  name: "Name",
  nickname: "Nick",
  grade: "BRONZE",
};
const profile = { id: 1, ...user };
const lostFields = {
  type: "LOST",
  categoryId: 1,
  title: "분실물",
  content: "설명",
  location: "교실",
  occurredDate: "2026-11-07",
  occurredTime: "09:00",
};
const lostItem = { id: 1, authorId: 1, ...lostFields, status: "SEARCHING" };
const room = { id: 1, name: "문의", participants: ["opaque-id"], createdAt: null };
const cases = [
  [
    "POST",
    "/auth/user/login",
    () => auth.login(" user@example.com ", "Password1!"),
    { accessToken: "token", expiresIn: 3600 },
  ],
  ["POST", "/auth/user/signup", () => auth.signup(signup), { id: 1 }],
  [
    "POST",
    "/auth/user/email-verification/send",
    () => auth.sendEmailVerification("user@example.com"),
    null,
    202,
  ],
  [
    "POST",
    "/auth/user/email-verification/confirm",
    () => auth.confirmEmailVerification("user@example.com", "123456"),
    { verificationToken: "verified", expiresIn: 900 },
  ],
  [
    "POST",
    "/auth/user/google-login",
    () => auth.googleLogin("google-id-token"),
    { accessToken: "token", expiresIn: 3600 },
  ],
  ["GET", "/auth/user/google-config", () => auth.getGoogleConfig(), { clientId: "client" }],
  [
    "POST",
    "/api/users/me/social/google",
    () => auth.linkGoogleAccount({ currentPassword: "Password1!", googleIdToken: "google-token" }),
    null,
    204,
  ],
  ["GET", "/community/posts", () => community.listPosts(), [post]],
  [
    "POST",
    "/community/posts",
    () => community.createPost("title", "content", undefined, 4),
    post,
    201,
  ],
  ["GET", "/community/posts/{id}", () => community.getPost(1), post],
  ["PATCH", "/community/posts/{id}", () => community.updatePost(1, "title", "content"), post],
  ["DELETE", "/community/posts/{id}", () => community.deletePost(1), null, 204],
  ["GET", "/community/posts/{postId}/comments", () => community.listComments(1), [comment]],
  [
    "POST",
    "/community/posts/{postId}/comments",
    () => community.createComment(1, "comment"),
    comment,
    201,
  ],
  [
    "PATCH",
    "/community/posts/{postId}/comments/{commentId}",
    () => community.updateComment(1, 3, "comment"),
    comment,
  ],
  [
    "DELETE",
    "/community/posts/{postId}/comments/{commentId}",
    () => community.deleteComment(1, 3),
    null,
    204,
  ],
  [
    "GET",
    "/community/posts/{postId}/comments/{commentId}/replies",
    () => community.listReplies(1, 3),
    [comment],
  ],
  [
    "POST",
    "/community/posts/{postId}/comments/{commentId}/replies",
    () => community.createReply(1, 3, "reply"),
    comment,
    201,
  ],
  [
    "DELETE",
    "/community/posts/{postId}/comments/{commentId}/replies/{replyId}",
    () => community.deleteReply(1, 3, 4),
    null,
    204,
  ],
  ["POST", "/community/posts/{postId}/likes", () => community.likePost(1), null, 201],
  ["DELETE", "/community/posts/{postId}/likes", () => community.unlikePost(1), null, 204],
  ["GET", "/community/posts/{postId}/likes/count", () => community.getLikeCount(1), { count: 1 }],
  [
    "GET",
    "/api/errands",
    () => errands.listErrands({ keyword: "학교 & coffee", categoryId: 4, page: 2, size: 10 }),
    { content: [], totalPages: 0 },
  ],
  ["GET", "/api/errands/me", () => errands.listMyErrands(), { content: [], totalPages: 0 }],
  ["GET", "/api/errands/{errandId}", () => errands.getErrand(1), { id: 1, ...errand }],
  ["POST", "/api/errands", () => errands.createErrand(errand), 1],
  ["PATCH", "/api/errands/{errandId}", () => errands.updateErrand(1, errand), null],
  ["DELETE", "/api/errands/{errandId}", () => errands.deleteErrand(1), null],
  ["POST", "/auth/admin/users", () => admin.createUser(user), profile, 201],
  [
    "GET",
    "/auth/admin/users/{email}",
    () => admin.getUser("user+test@example.com"),
    { ...profile, email: "user+test@example.com" },
  ],
  [
    "PATCH",
    "/auth/admin/users/{email}",
    () => admin.updateUser("user@example.com", { nickname: "New" }),
    { ...profile, nickname: "New" },
  ],
  ["DELETE", "/auth/admin/users/{email}", () => admin.deleteUser("user@example.com"), null, 204],
  ["GET", "/api/users/me", () => mypage.getMyProfile(), profile],
  [
    "PATCH",
    "/api/users/me",
    () => mypage.updateProfile({ nickname: "New" }),
    { ...profile, nickname: "New" },
  ],
  [
    "PATCH",
    "/api/users/me/password",
    () => mypage.changePassword({ currentPassword: "Password1!", newPassword: "Password2!" }),
    null,
    204,
  ],
  [
    "POST",
    "/auth/user/logout",
    () => mypage.logoutUser({ refreshToken: "a".repeat(43) }),
    null,
    204,
  ],
  [
    "GET",
    "/api/points/me/transactions",
    () => mypage.getMyPointTransactions(),
    { content: [{ id: 1, amount: 100, description: "가입 포인트" }], totalPages: 1 },
  ],
  [
    "GET",
    "/api/errands/me/history",
    () => errands.listMyErrandsHistory(),
    { content: [], totalPages: 0 },
  ],
  ["GET", "/lost/items", () => lost.listLostItems(), [lostItem]],
  ["POST", "/lost/items", () => lost.createLostItem(lostFields), lostItem, 201],
  ["GET", "/lost/items/{id}", () => lost.getLostItem(1), lostItem],
  ["PATCH", "/lost/items/{id}", () => lost.updateLostItem(1, lostFields), lostItem],
  ["DELETE", "/lost/items/{id}", () => lost.deleteLostItem(1), null, 204],
  ["GET", "/lost/items/categories", () => lost.getLostCategories(), [{ id: 1, name: "전자기기" }]],
  [
    "POST",
    "/api/chat/rooms",
    () => chat.createChatRoom({ name: "문의", participants: ["opaque-id"] }),
    room,
    201,
  ],
  [
    "POST",
    "/api/chat/rooms/{chatRoomId}/participants",
    () => chat.addChatParticipant(1, { username: "opaque-id" }),
    room,
  ],
  ["GET", "/api/chat/rooms/{chatRoomId}", () => chat.getChatRoom(1), room],
  [
    "GET",
    "/api/chat/rooms/{chatRoomId}/messages",
    () => chat.fetchChatMessages({ conversationId: 1 }),
    [{ id: 1, chatRoomId: 1, username: "opaque-id", content: "안녕하세요", createdAt: null }],
  ],
  ["GET", "/api/chat/rooms/my", () => chat.fetchConversations(), [room]],
  [
    "POST",
    "/auth/user/refresh",
    async () => {
      const session = h.load("src/services/session.js");
      h.platform.OS = "ios";
      try {
        await session.saveSession({
          accessToken: "expired",
          refreshToken: "a".repeat(43),
          expiresIn: 0.001,
        });
        await new Promise(resolve => setTimeout(resolve, 5));
        assert.equal(await h.load("src/services/api/api.js").getValidAccessToken(), "token");
        assert.equal((await session.getSession()).refreshToken, "b".repeat(43));
      } finally {
        await session.clearSession();
        h.platform.OS = "web";
        await session.saveSession({ accessToken: "token", expiresIn: 3600 });
      }
    },
    { accessToken: "token", refreshToken: "b".repeat(43), expiresIn: 3600 },
  ],
];
test("school password recovery uses the public OTP steps and never saves a session", async () => {
  const local = harness();
  local.storage.set("userToken", "unchanged");
  const api = local.load("src/services/api/auth/passwordReset.js");
  const email = "student@dgsw.hs.kr";
  const code = "012345";
  const resetToken = "x".repeat(43);
  const newPassword = " Example1! ";
  const { signal } = new AbortController();
  local.setReply(202, null);
  await api.sendPasswordReset(" Student@DGSW.HS.KR ", signal);
  local.setReply(200, { resetToken, expiresIn: 300 });
  const proof = await api.verifyPasswordReset(email, code, signal);
  assert.equal(proof.resetToken, resetToken);
  assert.ok(proof.expiresAt > Date.now());
  local.setReply(204, null);
  await api.completePasswordReset(email, proof.resetToken, newPassword, signal);
  assert.deepEqual([...local.storage], [["userToken", "unchanged"]]);
  assert.equal(local.calls.length, 3);
  const steps = [
    ["send", { email }],
    ["verify", { email, code }],
    ["complete", { email, resetToken, newPassword }],
  ];
  for (const [index, [step, fields]] of steps.entries()) {
    const { url, options } = local.calls[index];
    assert.equal(url, spec.servers[0].url + "/auth/user/password-reset/otp/" + step);
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.redirect, "error");
    assert.deepEqual(JSON.parse(options.body), fields);
  }
});

test("password recovery validates the school address, code, proof, password and expiry", async () => {
  const local = harness();
  const api = local.load("src/services/api/auth/passwordReset.js");
  const email = "student@dgsw.hs.kr";
  const resetToken = "x".repeat(43);
  for (const bad of [
    undefined,
    "a@gmail.com",
    " @dgsw.hs.kr",
    "a@dgsw.hs.kr.example",
    "a".repeat(250) + "@dgsw.hs.kr",
  ])
    await assert.rejects(api.sendPasswordReset(bad));
  for (const bad of [123456, "12345", " 123456", "abcdef"])
    await assert.rejects(api.verifyPasswordReset(email, bad));
  for (const bad of ["short", "a".repeat(20), "a1!" + "한".repeat(24), "Example1!\ud800"])
    await assert.rejects(api.completePasswordReset(email, resetToken, bad));
  await assert.rejects(api.completePasswordReset(email, "wrong", "Example1!"));
  assert.equal(local.calls.length, 0);
  for (const reply of [
    null,
    {},
    { resetToken: "wrong", expiresIn: 300 },
    ...[0, -1, 301, "300", 1.5].map(expiresIn => ({ resetToken, expiresIn })),
  ]) {
    local.setReply(200, reply);
    await assert.rejects(api.verifyPasswordReset(email, "012345"));
  }
  local.setReply(200, { error: true });
  await assert.rejects(api.completePasswordReset(email, resetToken, "Example1!"));
  await assert.rejects(api.sendPasswordReset(email));
  assert.equal(local.storage.size, 0);
});

test("implemented APIs match deployed methods, authentication and request fields", async () => {
  const covered = new Set();
  h.storage.set("userToken", "token");
  for (const [method, template, call, response, status = 200] of cases) {
    const operation = spec.paths[template]?.[method.toLowerCase()];
    assert.ok(operation, `${method} ${template} is not in the deployed API contract`);
    h.setReply(status, response);
    const before = h.calls.length;
    await call();
    assert.equal(h.calls.length, before + 1);
    const { url, options } = h.calls.at(-1),
      parsed = new URL(url);
    assert.equal(parsed.origin, spec.servers[0].url);
    assert.equal(options.method, method);
    const regex = new RegExp("^" + template.replace(/\{[^}]+\}/g, "[^/]+") + "$");
    assert.match(parsed.pathname, regex);
    const requiresAuth = !(operation.security && operation.security.length === 0);
    assert.equal(options.headers.Authorization, requiresAuth ? "Bearer token" : undefined);
    const schemaRef = operation.requestBody?.content["application/json"]?.schema.$ref;
    if (schemaRef) {
      const schema = spec.components.schemas[schemaRef.split("/").at(-1)];
      const body = JSON.parse(options.body);
      for (const key of schema.required || [])
        assert.ok(body[key] !== undefined, `${template} missing ${key}`);
      for (const key of Object.keys(body))
        assert.ok(Object.hasOwn(schema.properties, key), `${template} extra ${key}`);
    } else assert.equal(options.body, undefined);
    for (const param of operation.parameters || []) {
      if (param.in === "query" && param.required) assert.ok(parsed.searchParams.has(param.name));
    }
    covered.add(`${method} ${template}`);
  }
  const expected = Object.entries(spec.paths).flatMap(([p, ops]) =>
    Object.keys(ops).map(m => `${m.toUpperCase()} ${p}`)
  );
  assert.equal(
    covered.size,
    cases.length,
    "Every implemented operation has a distinct contract case"
  );
  // 이 테스트에 포함되지 않은 호출 중 일부는 기능별 테스트에서 검증한다.
  assert.deepEqual(expected.filter(operation => !covered.has(operation)).sort(), [
    "DELETE /api/admin/notices/{id}",
    "DELETE /api/chat/rooms/{id}/messages/{messageId}/photo",
    "DELETE /api/errands/{errandId}/photos/{photoId}",
    "DELETE /api/push/devices/{installationId}",
    "DELETE /api/users/me/blocks/{userId}",
    "DELETE /lost/items/{itemId}/photos/{photoId}",
    "GET /api/admin/inquiries",
    "GET /api/admin/inquiries/{id}",
    "GET /api/admin/reports",
    "GET /api/admin/reports/{id}",
    "GET /api/chat/rooms/my/page",
    "GET /api/chat/rooms/{id}/messages/lookup",
    "GET /api/chat/rooms/{id}/messages/sync",
    "GET /api/chat/rooms/{id}/messages/{messageId}/photo",
    "GET /api/errands/me/applications",
    "GET /api/errands/{errandId}/photos/{photoId}",
    "GET /api/errands/{id}/actions/{actionId}/opinions",
    "GET /api/errands/{id}/applications",
    "GET /api/errands/{id}/workflow",
    "GET /api/info/member",
    "GET /api/info/public",
    "GET /api/notices",
    "GET /api/notices/{id}",
    "GET /api/points/me/summary",
    "GET /api/push/devices",
    "GET /api/users/me/blocks",
    "GET /api/users/me/inquiries",
    "GET /api/users/me/inquiries/{id}",
    "GET /api/users/me/notification-settings",
    "GET /api/users/me/reports",
    "GET /api/users/me/reports/{id}",
    "GET /api/users/me/withdrawal",
    "GET /api/users/{userId}/profile",
    "GET /auth/admin/errand-reviews",
    "GET /lost/items/{itemId}/photos/{photoId}",
    "PATCH /api/admin/inquiries/{id}",
    "PATCH /api/admin/reports/{id}",
    "PATCH /api/push/devices/{installationId}",
    "PATCH /api/users/me/notification-settings",
    "PATCH /lost/items/{id}/complete",
    "POST /api/admin/notices",
    "POST /api/ai/post-drafts",
    "POST /api/chat/rooms/direct",
    "POST /api/chat/rooms/inquiries/errands/{id}",
    "POST /api/chat/rooms/inquiries/lost-items/{id}",
    "POST /api/chat/rooms/{id}/messages",
    "POST /api/chat/rooms/{id}/photos",
    "POST /api/errands/{errandId}/photos",
    "POST /api/errands/{id}/actions/{actionId}/opinions",
    "POST /api/errands/{id}/actions/{actionId}/respond",
    "POST /api/errands/{id}/actions/{actionId}/review",
    "POST /api/errands/{id}/applications",
    "POST /api/errands/{id}/applications/{applicationId}/select",
    "POST /api/errands/{id}/applications/{applicationId}/withdraw",
    "POST /api/errands/{id}/cancellation-requests",
    "POST /api/errands/{id}/completion-requests",
    "POST /api/errands/{id}/random-match",
    "POST /api/users/me/inquiries",
    "POST /api/users/me/reports",
    "POST /api/users/me/withdrawal",
    "POST /auth/admin/errand-reviews/{actionId}/resolve",
    "POST /lost/items/{itemId}/photos",
    "PUT /api/admin/notices/{id}",
    "PUT /api/chat/rooms/{id}/read",
    "PUT /api/push/devices/{installationId}",
    "PUT /api/users/me/blocks/{userId}",
  ]);
  const query = new URL(h.calls.find(c => c.url.includes("keyword=")).url);
  assert.equal(query.searchParams.get("keyword"), "학교 & coffee");
  assert.equal(query.searchParams.get("page"), "2");
  assert.ok(h.calls.some(c => c.url.includes("user%2Btest%40example.com")));
});
test("notification inbox keeps long IDs, UTC timestamps and source-specific read paths", async () => {
  const h = harness();
  await h.load("src/services/session.js").saveSession({ accessToken: "fixture-token" });
  const { listNotifications, markNotificationRead } = h.load(
    "src/services/api/settings/notificationInboxApi.js"
  );
  const id = "9223372036854775807";
  const createdAt = "2026-12-05T10:00:00.123456Z";
  const newUntil = "2026-12-06T10:00:00.123456Z";
  h.setReply(
    200,
    `{
    "content":[
      {"source":"EVENT","id":${id},"type":"CHAT_INVITATION","targetId":9007199254740993,"invitationStatus":"PENDING","createdAt":"${createdAt}","readAt":null},
      {"source":"NOTICE","id":${id},"type":"NOTICE","targetId":${id},"title":"공지","createdAt":"${createdAt}","readAt":"${createdAt}"}
    ],"page":1,"hasNext":false,"newUntil":"${newUntil}"
  }`
  );
  const page = await listNotifications({ page: 1, size: 2 });
  assert.equal(page.newUntil, newUntil);
  const [invite, notice] = page.content;
  assert.equal(invite.id, id);
  assert.equal(invite.targetId, "9007199254740993");
  assert.equal(invite.invitationStatus, "PENDING");
  assert.equal(invite.readAt, null);
  assert.equal(notice.id, invite.id);
  assert.equal(notice.readAt, createdAt);

  h.setReply(204, null);
  await markNotificationRead(invite);
  await markNotificationRead(notice);
  assert.deepEqual(
    h.calls.map(
      ({ url, options }) => `${options.method} ${new URL(url).pathname}${new URL(url).search}`
    ),
    [
      "GET /api/users/me/notifications?page=1&size=2",
      `PUT /api/users/me/notifications/EVENT/${id}/read`,
      `PUT /api/users/me/notifications/NOTICE/${id}/read`,
    ]
  );
  assert.ok(
    h.calls.every(({ options }) => options.headers.Authorization === "Bearer fixture-token")
  );
});

test("notice preference reads a boolean and PATCH changes only noticeEnabled", async () => {
  const h = harness();
  await h.load("src/services/session.js").saveSession({ accessToken: "fixture-token" });
  const { getNotificationPreferences, updateNotificationPreferences } = h.load(
    "src/services/api/settings/settingsApi.js"
  );
  const initial = {
    pushEnabled: false,
    chatEnabled: true,
    errandEnabled: false,
    noticeEnabled: true,
  };
  h.setReply(200, initial);
  assert.equal((await getNotificationPreferences()).noticeEnabled, true);
  h.setReply(200, { ...initial, noticeEnabled: false });
  const updated = await updateNotificationPreferences({ noticeEnabled: false });
  assert.deepEqual({ ...updated }, { ...initial, noticeEnabled: false });
  assert.deepEqual(
    h.calls.map(({ url, options }) => `${options.method} ${new URL(url).pathname}`),
    ["GET /api/users/me/notification-settings", "PATCH /api/users/me/notification-settings"]
  );
  assert.deepEqual(JSON.parse(h.calls[1].options.body), { noticeEnabled: false });
});

test("notification updates require confirmation of sent fields, including false", async () => {
  const h = harness();
  await h.load("src/services/session.js").saveSession({ accessToken: "fixture-token" });
  const { updateNotificationPreferences } = h.load("src/services/api/settings/settingsApi.js");
  const reply = { pushEnabled: true, chatEnabled: false, errandEnabled: true };
  for (const expected of [{ noticeEnabled: false }, { pushEnabled: false, chatEnabled: false }]) {
    h.setReply(200, reply);
    await assert.rejects(updateNotificationPreferences(expected), { code: "UNCONFIRMED_PATCH" });
  }
  h.setReply(200, reply);
  assert.deepEqual({ ...(await updateNotificationPreferences({ chatEnabled: false })) }, reply);
  h.setReply(403, { code: "FORBIDDEN" });
  await assert.rejects(updateNotificationPreferences({ chatEnabled: true }), { status: 403 });
});

test("profile changes must be confirmed before applying display defaults", async () => {
  const h = harness();
  await h.load("src/services/session.js").saveSession({ accessToken: "fixture-token" });
  const { updateProfile } = h.load("src/services/api/mypageApi.js");
  const initial = { id: 1, email: "example@example.invalid", nickname: "이전 이름" };
  for (const changes of [
    { nickname: "다른 이름" },
    { avatarId: "default" },
    { introduction: "" },
  ]) {
    h.setReply(200, initial);
    await assert.rejects(updateProfile(changes), { code: "UNCONFIRMED_PATCH" });
  }
  h.setReply(200, { ...initial, nickname: "새 이름", introduction: "", avatarId: "heart" });
  const result = await updateProfile({ nickname: " 새 이름 ", introduction: "  " });
  assert.equal(result.nickname, "새 이름");
  assert.equal(result.introduction, "");
  assert.equal(result.avatarId, "heart");
  assert.deepEqual(JSON.parse(h.calls.at(-1).options.body), {
    nickname: "새 이름",
    introduction: "",
  });
  h.setReply(400, { code: "VALIDATION_FAILED" });
  await assert.rejects(updateProfile({ nickname: "다른 이름" }), { status: 400 });
});

test("HTTP handling: empty responses, validation errors, HTML, cancellation, expired session", async () => {
  const local = harness(),
    api = local.load("src/services/api/api.js"),
    session = local.load("src/services/session.js");
  await session.saveSession({ accessToken: "token", expiresIn: 3600 });
  local.setReply(204, null);
  assert.equal(await api.request("/test"), null);
  for (const status of [400, 401, 403, 404, 409, 429, 503]) {
    await session.saveSession({ accessToken: "token", expiresIn: 3600 });
    local.setReply(status, { message: "server error" });
    await assert.rejects(
      () => api.request("/test", "token"),
      e => e.status === status && e.message === "server error"
    );
  }
  local.setReply(502, "<html>bad gateway</html>");
  await assert.rejects(
    () => api.request("/test", "token"),
    e => e.status === 502
  );
  local.setReply(200, "<html>callback</html>");
  await assert.rejects(() => api.request("/test", "token"), /JSON/);
  const controller = new AbortController();
  local.setReply(200, {});
  await api.request("/test", "token", { signal: controller.signal });
  controller.abort();
  assert.equal(local.calls.at(-1).options.signal.aborted, false); // listener is removed after completion
  local.storage.set("haazyTokenExpiresAt", String(Date.now() - 1));
  assert.equal(await session.getAccessToken(), null);
  assert.equal(local.storage.has("userToken"), false);
  await assert.rejects(
    () => api.request("/test"),
    e => e.status === 401
  );
  await session.saveSession({ accessToken: "token", expiresIn: 3600 });
  local.setReply(401, {});
  await assert.rejects(
    () => api.request("/test"),
    e => e.status === 401
  );
  assert.equal(await session.getAccessToken(), null);
});
test("category is only sent when creating a post; server author/category IDs survive mapping", async () => {
  assert.throws(() => community.createPost("title", "content", undefined, undefined), /카테고리/);
  const mapped = community.normalizePost(post);
  assert.equal(mapped.authorId, 2);
  assert.equal(mapped.categoryId, 4);
});

test("explicit screen tokens cannot bypass expiry or survive a 401", async () => {
  const h = harness();
  const session = h.load("src/services/session.js");
  const { request } = h.load("src/services/api/api.js");
  await session.saveSession({ accessToken: "token", expiresIn: 3600 });
  h.storage.set("haazyTokenExpiresAt", String(Date.now() - 1));
  await assert.rejects(
    () => request("/test", "token"),
    e => e.status === 401
  );
  assert.equal(h.calls.length, 0);
  await session.saveSession({ accessToken: "token", expiresIn: 3600 });
  h.setReply(401, {});
  await assert.rejects(
    () => request("/test", "token"),
    e => e.status === 401
  );
  assert.equal(await session.getAccessToken(), null);
});

test("community posts send the requested zero-based page and size", async () => {
  const local = harness();
  const service = local.load("src/services/api/community/communityApi.js");
  local.storage.set("userToken", "token");
  local.setReply(200, [post]);
  for (const page of [0, 1]) {
    const results = await service.listPosts("token", undefined, { page, size: 10 });
    const params = new URL(local.calls.at(-1).url).searchParams;
    assert.equal(params.get("page"), String(page));
    assert.equal(params.get("size"), "10");
    assert.equal(results[0].id, String(post.id));
  }
});

test("community list and detail preserve adjacent int64 post IDs on the wire", async () => {
  const local = harness();
  const service = local.load("src/services/api/community/communityApi.js");
  local.storage.set("userToken", "token");
  const ids = ["9007199254740992", "9007199254740993"];
  const rawPost = id => `{"id":${id},"title":"제목","content":"내용"}`;
  local.setReply(200, `[${ids.map(rawPost).join(",")}]`);
  const posts = await service.listPosts("token");
  assert.deepEqual(
    Array.from(posts, post => post.id),
    ids
  );
  local.setReply(200, rawPost(ids[1]));
  assert.equal((await service.getPost(posts[1].id, "token")).id, ids[1]);
  assert.equal(new URL(local.calls.at(-1).url).pathname, `/community/posts/${ids[1]}`);
});

test("personal like state comes from the authenticated likes/me response", async () => {
  const local = harness();
  const service = local.load("src/services/api/community/communityApi.js");
  local.storage.set("userToken", "token");
  for (const likedByMe of [true, false]) {
    local.setReply(200, { likedByMe });
    assert.equal(await service.getMyLike(42, "token"), likedByMe);
    assert.equal(new URL(local.calls.at(-1).url).pathname, "/community/posts/42/likes/me");
    assert.equal(local.calls.at(-1).options.headers.Authorization, "Bearer token");
  }
  local.setReply(200, { likedByMe: "false" });
  await assert.rejects(() => service.getMyLike(42, "token"), /좋아요 상태/);
});

test("like_count_rejects_unknown_or_invalid_totals_instead_of_inventing_zero", async () => {
  const local = harness(),
    service = local.load("src/services/api/community/communityApi.js");
  local.storage.set("userToken", "token");
  for (const count of [undefined, null, -1, 1.5, "2"]) {
    local.setReply(200, { count });
    await assert.rejects(() => service.getLikeCount(1), /좋아요/);
  }
  for (const count of [0, 42]) {
    local.setReply(200, { count });
    assert.equal((await service.getLikeCount(1)).count, count);
  }
});

test("errand location survives the existing content contract and can be changed", async () => {
  const h = harness();
  const api = h.load("src/services/api/errand/errandApi.js");
  await h.load("src/services/session.js").saveSession({ accessToken: "fixture-token" });
  h.setReply(200, 15);
  await api.createErrand({ ...errand, location: "  본관 앞  " });
  const saved = JSON.parse(h.calls.at(-1).options.body);
  assert.deepEqual(saved, { ...errand, content: "\u2063장소: 본관 앞\n\ncontent" });
  h.setReply(200, { id: 15, ...saved });
  const loaded = await api.getErrand("15");
  assert.equal(loaded.location, "본관 앞");
  assert.equal(loaded.content, errand.content);
  h.setReply(204, null);
  await api.updateErrand("15", { ...loaded, location: "" });
  assert.deepEqual(JSON.parse(h.calls.at(-1).options.body), errand);
  assert.equal(api.normalizeErrand({ id: 1, ...errand }).content, errand.content);
});

test("errand details must match the requested ID before reaching readers and editors", async () => {
  const h = harness();
  const api = h.load("src/services/api/errand/errandApi.js");
  h.storage.set("userToken", "fixture-token");
  h.setReply(200, { ...errand, id: 16 });
  await assert.rejects(() => api.getErrand("15"), /다른 심부름/);

  const requestedId = "9007199254740993";
  h.setReply(200, `{"id":${requestedId},${JSON.stringify(errand).slice(1)}`);
  assert.equal((await api.getErrand(requestedId)).id, requestedId);
});

test("errand descriptions that resemble a location header stay intact", async () => {
  const h = harness();
  const api = h.load("src/services/api/errand/errandApi.js");
  await h.load("src/services/session.js").saveSession({ accessToken: "fixture-token" });
  for (const content of ["장소: 본관 앞\n\n만날 곳을 알려주세요.", "\u2063장소: 본관 앞\n\n설명"]) {
    h.setReply(200, 15);
    await api.createErrand({ ...errand, content });
    const saved = JSON.parse(h.calls.at(-1).options.body);
    h.setReply(200, { id: 15, ...saved });
    const loaded = await api.getErrand("15");
    assert.equal(loaded.content, content);
    assert.equal(loaded.location, undefined);
  }
});

test("successful errand and lost-item create receipts preserve server int64 IDs", async () => {
  const local = harness();
  const errands = local.load("src/services/api/errand/errandApi.js");
  const lost = local.load("src/services/api/lostFound/lostFoundApi.js");
  const id = "9007199254740993";
  local.storage.set("userToken", "token");
  local.setReply(200, id);
  assert.equal(await errands.createErrand(errand, "token"), id);
  const fields = {
    type: "LOST",
    categoryId: 9,
    title: "지갑",
    content: "검은 지갑",
    location: "본관",
    occurredDate: "2026-12-07",
  };
  local.setReply(201, `{"id":${id},"authorId":1,${JSON.stringify(fields).slice(1)}`);
  assert.equal((await lost.createLostItem(fields, "token")).id, id);
});
