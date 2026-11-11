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
        useRouter: () => ({ back: jest.fn() }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        useFocusEffect: callback =>
          React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
      },
      "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
      "expo-status-bar": { StatusBar: "StatusBar" },
      "@expo/vector-icons": { Ionicons: "Ionicons" },
      "../../components/LiquidGlass": { default: "Glass", __esModule: true },
      "../../services/session": {
        getSession: async () => session,
        subscribeSession: listener => {
          subscribers.add(listener);
          return () => subscribers.delete(listener);
        },
      },
      "../../services/api/chat/chatApi": {
        fetchConversations: async () => [room],
        getChatRoom: async () => room,
        ...api,
      },
      ...(formMock
        ? { "./ChatManagementForm": { default: "ChatManagementForm", __esModule: true } }
        : {}),
    },
    { setInterval: () => 1, clearInterval: () => {} }
  );
  const Screen = load(`src/screens/chat/${file}.js`).default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(Screen, props));
  });
  const byLabel = label => tree.root.findByProps({ accessibilityLabel: label });
  return {
    tree,
    byLabel,
    async input(label, value) {
      await act(async () => byLabel(label).props.onChangeText(value));
    },
    submit() {
      return byLabel(props.room ? "초대하기" : "채팅방 만들기").props.onPress?.();
    },
    async blur() {
      focused = false;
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

test("creation_validates_emails_and_name_then_opens_only_server_confirmed_room_once", async () => {
  const request = deferred(),
    createChatRoom = jest.fn(() => request.promise),
    onSuccess = jest.fn();
  const h = await mount({ api: { createChatRoom }, props: { onSuccess } });
  try {
    await act(async () => h.submit());
    expect(createChatRoom).not.toHaveBeenCalled();
    await h.input("채팅방 이름", "  과제 모임  ");
    await h.input("참여자 이메일", "friend@dgsw.hs.kr, FRIEND@dgsw.hs.kr");
    await act(async () => h.submit());
    expect(createChatRoom).not.toHaveBeenCalled();
    await h.input("참여자 이메일", "friend@dgsw.hs.kr, second@dgsw.hs.kr");
    let sending;
    await act(async () => {
      sending = h.submit();
      h.submit();
    });
    expect(createChatRoom).toHaveBeenCalledTimes(1);
    expect(createChatRoom).toHaveBeenCalledWith(
      { name: "과제 모임", participants: ["friend@dgsw.hs.kr", "second@dgsw.hs.kr"] },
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

test("failed_invitation_keeps_email_and_reports_creator_permission_then_updates_members", async () => {
  const updated = { ...room, participants: [...room.participants, "friend@dgsw.hs.kr"] };
  const addChatParticipant = jest
    .fn()
    .mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { status: 403 }))
    .mockResolvedValueOnce(updated);
  const onSuccess = jest.fn();
  const h = await mount({ api: { addChatParticipant }, props: { room, onSuccess } });
  try {
    await h.input("초대할 이메일", "friend@dgsw.hs.kr,second@dgsw.hs.kr");
    await act(async () => h.submit());
    expect(addChatParticipant).not.toHaveBeenCalled();
    await h.input("초대할 이메일", " friend@dgsw.hs.kr ");
    await act(async () => h.submit());
    expect(h.byLabel("초대할 이메일").props.value).toBe(" friend@dgsw.hs.kr ");
    expect(h.tree.root.findByProps({ accessibilityRole: "alert" }).props.children).toContain(
      "만든 사용자만"
    );
    await act(async () => h.submit());
    expect(addChatParticipant).toHaveBeenLastCalledWith(
      "15",
      { username: "friend@dgsw.hs.kr" },
      "owner-token",
      expect.any(AbortSignal)
    );
    expect(onSuccess).toHaveBeenCalledWith(updated);
    expect(h.byLabel("초대할 이메일").props.value).toBe("");
  } finally {
    await h.dispose();
  }
});

test.each(["blur", "dispose", "switchAccount"])(
  "late_creation_cannot_navigate_after_%s",
  async action => {
    const request = deferred(),
      createChatRoom = jest.fn(() => request.promise),
      onSuccess = jest.fn();
    const h = await mount({ api: { createChatRoom }, props: { onSuccess } });
    try {
      await h.input("채팅방 이름", "과제 모임");
      await h.input("참여자 이메일", "friend@dgsw.hs.kr");
      let sending;
      await act(async () => {
        sending = h.submit();
      });
      await h[action]();
      expect(createChatRoom.mock.calls[0][2].aborted).toBe(true);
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
      createChatRoom: async () => {
        throw new Error("등록된 회원을 찾을 수 없습니다.");
      },
    },
    props: { onSuccess: jest.fn() },
  });
  try {
    await h.input("채팅방 이름", "  과제 모임  ");
    await h.input("참여자 이메일", " friend@dgsw.hs.kr ");
    await act(async () => h.submit());
    expect(h.byLabel("채팅방 이름").props.value).toBe("  과제 모임  ");
    expect(h.byLabel("참여자 이메일").props.value).toBe(" friend@dgsw.hs.kr ");
    expect(h.tree.root.findByProps({ accessibilityRole: "alert" }).props.children).toContain(
      "등록된 회원"
    );
  } finally {
    await h.dispose();
  }
});

test("list_creation_selects_server_room_and_information_renders_updated_email_list", async () => {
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
    file: "ConversationInfoScreen",
    props: { conversationId: "15" },
    formMock: true,
  });
  try {
    await act(async () =>
      info.tree.root
        .findByType("ChatManagementForm")
        .props.onSuccess({ ...room, participants: [...room.participants, "friend@dgsw.hs.kr"] })
    );
    expect(info.tree.root.findAllByType("Text").map(node => node.props.children)).toContain(
      "friend@dgsw.hs.kr"
    );
  } finally {
    await info.dispose();
  }
});
