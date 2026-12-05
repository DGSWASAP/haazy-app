const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test("inquiry retries preserve drafts and UUIDs, answers are shown, and replacing the account clears private drafts", async () => {
  let identityRevision = 1;
  const receipt = {
    id: 7,
    title: "질문",
    content: "문의 내용",
    status: "ANSWERED",
    answer: "확인했습니다",
  };
  const list = jest.fn(async () => ({ content: [receipt], totalPages: 1 }));
  const submit = jest.fn().mockRejectedValueOnce(new Error("연결 실패")).mockResolvedValue(receipt);
  const load = createLoader({
    "react-native": {
      View: "View",
      Text: "Text",
      Pressable: "Pressable",
      ActivityIndicator: "ActivityIndicator",
      ScrollView: "ScrollView",
      TextInput: "TextInput",
      StyleSheet: { create: value => value },
    },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "expo-router": {
      useFocusEffect: cb => React.useEffect(cb, [cb]),
      useRouter: () => ({}),
    },
    "../../../src/components/PrimaryButton": { PrimaryButton: "Button" },
    "../../../src/providers/CurrentUserProvider": {
      useCurrentUser: () => ({ identityRevision }),
    },
    "../providers/CurrentUserProvider": { useCurrentUser: () => ({ identityRevision }) },
    "../services/session": {
      getSession: async () => ({ accessToken: `token-${identityRevision}`, identityRevision }),
    },
    "../../../src/services/requestId": { createRequestId: () => "same-uuid" },
    "../../../src/services/api/settings/memberApi": {
      listMyInquiries: list,
      getMyInquiry: async () => receipt,
      createInquiry: submit,
      INQUIRY_LABELS: { ANSWERED: "답변 완료" },
    },
  });
  let tree;
  const Screen = load("app/features/mypage/inquiries.js").default;
  const Header = load("src/components/mypage/SubPageHeader.js").default;
  const press = title => tree.root.findByProps({ title }).props.onPress();
  const field = accessibilityLabel => tree.root.findByProps({ accessibilityLabel });
  const openComposer = () =>
    tree.root
      .findByType(Header)
      .findByProps({ accessibilityLabel: "새 문의 작성" })
      .props.onPress();
  try {
    await act(async () => {
      tree = create(React.createElement(Screen));
    });
    await act(async () => tree.root.findByProps({ testID: "inquiry-7" }).props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain("확인했습니다");
    await act(async () => press("문의 목록"));
    expect(tree.root.findByProps({ testID: "inquiry-7" })).toBeDefined();
    expect(tree.root.findByProps({ accessibilityLabel: "다음 페이지" }).props.disabled).toBe(true);
    await act(async () => openComposer());
    await act(async () => {
      field("문의 제목").props.onChangeText("질문");
      field("문의 내용").props.onChangeText("문의 내용");
    });
    await act(async () => {
      press("문의 접수");
      press("문의 접수");
    });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(field("문의 내용").props.value).toBe("문의 내용");
    expect(JSON.stringify(tree.toJSON())).toContain("연결 실패");
    await act(async () => press("문의 접수"));
    expect(submit.mock.calls[1][0].requestId).toBe(submit.mock.calls[0][0].requestId);
    expect(JSON.stringify(tree.toJSON())).toContain("확인했습니다");
    expect(tree.root.findAllByType("TextInput")).toHaveLength(0);
    let failList;
    list.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          failList = reject;
        })
    );
    await act(async () => press("문의 목록"));
    await act(async () => openComposer());
    await act(async () => failList(new Error("이전 목록 조회 실패")));
    expect(JSON.stringify(tree.toJSON())).not.toContain("이전 목록 조회 실패");
    await act(async () => {
      field("문의 제목").props.onChangeText("이전 계정의 비공개 제목");
      field("문의 내용").props.onChangeText("이전 계정의 비공개 내용");
    });
    identityRevision = 2;
    await act(async () => tree.update(React.createElement(Screen)));
    expect(tree.root.findAllByType("TextInput")).toHaveLength(0);
    expect(JSON.stringify(tree.toJSON())).not.toContain("이전 계정의 비공개");
    await act(async () => openComposer());
    expect(field("문의 제목").props.value).toBe("");
    expect(field("문의 내용").props.value).toBe("");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
