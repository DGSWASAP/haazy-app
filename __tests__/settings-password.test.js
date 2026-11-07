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

async function screen(check) {
  const pending = deferred(),
    alerts = jest.fn();
  const changePassword = jest.fn(() => pending.promise);
  const load = createLoader({
    "react-native": {
      ...Object.fromEntries(
        [
          "View",
          "Text",
          "Image",
          "Modal",
          "Pressable",
          "ScrollView",
          "TextInput",
          "Switch",
          "ActivityIndicator",
        ].map(name => [name, name])
      ),
      StyleSheet: { create: value => value },
      Platform: { OS: "ios", select: values => values.ios || values.default },
      Alert: { alert: alerts },
    },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "@expo/vector-icons": {
      Ionicons: "Ionicons",
      MaterialCommunityIcons: "MaterialCommunityIcons",
    },
    "expo-router": { useRouter: () => ({}) },
    "expo-constants": { expoConfig: { version: "1.0.0" } },
    "@/providers/CurrentUserProvider": {
      useCurrentUser: () => ({
        profile: { id: 1, nickname: "별명", email: "me@example.com" },
        changeCurrentPassword: changePassword,
      }),
    },
    "@services/api/auth/auth": { logoutCurrentSession: jest.fn() },
    "@services/api/mypageApi": { changePassword },
    "@services/session": { getAccessToken: async () => "old-token", getSession: jest.fn() },
  });
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(load("app/features/mypage/myconfig.js").default));
    });
    await act(async () =>
      tree.root
        .findByProps({
          accessibilityLabel: "비밀번호 변경, 현재 비밀번호 확인 후 새 비밀번호로 변경",
        })
        .props.onPress()
    );
    const inputs = () => tree.root.findAllByType("TextInput");
    await act(async () => {
      inputs()[0].props.onChangeText(" Current1! ");
      inputs()[1].props.onChangeText(" NewPass2! ");
      inputs()[2].props.onChangeText(" NewPass2! ");
    });
    const submit = () =>
      tree.root
        .findAllByType("Pressable")
        .find(node => node.props.onPress && node.props.disabled !== undefined);
    await check({
      root: () => tree.root,
      inputs,
      submit,
      pending,
      changePassword,
      alerts,
      dispose: async () => {
        await act(async () => tree.unmount());
        tree = null;
      },
    });
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
}

test("same_tick_password_submit_is_sent_once_and_preserves_exact_password", () =>
  screen(async ({ submit, pending, changePassword }) => {
    await act(async () => {
      submit().props.onPress();
      submit().props.onPress();
    });
    expect(changePassword).toHaveBeenCalledTimes(1);
    expect(changePassword.mock.calls[0][0]).toEqual({
      currentPassword: " Current1! ",
      newPassword: " NewPass2! ",
    });
    await act(async () => pending.resolve(null));
  }));
test("pending_password_change_cannot_close_or_reopen_a_different_draft", () =>
  screen(async ({ root, inputs, submit, pending }) => {
    await act(async () => {
      submit().props.onPress();
    });
    expect(inputs().every(node => node.props.editable === false)).toBe(true);
    await act(async () => root().findByType("Modal").props.onRequestClose());
    expect(root().findByType("Modal").props.visible).toBe(true);
    await act(async () =>
      root()
        .findByProps({
          accessibilityLabel: "비밀번호 변경, 현재 비밀번호 확인 후 새 비밀번호로 변경",
        })
        .props.onPress()
    );
    expect(inputs()[0].props.value).toBe(" Current1! ");
    await act(async () => pending.resolve(null));
  }));
test("password_failure_retains_draft_and_allows_retry", () =>
  screen(async ({ root, inputs, submit, pending, alerts }) => {
    await act(async () => {
      submit().props.onPress();
    });
    await act(async () =>
      pending.reject(Object.assign(new Error("invalid current password"), { status: 400 }))
    );
    expect(root().findByType("Modal").props.visible).toBe(true);
    expect(inputs().map(node => node.props.value)).toEqual([
      " Current1! ",
      " NewPass2! ",
      " NewPass2! ",
    ]);
    expect(submit().props.disabled).toBe(false);
    expect(alerts.mock.calls.at(-1)[0]).toBe("오류");
  }));
test("late_password_result_after_unmount_has_no_alert_or_screen_change", () =>
  screen(async ({ submit, pending, alerts, dispose }) => {
    await act(async () => {
      submit().props.onPress();
    });
    await dispose();
    await act(async () => pending.resolve(null));
    expect(alerts).not.toHaveBeenCalled();
  }));
