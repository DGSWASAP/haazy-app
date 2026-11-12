const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};

function setup() {
  let focused = true;
  let session = { accessToken: "haazy-token", identityRevision: 1 };
  const link = jest.fn(async () => null);
  const native = Object.fromEntries(["View", "Text", "ScrollView"].map(k => [k, k]));
  native.StyleSheet = { create: v => v };
  const load = createLoader({
    "react-native": native,
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "expo-router": {
      useFocusEffect: cb => React.useEffect(() => (focused ? cb() : undefined), [cb, focused]),
    },
    "../../providers/CurrentUserProvider": {
      useCurrentUser: () => ({ profile: { id: 1, email: "member@dgsw.hs.kr" } }),
    },
    "../../services/session": { getSession: async () => session },
    "../../services/api/auth/auth": { linkGoogleAccount: link },
    "../../components/auth/FormField": { FormField: "FormField" },
    "../../components/auth/GoogleLoginButton": { default: "GoogleLoginButton", __esModule: true },
    "../../components/auth/ErrorText": { ErrorText: "ErrorText" },
    "../../components/mypage/SubPageHeader": { default: "Header", __esModule: true },
  });
  const Screen = load("src/screens/auth/GoogleAccountLinkScreen.js").default;
  let tree;
  return {
    link,
    setSession: value => {
      session = value;
    },
    get tree() {
      return tree;
    },
    async mount() {
      await act(async () => {
        tree = create(React.createElement(Screen));
      });
    },
    async focus(value) {
      focused = value;
      await act(async () => tree.update(React.createElement(Screen)));
    },
    async password(value) {
      await act(async () => tree.root.findByType("FormField").props.onChangeText(value));
    },
    async dispose() {
      await act(async () => tree.unmount());
    },
    button: () => tree.root.findByType("GoogleLoginButton"),
  };
}

test("Google linking requires password and sends current owner's credentials exactly once without logging in", async () => {
  const ui = setup();
  await ui.mount();
  try {
    expect(ui.button().props.disabled).toBe(true);
    await ui.password(" Current1! ");
    const google = deferred();
    await act(async () => {
      ui.button().props.onLogin(() => google.promise);
      ui.button().props.onLogin(() => google.promise);
    });
    await act(async () => google.resolve("google-token"));
    expect(ui.link).toHaveBeenCalledTimes(1);
    expect(ui.link.mock.calls[0].slice(0, 2)).toEqual([
      { currentPassword: " Current1! ", googleIdToken: "google-token" },
      "haazy-token",
    ]);
    expect(ui.tree.root.findByType("FormField").props.value).toBe("");
    expect(JSON.stringify(ui.tree.toJSON())).toContain("연결했습니다");
  } finally {
    await ui.dispose();
  }
});

test.each(["cancel", "failure", "blur", "account-change"])(
  "Google linking handles %s without stale connection",
  async mode => {
    const ui = setup();
    await ui.mount();
    await ui.password("Current1!");
    const google = deferred();
    try {
      await act(async () => {
        ui.button().props.onLogin(() => google.promise);
      });
      if (mode === "blur") await ui.focus(false);
      if (mode === "account-change")
        ui.setSession({ accessToken: "another-token", identityRevision: 2 });
      await act(async () =>
        mode === "failure"
          ? google.reject(new Error("Google 인증 실패"))
          : google.resolve(mode === "cancel" ? null : "google-token")
      );
      expect(ui.link).not.toHaveBeenCalled();
      if (mode === "failure")
        expect(ui.tree.root.findByType("ErrorText").props.message).toContain("Google 인증 실패");
    } finally {
      await ui.dispose();
    }
  }
);

test("link failure preserves password and permits retry; leaving clears the secret", async () => {
  const ui = setup();
  ui.link.mockRejectedValueOnce(Object.assign(new Error("비밀번호 불일치"), { status: 401 }));
  await ui.mount();
  await ui.password("Current1!");
  try {
    await act(async () => ui.button().props.onLogin(async () => "google-token"));
    expect(ui.tree.root.findByType("FormField").props.value).toBe("Current1!");
    expect(ui.button().props.disabled).toBe(false);
    await ui.focus(false);
    await ui.focus(true);
    expect(ui.tree.root.findByType("FormField").props.value).toBe("");
  } finally {
    await ui.dispose();
  }
});
