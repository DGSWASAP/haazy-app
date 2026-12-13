const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

async function mount() {
  let focused = true;
  let resolve, reject;
  const response = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  let verification = {
    email: "one@example.com",
    emailVerificationToken: "verified",
    expiresAt: Date.now() + 900000,
  };
  const signup = jest.fn(() => response);
  const clear = jest.fn(() => (verification = null));
  const router = { canDismiss: () => true, dismissAll: jest.fn(), replace: jest.fn() };
  const load = createLoader({
    "expo-router": {
      useRouter: () => router,
      Redirect: "Redirect",
      useFocusEffect: effect =>
        React.useEffect(() => (focused ? effect() : undefined), [effect, focused]),
    },
    "react-native": {
      Platform: { OS: "ios" },
      StyleSheet: { create: value => value },
      KeyboardAvoidingView: "KeyboardAvoidingView",
      ScrollView: "ScrollView",
      Text: "Text",
      TouchableOpacity: "TouchableOpacity",
      View: "View",
    },
    "../../components/auth/AuthBackground": { __esModule: true, default: "Background" },
    "../../components/BackIcon": { __esModule: true, default: "BackIcon" },
    "../../components/auth/AuthButton": { AuthButton: "AuthButton" },
    "../../components/auth/ErrorText": { ErrorText: "ErrorText" },
    "../../components/auth/FormField": { FormField: "FormField" },
    "../../components/auth/styles": { styles: {} },
    "../../services/api/settings/guidesApi": { getPublicGuides: async () => ({
      terms: { status: "CONFIGURED", url: "https://example.test/terms" },
      termsVersion: "v1",
    }) },
    "../../services/api/auth/auth": { signup },
    "../../services/signupVerification": {
      getSignupVerification: () => verification,
      clearSignupVerification: clear,
    },
  });
  const Screen = load("src/screens/auth/SignupScreen.js").default;
  let tree;
  await act(async () => (tree = create(React.createElement(Screen))));
  for (const [label, value] of [
    ["이름", "홍길동"],
    ["비밀번호", "Password1!"],
    ["비밀번호 확인", "Password1!"],
  ])
    await act(async () => tree.root.findByProps({ label }).props.onChangeText(value));
  await act(async () => tree.root.findByProps({ accessibilityRole: "checkbox" }).props.onPress());
  return {
    tree,
    signup,
    clear,
    router,
    button: () => tree.root.findByType("AuthButton").props,
    resolve,
    reject,
    async focus(value) {
      focused = value;
      await act(async () => tree.update(React.createElement(Screen)));
    },
    newVerification() {
      verification = { ...verification, emailVerificationToken: "new-flow" };
    },
    dispose: () => act(async () => tree.unmount()),
  };
}

test.each(["blur", "refocus", "new-flow", "unmount"])(
  "late signup success cannot navigate after %s",
  async action => {
    const h = await mount();
    let pending;
    try {
      await act(async () => {
        pending = h.button().onPress();
      });
      if (action === "unmount") await h.dispose();
      else if (action === "new-flow") h.newVerification();
      else {
        await h.focus(false);
        if (action === "refocus") await h.focus(true);
      }
      await act(async () => {
        h.resolve({});
        await pending;
      });
      expect(h.clear).not.toHaveBeenCalled();
      expect(h.router.dismissAll).not.toHaveBeenCalled();
      expect(h.router.replace).not.toHaveBeenCalled();
    } finally {
      if (action !== "unmount") await h.dispose();
    }
  }
);

test("same-view success navigates once and synchronous duplicate submissions are blocked", async () => {
  const h = await mount();
  try {
    let pending;
    await act(async () => {
      const submit = h.button().onPress;
      pending = submit();
      submit();
    });
    expect(h.signup).toHaveBeenCalledTimes(1);
    await act(async () => {
      h.resolve({});
      await pending;
    });
    expect(h.clear).toHaveBeenCalledTimes(1);
    expect(h.router.replace).toHaveBeenCalledWith("/features/auth/Login");
  } finally {
    await h.dispose();
  }
});

test("late signup failure is ignored after leaving and returning", async () => {
  const h = await mount();
  try {
    let pending;
    await act(async () => {
      pending = h.button().onPress();
    });
    await h.focus(false);
    await h.focus(true);
    await act(async () => {
      h.reject(new Error("old request"));
      await pending;
    });
    expect(h.tree.root.findByType("ErrorText").props.message).toBeNull();
    expect(h.button().loading).toBe(false);
  } finally {
    await h.dispose();
  }
});

test.each(["success", "failure"])(
  "returning after a blurred signup %s clears loading and permits another submission",
  async outcome => {
    const h = await mount();
    try {
      let pending;
      await act(async () => {
        pending = h.button().onPress();
      });
      await h.focus(false);
      await act(async () => {
        if (outcome === "success") h.resolve({});
        else h.reject(new Error("background failure"));
        await pending;
      });
      await h.focus(true);
      expect(h.button().loading).toBe(false);
      expect(h.tree.root.findByType("ErrorText").props.message).toBeNull();
      expect(h.clear).not.toHaveBeenCalled();
      expect(h.router.replace).not.toHaveBeenCalled();

      h.signup.mockResolvedValueOnce({});
      await act(async () => h.button().onPress());
      expect(h.signup).toHaveBeenCalledTimes(2);
      expect(h.router.replace).toHaveBeenCalledTimes(1);
    } finally {
      await h.dispose();
    }
  }
);

test("a new email verification requires fresh consent when the screen regains focus", async () => {
  const h = await mount();
  try {
    await h.focus(false);
    h.newVerification();
    await h.focus(true);

    const checkbox = () => h.tree.root.findByProps({ accessibilityRole: "checkbox" }).props;
    expect(checkbox().accessibilityState.checked).toBe(false);
    expect(h.button().disabled).toBe(true);
    await act(async () => h.button().onPress());
    expect(h.signup).not.toHaveBeenCalled();

    await act(async () => checkbox().onPress());
    h.signup.mockResolvedValueOnce({});
    await act(async () => h.button().onPress());
    expect(h.signup).toHaveBeenCalledWith(expect.objectContaining({
      emailVerificationToken: "new-flow",
      termsVersion: "v1",
    }));
  } finally {
    await h.dispose();
  }
});

test("returning before signup settles preserves loading and blocks duplicate submission", async () => {
  const h = await mount();
  try {
    let pending;
    await act(async () => {
      pending = h.button().onPress();
    });
    await h.focus(false);
    await h.focus(true);
    expect(h.button().loading).toBe(true);
    await act(async () => h.button().onPress());
    expect(h.signup).toHaveBeenCalledTimes(1);
    await act(async () => {
      h.reject(new Error("previous view"));
      await pending;
    });
    expect(h.button().loading).toBe(false);
    expect(h.router.replace).not.toHaveBeenCalled();
  } finally {
    await h.dispose();
  }
});
