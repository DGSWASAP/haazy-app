const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");
test("signup verification expires at the server deadline and rejects malformed responses", () => {
  let now = 1000;
  class Clock extends Date {
    static now() {
      return now;
    }
  }
  const store = createLoader({}, { Date: Clock })("src/services/signupVerification.js");
  for (const response of [
    {},
    { verificationToken: "token" },
    { verificationToken: "token", expiresIn: 0 },
  ])
    assert.throws(() => store.saveSignupVerification("a@example.com", response));
  store.saveSignupVerification("a@example.com", { verificationToken: "token", expiresIn: 900 });
  now += 899999;
  assert.equal(store.getSignupVerification().email, "a@example.com");
  now++;
  assert.equal(store.getSignupVerification(), null);
});
