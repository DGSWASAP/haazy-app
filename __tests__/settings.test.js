const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

async function screen(check, openURL = jest.fn().mockResolvedValue(undefined)) {
  const alerts = jest.fn();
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
      Linking: { openURL },
    },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "@expo/vector-icons": {
      Ionicons: "Ionicons",
      MaterialCommunityIcons: "MaterialCommunityIcons",
    },
    "expo-router": {
      useRouter: () => ({}),
      useFocusEffect: callback => React.useEffect(callback, [callback]),
    },
    "expo-constants": { expoConfig: { version: "2.3.4" } },
    "@/providers/CurrentUserProvider": {
      useCurrentUser: () => ({ profile: { id: 1, nickname: "별명", email: "me@example.com" } }),
    },
    "@services/api/auth/auth": { logoutCurrentSession: jest.fn() },
    "@services/api/mypageApi": { changePassword: jest.fn() },
    "@services/session": { getAccessToken: jest.fn(), getSession: jest.fn() },
  });
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(load("app/features/mypage/myconfig.js").default));
    });
    await check(tree.root, alerts, openURL);
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
}

test("unsupported_notification_settings_do_not_pretend_to_save", () =>
  screen(root => {
    expect(root.findAllByType("Switch")).toHaveLength(0);
    expect(
      root.findAllByType("Text").filter(node => node.props.children === "준비 중")
    ).toHaveLength(4);
  }));
test("withdrawal_does_not_fake_support_submission_or_deletion", () =>
  screen(async (root, alerts) => {
    await act(async () => root.findByProps({ accessibilityLabel: "회원 탈퇴" }).props.onPress());
    expect(alerts.mock.calls.at(-1)[1]).toMatch(/준비 중/);
    expect(alerts.mock.calls.at(-1)[2]).toBeUndefined();
    expect(JSON.stringify(alerts.mock.calls)).not.toMatch(/접수되었|모든 활동 데이터|support@/);
  }));
test.each(["공지사항", "서비스 이용약관"])("unavailable_document_is_honest (%s)", title =>
  screen(async (root, alerts) => {
    await act(async () => root.findByProps({ accessibilityLabel: title }).props.onPress());
    expect(alerts.mock.calls.at(-1)[1]).toMatch(/준비 중/);
  })
);
test("privacy_policy_opens_the_requested_url", () =>
  screen(async (root, alerts, openURL) => {
    await act(async () =>
      root.findByProps({ accessibilityLabel: "개인정보 처리방침" }).props.onPress()
    );
    expect(openURL).toHaveBeenCalledWith(
      "https://dgswasap.github.io/haazy-privacy/index.html"
    );
    expect(alerts).not.toHaveBeenCalled();
  }));

test("privacy_policy_shows_an_error_only_when_opening_fails", () =>
  screen(
    async (root, alerts) => {
      await act(async () =>
        root.findByProps({ accessibilityLabel: "개인정보 처리방침" }).props.onPress()
      );
      expect(alerts).toHaveBeenCalledWith(
        "개인정보 처리방침",
        "개인정보 처리방침 페이지를 열지 못했습니다."
      );
    },
    jest.fn().mockRejectedValue(new Error("Cannot open URL"))
  ));

test("version_is_configured_version_without_latest_claim", () =>
  screen(root => {
    const text = root.findAllByType("Text").map(node => node.props.children);
    expect(text).toContain("v2.3.4");
    expect(JSON.stringify(text)).not.toContain("최신");
  }));
