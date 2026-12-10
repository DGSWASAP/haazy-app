const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

function setup(api, params = {}, profileId = 1) {
  const provider = {
    useIdentityRevision: () => 1,
    useCurrentUser: () => ({ profile: { id: profileId }, identityRevision: 1 }),
  };
  const router = { push: jest.fn(), replace: jest.fn() };
  const load = createLoader({
    "react-native": {
      View: "View",
      Text: "Text",
      Pressable: "Pressable",
      ActivityIndicator: "ActivityIndicator",
      Modal: "Modal",
      StyleSheet: { create: value => value },
    },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "expo-router": {
      useFocusEffect: cb => React.useEffect(cb, [cb]),
      useLocalSearchParams: () => params,
      useRouter: () => router,
    },
    "../../../src/components/PrimaryButton": { PrimaryButton: "Button" },
    "../PrimaryButton": { PrimaryButton: "Button" },
    "../../../src/components/mypage/ProfileAvatar": { default: "Avatar", __esModule: true },
    "../../../src/components/mypage/OperationsUI": {
      OperationsPage: "Page",
      OperationField: "Field",
      operationStyles: {},
    },
    "../../../src/providers/CurrentUserProvider": provider,
    "../../providers/CurrentUserProvider": provider,
    "../providers/CurrentUserProvider": provider,
    "../services/session": {
      getSession: async () => ({ accessToken: "token", identityRevision: 1 }),
    },
    "../../../src/services/requestId": { createRequestId: () => "same-key" },
    "../../../src/services/api/settings/safetyApi": api,
    "../../services/api/settings/safetyApi": api,
  });
  return { load, router };
}

test("report history can open a receipt and return to its list without rendering the previous response", async () => {
  const receipt = { id: "7", targetType: "USER", status: "PENDING", reason: "신고 사유" };
  const { load } = setup({
    listMyReports: async () => ({ content: [receipt], hasNext: false }),
    getMyReport: async () => receipt,
    REPORT_LABELS: { PENDING: "대기" },
    REPORT_TARGETS: { USER: "사용자" },
  });
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(load("app/features/mypage/reports.js").default));
    });
    await act(async () => tree.root.findByProps({ testID: "report-7" }).props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain("접수 번호");
    expect(JSON.stringify(tree.toJSON())).toContain("신고 사유");
    await act(async () => tree.root.findByProps({ title: "신고 목록" }).props.onPress());
    expect(tree.root.findByProps({ testID: "report-7" })).toBeDefined();
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("report receipt follows server acknowledgement and failed retries keep the reason and key", async () => {
  const submit = jest
    .fn()
    .mockRejectedValueOnce(new Error("전송 실패"))
    .mockResolvedValue({ id: "7" });
  const { load, router } = setup(
    { createReport: submit, safetyId: String, REPORT_TARGETS: { COMMUNITY_POST: "게시글" } },
    { targetType: "COMMUNITY_POST", targetId: "42" }
  );
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(load("app/features/mypage/report.js").default));
    });
    await act(async () => tree.root.findByType("Field").props.onChangeText("스팸"));
    await act(async () => {
      tree.root.findByProps({ title: "신고 접수" }).props.onPress();
      tree.root.findByProps({ title: "신고 접수" }).props.onPress();
    });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(tree.root.findByType("Field").props.value).toBe("스팸");
    expect(JSON.stringify(tree.toJSON())).not.toContain("접수되었습니다");
    await act(async () => tree.root.findByProps({ title: "신고 접수" }).props.onPress());
    expect(submit.mock.calls[1][0]).toEqual(submit.mock.calls[0][0]);
    await act(async () => tree.root.findByProps({ title: "내 신고 보기" }).props.onPress());
    expect(router.replace).toHaveBeenCalledWith("/features/mypage/reports");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("blocking needs confirmation, never blocks self, and only shows success after acknowledgement", async () => {
  const block = jest
    .fn()
    .mockRejectedValueOnce(new Error("차단 실패"))
    .mockResolvedValue({ userId: "2" });
  const { load } = setup({ blockUser: block });
  const Component = load("src/components/community/MemberActions.js").default;
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(Component, { userId: 1 }));
    });
    expect(tree.toJSON()).toBeNull();
    await act(async () => tree.update(React.createElement(Component, { userId: 2 })));
    expect(tree.root.findAllByProps({ accessibilityLabel: "사용자 차단" })).toHaveLength(0);
    await act(async () =>
      tree.root.findByProps({ accessibilityLabel: "사용자 메뉴" }).props.onPress()
    );
    await act(async () =>
      tree.root.findByProps({ accessibilityLabel: "사용자 차단" }).props.onPress()
    );
    expect(block).not.toHaveBeenCalled();
    await act(async () => tree.root.findByProps({ title: "사용자 차단 확인" }).props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain("차단 실패");
    expect(JSON.stringify(tree.toJSON())).not.toContain("차단했습니다");
    await act(async () => tree.root.findByProps({ title: "사용자 차단 확인" }).props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain("차단했습니다");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("failed unblock retains the user and confirmation; successful unblock reloads the server list", async () => {
  let blocked = true;
  const unblock = jest
    .fn()
    .mockRejectedValueOnce(new Error("해제 실패"))
    .mockImplementation(async () => {
      blocked = false;
    });
  const { load } = setup({
    unblockUser: unblock,
    listBlockedUsers: async () => ({
      content: blocked ? [{ userId: "2", nickname: "상대" }] : [],
      totalPages: 1,
      hasNext: false,
    }),
  });
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(load("app/features/mypage/blocks.js").default));
    });
    await act(async () => tree.root.findByProps({ title: "상대 차단 해제" }).props.onPress());
    expect(unblock).not.toHaveBeenCalled();
    await act(async () => tree.root.findByProps({ title: "차단 해제 확인" }).props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain("해제 실패");
    await act(async () => tree.root.findByProps({ title: "차단 해제 확인" }).props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain("차단한 사용자가 없습니다");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});

test("blocked users use page arrows and retry a failed page without showing stale users", async () => {
  let failed = false;
  const { load } = setup({
    listBlockedUsers: async ({ page }) => {
      if (page === 1 && !failed) {
        failed = true;
        throw new Error("차단 목록 연결 실패");
      }
      return {
        content: [{ userId: String(page + 2), nickname: page === 0 ? "첫 사용자" : "다음 사용자" }],
        hasNext: page === 0,
      };
    },
  });
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(load("app/features/mypage/blocks.js").default));
    });
    const action = accessibilityLabel => tree.root.findByProps({ accessibilityLabel });
    expect(tree.root.findAllByProps({ title: "새로고침" })).toHaveLength(0);
    expect(tree.root.findAllByProps({ title: "다시 불러오기" })).toHaveLength(0);
    expect(action("이전 페이지").props.disabled).toBe(true);
    expect(action("다음 페이지").props.disabled).toBe(false);
    await act(async () => action("다음 페이지").props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain("차단 목록 연결 실패");
    expect(JSON.stringify(tree.toJSON())).not.toContain("첫 사용자");
    await act(async () => tree.root.findByProps({ title: "다시 불러오기" }).props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain("다음 사용자");
    expect(action("이전 페이지").props.disabled).toBe(false);
    expect(action("다음 페이지").props.disabled).toBe(true);
    await act(async () => action("이전 페이지").props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain("첫 사용자");
    expect(JSON.stringify(tree.toJSON())).not.toContain("다음 사용자");
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
});
