/* global expect, jest, test */
const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

const notify = (id, extra) => ({
  source: "EVENT",
  id,
  createdAt: "2026-12-05T00:00:00Z",
  readAt: null,
  ...extra,
});

async function mount(file, api, invitations = {}, globals) {
  const push = jest.fn();
  const router = { push };
  const load = createLoader(
    {
      "react-native": {
        ActivityIndicator: "ActivityIndicator",
        Modal: "Modal",
        Pressable: "Pressable",
        RefreshControl: "RefreshControl",
        ScrollView: "ScrollView",
        Text: "Text",
        View: "View",
        StyleSheet: { create: value => value },
        AppState: { currentState: "active", addEventListener: () => ({ remove() {} }) },
      },
      "@expo/vector-icons": { Ionicons: "Ionicons" },
      "expo-router": {
        useRouter: () => router,
        useFocusEffect: callback => React.useEffect(callback, [callback]),
      },
      "../../components/mypage/SubPageHeader": { default: "Header", __esModule: true },
      "../../components/mypage/ProfileAvatar": { default: "Avatar", __esModule: true },
      "../../services/api/settings/notificationInboxApi": api,
      "../../services/api/chat/chatApi": invitations,
    },
    globals
  );
  const Screen = load(`src/screens/chat/${file}.js`).default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(Screen));
  });
  return {
    tree,
    push,
    byLabel: accessibilityLabel => tree.root.findByProps({ accessibilityLabel }),
    close: async () => act(async () => tree.unmount()),
  };
}

test("an unread invite opens a member preview and decisions wait for server acknowledgement", async () => {
  const invites = [
    notify("11", {
      type: "CHAT_INVITATION",
      title: "스터디",
      targetId: "100",
      invitationStatus: "PENDING",
    }),
    notify("12", {
      type: "CHAT_INVITATION",
      title: "두 번째 그룹",
      targetId: "101",
      invitationStatus: "PENDING",
    }),
    notify("13", { source: "NOTICE", type: "NOTICE", title: "공지 제목", targetId: "91" }),
  ];
  const markNotificationRead = jest.fn().mockResolvedValue(null);
  const getChatInvitation = jest.fn().mockResolvedValue({
    roomName: "스터디",
    members: [{ id: "7", nickname: "바다", avatarId: "default" }],
  });
  const decideChatInvitation = jest.fn(async (id, status) => ({
    id,
    roomId: id === "11" ? "100" : "101",
    status,
  }));
  const h = await mount(
    "NotificationInboxScreen",
    {
      listNotifications: async () => ({ content: invites, page: 0, hasNext: false }),
      markNotificationRead,
      notificationTarget: item => ({
        pathname: "/features/mypage/notices",
        params: { noticeId: item.targetId },
      }),
    },
    { getChatInvitation, decideChatInvitation }
  );
  try {
    const first = h.byLabel("스터디, 읽지 않음");
    const dot = first.parent
      .findAllByType("View")
      .find(node => node.props.style?.some?.(part => part?.backgroundColor === "#2563EB"));
    expect(dot.props.style[0]).toMatchObject({ width: 8, height: 8, borderRadius: 4 });
    await act(async () => first.props.onPress());
    expect(markNotificationRead).toHaveBeenCalledWith(
      invites[0],
      undefined,
      expect.any(AbortSignal)
    );
    expect(h.byLabel("스터디")).toBeDefined();
    expect(
      h.tree.root
        .findByType("Modal")
        .findAllByType("Text")
        .some(node => node.props.children === "바다")
    ).toBe(true);
    expect(h.push).not.toHaveBeenCalled();
    await act(async () => h.tree.root.findByType("Modal").props.onRequestClose());

    await act(async () =>
      h.tree.root.findAllByProps({ accessibilityLabel: "초대 거절" })[1].props.onPress()
    );
    expect(decideChatInvitation).toHaveBeenCalledWith(
      "12",
      "DECLINED",
      undefined,
      expect.any(AbortSignal)
    );
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "초대 거절" })).toHaveLength(1);
    expect(h.push).not.toHaveBeenCalled();

    await act(async () => h.byLabel("초대 수락").props.onPress());
    expect(h.push).toHaveBeenCalledWith({ pathname: "/chat", params: { conversationId: "100" } });
    await act(async () => h.byLabel("공지 제목, 읽지 않음").props.onPress());
    expect(h.push).toHaveBeenLastCalledWith({
      pathname: "/features/mypage/notices",
      params: { noticeId: "91" },
    });
  } finally {
    await h.close();
  }
});

test.each(["close button", "system back action"])(
  "the %s dismisses a loading invite preview without blocking other notifications",
  async method => {
    const invites = [
      notify("11", { type: "CHAT_INVITATION", title: "스터디", targetId: "100" }),
      notify("13", { source: "NOTICE", type: "NOTICE", title: "공지 제목", targetId: "91" }),
    ];
    let resolvePreview;
    const getChatInvitation = jest.fn(
      () =>
        new Promise(resolve => {
          resolvePreview = resolve;
        })
    );
    const target = { pathname: "/features/mypage/notices", params: { noticeId: "91" } };
    const h = await mount(
      "NotificationInboxScreen",
      {
        listNotifications: async () => ({ content: invites, page: 0, hasNext: false }),
        markNotificationRead: async () => null,
        notificationTarget: () => target,
      },
      { getChatInvitation }
    );
    try {
      await act(async () => {
        void h.byLabel("스터디, 읽지 않음").props.onPress();
      });
      expect(h.byLabel("참여자 불러오는 중")).toBeDefined();
      const signal = getChatInvitation.mock.calls[0][2];
      const modal = h.tree.root.findByType("Modal");
      if (method === "close button") {
        const close = modal.findByType("Pressable");
        expect(close.props.disabled).not.toBe(true);
        await act(async () => close.props.onPress());
      } else {
        await act(async () => modal.props.onRequestClose());
      }
      expect(h.tree.root.findAllByType("Modal")).toHaveLength(0);
      expect(signal.aborted).toBe(true);

      await act(async () => h.byLabel("공지 제목, 읽지 않음").props.onPress());
      expect(h.push).toHaveBeenCalledWith(target);
      await act(async () => resolvePreview({ roomName: "스터디", members: [] }));
      expect(h.tree.root.findAllByType("Modal")).toHaveLength(0);
    } finally {
      await h.close();
    }
  }
);

test("a previously accepted invite can reopen its room after the server confirms access", async () => {
  const entry = notify("11", {
    type: "CHAT_INVITATION",
    title: "스터디",
    targetId: "100",
    invitationStatus: "ACCEPTED",
    readAt: "2026-12-05T01:00:00Z",
  });
  const getChatInvitation = jest.fn().mockResolvedValue({ roomName: "스터디", members: [] });
  const h = await mount(
    "NotificationInboxScreen",
    { listNotifications: async () => ({ content: [entry], page: 0, hasNext: false }) },
    { getChatInvitation }
  );
  try {
    await act(async () => h.byLabel("스터디").props.onPress());
    expect(getChatInvitation).toHaveBeenCalledWith("11", undefined, expect.any(AbortSignal));
    await act(async () => h.byLabel("채팅방 열기").props.onPress());
    expect(h.push).toHaveBeenCalledWith({ pathname: "/chat", params: { conversationId: "100" } });
    expect(h.tree.root.findAllByType("Modal")).toHaveLength(0);
  } finally {
    await h.close();
  }
});

test("a rejected decision refreshes the inbox and preserves the server's explanation", async () => {
  const entry = notify("11", {
    type: "CHAT_INVITATION",
    title: "스터디",
    targetId: "100",
    invitationStatus: "PENDING",
  });
  const message = "이미 처리된 초대이거나 채팅방에 참여할 수 없습니다.";
  const listNotifications = jest
    .fn()
    .mockResolvedValue({ content: [entry], page: 0, hasNext: false });
  const h = await mount(
    "NotificationInboxScreen",
    { listNotifications },
    {
      decideChatInvitation: async () => {
        throw Object.assign(new Error(message), { status: 409 });
      },
    }
  );
  try {
    await act(async () => h.byLabel("초대 수락").props.onPress());
    expect(listNotifications).toHaveBeenCalledTimes(2);
    expect(h.tree.root.findByProps({ accessibilityRole: "alert" }).props.children).toBe(message);
    expect(h.byLabel("초대 수락")).toBeDefined();
    expect(h.push).not.toHaveBeenCalled();
  } finally {
    await h.close();
  }
});

test.each([
  ["an unavailable read endpoint", { status: 503 }, true],
  ["an expired login", { status: 401 }, false],
  ["a denied account", { status: 403 }, false],
  ["an account change", { code: "SESSION_CHANGED" }, false],
])("opening notifications after %s", async (_, failure, canOpen) => {
  const invites = [
    notify("11", { type: "CHAT_INVITATION", title: "스터디", targetId: "100" }),
    notify("13", { source: "NOTICE", type: "NOTICE", title: "공지 제목", targetId: "91" }),
  ];
  const markNotificationRead = jest
    .fn()
    .mockRejectedValue(Object.assign(new Error("읽음 실패"), failure));
  const getChatInvitation = jest.fn().mockResolvedValue({ roomName: "스터디", members: [] });
  const target = { pathname: "/features/mypage/notices", params: { noticeId: "91" } };
  const h = await mount(
    "NotificationInboxScreen",
    {
      listNotifications: async () => ({ content: invites, page: 0, hasNext: false }),
      markNotificationRead,
      notificationTarget: () => target,
    },
    { getChatInvitation }
  );
  try {
    await act(async () => h.byLabel("스터디, 읽지 않음").props.onPress());
    if (canOpen)
      expect(getChatInvitation).toHaveBeenCalledWith("11", undefined, expect.any(AbortSignal));
    else expect(getChatInvitation).not.toHaveBeenCalled();
    await act(async () => h.tree.root.findByType("Modal").props.onRequestClose());

    await act(async () => h.byLabel("공지 제목, 읽지 않음").props.onPress());
    if (canOpen) expect(h.push).toHaveBeenCalledWith(target);
    else expect(h.push).not.toHaveBeenCalled();
    expect(h.byLabel("스터디, 읽지 않음")).toBeDefined();
    expect(h.byLabel("공지 제목, 읽지 않음")).toBeDefined();
    expect(markNotificationRead).toHaveBeenCalledTimes(2);
  } finally {
    await h.close();
  }
});

test("red badge clears at the expiry and after the server reports all recent alerts read", async () => {
  let now = Date.parse("2026-12-05T00:00:00Z");
  class ClockDate extends Date {
    static now() {
      return now;
    }
  }
  const timers = new Map();
  let nextTimer = 0;
  let newUntil = new Date(now + 5000).toISOString();
  const h = await mount(
    "NotificationInboxButton",
    {
      listNotifications: async () => ({ newUntil }),
    },
    {},
    {
      Date: ClockDate,
      setTimeout: (callback, delay) => {
        timers.set(++nextTimer, { callback, delay });
        return nextTimer;
      },
      clearTimeout: timer => timers.delete(timer),
    }
  );
  async function runTimer(delay) {
    const [id, { callback }] = [...timers].find(([, timer]) => timer.delay === delay);
    timers.delete(id);
    await act(async () => callback());
  }
  try {
    expect(h.byLabel("알림").props.accessibilityHint).toBe("새 알림이 있습니다");
    now += 5000;
    await runTimer(5000);
    expect(h.byLabel("알림").props.accessibilityHint).toBeUndefined();
    newUntil = new Date(now + 86400000).toISOString();
    await runTimer(10000);
    expect(h.byLabel("알림").props.accessibilityHint).toBe("새 알림이 있습니다");
    newUntil = null;
    await runTimer(10000);
    expect(h.byLabel("알림").props.accessibilityHint).toBeUndefined();
  } finally {
    await h.close();
  }
});

test("refresh finds new alerts while the inbox is open and never ignores an alert tap", async () => {
  const first = notify("20", { type: "CHAT_MESSAGE", targetId: "9" });
  const next = notify("21", { source: "NOTICE", type: "NOTICE", title: "새 공지", targetId: "70" });
  let poll, release;
  const listNotifications = jest
    .fn()
    .mockResolvedValueOnce({ content: [first], page: 0, hasNext: false })
    .mockResolvedValueOnce({ content: [next, first], page: 0, hasNext: true })
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          release = resolve;
        })
    );
  const markNotificationRead = jest.fn().mockResolvedValue(null);
  const h = await mount(
    "NotificationInboxScreen",
    {
      listNotifications,
      markNotificationRead,
      notificationTarget: entry => ({
        pathname: "/features/mypage/notices",
        params: { noticeId: entry.targetId },
      }),
    },
    {},
    {
      setInterval: callback => {
        poll = callback;
        return 1;
      },
      clearInterval: () => {},
    }
  );
  try {
    await act(async () => poll());
    expect(h.byLabel("새 공지, 읽지 않음")).toBeDefined();
    expect(
      h.tree.root.findAllByType("Text").some(node => node.props.children === "알림 더 보기")
    ).toBe(true);
    await act(async () => poll());
    await act(async () => h.byLabel("새 공지, 읽지 않음").props.onPress());
    expect(markNotificationRead).toHaveBeenCalledWith(next, undefined, expect.any(AbortSignal));
    expect(h.push).toHaveBeenCalledWith({
      pathname: "/features/mypage/notices",
      params: { noticeId: "70" },
    });
    await act(async () => release({ content: [next, first], page: 0, hasNext: true }));
    expect(h.byLabel("새 공지")).toBeDefined();
  } finally {
    await h.close();
  }
});

test("automatic refresh resets shifted offsets without losing notifications or resetting unchanged pages", async () => {
  const pageSize = 20;
  const notifications = (first, count) =>
    Array.from({ length: count }, (_, index) => {
      const id = String(first - index);
      return notify(id, { source: "NOTICE", type: "NOTICE", title: `알림 ${id}` });
    });
  let feed = notifications(60, 60);
  let poll;
  const listNotifications = jest.fn(async ({ page }) => ({
    content: feed.slice(page * pageSize, (page + 1) * pageSize),
    page,
    hasNext: feed.length > (page + 1) * pageSize,
  }));
  const h = await mount(
    "NotificationInboxScreen",
    { listNotifications },
    {},
    {
      setInterval: callback => {
        poll = callback;
        return 1;
      },
      clearInterval: () => {},
    }
  );
  const button = () =>
    h.tree.root
      .findAllByType("Pressable")
      .find(node =>
        node.findAllByType("Text").some(label => label.props.children === "알림 더 보기")
      );
  const visible = () =>
    h.tree.root
      .findAllByType("Pressable")
      .map(node => node.props.accessibilityLabel)
      .filter(label => label?.startsWith("알림 "));
  try {
    await act(async () => button().props.onPress());
    expect(visible()).toHaveLength(40);

    feed[0] = { ...feed[0], readAt: feed[0].createdAt };
    await act(async () => poll());
    expect(visible()).toHaveLength(40);
    expect(h.byLabel("알림 60")).toBeDefined();

    feed = [...notifications(85, 25), ...feed];
    await act(async () => poll());
    await act(async () => button().props.onPress());
    expect(listNotifications).toHaveBeenLastCalledWith(
      { page: 1 },
      undefined,
      expect.any(AbortSignal)
    );
    for (let i = 0; i < 4 && button(); i += 1) await act(async () => button().props.onPress());
    expect(button()).toBeUndefined();
    expect(visible()).toEqual(
      feed.map(entry => (entry.readAt ? entry.title : `${entry.title}, 읽지 않음`))
    );
  } finally {
    await h.close();
  }
});

test("polling reuses unchanged rows and updates changed read markers, dates and targets", async () => {
  const formats = jest.fn();
  let offset = -540;
  class LocalDate extends Date {
    getTimezoneOffset() {
      return offset;
    }
    toLocaleString(locale) {
      formats(locale);
      return this.toISOString();
    }
  }
  const rows = [
    notify("7", { source: "NOTICE", type: "NOTICE", title: "모임", targetId: "91" }),
    notify("7", { type: "CHAT_MESSAGE", targetId: "11" }),
    notify("9", {
      type: "CHAT_INVITATION",
      title: "스터디",
      targetId: "99",
      invitationStatus: "PENDING",
    }),
  ];
  let poll;
  const h = await mount(
    "NotificationInboxScreen",
    {
      listNotifications: async () => ({
        content: rows.map(row => ({ ...row })),
        page: 0,
        hasNext: false,
      }),
      markNotificationRead: jest.fn(),
      notificationTarget: row => ({ id: row.targetId }),
    },
    {},
    {
      Date: LocalDate,
      setInterval: (callback, delay) => {
        expect(delay).toBe(10000);
        poll = callback;
        return 1;
      },
      clearInterval: jest.fn(),
    }
  );
  try {
    const original = h.byLabel("모임, 읽지 않음").props.onPress;
    const chat = h.byLabel("새 채팅 메시지, 읽지 않음").props.onPress;
    expect(formats).toHaveBeenCalledTimes(3);
    await act(async () => poll());
    expect(h.byLabel("모임, 읽지 않음").props.onPress).toBe(original);

    rows[0].targetId = "92";
    rows[2].invitationStatus = "DECLINED";
    await act(async () => poll());
    expect(h.byLabel("새 채팅 메시지, 읽지 않음").props.onPress).toBe(chat);
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "초대 수락" })).toHaveLength(0);
    expect(formats).toHaveBeenCalledTimes(3);
    await act(async () => h.byLabel("모임, 읽지 않음").props.onPress());
    expect(h.push).toHaveBeenLastCalledWith({ id: "92" });

    rows[1].readAt = rows[1].createdAt;
    rows[1].createdAt = "2026-12-01T00:00:00Z";
    await act(async () => poll());
    expect(h.byLabel("새 채팅 메시지")).toBeDefined();
    expect(formats).toHaveBeenCalledTimes(4);
    offset = 0;
    await act(async () => poll());
    expect(formats).toHaveBeenCalledTimes(7);
  } finally {
    await h.close();
  }
});

test.each([{ status: 401 }, { status: 403 }, { code: "SESSION_CHANGED" }])(
  "polling retains rows after a temporary error and clears private previews on %p",
  async failure => {
    const invitation = notify("13", {
      type: "CHAT_INVITATION",
      targetId: "22",
      title: "첫 모임",
      invitationStatus: "PENDING",
      readAt: "2026-12-05T01:00:00Z",
    });
    const listNotifications = jest
      .fn()
      .mockResolvedValueOnce({ content: [invitation], page: 0, hasNext: false })
      .mockRejectedValueOnce({ status: 503 })
      .mockRejectedValueOnce({ ...failure, message: "다시 확인해주세요." })
      .mockResolvedValueOnce({ content: [], page: 0, hasNext: false });
    let poll;
    const h = await mount(
      "NotificationInboxScreen",
      { listNotifications },
      { getChatInvitation: async () => ({ roomName: "첫 모임", members: [] }) },
      {
        setInterval: callback => {
          poll = callback;
          return 1;
        },
        clearInterval: jest.fn(),
      }
    );
    try {
      await act(async () => h.byLabel("첫 모임").props.onPress());
      await act(async () => poll());
      expect(h.byLabel("첫 모임")).toBeDefined();
      expect(h.tree.root.findAllByType("Modal")).toHaveLength(1);
      await act(async () => poll());
      expect(h.tree.root.findAllByProps({ accessibilityLabel: "첫 모임" })).toHaveLength(0);
      expect(h.tree.root.findAllByType("Modal")).toHaveLength(0);
      expect(h.tree.root.findByProps({ accessibilityRole: "alert" }).props.children).toBe(
        "다시 확인해주세요."
      );
      await act(async () => poll());
      expect(h.tree.root.findAllByProps({ accessibilityRole: "alert" })).toHaveLength(0);
    } finally {
      await h.close();
    }
  }
);

test("a late failure from a superseded poll does not clear a successful pull to refresh", async () => {
  const first = notify("1", { type: "CHAT_MESSAGE", targetId: "10" });
  const fresh = notify("1", { type: "NOTICE", source: "NOTICE", title: "새 공지", targetId: "42" });
  let poll, rejectStale;
  const listNotifications = jest
    .fn()
    .mockResolvedValueOnce({ page: 0, hasNext: false, content: [first] })
    .mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectStale = reject;
        })
    )
    .mockResolvedValueOnce({ page: 0, hasNext: false, content: [fresh] });
  const h = await mount(
    "NotificationInboxScreen",
    { listNotifications },
    {},
    {
      setInterval: callback => {
        poll = callback;
        return 1;
      },
      clearInterval: jest.fn(),
    }
  );
  try {
    await act(async () => poll());
    const refresh = h.tree.root.findByType("ScrollView").props.refreshControl;
    await act(async () => refresh.props.onRefresh());
    await act(async () => rejectStale({ status: 403 }));
    expect(h.byLabel("새 공지, 읽지 않음")).toBeDefined();
    expect(h.tree.root.findAllByProps({ accessibilityRole: "alert" })).toHaveLength(0);
  } finally {
    await h.close();
  }
});
