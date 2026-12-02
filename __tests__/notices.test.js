const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;
const notice = {
  id: "7",
  title: "공지 제목",
  content: "공지 본문",
  createdAt: "2026-12-02T00:00:00Z",
  updatedAt: "2026-12-02T00:00:00Z",
};

async function mount(grade = "BRONZE") {
  const router = { push: jest.fn() };
  const api = {
    listNotices: jest.fn().mockResolvedValue({ content: [notice], hasNext: false }),
    getNotice: jest.fn().mockResolvedValue(notice),
    createNotice: jest.fn().mockResolvedValue(notice),
    updateNotice: jest.fn().mockResolvedValue({ ...notice, content: "변경 본문" }),
    deleteNotice: jest.fn().mockResolvedValue(null),
  };
  const provider = { useCurrentUser: () => ({ profile: { id: 8, grade }, identityRevision: 1 }) };
  const load = createLoader({
    "react-native": {
      View: "View",
      Text: "Text",
      Pressable: "Pressable",
      ActivityIndicator: "ActivityIndicator",
    },
    "expo-router": { useRouter: () => router, useFocusEffect: cb => React.useEffect(cb, [cb]) },
    "../../../src/components/PrimaryButton": { PrimaryButton: "Button" },
    "../../../src/components/mypage/OperationsUI": {
      OperationsPage: "Page",
      OperationField: "Field",
      operationStyles: {},
    },
    "../../../src/providers/CurrentUserProvider": provider,
    "../providers/CurrentUserProvider": provider,
    "../services/session": {
      getSession: async () => ({ accessToken: "owner", identityRevision: 1 }),
    },
    "../../../src/services/api/settings/noticesApi": api,
  });
  let tree;
  await act(async () => {
    tree = create(React.createElement(load("app/features/mypage/notices.js").default));
  });
  return {
    tree,
    api,
    router,
    press: title => act(async () => tree.root.findByProps({ title }).props.onPress()),
    field: (label, value) =>
      act(async () => tree.root.findByProps({ label }).props.onChangeText(value)),
    open: () =>
      act(async () => tree.root.findByProps({ accessibilityLabel: "공지 7 상세" }).props.onPress()),
    close: () => act(async () => tree.unmount()),
  };
}

test("members can open notice details and return to the list; admin actions are absent", async () => {
  const h = await mount();
  try {
    expect(h.tree.root.findAllByProps({ title: "공지 작성" })).toHaveLength(0);
    await h.open();
    expect(JSON.stringify(h.tree.toJSON())).toContain("공지 본문");
    expect(h.tree.root.findAllByProps({ title: "공지 수정" })).toHaveLength(0);
    expect(h.tree.root.findAllByProps({ title: "공지 삭제" })).toHaveLength(0);
    await h.press("공지 목록");
    expect(h.tree.root.findByProps({ accessibilityLabel: "공지 7 상세" })).toBeDefined();
    await h.press("외부 공지 안내");
    expect(h.router.push).toHaveBeenCalledWith({
      pathname: "/features/guides",
      params: { kind: "notices" },
    });
  } finally {
    await h.close();
  }
});

test("admin notice drafts survive rejection; saving and confirmed deletion follow server acknowledgements", async () => {
  const h = await mount("ADMIN");
  h.api.createNotice.mockRejectedValueOnce(Object.assign(new Error("입력 오류"), { status: 400 }));
  h.api.deleteNotice.mockRejectedValueOnce(new Error("삭제 실패"));
  try {
    await h.press("공지 작성");
    await h.field("공지 제목", "공지 제목");
    await h.field("공지 본문", "공지 본문");
    await h.press("공지 저장");
    expect(h.tree.root.findByProps({ label: "공지 본문" }).props.value).toBe("공지 본문");
    await act(async () => {
      h.tree.root.findByProps({ title: "공지 저장" }).props.onPress();
      h.tree.root.findByProps({ title: "공지 저장" }).props.onPress();
    });
    expect(h.api.createNotice).toHaveBeenCalledTimes(2);
    expect(h.api.getNotice).toHaveBeenCalledWith("7", "owner", expect.anything());
    await h.press("공지 수정");
    await h.field("공지 본문", "변경 본문");
    await h.press("공지 저장");
    expect(h.api.updateNotice).toHaveBeenCalledWith(
      "7",
      { title: "공지 제목", content: "변경 본문" },
      "owner",
      expect.anything()
    );
    expect(JSON.stringify(h.tree.toJSON())).toContain("변경 본문");
    await h.press("공지 삭제");
    expect(h.api.deleteNotice).not.toHaveBeenCalled();
    await h.press("공지 삭제 확인");
    expect(JSON.stringify(h.tree.toJSON())).toContain("삭제 실패");
    expect(h.tree.root.findByProps({ title: "공지 삭제 확인" })).toBeDefined();
    await h.press("공지 삭제 확인");
    expect(h.tree.root.findByProps({ accessibilityLabel: "공지 7 상세" })).toBeDefined();
  } finally {
    await h.close();
  }
});

test("an uncertain notice creation blocks duplicate retries until the admin reviews the list", async () => {
  const h = await mount("ADMIN");
  h.api.createNotice.mockRejectedValue(new Error("응답 없음"));
  try {
    await h.press("공지 작성");
    await h.field("공지 제목", "공지");
    await h.field("공지 본문", "본문");
    await h.press("공지 저장");
    await h.press("공지 저장");
    expect(h.api.createNotice).toHaveBeenCalledTimes(1);
    expect(h.tree.root.findByProps({ label: "공지 본문" }).props.value).toBe("본문");
    expect(JSON.stringify(h.tree.toJSON())).toContain("중복 작성하지 않도록");
    await h.press("공지 목록 확인");
    expect(h.api.listNotices).toHaveBeenCalledTimes(2);
  } finally {
    await h.close();
  }
});
