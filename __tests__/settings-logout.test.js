const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

test.each(["confirmed", "offline", "new-login", "storage-error"])(
  "settings logout reflects actual local and remote outcome (%s)",
  async outcome => {
    const alerts = jest.fn(),
      replace = jest.fn(),
      clearCache = jest.fn();
    const logout = jest.fn(async () => {
      if (outcome === "storage-error") throw new Error("storage failed");
      return { localCleared: outcome !== "new-login", remoteConfirmed: outcome === "confirmed" };
    });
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
          ].map(type => [type, type])
        ),
        StyleSheet: { create: styles => styles },
        Platform: { OS: "ios", select: values => values.ios || values.default },
        Alert: { alert: alerts },
      },
      "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
      "@expo/vector-icons": {
        Ionicons: "Ionicons",
        MaterialCommunityIcons: "MaterialCommunityIcons",
      },
      "expo-constants": { expoConfig: { version: "1.0.0" } },
      "expo-router": {
        useRouter: () => ({ replace }),
        useFocusEffect: callback => React.useEffect(callback, [callback]),
      },
      "@services/api/auth/auth": { logoutCurrentSession: logout },
      "@/providers/CurrentUserProvider": {
        useCurrentUser: () => ({
          profile: { id: 1, nickname: "공유별명", email: "student@school.example" },
          identityRevision: 4,
        }),
      },
      "@services/api/mypageApi": {
        getMyProfile: async () => ({ nickname: "별명" }),
        logoutUser: jest.fn(),
      },
      "@services/session": {
        getAccessToken: async () => "token",
        getSession: async () => (outcome === "new-login" ? { accessToken: "new" } : null),
        clearSession: jest.fn(),
      },
      "@services/userStatsCache": { clearCachedUserStats: clearCache },
    });
    const MyConfig = load("app/features/mypage/myconfig.js").default;
    let tree;
    try {
      await act(async () => {
        tree = create(React.createElement(MyConfig));
      });
      expect(tree.root.findAllByType("Text").map(node => node.props.children)).toContain(
        "공유별명"
      );
      expect(
        tree.root.findAll(node => node.props.accessibilityLabel?.includes("회원 관리 (Admin)"))
      ).toHaveLength(0);
      const press = () => tree.root.findByProps({ accessibilityLabel: "로그아웃" }).props.onPress();
      await act(async () => {
        press();
        press();
      });
      expect(alerts).toHaveBeenCalledTimes(1);
      const cancelled = alerts.mock.calls[0][2];
      cancelled.find(button => button.text === "취소").onPress();
      await act(async () => {
        press();
        await cancelled.find(button => button.text === "로그아웃").onPress();
      });
      expect(alerts).toHaveBeenCalledTimes(2);
      expect(logout).not.toHaveBeenCalled();
      const confirm = alerts.mock.calls[1][2].find(button => button.text === "로그아웃");
      await act(async () => {
        const pending = confirm.onPress();
        alerts.mock.calls[1][3].onDismiss();
        await confirm.onPress();
        await pending;
      });
      expect(logout).toHaveBeenCalledTimes(1);
      expect(logout).toHaveBeenCalledWith(4);
      expect(replace).not.toHaveBeenCalled();
      expect(clearCache).not.toHaveBeenCalled();
      if (outcome === "offline")
        expect(alerts.mock.calls.some(([, message]) => message?.includes("서버"))).toBe(true);
      if (outcome === "storage-error") expect(alerts.mock.calls.at(-1)[0]).toBe("로그아웃 실패");
    } finally {
      if (tree) await act(async () => tree.unmount());
    }
  }
);
