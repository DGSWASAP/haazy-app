/* global __dirname */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const babel = require("@babel/core");
const React = require("react");
const { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const root = path.resolve(__dirname, "..");

function evaluate(file, requireMock) {
  const source = babel.transformSync(fs.readFileSync(path.join(root, file), "utf8"), {
    babelrc: false,
    configFile: false,
    plugins: [
      ["@babel/plugin-transform-react-jsx", { runtime: "automatic" }],
      "@babel/plugin-transform-modules-commonjs",
    ],
  }).code;
  const module = { exports: {} };
  vm.runInNewContext(`(function(require,module,exports){${source}\n})`, {
    console,
    AbortController,
    process: { env: { EXPO_PUBLIC_API_BASE_URL: "https://api.example.com" } },
    setInterval: () => 1,
    clearInterval: () => {},
  })(requireMock, module, module.exports);
  return module.exports;
}
const { ROUTES } = evaluate("src/constants/routes/routes.js");

function screen(file, options = {}) {
  const navigations = [];
  const backHandlers = new Set();
  let focused = true;
  const router = Object.fromEntries(
    ["push", "replace", "dismissTo", "dismissAll"].map(method => [
      method,
      href => navigations.push({ method, href }),
    ])
  );
  router.canDismiss = () => options.canDismiss ?? false;
  router.dismissAll = () => {
    assert.ok(router.canDismiss(), "POP_TO_TOP cannot be handled by a single-screen stack");
    navigations.push({ method: "dismissAll", href: undefined });
  };
  const native = Object.fromEntries(
    [
      "KeyboardAvoidingView",
      "ScrollView",
      "Text",
      "View",
      "Image",
      "TouchableOpacity",
      "TextInput",
      "ActivityIndicator",
      "FlatList",
    ].map(name => [name, name])
  );
  native.Platform = { OS: "web" };
  native.StyleSheet = { create: value => value };
  native.BackHandler = {
    addEventListener: (event, handler) => {
      backHandlers.add(handler);
      return { remove: () => backHandlers.delete(handler) };
    },
  };
  const mock = name => props =>
    React.createElement(name, props, props.rightElement || props.children);
  function requireMock(name) {
    if (name === "react") return React;
    if (name === "react/jsx-runtime") return require("react/jsx-runtime");
    if (name === "react-native") return native;
    if (name === "expo-router")
      return {
        useRouter: () => router,
        useLocalSearchParams: () => options.params || {},
        Redirect: mock("Redirect"),
        useFocusEffect: callback =>
          React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
      };
    if (name.endsWith("/services/auth")) return options.auth;
    if (name.endsWith("/services/api"))
      return { api: { post: options.post || (async () => ({})) } };
    if (name.endsWith("/session")) return options.session;
    if (name.endsWith("/communityApi")) return options.community;
    if (name.endsWith("/adminApi") || name.endsWith("/errandApi")) return {};
    if (name.endsWith("/useColorScheme")) return { useColorScheme: () => "light" };
    if (name.endsWith("/images")) return { IMAGES: {} };
    if (name.includes("/constants/"))
      return evaluate(`src/constants/${name.split("/constants/")[1]}.js`, requireMock);
    if (name.endsWith("/styles")) return { styles: {} };
    if (name.endsWith("/FormField")) return { FormField: mock("input") };
    if (name.endsWith("/AuthButton")) return { AuthButton: mock("button") };
    if (name.endsWith("/PrimaryButton")) return { PrimaryButton: mock("button") };
    if (name.endsWith("/ErrorText")) return { ErrorText: mock("error") };
    if (name.endsWith("/CommunityUI"))
      return { Action: mock("action"), Icon: mock("icon"), styles: {} };
    if (name.includes("/components/"))
      return { default: mock(name.split("/").at(-1)), __esModule: true };
    throw new Error(`Unmocked ${name}`);
  }
  const { default: Component } = evaluate(`app/${file}`, requireMock);
  let tree;
  return {
    navigations,
    backHandlers,
    get tree() {
      return tree;
    },
    async mount() {
      await act(async () => {
        tree = create(React.createElement(Component));
      });
    },
    async focus(value) {
      focused = value;
      await act(async () => tree.update(React.createElement(Component)));
    },
    async unmount() {
      await act(async () => tree.unmount());
    },
  };
}
const field = (ui, label) => ui.tree.root.findAllByType("input").find(x => x.props.label === label);
const button = (ui, title) =>
  ui.tree.root.findAllByType("button").find(x => x.props.title === title);
const textLink = (ui, label) =>
  ui.tree.root.findAllByType("Text").find(x => x.props.children === label && x.props.onPress);
const inlineButton = (ui, label) =>
  ui.tree.root
    .findAllByType("TouchableOpacity")
    .find(x => x.findAllByType("Text").some(t => t.props.children === label));

// 경로 상수와 실제 파일의 대소문자까지 확인하여 존재하지 않는 링크의 재발을 막습니다.
test("all navigation targets exist and the root redirects to the canonical home", async () => {
  for (const href of Object.values(ROUTES))
    assert.ok(fs.existsSync(path.join(root, "app", `${href}.js`)), href);
  const ui = screen("index.js");
  await ui.mount();
  assert.equal(ui.tree.root.findByType("Redirect").props.href, ROUTES.HOME);
  await ui.unmount();
});

for (const canDismiss of [false, true]) {
  test(`login waits for authentication and navigates safely (canDismiss=${canDismiss})`, async () => {
    const calls = [];
    let fail = true;
    const ui = screen("features/auth/Login.js", {
      canDismiss,
      auth: {
        login: async (...args) => {
          calls.push(args);
          if (fail) throw new Error("로그인 실패");
        },
      },
    });
    await ui.mount();
    assert.equal(button(ui, "로그인").props.disabled, true);
    await act(async () => {
      field(ui, "이메일").props.onChangeText("user@example.com");
      field(ui, "비밀번호").props.onChangeText("Password1!");
    });
    await act(async () => button(ui, "로그인").props.onPress());
    assert.equal(ui.navigations.length, 0);
    fail = false;
    await act(async () => button(ui, "로그인").props.onPress());
    assert.deepEqual(calls.at(-1), ["user@example.com", "Password1!"]);
    assert.deepEqual(ui.navigations, [
      ...(canDismiss ? [{ method: "dismissAll", href: undefined }] : []),
      { method: "replace", href: ROUTES.HOME },
    ]);
    await ui.unmount();
  });
}

test("signup deep links without verification redirect before showing the form", async () => {
  const ui = screen("features/auth/Signup.js");
  await ui.mount();
  assert.equal(ui.tree.root.findByType("Redirect").props.href, ROUTES.EMAIL_VERIFICATION);
  assert.equal(ui.tree.root.findAllByType("input").length, 0);
  await ui.unmount();
});

for (const canDismiss of [false, true]) {
  test(`verified signup returns to login safely (canDismiss=${canDismiss})`, async () => {
    const verification = screen("features/auth/EmailVerification.js", {
      post: async url => (url.endsWith("confirm") ? { verificationToken: "verified" } : {}),
    });
    await verification.mount();
    assert.equal(button(verification, "다음").props.disabled, true);
    await act(async () => field(verification, "이메일").props.onChangeText("user@example.com"));
    await act(async () => inlineButton(verification, "인증요청").props.onPress());
    await act(async () => field(verification, "인증번호 (01:00)").props.onChangeText("123456"));
    await act(async () => inlineButton(verification, "확인").props.onPress());
    await act(async () => button(verification, "다음").props.onPress());
    const navigation = verification.navigations.at(-1);
    assert.equal(navigation.method, "push");
    assert.equal(navigation.href.pathname, ROUTES.SIGNUP);
    assert.equal(navigation.href.params.emailVerificationToken, "verified");
    const calls = [];
    const signup = screen("features/auth/Signup.js", {
      canDismiss,
      params: navigation.href.params,
      post: async (url, body) => {
        calls.push({ url, body });
        return {};
      },
    });
    await signup.mount();
    await act(async () => {
      field(signup, "이름").props.onChangeText("홍길동");
      field(signup, "비밀번호").props.onChangeText("Password1!");
      field(signup, "비밀번호 확인").props.onChangeText("Password1!");
    });
    await act(async () => button(signup, "회원가입").props.onPress());
    assert.equal(calls[0].body.emailVerificationToken, "verified");
    assert.deepEqual(signup.navigations, [
      ...(canDismiss ? [{ method: "dismissAll", href: undefined }] : []),
      { method: "replace", href: ROUTES.LOGIN },
    ]);
    await signup.unmount();
    await verification.unmount();
  });
}

test("home links resolve, session refreshes on focus, and Android back handler is scoped to focus", async () => {
  let token = null;
  const loaded = [];
  const ui = screen("features/home/Home.js", {
    session: {
      getAccessToken: async () => token,
      clearSession: async () => {
        token = null;
      },
    },
    community: {
      listPosts: async value => {
        loaded.push(value);
        return [];
      },
    },
  });
  await ui.mount();
  await act(async () => textLink(ui, "심부름").props.onPress());
  await act(async () => textLink(ui, "관리자").props.onPress());
  await act(async () => textLink(ui, "로그인").props.onPress());
  assert.deepEqual(
    ui.navigations.map(x => x.href),
    [ROUTES.ERRANDS, ROUTES.ADMIN, ROUTES.LOGIN]
  );
  assert.equal(ui.backHandlers.size, 1);
  await ui.focus(false);
  assert.equal(ui.backHandlers.size, 0);
  token = "new-session";
  await ui.focus(true);
  assert.deepEqual(loaded, ["new-session"]);
  assert.equal(ui.backHandlers.size, 1);
  await act(async () => textLink(ui, "로그아웃").props.onPress());
  assert.equal(token, null);
  assert.deepEqual(ui.navigations.at(-1), { method: "replace", href: ROUTES.LOGIN });
  await ui.unmount();
  assert.equal(ui.backHandlers.size, 0);
});

test("directly opened utility pages can always return home without prior history", async () => {
  for (const file of ["features/admin.js", "features/errands.js"]) {
    const ui = screen(file);
    await ui.mount();
    await act(async () => textLink(ui, "커뮤니티로 돌아가기").props.onPress());
    assert.deepEqual(ui.navigations, [{ method: "dismissTo", href: ROUTES.HOME }]);
    await ui.unmount();
  }
});
