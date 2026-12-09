const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
const { validateNoticeDraft, NOTICE_LENGTH_ERROR } = createLoader({ "../api": {} })(
  "src/services/api/settings/noticesApi.js"
);
global.IS_REACT_ACT_ENVIRONMENT = true;
const notice = {
  id: "7",
  title: "공지 제목",
  content: "공지 본문",
  createdAt: "2026-12-02T00:00:00Z",
  updatedAt: "2026-12-02T00:00:00Z",
};

async function mount(grade = "BRONZE", request, params = {}) {
  let focused = true;
  let records = [notice, { ...notice, id: "8", title: "다른 공지" }];
  const api = {
    validateNoticeDraft,
    NOTICE_LENGTH_ERROR,
    listNotices: jest.fn().mockImplementation(async () => ({ content: records, hasNext: false })),
    getNotice: jest.fn().mockResolvedValue(notice),
    createNotice: jest.fn().mockResolvedValue(notice),
    updateNotice: jest.fn().mockResolvedValue({ ...notice, content: "변경 본문" }),
    deleteNotice: jest.fn().mockImplementation(async id => {
      records = records.filter(item => item.id !== id);
    }),
  };
  const provider = {
    useIdentityRevision: () => 1,
    useCurrentUser: () => ({ profile: { id: 8, grade }, identityRevision: 1 }),
  };
  const load = createLoader({
    "react-native": {
      View: "View",
      Text: "Text",
      TextInput: "TextInput",
      ScrollView: "ScrollView",
      Pressable: "Pressable",
      ActivityIndicator: "ActivityIndicator",
      StyleSheet: { create: value => value },
    },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "expo-router": {
      useRouter: () => ({}),
      useLocalSearchParams: () => params,
      useFocusEffect: cb => React.useEffect(() => (focused ? cb() : undefined), [cb, focused]),
    },
    "../../../src/components/PrimaryButton": { PrimaryButton: "Button" },
    "../../../src/providers/CurrentUserProvider": provider,
    "../providers/CurrentUserProvider": provider,
    "../services/session": {
      getSession: async () => ({ accessToken: "owner", identityRevision: 1 }),
    },
    ...(request
      ? { "../api": { request } }
      : { "../../../src/services/api/settings/noticesApi": api }),
  });
  const Header = load("src/components/mypage/SubPageHeader.js").default;
  const Screen = load("app/features/mypage/notices.js").default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(Screen));
  });
  return {
    tree,
    api,
    header: () => tree.root.findByType(Header),
    action: accessibilityLabel => tree.root.findByProps({ accessibilityLabel }),
    create: () =>
      act(async () =>
        tree.root
          .findByType(Header)
          .findByProps({ accessibilityLabel: "공지 작성" })
          .props.onPress()
      ),
    async focus(value) {
      focused = value;
      await act(async () => tree.update(React.createElement(Screen)));
    },
    press: title => act(async () => tree.root.findByProps({ title }).props.onPress()),
    field: (label, value) =>
      act(async () =>
        tree.root.findByProps({ accessibilityLabel: label }).props.onChangeText(value)
      ),
    open: () => act(async () => tree.root.findByProps({ testID: "notice-7" }).props.onPress()),
    close: () => act(async () => tree.unmount()),
  };
}

test("members can open notice details and return to the list; admin actions are absent", async () => {
  const h = await mount();
  try {
    expect(h.header().findAllByProps({ accessibilityLabel: "공지 작성" })).toHaveLength(0);
    expect(h.tree.root.findAllByProps({ title: "외부 공지 안내" })).toHaveLength(0);
    expect(h.tree.root.findAllByProps({ title: "공지 새로고침" })).toHaveLength(0);
    expect(h.tree.root.findAllByProps({ title: "다시 불러오기" })).toHaveLength(0);
    await h.open();
    expect(JSON.stringify(h.tree.toJSON())).toContain("공지 본문");
    expect(h.tree.root.findAllByProps({ title: "공지 수정" })).toHaveLength(0);
    expect(h.tree.root.findAllByProps({ title: "공지 삭제" })).toHaveLength(0);
    await h.press("공지 목록");
    expect(h.tree.root.findByProps({ testID: "notice-7" })).toBeDefined();
  } finally {
    await h.close();
  }
});

test("notice links from the notification inbox open the requested notice", async () => {
  const h = await mount("BRONZE", undefined, { noticeId: "7" });
  try {
    expect(h.api.getNotice.mock.calls[0][0]).toBe("7");
    expect(JSON.stringify(h.tree.toJSON())).toContain("공지 본문");
    expect(h.api.listNotices).not.toHaveBeenCalled();
  } finally {
    await h.close();
  }
});

test("the notice editor preserves pasted text and blocks only the trimmed length overflow", async () => {
  const h = await mount("ADMIN");
  const title = "가".repeat(100);
  const content = "나".repeat(5000);
  try {
    await h.create();
    await h.field("공지 제목", ` ${title} `);
    await h.field("공지 본문", `${content}나`);
    expect(h.action("공지 제목").props.maxLength).toBeUndefined();
    expect(h.action("공지 본문").props.maxLength).toBeUndefined();
    expect(h.tree.root.findByProps({ title: "공지 저장" }).props.disabled).toBe(true);
    expect(JSON.stringify(h.tree.toJSON())).toContain(NOTICE_LENGTH_ERROR);
    await h.field("공지 본문", `\n${content}\n`);
    await h.press("공지 저장");
    expect(h.api.createNotice).toHaveBeenCalledWith({ title, content }, "owner", expect.anything());
  } finally {
    await h.close();
  }
});

test("notice page changes and a failed next-page retry render only the requested server page", async () => {
  let failed = false;
  const h = await mount("BRONZE", async (path, token, options) => {
    const page = options.query.page;
    if (page === 1 && !failed) {
      failed = true;
      throw new Error("다음 페이지 연결 실패");
    }
    return {
      content: [
        {
          ...notice,
          id: page === 0 ? "7" : "8",
          title: page === 0 ? "첫 페이지 공지" : "둘째 페이지 공지",
        },
      ],
      page,
      size: 20,
      totalPages: 2,
      totalElements: 21,
      hasNext: page === 0,
    };
  });
  try {
    const previous = () => h.action("이전 페이지");
    const next = () => h.action("다음 페이지");
    expect(JSON.stringify(h.tree.toJSON())).toContain("첫 페이지 공지");
    expect(previous().props.disabled).toBe(true);
    expect(next().props.disabled).toBe(false);
    await act(async () => next().props.onPress());
    expect(JSON.stringify(h.tree.toJSON())).toContain("다음 페이지 연결 실패");
    expect(JSON.stringify(h.tree.toJSON())).not.toContain("등록된 공지가 없습니다");
    await h.press("다시 불러오기");
    expect(JSON.stringify(h.tree.toJSON())).toContain("둘째 페이지 공지");
    expect(JSON.stringify(h.tree.toJSON())).not.toContain("첫 페이지 공지");
    expect(previous().props.disabled).toBe(false);
    expect(next().props.disabled).toBe(true);
    await act(async () => previous().props.onPress());
    expect(JSON.stringify(h.tree.toJSON())).toContain("첫 페이지 공지");
    expect(JSON.stringify(h.tree.toJSON())).not.toContain("둘째 페이지 공지");
  } finally {
    await h.close();
  }
});

test.each(["pending", "failed"])(
  "an edit remains an update after focus reload is %s",
  async state => {
    let record = { ...notice },
      reads = 0,
      posts = 0,
      finishRead;
    const request = async (path, token, options) => {
      if (path === "/api/notices")
        return {
          content: [record],
          page: 0,
          size: 20,
          totalPages: 1,
          totalElements: 1,
          hasNext: false,
        };
      if (path === "/api/notices/7") {
        if (++reads === 1) return record;
        if (state === "failed") throw new Error("조회 실패");
        const snapshot = { ...record };
        return new Promise(resolve => {
          finishRead = () => resolve(snapshot);
        });
      }
      if (options.method === "POST") {
        posts++;
        return { ...record, ...options.body, id: "9" };
      }
      if (path === "/api/admin/notices/7" && options.method === "PUT") {
        record = { ...record, ...options.body };
        return record;
      }
      throw new Error(`unexpected ${path}`);
    };
    const h = await mount("ADMIN", request);
    try {
      await h.open();
      await h.press("공지 수정");
      await h.field("공지 본문", "다시 돌아와 수정한 본문");
      await h.focus(false);
      await h.focus(true);
      await h.press("공지 저장");
      if (finishRead) await act(async () => finishRead());
      expect(posts).toBe(0);
      expect(record.content).toBe("다시 돌아와 수정한 본문");
      expect(JSON.stringify(h.tree.toJSON())).toContain("다시 돌아와 수정한 본문");
      expect(JSON.stringify(h.tree.toJSON())).not.toContain("조회 실패");
    } finally {
      await h.close();
    }
  }
);

test.each(["resolve", "reject"])(
  "a creation accepted before blur cannot be reposted after a late %s",
  async outcome => {
    let posts = 0,
      finish,
      record;
    const h = await mount("ADMIN", async (path, token, options) => {
      if (options.method === "POST") {
        posts++;
        record = { ...notice, ...options.body };
        if (posts > 1) return record;
        return new Promise((resolve, reject) => {
          finish = () =>
            outcome === "resolve" ? resolve(record) : reject(new Error("aborted response"));
        });
      }
      return {
        content: record ? [record] : [],
        page: 0,
        size: 20,
        totalPages: record ? 1 : 0,
        totalElements: record ? 1 : 0,
        hasNext: false,
      };
    });
    let saving;
    try {
      await h.create();
      await h.field("공지 제목", "접수된 공지");
      await h.field("공지 본문", "중복되면 안 되는 본문");
      await act(async () => {
        saving = h.tree.root.findByProps({ title: "공지 저장" }).props.onPress();
      });
      await h.focus(false);
      await act(async () => {
        finish();
        await saving;
      });
      await h.focus(true);
      await h.press("공지 저장");
      expect(posts).toBe(1);
      expect(h.tree.root.findByProps({ title: "공지 저장" }).props.disabled).toBe(true);
      await h.press("공지 목록 확인");
      expect(JSON.stringify(h.tree.toJSON())).toContain("접수된 공지");
    } finally {
      await h.close();
    }
  }
);

test("admin notice drafts survive rejection; saving and confirmed deletion follow server acknowledgements", async () => {
  const h = await mount("ADMIN");
  h.api.createNotice.mockRejectedValueOnce(Object.assign(new Error("입력 오류"), { status: 400 }));
  h.api.deleteNotice.mockRejectedValueOnce(new Error("삭제 실패"));
  try {
    expect(h.tree.root.findAllByProps({ title: "공지 작성" })).toHaveLength(0);
    await h.create();
    expect(h.header().findAllByProps({ accessibilityLabel: "공지 작성" })).toHaveLength(0);
    await h.field("공지 제목", "공지 제목");
    await h.field("공지 본문", "공지 본문");
    await h.press("공지 저장");
    expect(h.action("공지 본문").props.value).toBe("공지 본문");
    await act(async () => {
      h.tree.root.findByProps({ title: "공지 저장" }).props.onPress();
      h.tree.root.findByProps({ title: "공지 저장" }).props.onPress();
    });
    expect(h.api.createNotice).toHaveBeenCalledTimes(2);
    expect(h.api.getNotice).toHaveBeenCalledWith("7", "owner", expect.anything());
    expect(h.header().findAllByProps({ accessibilityLabel: "공지 작성" })).toHaveLength(0);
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
    expect(h.tree.root.findAllByProps({ testID: "notice-7" })).toHaveLength(0);
    expect(h.tree.root.findByProps({ testID: "notice-8" })).toBeDefined();
  } finally {
    await h.close();
  }
});

test("an uncertain notice creation blocks duplicate retries until the admin reviews the list", async () => {
  const h = await mount("ADMIN");
  h.api.createNotice.mockRejectedValue(new Error("응답 없음"));
  try {
    await h.create();
    await h.field("공지 제목", "공지");
    await h.field("공지 본문", "본문");
    await h.press("공지 저장");
    await h.press("공지 저장");
    expect(h.api.createNotice).toHaveBeenCalledTimes(1);
    expect(h.action("공지 본문").props.value).toBe("본문");
    expect(JSON.stringify(h.tree.toJSON())).toContain("중복 작성하지 않도록");
    await h.press("공지 목록 확인");
    expect(h.api.listNotices).toHaveBeenCalledTimes(2);
  } finally {
    await h.close();
  }
});
