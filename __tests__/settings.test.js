const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

async function screen(check, openURL = jest.fn().mockResolvedValue(undefined), platform = "ios") {
  const alerts = jest.fn();
  const push = jest.fn();
  const openSettings = jest.fn().mockResolvedValue(undefined);
  const clearLocalCache = jest.fn().mockResolvedValue(undefined);
  const load = createLoader(
    {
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
        Platform: { OS: platform, select: values => values[platform] || values.default },
        Alert: { alert: alerts },
        Linking: { openURL, openSettings },
      },
      "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
      "@expo/vector-icons": {
        Ionicons: "Ionicons",
        MaterialCommunityIcons: "MaterialCommunityIcons",
      },
      "expo-router": {
        useRouter: () => ({ push }),
        useFocusEffect: callback => React.useEffect(callback, [callback]),
      },
      "expo-constants": { expoConfig: { version: "2.3.4" } },
      "@/providers/CurrentUserProvider": {
        useCurrentUser: () => ({
          profile: { id: 1, nickname: "별명", email: "me@example.com" },
          clearLocalCache,
        }),
      },
      "@services/api/auth/auth": { logoutCurrentSession: jest.fn() },
      "@services/api/mypageApi": { changePassword: jest.fn() },
      "@services/session": { getAccessToken: jest.fn(), getSession: jest.fn() },
    },
    { window: { alert: alerts, confirm: () => true } }
  );
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(load("app/features/mypage/myconfig.js").default));
    });
    await check(tree.root, alerts, openURL, { push, openSettings, clearLocalCache });
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
}

test("settings_match_reference_menu_order_without_fake_toggles", () =>
  screen(root => {
    expect(root.findAllByType("Switch")).toHaveLength(0);
    const labels = root
      .findAllByType("Pressable")
      .map(node => node.props.accessibilityLabel)
      .filter(Boolean);
    expect(labels.slice(0, 12)).toEqual([
      "뒤로 가기",
      "프로필 수정하기",
      "haazyPAY 등록",
      "알림 설정",
      "방해금지 시간",
      "연이 닿은 사람 모아보기",
      "차단한 사용자",
      "숨긴 사용자",
      "공지사항",
      "언어설정",
      "캐시삭제",
      "버전 정보",
    ]);
  }));
test("profile_and_device_settings_are_connected", () =>
  screen(async (root, alerts, openURL, { push }) => {
    await act(async () =>
      root.findByProps({ accessibilityLabel: "프로필 수정하기" }).props.onPress()
    );
    expect(push).toHaveBeenCalledWith("/features/mypage/profile-edit");
    await act(async () => root.findByProps({ accessibilityLabel: "알림 설정" }).props.onPress());
    expect(push).toHaveBeenCalledWith("/features/mypage/notifications");
    for (const [label, path] of [
      ["차단한 사용자", "blocks"],
      ["내 신고", "reports"],
      ["문의하기·내 문의", "inquiries"],
    ]) {
      await act(async () => root.findByProps({ accessibilityLabel: label }).props.onPress());
      expect(push).toHaveBeenCalledWith(`/features/mypage/${path}`);
    }
  }));

test("web_settings_and_version_show_real_dialogs", () =>
  screen(
    async (root, alerts, openURL, { push, openSettings }) => {
      await act(async () => root.findByProps({ accessibilityLabel: "알림 설정" }).props.onPress());
      expect(openSettings).not.toHaveBeenCalled();
      expect(push).toHaveBeenCalledWith("/features/mypage/notifications");
      await act(async () => root.findByProps({ accessibilityLabel: "버전 정보" }).props.onPress());
      expect(alerts.mock.calls.at(-1)[0]).toMatch(/v2.3.4/);
    },
    undefined,
    "web"
  ));
test.each(["haazyPAY 등록", "방해금지 시간", "연이 닿은 사람 모아보기", "숨긴 사용자"])(
  "unsupported_api_is_honest (%s)",
  title =>
    screen(async (root, alerts) => {
      await act(async () => root.findByProps({ accessibilityLabel: title }).props.onPress());
      expect(alerts.mock.calls.at(-1)[1]).toMatch(/준비 중/);
    })
);
test("cache_requires_confirmation_and_reports_failure", () =>
  screen(async (root, alerts, openURL, { clearLocalCache }) => {
    await act(async () => root.findByProps({ accessibilityLabel: "캐시삭제" }).props.onPress());
    expect(clearLocalCache).not.toHaveBeenCalled();
    const remove = alerts.mock.calls.at(-1)[2].find(button => button.text === "삭제").onPress;
    await act(async () => remove());
    expect(clearLocalCache).toHaveBeenCalledTimes(1);
    expect(alerts.mock.calls.at(-1)[0]).toBe("캐시 삭제 완료");
    clearLocalCache.mockRejectedValueOnce(new Error("저장소 오류"));
    await act(async () => remove());
    expect(alerts.mock.calls.at(-1)[0]).toBe("캐시 삭제 실패");
  }));
test("withdrawal_opens_preview_without_submitting_or_claiming_deletion", () =>
  screen(async (root, alerts, openURL, { push }) => {
    await act(async () => root.findByProps({ accessibilityLabel: "회원 탈퇴" }).props.onPress());
    expect(push).toHaveBeenCalledWith("/features/mypage/withdrawal");
    expect(alerts).not.toHaveBeenCalled();
  }));
test("notices open the member notice board", () =>
  screen(async (root, alerts, openURL, { push }) => {
    await act(async () => root.findByProps({ accessibilityLabel: "공지사항" }).props.onPress());
    expect(push).toHaveBeenCalledWith("/features/mypage/notices");
    expect(openURL).not.toHaveBeenCalled();
  }));
test.each([
  ["서비스 이용약관", "terms"],
  ["개인정보 처리방침", "privacy"],
])("documents use server guide screen (%s)", (title, kind) =>
  screen(async (root, alerts, openURL, { push }) => {
    await act(async () => root.findByProps({ accessibilityLabel: title }).props.onPress());
    expect(push).toHaveBeenCalledWith({ pathname: "/features/guides", params: { kind } });
    expect(openURL).not.toHaveBeenCalled();
  })
);

test("version_is_configured_version_without_latest_claim", () =>
  screen(root => {
    const text = root
      .findAllByType("Text")
      .flatMap(node => node.props.children)
      .filter(value => typeof value === "string");
    expect(text).toContain("v2.3.4");
    expect(JSON.stringify(text)).not.toContain("최신");
  }));
