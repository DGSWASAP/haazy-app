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

function evaluate(file, requireMock, globals = {}) {
  const source = babel.transformSync(fs.readFileSync(path.join(root, file), "utf8"), {
    babelrc: false,
    configFile: false,
    plugins: [
      ["@babel/plugin-transform-react-jsx", { runtime: "automatic" }],
      "@babel/plugin-transform-modules-commonjs",
    ],
  }).code;
  const module = { exports: {} };
  const requireModule = name => {
    if (name.startsWith("@screens/")) {
      return evaluate(`${name.replace("@screens/", "src/screens/")}.js`, requireMock, globals);
    }
    if (name.startsWith(".") && name.includes("/screens/")) {
      const target = path.resolve(root, path.dirname(file), `${name}.js`);
      return evaluate(path.relative(root, target), requireMock, globals);
    }
    return requireMock(name);
  };
  vm.runInNewContext(`(function(require,module,exports){${source}\n})`, {
    console,
    AbortController,
    process: { env: { EXPO_PUBLIC_API_BASE_URL: "https://api.example.com" } },
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
    ...globals,
  })(requireModule, module, module.exports);
  return module.exports;
}
const { ROUTES } = evaluate("src/routes/routes.js");
const verificationStore = evaluate("src/services/signupVerification.js");

function screen(file, options = {}) {
  const navigations = [];
  const backHandlers = new Set();
  const navigation = { setOptions() {} };
  let focused = true;
  const router = Object.fromEntries(
    ["back", "push", "replace", "dismissTo", "dismissAll"].map(method => [
      method,
      href => navigations.push({ method, href }),
    ])
  );
  router.canGoBack = () => options.canGoBack ?? false;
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
      "Pressable",
      "FlatList",
    ].map(name => [name, name])
  );
  native.useWindowDimensions = () => ({ width: 390, height: 844 });
  native.Platform = { OS: "web" };
  native.StyleSheet = { create: value => value };
  native.BackHandler = {
    addEventListener: (event, handler) => {
      backHandlers.add(handler);
      return { remove: () => backHandlers.delete(handler) };
    },
  };
  const mock = name =>
    function MockComponent(props) {
      return React.createElement(name, props, props.rightElement || props.children);
    };
  native.FlatList = function MockFlatList(props) {
    return React.createElement(
      "FlatList",
      props,
      props.ListHeaderComponent,
      props.data.length === 0 ? props.ListEmptyComponent : null
    );
  };
  function requireMock(name) {
    if (name === "react") return React;
    if (name === "react/jsx-runtime") return require("react/jsx-runtime");
    if (name === "react-native") return native;
    if (name === "expo-image") return { Image: "Image" };
    if (name === "expo-linking") return { createURL: path => path };
    if (name === "expo-router")
      return {
        useRouter: () => router,
        useNavigation: () => navigation,
        useSegments: () => [],
        useLocalSearchParams: () => options.params || {},
        Redirect: mock("Redirect"),
        useFocusEffect: callback =>
          // The test's focus() method explicitly re-renders when this mock flag changes.
          // eslint-disable-next-line react-hooks/exhaustive-deps
          React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
      };
    if (name.endsWith("/signupVerification")) return verificationStore;
    if (name.endsWith("/services/api/settings/guidesApi")) return { getPublicGuides: async () => ({
      terms: { status: "CONFIGURED", url: "https://example.test/terms" },
      termsVersion: "v1",
    }) };
    if (name.endsWith("/services/api/auth/auth")) return options.auth || {};
    if (name.endsWith("/prepareHomePages"))
      return { scheduleHomePages: options.scheduleHomePages || (() => {}) };
    if (name.endsWith("/services/api/api"))
      return { api: { post: options.post || (async () => ({})) } };
    if (name.endsWith("/session"))
      return {
        getAccessToken: async () => null,
        subscribeSession: () => () => {},
        ...options.session,
      };
    if (name.endsWith("/communityApi")) return options.community;
    if (name.endsWith("/CurrentUserProvider"))
      return { useCurrentUser: () => options.currentUser || { status: "anonymous" } };
    if (name.endsWith("/offlineChat")) return {};
    if (name.endsWith("/SessionGate"))
      return evaluate("src/components/SessionGate.js", requireMock);
    if (name.endsWith("/useColorScheme")) return { useColorScheme: () => "light" };
    if (name.endsWith("/images")) return { IMAGES: {} };
    if (name.endsWith("/routes/routes")) return { ROUTES };
    if (name.endsWith("/boardLayout")) return { boardLayout: {} };
    if (name.includes("/constants/"))
      return evaluate(`src/constants/${name.split("/constants/")[1]}.js`, requireMock);
    if (name.endsWith("/styles")) return { styles: {} };
    if (name.endsWith("/FormField")) return { FormField: mock("input") };
    if (name.endsWith("/GoogleLoginButton"))
      return { default: mock("GoogleLoginButton"), __esModule: true };
    if (name.endsWith("/AuthButton")) return { AuthButton: mock("button") };
    if (name.endsWith("/PrimaryButton")) return { PrimaryButton: mock("button") };
    if (name.endsWith("/ErrorText")) return { ErrorText: mock("error") };
    if (name.endsWith("/BoardSwitch"))
      return {
        default: mock("BoardSwitch"),
        BoardSearchButton: mock("BoardSearchButton"),
        __esModule: true,
      };
    if (name.endsWith("/CommunityUI"))
      return { Action: mock("action"), Icon: mock("icon"), styles: {} };
    if (name.endsWith("/home/HomeFeed"))
      return {
        __esModule: true,
        default: props =>
          React.createElement(
            React.Fragment,
            null,
            React.createElement("action", {
              label: "커뮤니티 피드",
              onPress: () => props.onCommunityChange("feed"),
            }),
            React.createElement("FlatList", { data: props.community === "feed" ? props.posts : [] }),
            React.createElement("action", {
              label: "새 게시글 쓰기",
              disabled: !props.canCompose,
              onPress: props.onCompose,
            }),
            !props.authenticated &&
              React.createElement("action", { label: "로그인하기", onPress: props.onLogin })
          ),
      };
    if (name.endsWith("/main-background.json")) return { heart: "heart", flower: "flower" };
    if (name.endsWith(".svg") || name.endsWith(".png"))
      return {
        default: mock(
          name
            .split("/")
            .at(-1)
            .replace(/\.[^.]+$/, "")
        ),
        __esModule: true,
      };
    if (name.includes("/components/")) {
      const compName = name.split("/").at(-1);
      const Component = mock(compName);
      return { default: Component, [compName]: Component, __esModule: true };
    }
    throw new Error(`Unmocked ${name}`);
  }
  const { default: Component } = evaluate(`app/${file}`, requireMock, options.globals);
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
    async update() {
      await act(async () => tree.update(React.createElement(Component)));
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
const inlineButton = (ui, label) =>
  ui.tree.root
    .findAllByType("TouchableOpacity")
    .find(x => x.findAllByType("Text").some(t => t.props.children === label));

// 경로 상수와 실제 파일의 대소문자까지 확인하여 존재하지 않는 링크의 재발을 막습니다.
test("all navigation targets exist and the root redirects to an application route", async () => {
  for (const href of Object.values(ROUTES))
    assert.ok(
      fs.existsSync(path.join(root, "app", `${href}.js`)) ||
        fs.existsSync(
          path.join(root, "app", `${href.replace("/features/", "/features/(tabs)/")}.js`)
        ),
      href
    );
  const ui = screen("index.js");
  await ui.mount();
  await act(async () => ui.tree.root.findByType("Pressable").props.onPress());
  assert.ok(Object.values(ROUTES).includes(ui.tree.root.findByType("Redirect").props.href));
  await ui.unmount();
});

for (const canDismiss of [false, true]) {
  test(`login waits for authentication and navigates safely (canDismiss=${canDismiss})`, async () => {
    const calls = [];
    let fail = true;
    const currentUser = { status: "anonymous", error: null };
    const ui = screen("features/auth/Login.js", {
      currentUser,
      canDismiss,
      auth: {
        login: async (...args) => {
          calls.push(args);
          if (fail) throw new Error("로그인 실패");
          currentUser.status = "restoring";
        },
      },
    });
    await ui.mount();
    assert.equal(button(ui, "로그인").props.disabled, true);
    await act(async () => {
      field(ui, "이메일").props.onChangeText("user@dgsw.hs.kr");
      field(ui, "비밀번호").props.onChangeText("Password1!");
    });
    await act(async () => button(ui, "로그인").props.onPress());
    assert.equal(ui.navigations.length, 0);
    fail = false;
    await act(async () => button(ui, "로그인").props.onPress());
    assert.deepEqual(calls.at(-1).slice(0, 2), ["user@dgsw.hs.kr", "Password1!"]);
    assert.equal(calls.at(-1)[2].aborted, false);
    assert.deepEqual(ui.navigations, []);
    assert.equal(ui.tree.root.findAllByType("Redirect").length, 0);
    assert.equal(button(ui, "로그인").props.loading, true);
    assert.equal(button(ui, "로그인").props.disabled, true);
    const callsBeforeRetry = calls.length;
    await act(async () => button(ui, "로그인").props.onPress());
    assert.equal(calls.length, callsBeforeRetry);

    currentUser.error = new Error("사용자 정보 확인 실패");
    await ui.focus(true);
    assert.equal(ui.tree.root.findByType("error").props.message, currentUser.error.message);
    assert.equal(button(ui, "로그인").props.disabled, false);
    assert.equal(ui.tree.root.findAllByType("Redirect").length, 0);

    currentUser.status = "authenticated";
    currentUser.error = null;
    await ui.focus(true);
    assert.deepEqual(ui.navigations, []);
    assert.equal(ui.tree.root.findByType("Redirect").props.href, ROUTES.HOME);
    await ui.unmount();
  });
}

for (const canGoBack of [true, false]) {
  test(`email verification returns to login (canGoBack=${canGoBack})`, async () => {
    const ui = screen("features/auth/EmailVerification.js", { canGoBack });
    await ui.mount();
    try {
      await act(async () =>
        ui.tree.root.findByProps({ accessibilityLabel: "로그인으로 돌아가기" }).props.onPress()
      );
      assert.deepEqual(ui.navigations, [
        canGoBack ? { method: "back", href: undefined } : { method: "replace", href: ROUTES.LOGIN },
      ]);
    } finally {
      await ui.unmount();
    }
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
      auth: {
        sendEmailVerification: async () => {},
        confirmEmailVerification: async () => ({ verificationToken: "verified", expiresIn: 900 }),
      },
    });
    await verification.mount();
    assert.equal(button(verification, "다음").props.disabled, true);
    await act(async () => field(verification, "이메일").props.onChangeText("user@dgsw.hs.kr"));
    await act(async () => inlineButton(verification, "인증요청").props.onPress());
    await act(async () => field(verification, "인증번호 (01:00)").props.onChangeText("123456"));
    await act(async () => inlineButton(verification, "확인").props.onPress());
    await act(async () => button(verification, "다음").props.onPress());
    const navigation = verification.navigations.at(-1);
    assert.equal(navigation.method, "push");
    assert.equal(navigation.href, ROUTES.SIGNUP);
    const calls = [];
    const signup = screen("features/auth/Signup.js", {
      canDismiss,
      auth: {
        signup: async body => {
          calls.push({ body });
          return {};
        },
      },
    });
    await signup.mount();
    await act(async () => {
      field(signup, "이름").props.onChangeText("홍길동");
      field(signup, "비밀번호").props.onChangeText("Password1!");
      field(signup, "비밀번호 확인").props.onChangeText("Password1!");
    });
    assert.equal(button(signup, "회원가입").props.disabled, true);
    await act(async () => signup.tree.root.findAllByProps({ accessibilityRole: "checkbox" })[0].props.onPress());
    await act(async () => button(signup, "회원가입").props.onPress());
    assert.equal(calls[0].body.termsVersion, "v1");
    assert.equal(calls[0].body.emailVerificationToken, "verified");
    assert.deepEqual(signup.navigations, [
      ...(canDismiss ? [{ method: "dismissAll", href: undefined }] : []),
      { method: "replace", href: ROUTES.LOGIN },
    ]);
    await signup.unmount();
    await verification.unmount();
  });
}

test("community login opens, session refreshes on focus, and Android back handler is scoped to focus", async () => {
  let token = null;
  const currentUser = { status: "anonymous", profile: null };
  const loaded = [];
  const ui = screen("features/(tabs)/home/Home.js", {
    currentUser,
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
  await act(async () => ui.tree.root.findByProps({ label: "로그인하기" }).props.onPress());
  assert.deepEqual(
    ui.navigations.map(x => x.href),
    [ROUTES.LOGIN]
  );
  assert.equal(ui.backHandlers.size, 1);
  await ui.focus(false);
  assert.equal(ui.backHandlers.size, 0);
  token = "new-session";
  currentUser.status = "authenticated";
  currentUser.profile = { id: 1 };
  await ui.focus(true);
  assert.deepEqual(loaded, []);
  await act(async () => ui.tree.root.findByProps({ label: "커뮤니티 피드" }).props.onPress());
  assert.deepEqual(loaded, ["new-session"]);
  await ui.focus(false);
  token = "updated-session";
  await ui.focus(true);
  assert.deepEqual(loaded, ["new-session", "updated-session"]);
  assert.equal(ui.backHandlers.size, 1);
  await ui.unmount();
  assert.equal(ui.backHandlers.size, 0);
});

test("login rejects the old test shortcut and preserves password spaces", async () => {
  const calls = [];
  const ui = screen("features/auth/Login.js", {
    auth: { login: async (...args) => calls.push(args) },
  });
  await ui.mount();
  await act(async () => field(ui, "이메일").props.onChangeText("test@a"));
  assert.equal(button(ui, "로그인").props.disabled, true);
  await act(async () => {
    field(ui, "이메일").props.onChangeText("user@dgsw.hs.kr");
    field(ui, "비밀번호").props.onChangeText(" Password1! ");
  });
  await act(async () => button(ui, "로그인").props.onPress());
  assert.equal(calls[0][1], " Password1! ");
  await ui.unmount();
});

test("login opens password recovery with no credentials in the route or old password field", async () => {
  const ui = screen("features/auth/Login.js");
  await ui.mount();
  await act(async () => {
    field(ui, "이메일").props.onChangeText("student@dgsw.hs.kr");
    field(ui, "비밀번호").props.onChangeText("mistyped");
  });
  await act(async () => inlineButton(ui, "비밀번호 찾기").props.onPress());
  assert.equal(field(ui, "비밀번호").props.value, "");
  assert.deepEqual(ui.navigations, [{ method: "push", href: ROUTES.PASSWORD_RESET }]);
  await ui.unmount();
});

test("signup follows the server name and password constraints", async () => {
  verificationStore.saveSignupVerification("user@dgsw.hs.kr", {
    verificationToken: "verified",
    expiresIn: 900,
  });
  const ui = screen("features/auth/Signup.js", {
    params: { email: "user@dgsw.hs.kr", emailVerificationToken: "verified" },
  });
  await ui.mount();
  await act(async () => ui.tree.root.findAllByProps({ accessibilityRole: "checkbox" })[0].props.onPress());
  for (const [name, password, valid] of [
    ["Alex Kim", "Password1!", true],
    ["A", " Password1! ", true],
    [" ", "Password1!", false],
    ["a".repeat(31), "Password1!", false],
    ["Alex", "Password1🙂", false],
    ["Alex", "Password1!" + "a".repeat(63), false],
  ]) {
    await act(async () => {
      field(ui, "이름").props.onChangeText(name);
      field(ui, "비밀번호").props.onChangeText(password);
      field(ui, "비밀번호 확인").props.onChangeText(password);
    });
    assert.equal(button(ui, "회원가입").props.disabled, !valid, `${name}: ${password}`);
  }
  await ui.unmount();
});

for (const token of [null, "valid-session"]) {
  test(`entry page waits for Start before routing according to the session (${token})`, async () => {
    const preparations = [];
    const currentUser = { status: "restoring" };
    const ui = screen("index.js", {
      currentUser,
      scheduleHomePages: revision => preparations.push(revision),
    });
    await ui.mount();
    assert.equal(ui.tree.root.findAllByType("Redirect").length, 0);
    assert.deepEqual(preparations, []);
    await act(async () => ui.tree.root.findByType("Pressable").props.onPress());
    assert.equal(ui.tree.root.findAllByType("Redirect").length, 0);
    assert.deepEqual(preparations, []);
    currentUser.status = token ? "authenticated" : "anonymous";
    currentUser.identityRevision = 0;
    await ui.update();
    assert.equal(
      ui.tree.root.findByType("Redirect").props.href,
      token ? ROUTES.HOME : ROUTES.LOGIN
    );
    await ui.update();
    assert.deepEqual(preparations, token ? [0] : []);
    await ui.unmount();
  });
}

test("verified_account_invalidation_clears_the_mounted_community_screen", async () => {
  const currentUser = { status: "authenticated", profile: { id: 1 } };
  const ui = screen("features/(tabs)/home/Home.js", {
    currentUser,
    session: { getAccessToken: async () => "token" },
    community: { listPosts: async () => [{ id: "1", title: "private" }] },
  });
  await ui.mount();
  await act(async () => ui.tree.root.findByProps({ label: "커뮤니티 피드" }).props.onPress());
  assert.equal(ui.tree.root.findByType("FlatList").props.data.length, 1);
  currentUser.status = "anonymous";
  currentUser.profile = null;
  await ui.update();
  assert.equal(ui.tree.root.findByType("FlatList").props.data.length, 0);
  assert.equal(ui.tree.root.findByProps({ label: "새 게시글 쓰기" }).props.disabled, true);
  await ui.unmount();
});

test("same_login_token_rotation_preserves_the_community_editor_and_draft", async () => {
  let token = "original";
  const currentUser = { status: "authenticated", profile: { id: 1 } };
  const ui = screen("features/(tabs)/home/Home.js", {
    currentUser,
    session: { getAccessToken: async () => token },
    community: { listPosts: async () => [] },
  });
  await ui.mount();
  await act(async () => ui.tree.root.findByProps({ label: "커뮤니티 피드" }).props.onPress());
  await act(async () => ui.tree.root.findByProps({ label: "새 게시글 쓰기" }).props.onPress());
  await act(async () =>
    ui.tree.root.findByType("PostEditor").props.onTitleChange("작성 중인 제목")
  );
  token = "rotated";
  await ui.update();
  assert.equal(ui.tree.root.findByType("PostEditor").props.title, "작성 중인 제목");
  currentUser.profile = { id: 2 };
  token = "account-b";
  await ui.update();
  assert.equal(ui.tree.root.findAllByType("PostEditor").length, 0);
  await ui.unmount();
});

test("email changes discard a pending confirmation and never navigate with its token", async () => {
  let resolve;
  const ui = screen("features/auth/EmailVerification.js", {
    auth: {
      sendEmailVerification: async () => {},
      confirmEmailVerification: () =>
        new Promise(done => {
          resolve = done;
        }),
    },
  });
  await ui.mount();
  await act(async () => field(ui, "이메일").props.onChangeText("a@dgsw.hs.kr"));
  await act(async () => inlineButton(ui, "인증요청").props.onPress());
  assert.equal(inlineButton(ui, "재전송").props.disabled, true);
  await act(async () => field(ui, "인증번호 (01:00)").props.onChangeText("123456"));
  let pending;
  await act(async () => {
    pending = inlineButton(ui, "확인").props.onPress();
  });
  await act(async () => field(ui, "이메일").props.onChangeText("b@dgsw.hs.kr"));
  await act(async () => {
    resolve({ verificationToken: "token-a", expiresIn: 900 });
    await pending;
  });
  assert.equal(button(ui, "다음").props.disabled, true);
  await act(async () => button(ui, "다음").props.onPress());
  assert.equal(ui.navigations.length, 0);
  assert.equal(verificationStore.getSignupVerification(), null);
  await ui.unmount();
});

test("confirmation uses wall clock expiry even before the next timer tick", async () => {
  let now = Date.now(),
    confirms = 0;
  class Clock extends Date {
    static now() {
      return now;
    }
  }
  const ui = screen("features/auth/EmailVerification.js", {
    globals: { Date: Clock },
    auth: {
      sendEmailVerification: async () => {},
      confirmEmailVerification: async () => {
        confirms++;
      },
    },
  });
  await ui.mount();
  await act(async () => field(ui, "이메일").props.onChangeText("user@dgsw.hs.kr"));
  await act(async () => inlineButton(ui, "인증요청").props.onPress());
  await act(async () => field(ui, "인증번호 (01:00)").props.onChangeText("123456"));
  now += 61000;
  await act(async () => inlineButton(ui, "확인").props.onPress());
  assert.equal(confirms, 0);
  assert.ok(field(ui, "인증번호 (시간만료)"));
  assert.equal(inlineButton(ui, "재전송").props.disabled, false);
  await ui.unmount();
});

test("signup rechecks verification at submit time", async () => {
  let calls = 0;
  verificationStore.saveSignupVerification("user@dgsw.hs.kr", {
    verificationToken: "verified",
    expiresIn: 900,
  });
  const ui = screen("features/auth/Signup.js", {
    auth: {
      signup: async () => {
        calls++;
      },
    },
  });
  await ui.mount();
  await act(async () => {
    field(ui, "이름").props.onChangeText("Alex");
    field(ui, "비밀번호").props.onChangeText("Password1!");
    field(ui, "비밀번호 확인").props.onChangeText("Password1!");
  });
  await act(async () => ui.tree.root.findAllByProps({ accessibilityRole: "checkbox" })[0].props.onPress());
  verificationStore.clearSignupVerification();
  await act(async () => button(ui, "회원가입").props.onPress());
  assert.equal(calls, 0);
  assert.equal(ui.tree.root.findByType("Redirect").props.href, ROUTES.EMAIL_VERIFICATION);
  await ui.unmount();
});

const googleButton = ui => ui.tree.root.findByType("GoogleLoginButton");

test("Google login exchanges the provider ID token and waits for the server before navigation", async () => {
  const calls = [];
  let complete;
  const currentUser = { status: "anonymous", error: null };
  const ui = screen("features/auth/Login.js", {
    currentUser,
    auth: {
      googleLogin: token => {
        calls.push(token);
        return new Promise(resolve => {
          complete = resolve;
        });
      },
    },
  });
  await ui.mount();
  assert.equal(googleButton(ui).props.disabled, false);
  let pending;
  await act(async () => {
    pending = googleButton(ui).props.onLogin(async () => "google-id-token");
  });
  assert.deepEqual(calls, ["google-id-token"]);
  assert.equal(ui.navigations.length, 0);
  assert.equal(googleButton(ui).props.disabled, true);
  assert.equal(button(ui, "로그인").props.disabled, true);
  await act(async () => {
    complete();
    await pending;
  });
  assert.deepEqual(ui.navigations, []);
  currentUser.status = "restoring";
  await ui.update();
  assert.equal(googleButton(ui).props.disabled, true);
  assert.equal(ui.tree.root.findAllByType("Redirect").length, 0);
  currentUser.error = new Error("사용자 정보 확인 실패");
  await ui.update();
  assert.equal(googleButton(ui).props.disabled, false);
  currentUser.status = "authenticated";
  currentUser.error = null;
  await ui.update();
  assert.equal(ui.tree.root.findByType("Redirect").props.href, ROUTES.HOME);
  await ui.unmount();
});

test("Google cancellation and failure allow retry without creating a session", async () => {
  const calls = [];
  const ui = screen("features/auth/Login.js", {
    auth: {
      googleLogin: async token => {
        calls.push(token);
        throw new Error("서버 인증 실패");
      },
    },
  });
  await ui.mount();
  await act(async () => googleButton(ui).props.onLogin(async () => null));
  assert.equal(calls.length, 0);
  assert.ok(!ui.tree.root.findByType("error").props.message);
  await act(async () =>
    googleButton(ui).props.onLogin(async () => {
      throw new Error("Google 인증 실패");
    })
  );
  assert.equal(calls.length, 0);
  assert.equal(ui.tree.root.findByType("error").props.message, "Google 인증 실패");
  await act(async () => googleButton(ui).props.onLogin(async () => "google-id-token"));
  assert.deepEqual(calls, ["google-id-token"]);
  assert.equal(ui.tree.root.findByType("error").props.message, "서버 인증 실패");
  assert.equal(ui.navigations.length, 0);
  assert.equal(googleButton(ui).props.disabled, false);
  await ui.unmount();
});

test("Google account not linked error does not label an existing email as unregistered", async () => {
  const response = {
    timestamp: "2026-11-12T00:00:00",
    status: 404,
    code: "GOOGLE_ACCOUNT_NOT_REGISTERED",
    message: "가입된 이메일이 아닙니다. 먼저 회원가입을 해주세요.",
    path: "/auth/user/google-login",
  };
  const ui = screen("features/auth/Login.js", {
    auth: {
      googleLogin: async () => {
        throw Object.assign(new Error(response.message), { status: 404, data: response });
      },
    },
  });
  await ui.mount();
  await act(async () => googleButton(ui).props.onLogin(async () => "google-id-token"));
  const message = ui.tree.root.findByType("error").props.message;
  assert.match(message, /Google 계정.*연결/);
  assert.match(message, /이메일과 비밀번호/);
  assert.doesNotMatch(message, /가입된 이메일이 아닙니다|회원가입/);
  assert.equal(ui.navigations.length, 0);
  assert.equal(googleButton(ui).props.disabled, false);
  await ui.unmount();
});

test("Google login blocks same-tick duplicate and password submissions", async () => {
  let resolveToken;
  let providerCalls = 0;
  let passwordCalls = 0;
  const tokens = [];
  const ui = screen("features/auth/Login.js", {
    auth: {
      googleLogin: async token => tokens.push(token),
      login: async () => {
        passwordCalls++;
      },
    },
  });
  await ui.mount();
  await act(async () => {
    field(ui, "이메일").props.onChangeText("user@dgsw.hs.kr");
    field(ui, "비밀번호").props.onChangeText("Password1!");
  });
  const getToken = () => {
    providerCalls++;
    return new Promise(resolve => {
      resolveToken = resolve;
    });
  };
  let pending;
  await act(async () => {
    pending = googleButton(ui).props.onLogin(getToken);
    googleButton(ui).props.onLogin(getToken);
    button(ui, "로그인").props.onPress();
  });
  assert.equal(providerCalls, 1);
  assert.equal(passwordCalls, 0);
  await act(async () => {
    resolveToken("google-id-token");
    await pending;
  });
  assert.deepEqual(tokens, ["google-id-token"]);
  await ui.unmount();
});

for (const leave of ["blur", "unmount"]) {
  test(`Google response after ${leave} cannot authenticate or navigate`, async () => {
    let resolveToken;
    const tokens = [];
    const ui = screen("features/auth/Login.js", {
      auth: { googleLogin: async token => tokens.push(token) },
    });
    await ui.mount();
    let pending;
    await act(async () => {
      pending = googleButton(ui).props.onLogin(
        () =>
          new Promise(resolve => {
            resolveToken = resolve;
          })
      );
    });
    if (leave === "blur") {
      await ui.focus(false);
      await ui.focus(true);
    } else await ui.unmount();
    await act(async () => {
      resolveToken("late-token");
      await pending;
    });
    assert.equal(tokens.length, 0);
    assert.equal(ui.navigations.length, 0);
    if (leave === "blur") await ui.unmount();
  });
}

for (const token of [undefined, "", " ", 123]) {
  test(`Google rejects malformed credentials (${JSON.stringify(token)}) before server authentication`, async () => {
    const tokens = [];
    const ui = screen("features/auth/Login.js", {
      auth: { googleLogin: async value => tokens.push(value) },
    });
    await ui.mount();
    await act(async () => googleButton(ui).props.onLogin(async () => token));
    assert.equal(tokens.length, 0);
    assert.ok(ui.tree.root.findByType("error").props.message);
    assert.equal(googleButton(ui).props.disabled, false);
    await ui.unmount();
  });
}

test("login and signup screens hide the vertical scroll indicator", async () => {
  try {
    for (const route of [
      "features/auth/Login.js",
      "features/auth/EmailVerification.js",
      "features/auth/Signup.js",
    ]) {
      if (route === "features/auth/Signup.js") {
        verificationStore.saveSignupVerification("user@dgsw.hs.kr", {
          verificationToken: "verified",
          expiresIn: 60,
        });
      }
      const ui = screen(route);
      await ui.mount();
      try {
        const scrollView = ui.tree.root.findByType("ScrollView");
        assert.equal(scrollView.props.showsVerticalScrollIndicator, false, route);
      } finally {
        await ui.unmount();
      }
    }
  } finally {
    verificationStore.clearSignupVerification();
  }
});
