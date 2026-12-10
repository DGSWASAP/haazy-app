const assert = require("node:assert/strict");
const { registerHooks } = require("node:module");
const test = require("node:test");
const { pathToFileURL } = require("node:url");

const srcUrl = new URL("../src/", pathToFileURL(__filename)).href;

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.endsWith("/src/services/api/api.js") && specifier === "react-native") {
      return { url: "data:text/javascript,export const Platform = {}", shortCircuit: true };
    }
    if (context.parentURL?.endsWith("/src/services/api/api.js") && specifier === "../session") {
      return {
        url: "data:text/javascript,export const getAccessToken = () => {}; export const clearSession = () => {};",
        shortCircuit: true,
      };
    }
    if (context.parentURL?.startsWith(srcUrl) && /^\.{1,2}\//.test(specifier)) {
      return nextResolve(`${specifier}.js`, context);
    }
    return nextResolve(specifier, context);
  },
});
const { applyToErrand, drawRandomErrand } = require("../src/services/api/errandApi.js");
hooks.deregister();

const token = "fixture-session";
const longId = "9007199254740993";
const active = (id, requesterId = 7) => ({
  id,
  requesterId,
  title: "물 가져다주세요",
  performerId: null,
  status: "MATCHING",
});
const page = (number, content, totalPages = 1, field = "page") => ({
  [field]: number,
  totalPages,
  hasNext: number + 1 < totalPages,
  content,
});
const json = (value, status = 200) => Response.json({ data: value }, { status });

test("draw skips own, blocked, applied, assigned and stale errands across pages", async t => {
  t.mock.method(Math, "random", () => 0);
  const controller = new AbortController();
  const requested = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const { pathname, searchParams } = new URL(url);
    const number = Number(searchParams.get("page"));
    assert.equal(options.headers.Authorization, `Bearer ${token}`);
    assert.equal(options.signal, controller.signal);
    assert.equal(options.method, "GET");
    requested.push(pathname);
    if (pathname === "/api/users/me") return json({ id: 1 });
    if (pathname === "/api/users/me/blocks")
      return json(page(number, number === 0 ? [] : [{ userId: 2 }], 2));
    if (pathname === "/api/errands/me/applications")
      return json(page(number, number === 0 ? [] : [{ errandId: 12, status: "APPLIED" }], 2));
    if (pathname === "/api/errands") {
      if (number === 0)
        return json(page(0, [
          active(10, 1),
          active(11, 2),
          active(12),
          { ...active(13), performerId: 3 },
          active(14),
        ], 2, "number"));
      return new Response(JSON.stringify({ data: page(1, [active(longId)], 2, "number") })
        .replace(`"${longId}"`, longId));
    }
    if (pathname === "/api/errands/14") return json({ ...active(14), status: "IN_PROGRESS" });
    if (pathname === `/api/errands/${longId}`)
      return new Response(JSON.stringify({ data: active(longId) }).replace(`"${longId}"`, longId));
    assert.fail(`Unexpected route: ${pathname}`);
  });

  assert.equal((await drawRandomErrand(token, controller.signal)).id, longId);
  assert.deepEqual(requested.filter(path => /^\/api\/errands\/\d+$/.test(path)), [
    "/api/errands/14",
    `/api/errands/${longId}`,
  ]);
});

test("distinguishes an empty draw from a repeated page in application history", async t => {
  let repeated = false;
  t.mock.method(globalThis, "fetch", async url => {
    const { pathname } = new URL(url);
    if (pathname === "/api/users/me") return json({ id: 1 });
    if (pathname === "/api/users/me/blocks") return json(page(0, [], 0));
    if (pathname === "/api/errands/me/applications") return json(page(0, [], repeated ? 2 : 0));
    assert.equal(pathname, "/api/errands");
    assert.equal(repeated, false);
    return json(page(0, [], 0, "number"));
  });

  assert.equal(await drawRandomErrand(token), null);
  repeated = true;
  await assert.rejects(drawRandomErrand(token), /페이지 정보를 확인하지 못했어요/);
});

test("application sends the same supplied retry key and requires an active receipt for that errand", async t => {
  const key = "2d37ee2a-2063-4c4d-905f-684a63885eb3";
  let receipt = { errandId: longId, status: "APPLIED" };
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(new URL(url).pathname, `/api/errands/${longId}/applications`);
    assert.equal(options.method, "POST");
    assert.deepEqual(JSON.parse(options.body), { requestId: key });
    assert.equal(options.headers.Authorization, `Bearer ${token}`);
    calls += 1;
    return json(receipt);
  });

  await applyToErrand(longId, key, token);
  receipt = { ...receipt, status: "WITHDRAWN" };
  await assert.rejects(applyToErrand(longId, key, token), /신청 결과/);
  assert.equal(calls, 2);
});
