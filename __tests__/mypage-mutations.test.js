const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");

global.IS_REACT_ACT_ENVIRONMENT = true;

const mounted = [];
afterEach(async () => {
  await act(async () => mounted.splice(0).forEach(tree => tree.unmount()));
});

function screenLoader(apiMocks, { token = "token-a", platform = "ios", confirm } = {}) {
  const alerts = jest.fn();
  const router = { back: jest.fn(), navigate: jest.fn(), canGoBack: () => true };
  const load = createLoader(
    {
      "react-native": {
        ...Object.fromEntries(
          [
            "Text",
            "View",
            "Image",
            "Pressable",
            "ScrollView",
            "TextInput",
            "Modal",
            "ActivityIndicator",
            "KeyboardAvoidingView",
          ].map(type => [type, type])
        ),
        FlatList: props =>
          React.createElement(
            "FlatList",
            props,
            props.data.map(item =>
              React.createElement(React.Fragment, { key: item.id }, props.renderItem({ item }))
            )
          ),
        StyleSheet: { create: styles => styles },
        Platform: { OS: platform, select: values => values[platform] },
        Alert: { alert: alerts },
      },
      "expo-router": {
        useRouter: () => router,
        useFocusEffect: callback => React.useEffect(callback, [callback]),
      },
      "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
      "@expo/vector-icons": { Ionicons: "Ionicons" },
      "@services/session": { getAccessToken: async () => token },
      ...apiMocks,
    },
    { window: { confirm } }
  );
  return { load, alerts, router };
}

async function mountProfileEditor(updateProfile) {
  const harness = screenLoader({
    "@services/api/mypageApi": {
      getMyProfile: async () => ({
        id: 1,
        name: "테스트 사용자",
        nickname: "원래별명",
        email: "student@school.example",
        grade: null,
        createdAt: "2026-11-07T00:00:00Z",
      }),
      updateProfile,
    },
  });
  const ProfileEdit = harness.load("app/features/mypage/profile-edit.js").default;
  let renderer;
  await act(async () => {
    renderer = create(React.createElement(ProfileEdit, { initialBio: "기존 소개" }));
  });
  mounted.push(renderer);
  return { ...harness, renderer };
}

const saveButton = renderer => renderer.root.findByProps({ accessibilityLabel: "프로필 저장하기" });

test("profile_rejection_preserves_draft_without_success_or_navigation", async () => {
  const { renderer, alerts, router } = await mountProfileEditor(async () => {
    throw new Error("서버 오류");
  });
  await act(async () =>
    renderer.root.findByProps({ placeholder: "닉네임 입력" }).props.onChangeText("새별명")
  );
  await act(async () => saveButton(renderer).props.onPress());
  expect(alerts).toHaveBeenCalledWith(
    "저장 실패",
    "프로필 저장에 실패했습니다. 다시 시도해주세요."
  );
  expect(renderer.root.findByProps({ placeholder: "닉네임 입력" }).props.value).toBe("새별명");
  expect(
    renderer.root.findByProps({ placeholder: "나를 소개하는 한 줄을 적어주세요." }).props.value
  ).toBe("기존 소개");
  expect(router.back).not.toHaveBeenCalled();
  expect(router.navigate).not.toHaveBeenCalled();
  expect(alerts.mock.calls.some(([title]) => title === "저장 완료")).toBe(false);
});

test("profile_pending_then_network_failure_restores_save_button", async () => {
  let rejectSave;
  const pending = new Promise((_, reject) => {
    rejectSave = reject;
  });
  const { renderer, alerts } = await mountProfileEditor(() => pending);
  let saving;
  await act(async () => {
    saving = saveButton(renderer).props.onPress();
  });
  expect(saveButton(renderer).props.disabled).toBe(true);
  expect(alerts).not.toHaveBeenCalled();
  await act(async () => {
    rejectSave(new TypeError("Network request failed"));
    await saving;
  });
  expect(saveButton(renderer).props.disabled).toBe(false);
  expect(alerts).toHaveBeenCalledWith(
    "저장 실패",
    "프로필 저장에 실패했습니다. 다시 시도해주세요."
  );
});

test.each([true, false])(
  "profile_success_navigates_only_after_confirmation (back=%s)",
  async canGoBack => {
    const { renderer, alerts, router, load } = await mountProfileEditor(async () => ({}));
    router.canGoBack = () => canGoBack;
    await act(async () => saveButton(renderer).props.onPress());
    expect(router.back).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
    const [title, , buttons] = alerts.mock.calls.at(-1);
    expect(title).toBe("저장 완료");
    buttons.find(button => button.text === "확인").onPress();
    if (canGoBack) expect(router.back).toHaveBeenCalledTimes(1);
    else expect(router.navigate).toHaveBeenCalledWith(load("src/routes/routes.js").ROUTES.MY_PAGE);
  }
);
