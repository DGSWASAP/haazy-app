const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;
const inquiry = {
  id: 1,
  title: "문의 제목",
  content: "문의 본문",
  status: "OPEN",
  answer: "기존 답변",
};
const report = {
  id: 2,
  targetType: "USER",
  targetId: 3,
  reason: "신고 사유",
  status: "PENDING",
  resolutionNote: "",
  target: { available: false },
};
const page = content => ({
  content,
  page: 0,
  size: 20,
  totalPages: 1,
  totalElements: content.length,
});
async function mount(overrides = {}, grade = "ADMIN") {
  let profile = { id: 1, grade },
    session = { accessToken: "token", identityRevision: 1 },
    focused = true;
  const api = {
    REPORT_STATUSES: { PENDING: "대기", RESOLVED: "해결", DISMISSED: "기각" },
    INQUIRY_STATUSES: { OPEN: "접수", ANSWERED: "답변 완료", CLOSED: "종료" },
    listAdminReports: jest.fn(async () => page([report])),
    listAdminInquiries: jest.fn(async () => page([inquiry])),
    getAdminReport: jest.fn(async () => report),
    getAdminInquiry: jest.fn(async () => inquiry),
    processReport: jest.fn(async (id, body) => ({ ...report, ...body })),
    processInquiry: jest.fn(async (id, body) => ({ ...inquiry, ...body })),
    ...overrides,
  };
  const push = jest.fn();
  const load = createLoader({
    "../chat/ChatPhoto": { default: "ChatPhoto", __esModule: true },
    "../../services/api/admin/supportApi": api,
    "react-native": {
      ...Object.fromEntries(
        ["Image", "View", "Text", "TextInput", "Pressable", "ScrollView", "ActivityIndicator"].map(
          x => [x, x]
        )
      ),
      Platform: { OS: "web" },
      StyleSheet: { create: x => x },
    },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "expo-router": {
      useRouter: () => ({ push }),
      useFocusEffect: fn => React.useEffect(() => (focused ? fn() : undefined), [fn, focused]),
      useLocalSearchParams: () => ({}),
    },
    "../../../src/providers/CurrentUserProvider": {
      useCurrentUser: () => ({ status: "authenticated", profile }),
    },
    "../../../src/components/community/PostModeration": { ModerationHistory: "ModerationHistory" },
    "../../../src/services/session": { getSession: async () => session },
    "../../../src/services/api/admin/supportApi": api,
  });
  const Screen = load("app/features/mypage/admin-support.js").default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(Screen));
  });
  const h = {
    tree,
    api,
    push,
    press: async label =>
      act(async () => {
        const node = tree.root.findByProps({ accessibilityLabel: label });
        if (!node.props.disabled) await node.props.onPress();
      }),
    text: value => tree.root.findAllByType("Text").some(n => n.props.children === value),
    change: async (nextProfile, nextSession) => {
      profile = nextProfile;
      session = nextSession;
      await act(async () => tree.update(React.createElement(Screen)));
    },
    session: value => {
      session = value;
    },
    focus: async value => {
      focused = value;
      await act(async () => tree.update(React.createElement(Screen)));
    },
    reopen: async () => {
      await act(async () => tree.update(null));
      await act(async () => tree.update(React.createElement(Screen)));
    },
    close: async () => act(async () => tree.unmount()),
  };
  return h;
}
test("non-admin direct access makes no privileged request", async () => {
  const h = await mount({}, "BRONZE");
  try {
    expect(h.text("관리자 권한이 필요합니다.")).toBe(true);
    expect(h.api.listAdminReports).not.toHaveBeenCalled();
  } finally {
    await h.close();
  }
});
test.each([
  ["COMMUNITY_POST", "9007199254740993", null, "9007199254740993"],
  ["COMMUNITY_COMMENT", "9007199254740995", "9007199254740993", "9007199254740993"],
  ["CHAT_MESSAGE", "9007199254740995", "9007199254740997", null],
])(
  "moderation opens the reported post or the comment's parent (%s)",
  async (targetType, targetId, containerId, reviewId) => {
    const h = await mount({
      getAdminReport: async () => ({ ...report, targetType, targetId, containerId }),
    });
    try {
      await h.press("신고 2 상세");
      if (reviewId == null) {
        expect(h.tree.root.findAllByProps({ accessibilityLabel: "신고 게시글 검토" })).toHaveLength(
          0
        );
        return;
      }
      await h.press("신고 게시글 검토");
      expect(h.tree.root.findByType("ModerationHistory").props.postId).toBe(reviewId);
    } finally {
      await h.close();
    }
  }
);

test("report filter detail and resolved state persist with one request per double click", async () => {
  let finish;
  const processReport = jest.fn(
    () =>
      new Promise(r => {
        finish = r;
      })
  );
  const h = await mount({ processReport });
  try {
    await h.press("대기");
    expect(h.api.listAdminReports.mock.calls.at(-1)[0]).toEqual({ page: 0, status: "PENDING" });
    await h.press("신고 2 상세");
    expect(h.text("대상을 확인할 수 없습니다.")).toBe(true);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "처리 메모" }).props.onChangeText("확인 완료")
    );
    const button = h.tree.root.findByProps({ accessibilityLabel: "처리 저장" });
    let saving;
    await act(async () => {
      saving = button.props.onPress();
      button.props.onPress();
    });
    expect(processReport).toHaveBeenCalledTimes(1);
    expect(processReport).toHaveBeenCalledWith(
      2,
      { status: "RESOLVED", resolutionNote: "확인 완료" },
      "token"
    );
    await act(async () => {
      finish({ ...report, status: "RESOLVED", resolutionNote: "확인 완료" });
      await saving;
    });
    expect(h.text("처리 결과를 저장했습니다.")).toBe(true);
    expect(h.tree.root.findByProps({ accessibilityLabel: "처리 메모" }).props.editable).toBe(false);
    await h.press("목록으로");
    expect(h.api.listAdminReports).toHaveBeenCalledTimes(3);
  } finally {
    await h.close();
  }
});
test("inquiry status change includes existing answer and ANSWERED requires text", async () => {
  const h = await mount();
  try {
    await h.press("문의");
    await h.press("문의 1 상세");
    await h.press("종료");
    await h.press("처리 저장");
    expect(h.api.processInquiry).toHaveBeenCalledWith(
      1,
      { status: "CLOSED", answer: "기존 답변" },
      "token"
    );
    await h.press("답변 완료");
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "답변" }).props.onChangeText(" ")
    );
    expect(h.tree.root.findByProps({ accessibilityLabel: "처리 저장" }).props.disabled).toBe(true);
  } finally {
    await h.close();
  }
});
test("failure retains draft and 409 locks processing until reloaded", async () => {
  const h = await mount({
    processReport: jest.fn(async () => {
      throw Object.assign(new Error("conflict"), { status: 409 });
    }),
  });
  try {
    await h.press("신고 2 상세");
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "처리 메모" }).props.onChangeText("초안")
    );
    await h.press("처리 저장");
    expect(h.tree.root.findByProps({ accessibilityLabel: "처리 메모" }).props.value).toBe("초안");
    expect(h.tree.root.findByProps({ accessibilityLabel: "처리 저장" }).props.disabled).toBe(true);
    await h.press("다시 불러오기");
    expect(h.api.getAdminReport).toHaveBeenCalledTimes(2);
  } finally {
    await h.close();
  }
});
test.each([401, 403])("permission failure clears sensitive detail (%s)", async status => {
  const h = await mount({
    processInquiry: jest.fn(async () => {
      throw Object.assign(new Error("권한 오류"), { status });
    }),
  });
  try {
    await h.press("문의");
    await h.press("문의 1 상세");
    await h.press("처리 저장");
    expect(h.text("문의 본문")).toBe(false);
    expect(h.text("권한 오류")).toBe(true);
  } finally {
    await h.close();
  }
});
test("account change before save prevents request and late reads cannot expose prior data", async () => {
  const h = await mount();
  try {
    await h.press("문의");
    await h.press("문의 1 상세");
    h.session({ accessToken: "other", identityRevision: 2 });
    await h.press("처리 저장");
    expect(h.api.processInquiry).not.toHaveBeenCalled();
    expect(h.text("문의 본문")).toBe(false);
  } finally {
    await h.close();
  }
  let finish;
  const other = await mount({
    getAdminReport: jest.fn(
      () =>
        new Promise(r => {
          finish = r;
        })
    ),
  });
  try {
    await other.press("신고 2 상세");
    await other.change({ id: 2, grade: "BRONZE" }, { accessToken: "b", identityRevision: 2 });
    await act(async () => finish(report));
    expect(other.text("신고 사유")).toBe(false);
  } finally {
    await other.close();
  }
});
test("list errors retry same page instead of claiming an empty result", async () => {
  let fail = true;
  const listAdminReports = jest.fn(async ({ page: requested }) => {
    if (requested === 1 && fail) throw new Error("offline");
    return { ...page([report]), page: requested, totalPages: 2 };
  });
  const h = await mount({ listAdminReports });
  try {
    expect(h.tree.root.findByProps({ accessibilityLabel: "이전 페이지" }).props.disabled).toBe(
      true
    );
    await h.press("다음 페이지");
    expect(h.text("offline")).toBe(true);
    expect(h.text("접수된 내역이 없습니다.")).toBe(false);
    fail = false;
    await h.press("다시 불러오기");
    expect(listAdminReports.mock.calls.map(c => c[0].page)).toEqual([0, 1, 1]);
  } finally {
    await h.close();
  }
});

test("refocusing during an inquiry save keeps the draft locked until the request finishes", async () => {
  let finish;
  const processInquiry = jest.fn(
    () =>
      new Promise(resolve => {
        finish = resolve;
      })
  );
  const h = await mount({ processInquiry });
  try {
    await h.press("문의");
    await h.press("문의 1 상세");
    await h.press("답변 완료");
    const answer = () => h.tree.root.findByProps({ accessibilityLabel: "답변" });
    await act(async () => answer().props.onChangeText("새 답변"));
    let request;
    await act(async () => {
      request = h.tree.root.findByProps({ accessibilityLabel: "처리 저장" }).props.onPress();
    });
    await h.focus(false);
    await h.focus(true);
    expect(answer().props.editable).toBe(false);
    expect(h.api.getAdminInquiry).toHaveBeenCalledTimes(2);
    await h.press("처리 저장");
    expect(processInquiry).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish({ ...inquiry, answer: "새 답변", status: "ANSWERED" });
      await request;
    });
    expect(answer().props.value).toBe("새 답변");
    expect(h.text("처리 결과를 저장했습니다.")).toBe(true);
  } finally {
    await h.close();
  }
});

test("focus refresh preserves edited answer and shows a new untouched status", async () => {
  let latest = inquiry;
  const h = await mount({ getAdminInquiry: jest.fn(async () => latest) });
  try {
    await h.press("문의");
    await h.press("문의 1 상세");
    const answer = () => h.tree.root.findByProps({ accessibilityLabel: "답변" });
    await act(async () => answer().props.onChangeText("답변 초안"));
    latest = { ...inquiry, status: "CLOSED" };
    await h.focus(false);
    await h.focus(true);
    expect(answer().props.value).toBe("답변 초안");
    expect(
      h.tree.root.findByProps({ accessibilityLabel: "종료" }).props.accessibilityState.selected
    ).toBe(true);
  } finally {
    await h.close();
  }
});

test("uncaptured server answer blocks a status-only write until it has been reviewed", async () => {
  let latest = { ...inquiry, updatedAt: "v1" };
  const h = await mount({ getAdminInquiry: jest.fn(async () => latest) });
  try {
    await h.press("문의");
    await h.press("문의 1 상세");
    await h.press("종료");
    latest = { ...latest, answer: "다른 관리자의 답변", updatedAt: "v2" };
    await h.press("처리 저장");
    expect(h.api.processInquiry).not.toHaveBeenCalled();
    expect(h.tree.root.findByProps({ accessibilityLabel: "답변" }).props.value).toBe(latest.answer);
    expect(
      h.tree.root.findByProps({ accessibilityLabel: "종료" }).props.accessibilityState.selected
    ).toBe(true);
    expect(h.tree.root.findByProps({ accessibilityLabel: "처리 저장" }).props.disabled).toBe(true);
    await h.press("최신 내용 확인");
    await h.press("처리 저장");
    expect(h.api.processInquiry).toHaveBeenCalledWith(
      1,
      { status: "CLOSED", answer: latest.answer },
      "token"
    );
  } finally {
    await h.close();
  }
});

test("reopening the route waits for an in-flight save before reading the same record", async () => {
  let finish,
    latest = inquiry;
  const processInquiry = jest.fn(
    () =>
      new Promise(resolve => {
        finish = () => {
          latest = { ...inquiry, status: "CLOSED" };
          resolve(latest);
        };
      })
  );
  const h = await mount({ processInquiry, getAdminInquiry: jest.fn(async () => latest) });
  try {
    await h.press("문의");
    await h.press("문의 1 상세");
    await h.press("종료");
    let request;
    await act(async () => {
      request = h.tree.root.findByProps({ accessibilityLabel: "처리 저장" }).props.onPress();
    });
    await h.reopen();
    await h.press("문의");
    await h.press("문의 1 상세");
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "처리 저장" })).toHaveLength(0);
    expect(processInquiry).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish();
      await request;
    });
    expect(
      h.tree.root.findByProps({ accessibilityLabel: "종료" }).props.accessibilityState.selected
    ).toBe(true);
  } finally {
    await h.close();
  }
});

test("a processed report displays the final result instead of a local selection", async () => {
  let latest = report;
  const h = await mount({ getAdminReport: jest.fn(async () => latest) });
  try {
    await h.press("신고 2 상세");
    await h.press("기각");
    latest = { ...report, status: "RESOLVED", resolutionNote: "서버 처리 메모" };
    await h.focus(false);
    await h.focus(true);
    const result = h.tree.root.findByProps({ accessibilityLabel: "해결" });
    expect(result.props.accessibilityState.selected).toBe(true);
    expect(result.props.disabled).toBe(true);
    expect(h.tree.root.findByProps({ accessibilityLabel: "처리 메모" }).props.value).toBe(
      "서버 처리 메모"
    );
  } finally {
    await h.close();
  }
});

test.each([
  ["COMMUNITY_POST", "/features/(tabs)/home/Home", { postId: "12" }],
  ["COMMUNITY_COMMENT", "/features/(tabs)/home/Home", { postId: "7" }],
  ["ERRAND", "/features/(tabs)/errand-detail", { id: "12" }],
  ["LOST_ITEM", "/features/lost-found/detail", { id: "12" }],
])(
  "opens the %s post and the reported author's public profile",
  async (targetType, pathname, params) => {
    const h = await mount({
      getAdminReport: async () => ({
        ...report,
        targetType,
        targetId: "12",
        containerId: "7",
        targetAuthor: { id: "9", nickname: "하늘", avatarId: "default" },
        target: { available: true, title: "제목", text: "신고한 내용" },
      }),
    });
    try {
      await h.press("신고 2 상세");
      expect(h.text("제목\n신고한 내용")).toBe(true);
      await h.press("게시물 상세 보기");
      expect(h.push).toHaveBeenCalledWith({ pathname, params });
      await h.press("대상 작성자 하늘 프로필");
      expect(h.push).toHaveBeenCalledWith({
        pathname: "/features/public-profile",
        params: { userId: "9" },
      });
    } finally {
      await h.close();
    }
  }
);

test("reviews every chat page with sender profiles and identifies the reported message", async () => {
  const listReportMessages = jest.fn(async (_id, n) => ({
    content: [
      {
        id: String(n + 2),
        kind: "TEXT",
        content: n ? "신고 내용" : "이전 내용",
        createdAt: "2026-12-10T11:00:00",
        sender: { id: "9", nickname: "하늘" },
      },
    ],
    hasNext: n === 0,
  }));
  const h = await mount({
    listReportMessages,
    getAdminReport: async () => ({
      ...report,
      targetType: "CHAT_MESSAGE",
      targetId: "3",
      target: { available: true },
    }),
  });
  try {
    await h.press("신고 2 상세");
    expect(listReportMessages).not.toHaveBeenCalled();
    await h.press("전체 대화 기록 보기");
    expect(h.text("이전 내용")).toBe(true);
    await h.press("다음 페이지");
    expect(listReportMessages.mock.calls.map(([id, p]) => [id, p])).toEqual([
      [2, 0],
      [2, 1],
    ]);
    expect(h.text("신고된 메시지")).toBe(true);
    await h.press("보낸 사람 하늘 프로필");
    expect(h.push).toHaveBeenCalledWith({
      pathname: "/features/public-profile",
      params: { userId: "9" },
    });
  } finally {
    await h.close();
  }
});
