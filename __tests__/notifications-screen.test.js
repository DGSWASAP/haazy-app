/* global test, expect, jest */
const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

function setupScreen({
  platform = "android",
  initialPrefs = { pushEnabled: true, chatEnabled: true, errandEnabled: false },
  initialDevices = [
    {
      installationId: "inst-1",
      platform: "ANDROID",
      registered: true,
      enabled: true,
      chatEnabled: true,
      errandEnabled: true,
      dispatchEnabled: true,
      updatedAt: "2026-11-17T12:00:00Z",
    },
  ],
} = {}) {
  let prefs = { ...initialPrefs };
  let devices = initialDevices.map(item => ({ ...item }));
  const calls = [];

  const getNotificationPreferences = jest.fn(async () => ({ ...prefs }));
  const updateNotificationPreferences = jest.fn(async body => {
    calls.push(["updatePrefs", body]);
    prefs = { ...prefs, ...body };
    return { ...prefs };
  });
  const listPushDevices = jest.fn(async () => devices.map(item => ({ ...item })));
  const updatePushDevice = jest.fn(async (id, body) => {
    calls.push(["updateDevice", id, body]);
    devices = devices.map(item => (item.installationId === id ? { ...item, ...body } : item));
    return devices.find(item => item.installationId === id);
  });
  const deletePushDevice = jest.fn(async id => {
    calls.push(["deleteDevice", id]);
    devices = devices.filter(item => item.installationId !== id);
  });
  const registerThisDevice = jest.fn(async () => {
    calls.push(["registerThisDevice"]);
    return { registered: true };
  });
  const deregisterThisDevice = jest.fn(async () => {
    calls.push(["deregisterThisDevice"]);
    devices = devices.filter(item => item.installationId !== "inst-1");
  });
  const openNotificationSettings = jest.fn(async () => {
    calls.push(["openNotificationSettings"]);
  });

  const load = createLoader({
    "react-native": {
      ...Object.fromEntries(
        ["View", "Text", "Pressable", "ScrollView", "Switch", "ActivityIndicator"].map(name => [
          name,
          name,
        ])
      ),
      StyleSheet: { create: value => value },
      Platform: { OS: platform, select: values => values[platform] || values.default },
    },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "@/providers/CurrentUserProvider": {
      useCurrentUser: () => ({ identityRevision: 1, profile: { id: 7 } }),
    },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "expo-router": {
      useRouter: () => ({ back: jest.fn(), canGoBack: () => true, navigate: jest.fn() }),
      useFocusEffect: callback => React.useEffect(callback, [callback]),
    },
    "@services/session": {
      getSession: async () => ({ accessToken: "token", revision: 1, identityRevision: 1 }),
    },
    "@services/api/settings/settingsApi": {
      getNotificationPreferences,
      updateNotificationPreferences,
      listPushDevices,
      updatePushDevice,
      deletePushDevice,
    },
    "@services/pushRegistration": {
      getInstallationId: async () => "inst-1",
      registerThisDevice,
      deregisterThisDevice,
    },
    "@services/notificationSettings": {
      openNotificationSettings,
    },
  });

  const Screen = load("app/features/mypage/notifications.js").default;
  return {
    Screen,
    calls,
    getNotificationPreferences,
    updateNotificationPreferences,
    listPushDevices,
    updatePushDevice,
    deletePushDevice,
    registerThisDevice,
    deregisterThisDevice,
    openNotificationSettings,
  };
}

test("Notifications screen loads preferences and devices, updates switches, registers FCM, and confirms device removal", async () => {
  const ctx = setupScreen();
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(ctx.Screen));
    });

    const switches = tree.root.findAllByType("Switch");
    expect(switches.length).toBe(6);

    // Toggle global errand notification preference
    const errandSwitch = tree.root.findByProps({ accessibilityLabel: "심부름 알림" });
    expect(errandSwitch.props.value).toBe(false);
    await act(async () => {
      errandSwitch.props.onValueChange(true);
    });
    expect(ctx.updateNotificationPreferences).toHaveBeenCalledWith(
      { errandEnabled: true },
      "token",
      expect.any(AbortSignal)
    );

    // Toggle per-device chat notification preference
    const deviceChatSwitch = tree.root.findByProps({ accessibilityLabel: "inst-1 기기 채팅" });
    await act(async () => {
      deviceChatSwitch.props.onValueChange(false);
    });
    expect(ctx.updatePushDevice).toHaveBeenCalledWith(
      "inst-1",
      { chatEnabled: false },
      "token",
      expect.any(AbortSignal)
    );

    // Register / refresh current device FCM token
    const registerBtn = tree.root.findByProps({
      accessibilityLabel: "이 기기 알림 등록",
    });
    await act(async () => {
      registerBtn.props.onPress();
    });
    expect(ctx.registerThisDevice).toHaveBeenCalledWith(7, "token", expect.any(AbortSignal));

    // Open confirmation and remove device registration
    const removeBtn = tree.root.findByProps({ accessibilityLabel: "기기 등록 제거" });
    await act(async () => {
      removeBtn.props.onPress();
    });
    const confirmBtn = tree.root.findByProps({ accessibilityLabel: "기기 제거 확인" });
    await act(async () => {
      confirmBtn.props.onPress();
    });
    expect(ctx.deregisterThisDevice).toHaveBeenCalledWith(7, "token", expect.any(AbortSignal));
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
