const createLoader = require("../tests/helpers/load-module.cjs");
const schema = require("../tests/fixtures/openapi.json");
test("Google linking uses authenticated deployed endpoint, preserves password and forwards cancellation", async () => {
  const request = jest.fn(async () => null);
  const load = createLoader({ "../api": { request } });
  const auth = load("src/services/api/auth/auth.js");
  const controller = new AbortController();
  await auth.linkGoogleAccount(
    { currentPassword: " exact password ", googleIdToken: "google-id-token" },
    "app-token",
    controller.signal
  );
  const [path, token, options] = request.mock.calls[0];
  expect(schema.paths[path].post.security).toEqual([{ bearerAuth: [] }]);
  expect(token).toBe("app-token");
  expect(options).toEqual({
    method: "POST",
    body: { currentPassword: " exact password ", googleIdToken: "google-id-token" },
    signal: controller.signal,
  });
});
test.each([
  { currentPassword: "", googleIdToken: "token" },
  { currentPassword: "가".repeat(25), googleIdToken: "token" },
  { currentPassword: "password", googleIdToken: "" },
  { currentPassword: "password", googleIdToken: "t".repeat(8193) },
])("invalid Google link input never sends a request: %p", async body => {
  const request = jest.fn();
  const load = createLoader({ "../api": { request } });
  await expect(
    load("src/services/api/auth/auth.js").linkGoogleAccount(body, "app-token")
  ).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});
