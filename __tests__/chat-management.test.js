/* global test, expect, jest */
const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

const room = { id: "15", name: "과제 모임", participants: ["owner@dgsw.hs.kr"] };
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};
async function mount({ file = "ChatManagementForm", api = {}, props = {}, formMock = false } = {}) {
  let focused = true,
    session = { identityRevision: 1, accessToken: "owner-token" };
  const subscribers = new Set();
  const router = { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() };
  const load = createLoader(
    {
      "react-native": {
        ...Object.fromEntries(
          [
            "View",
            "Text",
            "TextInput",
            "Pressable",
            "ScrollView",
            "ActivityIndicator",
            "FlatList",
          ].map(type => [type, type])
        ),
        StyleSheet: { create: value => value },
        AppState: { currentState: "active", addEventListener: () => ({ remove: () => {} }) },
      },
      "expo-router": {
        useRouter: () => router,
        useFocusEffect: callback =>
          // The harness explicitly rerenders when focus changes.
          // eslint-disable-next-line react-hooks/exhaustive-deps
          React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
      },
      "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
      "expo-status-bar": { StatusBar: "StatusBar" },
      "@expo/vector-icons": { Ionicons: "Ionicons" },
      "../../components/LiquidGlass": { default: "Glass", __esModule: true },
      "../../components/mypage/SubPageHeader": { default: "SubPageHeader", __esModule: true },
      "../../components/mypage/ProfileAvatar": { default: "ProfileAvatar", __esModule: true },
      "../../components/community/MemberActions": { default: "MemberActions", __esModule: true },
      "../../services/session": {
        getAccessToken: async () => session?.accessToken,
        getSession: async () => session,
        subscribeSession: listener => {
          subscribers.add(listener);
          return () => subscribers.delete(listener);
        },
      },
      "../../services/api/chat/chatApi": {
        fetchConversationPage: async options => {
          const content = await (api.fetchConversations ?? (async () => [room]))(options);
          return { content, page: options.page, size: 20, totalPages: 1, hasNext: false };
        },
        fetchConversations: async () => [room],
        getChatRoom: async () => room,
        listPendingChatInvites: async () => [],
        searchChatCandidates: async name =>
          [
            { id: "9", nickname: "친구" },
            { id: "10", nickname: "두 번째 친구" },
          ].filter(person => person.nickname.includes(name)),
        ...api,
      },
      "../../services/api/chat/chatRealtime": {
        watchChatRooms: () => ({ setRooms() {}, close() {} }),
      },
      ...(formMock
        ? { "./ChatManagementForm": { default: "ChatManagementForm", __esModule: true } }
        : {}),
    },
    {
      setInterval: () => 1,
      clearInterval: () => {},
      setTimeout: (callback, delay) => (delay === 250 ? Promise.resolve().then(callback) : null),
      clearTimeout: () => {},
    }
  );
  const Screen = load(`src/screens/chat/${file}.js`).default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(Screen, props));
  });
  const byLabel = label => tree.root.findByProps({ accessibilityLabel: label });
  return {
    tree,
    router,
    byLabel,
    async selectMember(name = "친구") {
      await act(async () => byLabel("이름 검색").props.onChangeText(name));
      await act(async () => byLabel(`${name} 선택`).props.onPress());
    },
    async input(label, value) {
      await act(async () => byLabel(label).props.onChangeText(value));
    },
    async updateProps(updates) {
      props = { ...props, ...updates };
      await act(async () => tree.update(React.createElement(Screen, props)));
    },
    submit() {
      return byLabel(props.room ? "초대하기" : "채팅방 만들기").props.onPress?.();
    },
    async blur() {
      focused = false;
      await act(async () => tree.update(React.createElement(Screen, props)));
    },
    async refocus() {
      focused = true;
      await act(async () => tree.update(React.createElement(Screen, props)));
    },
    async switchAccount() {
      session = { identityRevision: 2, accessToken: "other-token" };
      await act(async () =>
        subscribers.forEach(listener =>
          listener("other-token", { identityRevision: 2, reason: "login" })
        )
      );
    },
    async dispose() {
      await act(async () => tree.unmount());
    },
  };
}

test("creation_requires_selecting_search_results_and_opens_only_server_confirmed_room_once", async () => {
  const request = deferred(),
    createChatRoomByIds = jest.fn(() => request.promise),
    onSuccess = jest.fn();
  const h = await mount({ api: { createChatRoomByIds }, props: { onSuccess } });
  try {
    await act(async () => h.submit());
    expect(createChatRoomByIds).not.toHaveBeenCalled();
    await h.input("채팅방 이름", "  과제 모임  ");
    await h.input("이름 검색", "친구");
    await act(async () => h.submit());
    expect(createChatRoomByIds).not.toHaveBeenCalled();
    await act(async () => h.byLabel("친구 선택").props.onPress());
    await h.selectMember("두 번째 친구");
    let sending;
    await act(async () => {
      sending = h.submit();
      h.submit();
    });
    expect(createChatRoomByIds).toHaveBeenCalledTimes(1);
    expect(createChatRoomByIds).toHaveBeenCalledWith(
      { name: "과제 모임", participantIds: ["9", "10"] },
      "owner-token",
      expect.any(AbortSignal)
    );
    expect(onSuccess).not.toHaveBeenCalled();
    await act(async () => {
      request.resolve(room);
      await sending;
    });
    expect(onSuccess).toHaveBeenCalledWith(room);
  } finally {
    await h.dispose();
  }
});

test.each([
  ["FORBIDDEN", "이 채팅방에서 참여자를 초대할 수 없습니다."],
  ["INTERACTION_BLOCKED", "현재 이 회원을 초대할 수 없습니다."],
])("an invitation rejected with %s preserves the selection for retry", async (code, message) => {
  const updated = { id: "21", roomId: room.id, status: "PENDING" };
  const inviteChatParticipant = jest
    .fn()
    .mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { status: 403, data: { code } }))
    .mockResolvedValueOnce(updated);
  const onSuccess = jest.fn();
  const h = await mount({ api: { inviteChatParticipant }, props: { room, onSuccess } });
  try {
    await h.input("이름 검색", "친구");
    await act(async () => h.submit());
    expect(inviteChatParticipant).not.toHaveBeenCalled();
    await act(async () => h.byLabel("친구 선택").props.onPress());
    await act(async () => h.submit());
    expect(h.byLabel("친구 선택 해제")).toBeDefined();
    expect(h.tree.root.findByProps({ accessibilityRole: "alert" }).props.children).toBe(message);
    await act(async () => h.submit());
    expect(inviteChatParticipant).toHaveBeenLastCalledWith(
      "15",
      "9",
      "owner-token",
      expect.any(AbortSignal)
    );
    expect(onSuccess).toHaveBeenCalledWith(updated);
    expect(h.byLabel("이름 검색").props.value).toBe("");
  } finally {
    await h.dispose();
  }
});

test.each(["pending", "joined"])(
  "a selected member is no longer submitted if they become %s in the room",
  async status => {
    const inviteChatParticipant = jest.fn();
    const h = await mount({ api: { inviteChatParticipant }, props: { room } });
    const candidate = { id: "9", nickname: "친구" };
    try {
      await h.selectMember();
      await h.updateProps(
        status === "pending"
          ? { pendingInvites: [candidate] }
          : { room: { ...room, members: [candidate] } }
      );
      await act(async () => h.submit());
      expect(inviteChatParticipant).not.toHaveBeenCalled();
      expect(h.tree.root.findByProps({ accessibilityRole: "alert" }).props.children).toContain(
        "이미 참여 중이거나 초대가 대기 중인 회원입니다."
      );
    } finally {
      await h.dispose();
    }
  }
);

test.each(["blur", "dispose", "switchAccount"])(
  "late_creation_cannot_navigate_after_%s",
  async action => {
    const request = deferred(),
      createChatRoomByIds = jest.fn(() => request.promise),
      onSuccess = jest.fn();
    const h = await mount({ api: { createChatRoomByIds }, props: { onSuccess } });
    try {
      await h.input("채팅방 이름", "과제 모임");
      await h.selectMember();
      let sending;
      await act(async () => {
        sending = h.submit();
      });
      await h[action]();
      expect(createChatRoomByIds.mock.calls[0][2].aborted).toBe(true);
      await act(async () => {
        request.resolve(room);
        await sending;
      });
      expect(onSuccess).not.toHaveBeenCalled();
    } finally {
      if (action !== "dispose") await h.dispose();
    }
  }
);

test("creation_failure_preserves_both_fields_for_retry", async () => {
  const h = await mount({
    api: {
      createChatRoomByIds: async () => {
        throw new Error("등록된 회원을 찾을 수 없습니다.");
      },
    },
    props: { onSuccess: jest.fn() },
  });
  try {
    await h.input("채팅방 이름", "  과제 모임  ");
    await h.selectMember();
    await act(async () => h.submit());
    expect(h.byLabel("채팅방 이름").props.value).toBe("  과제 모임  ");
    expect(h.byLabel("친구 선택 해제")).toBeDefined();
    expect(h.tree.root.findByProps({ accessibilityRole: "alert" }).props.children).toContain(
      "등록된 회원"
    );
  } finally {
    await h.dispose();
  }
});

test("creation_locks_every_form_closing_control_until_server_success", async () => {
  const request = deferred(),
    select = jest.fn();
  let signal;
  const createChatRoomByIds = jest.fn((_, __, requestSignal) => {
    signal = requestSignal;
    return request.promise;
  });
  const h = await mount({
    file: "ConversationListScreen",
    api: { createChatRoomByIds },
    props: { onSelectConversation: select },
  });
  try {
    await act(async () => h.byLabel("새 채팅방 만들기").props.onPress());
    await h.input("채팅방 이름", "과제 모임");
    await h.selectMember();
    const controls = ["채팅방 만들기 닫기", "전체 메시지 보기", "설정"];
    const staleHandlers = controls.map(label => h.byLabel(label).props.onPress);
    let sending;
    await act(async () => {
      sending = h.submit();
      staleHandlers.forEach(handler => handler());
    });
    for (const label of controls) expect(h.byLabel(label).props.disabled).toBe(true);
    expect(signal.aborted).toBe(false);
    expect(createChatRoomByIds).toHaveBeenCalledTimes(1);
    await act(async () => {
      request.resolve(room);
      await sending;
    });
    expect(select).toHaveBeenCalledWith(room);
    expect(h.byLabel("새 채팅방 만들기").props.disabled).toBe(false);
  } finally {
    request.resolve(room);
    await h.dispose();
  }
});

test("known_creation_rejection_unlocks_controls_and_preserves_the_draft", async () => {
  const h = await mount({
    file: "ConversationListScreen",
    api: {
      createChatRoomByIds: async () => {
        throw Object.assign(new Error("등록된 회원을 찾을 수 없습니다."), { status: 404 });
      },
    },
  });
  try {
    await act(async () => h.byLabel("새 채팅방 만들기").props.onPress());
    await h.input("채팅방 이름", "  과제 모임  ");
    await h.selectMember();
    await act(async () => h.submit());
    expect(h.byLabel("채팅방 만들기 닫기").props.disabled).toBe(false);
    expect(h.byLabel("채팅방 이름").props.value).toBe("  과제 모임  ");
    expect(h.byLabel("친구 선택 해제")).toBeDefined();
    expect(h.byLabel("채팅방 만들기").props.disabled).toBe(false);
  } finally {
    await h.dispose();
  }
});

test("uncertain_creation_requires_a_fresh_list_and_never_automatically_posts_again", async () => {
  const oldList = deferred(),
    reviewList = deferred();
  const fetchConversations = jest
    .fn()
    .mockImplementationOnce(() => oldList.promise)
    .mockImplementationOnce(() => reviewList.promise);
  const createChatRoomByIds = jest.fn(async () => {
    throw new Error("요청 시간이 초과되었습니다.");
  });
  const select = jest.fn();
  const h = await mount({
    file: "ConversationListScreen",
    api: { fetchConversations, createChatRoomByIds },
    props: { onSelectConversation: select },
  });
  try {
    await act(async () => h.byLabel("새 채팅방 만들기").props.onPress());
    await h.input("채팅방 이름", "과제 모임");
    await h.selectMember();
    await h.input("대화 검색", "없는 방");
    await act(async () => h.submit());
    expect(h.byLabel("채팅방 이름").props.value).toBe("과제 모임");
    await act(async () => h.byLabel("채팅방 만들기 닫기").props.onPress());
    await act(async () => h.byLabel("새 채팅방 만들기").props.onPress());
    let reviewing;
    await act(async () => {
      reviewing = h.byLabel("방 목록 확인").props.onPress();
    });
    expect(fetchConversations).toHaveBeenCalledTimes(2);
    expect(fetchConversations.mock.calls[0][0].signal.aborted).toBe(true);
    expect(createChatRoomByIds).toHaveBeenCalledTimes(1);
    expect(h.byLabel("채팅방 만들기 닫기").props.disabled).toBe(true);
    await act(async () => {
      reviewList.resolve([room]);
      await reviewing;
      oldList.resolve([]);
    });
    expect(h.tree.root.findByType("FlatList").props.data).toEqual([room]);
    expect(h.byLabel("대화 검색").props.value).toBe("");
    expect(select).not.toHaveBeenCalled();
    expect(createChatRoomByIds).toHaveBeenCalledTimes(1);
  } finally {
    oldList.resolve([]);
    reviewList.resolve([room]);
    await h.dispose();
  }
});

test("interrupted_creation_requires_list_review_after_returning_to_the_screen", async () => {
  const request = deferred();
  const createChatRoomByIds = jest.fn(() => request.promise);
  const fetchConversations = jest.fn(async () => [room]);
  const select = jest.fn();
  const h = await mount({
    file: "ConversationListScreen",
    api: { createChatRoomByIds, fetchConversations },
    props: { onSelectConversation: select },
  });
  try {
    await act(async () => h.byLabel("새 채팅방 만들기").props.onPress());
    await h.input("채팅방 이름", "과제 모임");
    await h.selectMember();
    let sending;
    await act(async () => {
      sending = h.submit();
    });
    await h.blur();
    expect(createChatRoomByIds.mock.calls[0][2].aborted).toBe(true);
    await act(async () => {
      request.resolve(room);
      await sending;
    });
    await h.refocus();
    await act(async () => h.byLabel("방 목록 확인").props.onPress());
    expect(createChatRoomByIds).toHaveBeenCalledTimes(1);
    expect(select).not.toHaveBeenCalled();
    expect(h.tree.root.findByType("FlatList").props.data).toEqual([room]);
  } finally {
    request.resolve(room);
    await h.dispose();
  }
});

test.each([500, 408])(
  "failed_list_review_keeps_creation_blocked_until_list_refresh_succeeds_after_%s",
  async status => {
    const fetchConversations = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error("목록 연결 실패"))
      .mockResolvedValueOnce([room]);
    const createChatRoomByIds = jest.fn(async () => {
      throw Object.assign(new Error("서버 오류"), { status });
    });
    const h = await mount({
      file: "ConversationListScreen",
      api: { fetchConversations, createChatRoomByIds },
    });
    try {
      await act(async () => h.byLabel("새 채팅방 만들기").props.onPress());
      await h.input("채팅방 이름", "과제 모임");
      await h.selectMember();
      await act(async () => h.submit());
      await act(async () => h.byLabel("방 목록 확인").props.onPress());
      expect(h.byLabel("방 목록 확인").props.disabled).toBe(false);
      expect(h.byLabel("채팅방 이름").props.value).toBe("과제 모임");
      expect(createChatRoomByIds).toHaveBeenCalledTimes(1);
      await act(async () => h.byLabel("방 목록 확인").props.onPress());
      expect(h.tree.root.findByType("FlatList").props.data).toEqual([room]);
      expect(createChatRoomByIds).toHaveBeenCalledTimes(1);
    } finally {
      await h.dispose();
    }
  }
);

test("list creation selects the server room and the plus button opens group invitations", async () => {
  const select = jest.fn();
  const list = await mount({
    file: "ConversationListScreen",
    props: { onSelectConversation: select },
    formMock: true,
  });
  try {
    await act(async () => list.byLabel("새 채팅방 만들기").props.onPress());
    await act(async () => list.tree.root.findByType("ChatManagementForm").props.onSuccess(room));
    expect(select).toHaveBeenCalledWith(room);
  } finally {
    await list.dispose();
  }
  const info = await mount({
    file: "ConversationMembersScreen",
    props: { conversationId: "15" },
    formMock: true,
    api: {
      getChatRoom: async () => ({
        ...room,
        canInvite: true,
        members: [{ id: "9", nickname: "친구 별명", available: true }],
      }),
    },
  });
  try {
    expect(info.tree.root.findAllByType("ChatManagementForm")).toHaveLength(0);
    await act(async () => info.byLabel("참여자 초대").props.onPress());
    expect(info.tree.root.findByType("ChatManagementForm").props.room.id).toBe(room.id);
    expect(info.byLabel("친구 별명 프로필")).toBeDefined();
    await act(async () => info.byLabel("참여자 초대 닫기").props.onPress());
    expect(info.tree.root.findAllByType("ChatManagementForm")).toHaveLength(0);
  } finally {
    await info.dispose();
  }
});

test("direct chat participants shows member profiles without report, block, or group invites", async () => {
  const info = await mount({
    file: "ConversationMembersScreen",
    props: { conversationId: "15" },
    formMock: true,
    api: {
      getChatRoom: async () => ({
        ...room,
        kind: "DIRECT",
        members: [
          { id: "9", nickname: "친구 별명", available: true },
          { id: "10", nickname: "탈퇴한 사용자", available: false },
        ],
      }),
    },
  });
  try {
    expect(info.tree.root.findAllByProps({ accessibilityLabel: "참여자 초대" })).toHaveLength(0);
    expect(info.tree.root.findAllByType("ChatManagementForm")).toHaveLength(0);
    expect(info.tree.root.findAllByType("MemberActions")).toHaveLength(0);
    expect(info.byLabel("친구 별명 프로필").props.disabled).toBe(false);
    await act(async () => info.byLabel("친구 별명 프로필").props.onPress());
    expect(info.router.push).toHaveBeenCalledWith({
      pathname: "/features/public-profile",
      params: { userId: "9" },
    });
    expect(info.byLabel("탈퇴한 사용자 프로필").props.disabled).toBe(true);
    expect(JSON.stringify(info.tree.toJSON())).not.toContain("owner@dgsw.hs.kr");
  } finally {
    await info.dispose();
  }
});

test("an existing group member can send an invitation through the members screen", async () => {
  const person = { id: "9", nickname: "친구" };
  const inviteChatParticipant = jest
    .fn()
    .mockResolvedValue({ id: "21", roomId: "15", status: "PENDING" });
  const getChatRoom = jest.fn().mockResolvedValue({
    ...room,
    kind: "GROUP",
    canInvite: true,
    members: [
      { id: "1", nickname: "방 생성자" },
      { id: "2", nickname: "일반 참여자" },
    ],
  });
  const listPendingChatInvites = jest.fn().mockResolvedValueOnce([]).mockResolvedValue([person]);
  const h = await mount({
    file: "ConversationMembersScreen",
    props: { conversationId: "15" },
    api: { getChatRoom, listPendingChatInvites, inviteChatParticipant },
  });
  try {
    await h.switchAccount();
    await act(async () => h.byLabel("참여자 초대").props.onPress());
    await h.selectMember();
    await act(async () => h.byLabel("초대하기").props.onPress());
    expect(inviteChatParticipant).toHaveBeenCalledWith(
      "15",
      person.id,
      "other-token",
      expect.any(AbortSignal)
    );
    expect(h.byLabel("친구 프로필, 초대 대기 중")).toBeDefined();
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "친구 프로필" })).toHaveLength(0);
  } finally {
    await h.dispose();
  }
});

test("participants show server-confirmed pending invites beside avatars until they join", async () => {
  const person = { id: "17", nickname: "초대된 친구", avatarId: "default", available: true };
  const getChatRoom = jest
    .fn()
    .mockResolvedValueOnce({ ...room, members: [] })
    .mockResolvedValue({ ...room, members: [person] });
  const listPendingChatInvites = jest.fn().mockResolvedValueOnce([person]).mockResolvedValue([]);
  const h = await mount({
    file: "ConversationMembersScreen",
    props: { conversationId: "15" },
    api: { getChatRoom, listPendingChatInvites },
  });
  try {
    expect(h.byLabel("초대된 친구 프로필, 초대 대기 중")).toBeDefined();
    expect(h.tree.root.findByProps({ testID: "pending-invite-17" }).props.style).toMatchObject({
      top: 0,
      right: 0,
      width: 8,
      height: 8,
      borderRadius: 4,
    });
    await h.blur();
    await h.refocus();
    expect(h.tree.root.findAllByProps({ testID: "pending-invite-17" })).toHaveLength(0);
    expect(h.byLabel("초대된 친구 프로필")).toBeDefined();
  } finally {
    await h.dispose();
  }
});

test("conversation info leaves only after confirmation and a successful server response", async () => {
  const request = deferred();
  const leaveChatRoom = jest.fn(() => request.promise);
  const h = await mount({
    file: "ConversationInfoScreen",
    props: { conversationId: "15" },
    api: { leaveChatRoom },
  });
  const press = children =>
    h.tree.root.findAllByType("Pressable").find(node => node.findAllByProps({ children }).length)
      .props.onPress;
  try {
    await act(async () => press("채팅방 나가기")());
    expect(leaveChatRoom).not.toHaveBeenCalled();
    let waiting;
    const confirm = press("나가기 확인");
    await act(async () => {
      waiting = confirm();
      confirm();
    });
    expect(leaveChatRoom).toHaveBeenCalledTimes(1);
    expect(leaveChatRoom).toHaveBeenCalledWith("15", undefined, expect.any(AbortSignal));
    expect(h.router.dismissTo).not.toHaveBeenCalled();
    await act(async () => {
      request.resolve();
      await waiting;
    });
    expect(h.router.dismissTo).toHaveBeenCalledWith("/features/(tabs)/chat");
  } finally {
    await h.dispose();
  }
});
