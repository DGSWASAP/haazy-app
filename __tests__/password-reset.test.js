/* global test, jest, expect, beforeEach, afterEach */
const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

const email = "student@dgsw.hs.kr";
const password = " Example1! ";
const proof = { resetToken: "t".repeat(43), expiresIn: 300 };

async function mount() {
  let focused = true;
  let status = "anonymous";
  const events = new Set();
  const router = { dismissTo: jest.fn() };
  const request = jest.fn(async path => (path.endsWith("/verify") ? proof : null));
  const load = createLoader({
    "expo-router": {
      useRouter: () => router,
      Redirect: "Redirect",
      useFocusEffect(effect) {
        const active = focused;
        React.useEffect(() => (active ? effect() : undefined), [effect, active]);
      },
    },
    "react-native": {
      Platform: { OS: "android" },
      StyleSheet: { create: styles => styles },
      AppState: {
        addEventListener: (_, handler) => {
          events.add(handler);
          return { remove: () => events.delete(handler) };
        },
      },
      ActivityIndicator: "ActivityIndicator",
      KeyboardAvoidingView: "KeyboardAvoidingView",
      ScrollView: "ScrollView",
      View: "View",
      Text: "Text",
      Pressable: "Pressable",
    },
    "../../providers/CurrentUserProvider": { useCurrentUser: () => ({ status }) },
    "../../components/auth/AuthBackground": "Background",
    "../../components/auth/AuthButton": { AuthButton: "Button" },
    "../../components/auth/AuthTitle": { AuthTitle: "Title" },
    "../../components/auth/FormField": { FormField: "Field" },
    "../../components/auth/ErrorText": { ErrorText: "ErrorText" },
    "../api": { request },
  });
  const Screen = load("app/features/auth/PasswordReset.js").default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(Screen));
  });
  const render = () => act(async () => tree.update(React.createElement(Screen)));
  const input = (label, value) =>
    act(async () => tree.root.findByProps({ label }).props.onChangeText(value));
  const button = () => tree.root.findByType("Button").props;
  const submit = () => act(async () => button().onPress());
  return {
    tree,
    request,
    router,
    input,
    button,
    submit,
    firstLink: () => tree.root.findAllByType("Pressable")[0].props,
    error: () => tree.root.findByType("ErrorText").props.message,
    async sent() {
      await input("학교 이메일", email);
      await submit();
    },
    async verified() {
      await this.sent();
      await input("인증번호", "000123");
      await submit();
    },
    async filled() {
      await this.verified();
      await input("새 비밀번호", password);
      await input("새 비밀번호 확인", password);
    },
    focus(value) {
      focused = value;
      return render();
    },
    status(value) {
      status = value;
      return render();
    },
    active: () =>
      act(async () => {
        for (const fn of events) fn("active");
      }),
    async dispose() {
      await act(async () => tree.unmount());
      expect(events.size).toBe(0);
      expect(jest.getTimerCount()).toBe(0);
    },
  };
}

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask"] });
});
afterEach(() => {
  jest.useRealTimers();
});

test("normalizes only the school address and sends the password unchanged after confirmation", async () => {
  const h = await mount();
  await h.input("학교 이메일", "user@gmail.com");
  await h.submit();
  expect(h.request).not.toHaveBeenCalled();
  await h.input("학교 이메일", " Student@DGSW.HS.KR ");
  await h.submit();
  expect(h.request.mock.calls[0][2].body).toEqual({ email });
  await h.input("인증번호", "0012");
  await h.submit();
  expect(h.request).toHaveBeenCalledTimes(1);
  await h.input("인증번호", "001234");
  await h.submit();
  expect(h.request.mock.calls[1][2].body).toEqual({ email, code: "001234" });
  await h.input("새 비밀번호", password);
  await h.input("새 비밀번호 확인", password.trim());
  expect(h.button().disabled).toBe(true);
  await h.input("새 비밀번호 확인", password);
  await h.submit();
  expect(h.request.mock.calls[2][2].body).toEqual({
    email,
    resetToken: proof.resetToken,
    newPassword: password,
  });
  expect(h.tree.root.findAllByType("Field")).toHaveLength(0);
  expect(h.button().title).toBe("로그인으로 돌아가기");
  await h.submit();
  expect(h.router.dismissTo).toHaveBeenCalledWith("/features/auth/Login");
  await h.dispose();
});

test("resend waits a minute, preserves a code on failure and clears it only on acceptance", async () => {
  const h = await mount();
  await h.sent();
  await h.input("인증번호", "123456");
  expect(h.firstLink().disabled).toBe(true);
  await act(async () => h.firstLink().onPress());
  expect(h.request).toHaveBeenCalledTimes(1);
  await act(async () => jest.advanceTimersByTime(60000));
  expect(h.firstLink().disabled).toBe(false);
  h.request.mockRejectedValueOnce({ status: 429, message: "private details" });
  await act(async () => h.firstLink().onPress());
  expect(h.error()).toMatch(/요청이 많습니다/);
  expect(h.tree.root.findByProps({ label: "인증번호" }).props.value).toBe("123456");
  await act(async () => h.firstLink().onPress());
  expect(h.tree.root.findByProps({ label: "인증번호" }).props.value).toBe("");
  expect(h.firstLink().disabled).toBe(true);
  await h.dispose();
});

test.each(["timer", "foreground", "submit", "server"])(
  "drops the reset fields at expiry on %s",
  async mode => {
    const h = await mount();
    await h.filled();
    if (mode === "timer") await act(async () => jest.advanceTimersByTime(300000));
    else if (mode === "server") {
      h.request.mockRejectedValueOnce({ data: { code: "INVALID_PASSWORD_RESET_CODE" } });
      await h.submit();
    } else {
      jest.setSystemTime(Date.now() + 300000);
      if (mode === "foreground") await h.active();
      else await h.submit();
    }
    expect(h.request).toHaveBeenCalledTimes(mode === "server" ? 3 : 2);
    expect(h.error()).toMatch(/만료/);
    expect(h.tree.root.findAllByType("Field").map(x => x.props.label)).toEqual(["학교 이메일"]);
    await h.dispose();
  }
);

test.each(["send", "verify", "complete"])(
  "blocks duplicate %s and ignores its response after blur",
  async step => {
    const h = await mount();
    if (step === "send") await h.input("학교 이메일", email);
    if (step === "verify") {
      await h.sent();
      await h.input("인증번호", "123456");
    }
    if (step === "complete") await h.filled();
    const pending = Promise.withResolvers();
    const count = h.request.mock.calls.length;
    h.request.mockReturnValueOnce(pending.promise);
    let action;
    await act(async () => {
      action = h.button().onPress();
      h.button().onPress();
    });
    expect(h.request).toHaveBeenCalledTimes(count + 1);
    const { signal } = h.request.mock.calls.at(-1)[2];
    await h.focus(false);
    expect(signal.aborted).toBe(true);
    await h.focus(true);
    await act(async () => {
      pending.resolve(step === "verify" ? proof : null);
      await action;
    });
    expect(h.tree.root.findByProps({ label: "학교 이메일" }).props.value).toBe("");
    expect(h.error()).toBeNull();
    expect(h.router.dismissTo).not.toHaveBeenCalled();
    await h.dispose();
  }
);

test("the public route hides the form while restoring and redirects on login", async () => {
  const h = await mount();
  await h.verified();
  await h.status("restoring");
  expect(h.tree.root.findAllByType("Field")).toHaveLength(0);
  await h.status("authenticated");
  expect(h.tree.root.findByType("Redirect").props.href).toBe("/features/(tabs)/home/Home");
  await h.dispose();
});
