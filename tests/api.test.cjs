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
      if (name === "react-native") return { Platform: { OS: "web" } };
      if (name === "expo-secure-store")
        return {
          getItemAsync: () => {
            throw new Error("Web must not use SecureStore");
          },
          setItemAsync: () => {
            throw new Error("Web must not use SecureStore");
          },
          deleteItemAsync: () => {
            throw new Error("Web must not use SecureStore");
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
    setReply: (status, body) => {
      reply = { status, body };
    },
  };
}
const h = harness();
const auth = h.load("src/services/api/auth/auth.js"),
  community = h.load("src/services/api/community/communityApi.js"),
  errands = h.load("src/services/api/errand/errandApi.js"),
  admin = h.load("src/services/api/admin/adminApi.js");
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
const cases = [
  [
    "POST",
    "/auth/user/login",
    () => auth.login(" user@example.com ", "Password1!"),
    { accessToken: "token", expiresIn: 3600 },
  ],
  ["POST", "/auth/user/signup", () => auth.signup(signup), { id: 1 }],
  [
    "GET",
    "/auth/user/check-email",
    () => auth.checkEmail("user@example.com"),
    { registered: false },
  ],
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
  [
    "POST",
    "/auth/user/naver-login",
    () => auth.naverLogin("naver-token"),
    { accessToken: "token", expiresIn: 3600 },
  ],
  ["GET", "/auth/user/google-config", () => auth.getGoogleConfig(), { clientId: "client" }],
  ["GET", "/auth/user/naver/config", () => auth.getNaverConfig(), { enabled: true }],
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
  ["POST", "/auth/admin/users", () => admin.createUser(user), { id: 1 }, 201],
  ["GET", "/auth/admin/users/{email}", () => admin.getUser("user+test@example.com"), { id: 1 }],
  [
    "PATCH",
    "/auth/admin/users/{email}",
    () => admin.updateUser("user@example.com", { nickname: "New" }),
    { id: 1 },
  ],
  ["DELETE", "/auth/admin/users/{email}", () => admin.deleteUser("user@example.com"), null, 204],
];
test("all 36 Swagger operations are covered by service contracts or browser URLs", async () => {
  const covered = new Set();
  h.storage.set("userToken", "token");
  for (const [method, template, call, response, status = 200] of cases) {
    const operation = spec.paths[template][method.toLowerCase()];
    assert.ok(operation);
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
        assert.ok(key in schema.properties, `${template} extra ${key}`);
    } else assert.equal(options.body, undefined);
    for (const param of operation.parameters || []) {
      if (param.in === "query" && param.required) assert.ok(parsed.searchParams.has(param.name));
    }
    covered.add(`${method} ${template}`);
  }
  assert.equal(new URL(auth.getNaverStartUrl()).pathname, "/auth/user/naver/start");
  covered.add("GET /auth/user/naver/start");
  const callback = new URL(auth.getNaverCallbackUrl({ code: "code +", state: "state/&" }));
  assert.equal(callback.pathname, "/auth/user/naver/callback");
  assert.equal(callback.searchParams.get("code"), "code +");
  assert.equal(callback.searchParams.get("state"), "state/&");
  covered.add("GET /auth/user/naver/callback");
  const expected = Object.entries(spec.paths).flatMap(([p, ops]) =>
    Object.keys(ops).map(m => `${m.toUpperCase()} ${p}`)
  );
  assert.equal(covered.size, 36);
  assert.deepEqual([...covered].sort(), expected.sort());
  const query = new URL(h.calls.find(c => c.url.includes("keyword=")).url);
  assert.equal(query.searchParams.get("keyword"), "학교 & coffee");
  assert.equal(query.searchParams.get("page"), "2");
  assert.ok(h.calls.some(c => c.url.includes("user%2Btest%40example.com")));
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
  assert.equal(
    await api.request("/test", null, { authenticated: false, responseType: "text" }),
    "<html>callback</html>"
  );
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
