const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;
const fixture = (id = 7, page = 0) => ({
  id: Number.isSafeInteger(Number(id)) ? Number(id) : id,
  nickname: `회원${id}`,
  introduction: "소개",
  tier: "브론즈",
  avatarId: "star",
  pointBalance: 100,
  completedErrandCount: 0,
  communityPostCount: 2,
  recruitingErrands: {
    page,
    totalPages: 2,
    hasNext: page === 0,
    content: page === 0 ? [{ id: "15", title: "배달 요청", price: 100 }] : [],
  },
});
async function mount(fetch) {
  const params = { userId: "7" };
  const router = { push: jest.fn() };
  const getPublicProfile = jest.fn(fetch || (async (id, { page }) => fixture(id, page)));
  const openDirectChat = jest.fn(async () => ({ id: "21" }));
  const provider = {
    useIdentityRevision: () => 1,
    useCurrentUser: () => ({ profile: { id: 1 }, identityRevision: 1 }),
  };
  const load = createLoader({
    "react-native": {
      ...Object.fromEntries(
        ["ActivityIndicator", "Pressable", "ScrollView", "Text", "View", "Modal"].map(x => [x, x])
      ),
      StyleSheet: { create: x => x },
    },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "expo-router": {
      useRouter: () => router,
      useLocalSearchParams: () => params,
      useFocusEffect: fn => React.useEffect(fn, [fn]),
    },
    "../../src/components/SessionGate": { __esModule: true, default: ({ children }) => children },
    "../../src/components/mypage/SubPageHeader": { __esModule: true, default: "Header" },
    "../../src/components/mypage/ProfileAvatar": { __esModule: true, default: "Avatar" },
    "../../src/providers/CurrentUserProvider": provider,
    "../../providers/CurrentUserProvider": provider,
    "../providers/CurrentUserProvider": provider,
    "../services/session": {
      getSession: async () => ({ accessToken: "token", identityRevision: 1 }),
    },
    "../../services/api/chat/chatApi": { openDirectChat },
    "../../services/api/settings/safetyApi": { blockUser: jest.fn() },
    "../../src/services/api/mypageApi": { getPublicProfile },
    "../../src/services/session": { getAccessToken: async () => "token" },
  });
  const Screen = load("app/features/public-profile.js").default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(Screen));
  });
  return {
    tree,
    router,
    openDirectChat,
    getPublicProfile,
    change: async userId => {
      params.userId = userId;
      await act(async () => tree.update(React.createElement(Screen)));
    },
    close: async () => act(async () => tree.unmount()),
  };
}
const button = (h, text) =>
  h.tree.root
    .findAllByType("Pressable")
    .find(n => n.findAllByType("Text").some(t => t.props.children === text));
const shows = (h, text) => h.tree.root.findAllByType("Text").some(n => n.props.children === text);
test("public profile pagination and errand navigation", async () => {
  const h = await mount();
  try {
    expect(shows(h, "회원7")).toBe(true);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "배달 요청 상세 보기" }).props.onPress()
    );
    expect(h.router.push).toHaveBeenCalledWith({
      pathname: "/features/(tabs)/errand-detail",
      params: { id: "15" },
    });
    await act(async () => button(h, "다음 페이지").props.onPress());
    expect(h.getPublicProfile.mock.calls.at(-1)[1]).toEqual({ page: 1 });
    expect(shows(h, "모집 중인 심부름이 없습니다.")).toBe(true);
    expect(button(h, "다음 페이지").props.disabled).toBe(true);
  } finally {
    await h.close();
  }
});

test("profile identity opens a direct chat and the separate kebab menu routes reports", async () => {
  const h = await mount();
  const action = label =>
    h.tree.root.findAllByType("Pressable").find(node => node.props.accessibilityLabel === label);
  try {
    const identity = action("회원7님과 대화하기");
    expect(identity.findByType("Avatar")).toBeDefined();
    expect(identity.findAllByType("Text").some(n => n.props.children === "회원7")).toBe(true);
    expect(shows(h, "대화하기")).toBe(false);
    expect(shows(h, "사용자 신고")).toBe(false);
    await act(async () => {
      identity.props.onPress();
      identity.props.onPress();
    });
    expect(h.openDirectChat).toHaveBeenCalledTimes(1);
    expect(h.openDirectChat.mock.calls[0].slice(0, 2)).toEqual([7, "token"]);
    expect(h.router.push).toHaveBeenCalledWith({
      pathname: "/chat",
      params: { conversationId: "21" },
    });
    await act(async () => action("사용자 메뉴").props.onPress());
    expect(shows(h, "사용자 신고")).toBe(true);
    expect(shows(h, "사용자 차단")).toBe(true);
    await act(async () => action("사용자 신고").props.onPress());
    expect(h.router.push).toHaveBeenLastCalledWith({
      pathname: "/features/mypage/report",
      params: { targetType: "USER", targetId: "7" },
    });
    expect(shows(h, "사용자 신고")).toBe(false);
    expect(h.openDirectChat).toHaveBeenCalledTimes(1);
    await h.change("1");
    expect(shows(h, "회원1")).toBe(true);
    expect(action("회원1님과 대화하기")).toBeUndefined();
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "사용자 메뉴" })).toHaveLength(0);
  } finally {
    await h.close();
  }
});
test("failed request is retryable without showing empty success", async () => {
  let fail = true;
  const h = await mount(async () => {
    if (fail) throw new Error("offline");
    return fixture();
  });
  try {
    expect(shows(h, "offline")).toBe(true);
    expect(shows(h, "모집 중인 심부름이 없습니다.")).toBe(false);
    fail = false;
    await act(async () => button(h, "다시 시도").props.onPress());
    expect(shows(h, "회원7")).toBe(true);
  } finally {
    await h.close();
  }
});
test("late profile response cannot overwrite a different member", async () => {
  let finish;
  const h = await mount(id =>
    id === "7"
      ? new Promise(r => {
          finish = r;
        })
      : Promise.resolve(fixture(id))
  );
  try {
    await h.change("8");
    await act(async () => finish(fixture(7)));
    expect(shows(h, "회원8")).toBe(true);
    expect(shows(h, "회원7")).toBe(false);
    expect(h.getPublicProfile.mock.calls[0][3].aborted).toBe(true);
  } finally {
    await h.close();
  }
});

test("retry repeats the failed next page instead of resetting to the last successful page", async () => {
  let fail = true;
  const h = await mount(async (id, { page }) => {
    if (page === 1 && fail) throw new Error("offline page");
    return fixture(id, page);
  });
  try {
    await act(async () => button(h, "다음 페이지").props.onPress());
    fail = false;
    await act(async () => button(h, "다시 시도").props.onPress());
    expect(h.getPublicProfile.mock.calls.map(call => call[1].page)).toEqual([0, 1, 1]);
  } finally {
    await h.close();
  }
});

test("the public profile route preserves a 64-bit member ID from chat", async () => {
  const h = await mount();
  const id = "9007199254740993";
  try {
    await h.change(id);
    expect(h.getPublicProfile.mock.calls.at(-1)[0]).toBe(id);
    expect(shows(h, `회원${id}`)).toBe(true);
  } finally {
    await h.close();
  }
});
