const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

const deferred = () => {
  let resolve;
  const promise = new Promise(done => {
    resolve = done;
  });
  return { promise, resolve };
};
const errand = (id, extra = {}) => ({
  id: String(id),
  title: `심부름 ${id}`,
  content: "본관 앞",
  categoryId: 1,
  price: 20,
  requesterId: 1,
  performerId: 2,
  status: "MATCHING",
  createdAt: "2026-11-07T00:00:00Z",
  ...extra,
});
const page = (content, number = 0, totalPages = 1) => ({ content, number, totalPages });

async function mount(file, api, initialParams = {}, platform = "ios", globals = {}) {
  let params = initialParams;
  const router = {
    push: jest.fn(),
    replace: jest.fn(),
    navigate: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
    setParams: updates => {
      params = { ...params, ...updates };
      tree.update(React.createElement(Screen));
    },
  };
  const alerts = jest.fn();
  const share = jest.fn(async () => ({}));
  const launchImageLibraryAsync = jest.fn();
  const { getErrandRole, getErrandPhotos, validateErrandPhoto, MAX_ERRAND_PHOTOS } = createLoader()(
    "src/services/api/errand/errandApi.js"
  );
  const errandApi = {
    getErrandPhotos,
    validateErrandPhoto,
    MAX_ERRAND_PHOTOS,
    getErrandPhotoSource: async url => ({ uri: url }),
    ...api,
    getErrandRole,
  };
  const mocks = {
    "../../providers/CurrentUserProvider": { useIdentityRevision: () => 1 },
    "@components/chat/OpenChatButton": { default: "OpenChatButton", __esModule: true },
    "../services/session": {
      subscribeSession: () => () => {},
      getSession: async () => ({ accessToken: "token", identityRevision: 1 }),
      withCurrentSession: async (_, apply) => apply(),
    },
    ...(api.draftRequest ? { "../api": { request: api.draftRequest } } : {}),
    "react-native": {
      ...Object.fromEntries(
        [
          "Text",
          "View",
          "Pressable",
          "TextInput",
          "Modal",
          "ScrollView",
          "Image",
          "KeyboardAvoidingView",
          "ActivityIndicator",
          "RefreshControl",
        ].map(type => [type, type])
      ),
      FlatList: props =>
        React.createElement(
          "FlatList",
          props,
          props.ListHeaderComponent,
          props.data.length
            ? props.data.map(item =>
                React.createElement(React.Fragment, { key: item.id }, props.renderItem({ item }))
              )
            : props.ListEmptyComponent,
          props.ListFooterComponent
        ),
      AppState: { currentState: "active", addEventListener: () => ({ remove() {} }) },
      StyleSheet: { create: styles => styles },
      Platform: { OS: platform, select: values => values[platform] || values.default },
      useWindowDimensions: () => ({ width: 390, height: 844 }),
      Alert: { alert: alerts },
      Share: { share },
    },
    "expo-linking": {
      createURL: (path, { queryParams }) => `haazyrn://${path}?${new URLSearchParams(queryParams)}`,
    },
    "./chat/SharePostToChat": { __esModule: true, default: "SharePostToChat" },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "expo-linear-gradient": { LinearGradient: "LinearGradient" },
    "expo-modules-core": {
      requireOptionalNativeModule: name =>
        name === "PostAddress" ? (api.postAddress ?? null) : {},
    },
    "expo-location": api.location ?? {},
    "../../../src/services/api/lostFound/lostFoundApi": {
      listLostItems: api.listLostItems ?? (async () => []),
    },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "expo-router": {
      useRouter: () => router,
      useLocalSearchParams: () => ({
        ...params,
        q: typeof params.q === "string" ? decodeURIComponent(params.q) : params.q,
      }),
      useFocusEffect: callback => React.useEffect(callback, [callback]),
    },
    "expo-image-picker": { launchImageLibraryAsync },
    "../../../src/services/session": { getAccessToken: async () => "token" },
    "@services/session": { getAccessToken: async () => "token" },
    "@services/requestId": { createRequestId: api.createRequestId ?? (() => "request-1") },
    "../services/requestId": {
      createRequestId: (() => {
        let next = 0;
        return () => `photo-${++next}`;
      })(),
    },
    "../../../src/services/api/errand/errandApi": errandApi,
    "../../services/api/errand/errandApi": errandApi,
    "../../services/session": { getAccessToken: async () => "token" },
    "../../services/api/lostFound/lostFoundApi": {
      listLostItems: api.listLostItems ?? (async () => []),
      listLostPage: async (...args) => ({
        items: (await api.listLostItems?.(...args)) ?? [],
        hasMore: false,
      }),
    },
    "@services/api/errand/errandApi": errandApi,
    "@services/api/mypageApi": {
      getMyErrandsHistory: async (...args) => (await api.listMyErrandsHistory(...args)).content,
      getMyErrands: async (...args) => (await api.listMyErrands(...args)).content,
      getPublicProfile:
        api.getPublicProfile ??
        (async () => {
          throw new Error("offline");
        }),
    },
    "@/providers/CurrentUserProvider": {
      useCurrentUser: () => ({ profile: { id: 1, nickname: "내 닉네임" } }),
    },
  };
  const load = createLoader(mocks, { window: { alert: alerts }, FormData, ...globals });
  const Screen = load(file).default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(Screen));
  });
  return {
    tree,
    router,
    alerts,
    share,
    launchImageLibraryAsync,
    async params(next) {
      params = next;
      await act(async () => tree.update(React.createElement(Screen)));
    },
    async dispose() {
      await act(async () => tree.unmount());
    },
  };
}
const ids = tree => tree.root.findByType("FlatList").props.data.map(item => String(item.id));
const texts = tree => tree.root.findAllByType("Text").map(node => node.props.children);
const card = (tree, title) =>
  tree.root
    .findAllByType("Pressable")
    .find(node => node.findAllByType("Text").some(text => text.props.children === title));

test("returning to a photo URL does not render the previously revoked Web object URL", async () => {
  const second = deferred();
  const reopened = deferred();
  const getErrandPhotoSource = jest
    .fn()
    .mockResolvedValueOnce({ uri: "blob:first" })
    .mockReturnValueOnce(second.promise)
    .mockReturnValueOnce(reopened.promise);
  const revokeObjectURL = jest.fn();
  const { ErrandPhoto } = createLoader(
    {
      "react-native": {
        View: "View",
        Image: "Image",
        Platform: { OS: "web" },
        StyleSheet: { create: styles => styles },
      },
      "expo-image-picker": {},
      "@expo/vector-icons": {},
      "@services/requestId": {},
      "@services/session": {},
      "@services/api/errand/errandApi": { getErrandPhotoSource },
    },
    { URL: { revokeObjectURL } }
  )("src/components/errand/ErrandPhoto.js");
  const photo = url => React.createElement(ErrandPhoto, { photo: { url } });
  let tree;
  await act(async () => {
    tree = create(photo("/first"));
  });
  try {
    expect(tree.root.findByType("Image").props.source.uri).toBe("blob:first");
    await act(async () => tree.update(photo("/second")));
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:first");
    await act(async () => tree.update(photo("/first")));
    expect(tree.root.findAllByType("Image")).toHaveLength(0);
    await act(async () => reopened.resolve({ uri: "blob:reopened" }));
    expect(tree.root.findByType("Image").props.source.uri).toBe("blob:reopened");
  } finally {
    await act(async () => {
      tree.unmount();
      second.resolve({ uri: "blob:late" });
    });
  }
});

test("explore only reuses recent default pages on focus, never manual refresh or keyword search", async () => {
  const listErrands = jest.fn(async () => page([errand(12)]));
  const listLostItems = jest.fn(async () => []);
  const h = await mount("app/features/(tabs)/lost-found.js", { listErrands, listLostItems });
  try {
    expect(listErrands.mock.calls[0][0].reuse).toBe(true);
    expect(listLostItems.mock.calls[0][2]).toMatchObject({ reuse: true });
    await act(async () =>
      h.tree.root.findByType("FlatList").props.refreshControl.props.onRefresh()
    );
    await h.params({ q: "분실물" });
    expect(listErrands.mock.calls.slice(1).map(([options]) => options.reuse)).toEqual([
      false,
      false,
    ]);
    expect(listLostItems.mock.calls.slice(1).map(([, , options]) => options.reuse)).toEqual([
      false,
      false,
    ]);
  } finally {
    await h.dispose();
  }
});

test("late_search_page_is_ignored_and_duplicate_load_more_merges_once", async () => {
  const old = deferred(),
    more = deferred();
  const listErrands = jest.fn(({ keyword, page: number }) =>
    !keyword ? old.promise : number === 1 ? more.promise : Promise.resolve(page([errand(2)], 0, 2))
  );
  const h = await mount("app/features/(tabs)/lost-found.js", { listErrands });
  try {
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "심부름 검색" }).props.onChangeText("새 검색")
    );
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "심부름 검색" }).props.onSubmitEditing()
    );
    expect(ids(h.tree)).toEqual(["2"]);
    await act(async () => old.resolve(page([errand(1)])));
    expect(ids(h.tree)).toEqual(["2"]);
    await act(async () => {
      h.tree.root.findByType("FlatList").props.onEndReached();
      h.tree.root.findByType("FlatList").props.onEndReached();
    });
    expect(listErrands.mock.calls.filter(([query]) => query.page === 1)).toHaveLength(1);
    await act(async () => more.resolve(page([errand(2), errand(3)], 1, 2)));
    expect(ids(h.tree)).toEqual(["2", "3"]);
  } finally {
    old.resolve(page([]));
    more.resolve(page([]));
    await h.dispose();
  }
});

test("failed_replacement_search_requires_page_zero_retry_before_automatic_append", async () => {
  let failed = true;
  const listErrands = jest.fn(async ({ keyword, page: number }) => {
    if (keyword && failed) throw new Error("offline");
    return page([errand(keyword ? 10 + number : 1 + number)], number, 3);
  });
  const h = await mount("app/features/(tabs)/lost-found.js", { listErrands });
  try {
    await act(async () => h.tree.root.findByType("FlatList").props.onEndReached());
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "심부름 검색" }).props.onChangeText("새 검색")
    );
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "심부름 검색" }).props.onSubmitEditing()
    );
    const callsAtFailure = listErrands.mock.calls.length;
    await act(async () => h.tree.root.findByType("FlatList").props.onEndReached());
    expect(listErrands).toHaveBeenCalledTimes(callsAtFailure);
    failed = false;
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "심부름 목록 다시 불러오기" }).props.onPress()
    );
    expect(listErrands.mock.calls.at(-1)[0]).toMatchObject({ keyword: "새 검색", page: 0 });
    expect(ids(h.tree)).toEqual(["10"]);
    await act(async () => h.tree.root.findByType("FlatList").props.onEndReached());
    expect(listErrands.mock.calls.at(-1)[0]).toMatchObject({ keyword: "새 검색", page: 1 });
    expect(ids(h.tree)).toEqual(["10", "11"]);
  } finally {
    await h.dispose();
  }
});

test("the board shows distinct borders and visible labels for each errand status", async () => {
  const statuses = [
    ["MATCHING", "모집중"],
    ["MATCHED", "매칭완료"],
    ["IN_PROGRESS", "진행중"],
    ["COMPLETION_PENDING", "완료 확인중"],
    ["CANCELLATION_PENDING", "취소 확인중"],
    ["UNDER_REVIEW", "검토중"],
    ["COMPLETED", "완료"],
    ["CANCELLED", "취소됨"],
  ];
  const h = await mount("app/features/(tabs)/lost-found.js", {
    listErrands: async () => page(statuses.map(([status], index) => errand(index + 1, { status }))),
    listLostItems: async () => [{ id: "99", title: "지갑", type: "LOST" }],
  });
  try {
    const colors = statuses.map(([, label], index) => {
      const node = card(h.tree, `심부름 ${index + 1}`);
      const style = Object.assign({}, ...node.props.style({ pressed: false }));
      expect(style.borderWidth).toBeGreaterThan(0);
      expect(style.borderColor).toMatch(/^#[0-9a-f]{6}$/i);
      expect(node.findAllByType("Text").map(text => text.props.children)).toContain(label);
      return style.borderColor;
    });
    expect(new Set(colors).size).toBe(statuses.length);
    const lostStyle = card(h.tree, "지갑").props.style({ pressed: false });
    expect(Object.assign({}, ...lostStyle).borderColor).toBeUndefined();
  } finally {
    await h.dispose();
  }
});

test.each(["FUTURE_STATUS", "__proto__", "constructor"])(
  "unknown_errand_status_is_not_reported_as_recruiting (%s)",
  async status => {
    const h = await mount("app/features/(tabs)/lost-found.js", {
      listErrands: async () => page([errand(15, { status })]),
    });
    try {
      expect(texts(h.tree)).toContain("상태 확인 필요");
      expect(texts(h.tree)).not.toContain("모집중");
    } finally {
      await h.dispose();
    }
  }
);

test("missing_server_time_is_not_reported_as_a_new_errand", async () => {
  const h = await mount("app/features/(tabs)/lost-found.js", {
    listErrands: async () => page([errand(15, { createdAt: undefined })]),
  });
  try {
    expect(texts(h.tree)).not.toContain("방금 전");
  } finally {
    await h.dispose();
  }
});

test("errand creation applies the reviewed title and description without changing other fields", async () => {
  const draftRequest = jest.fn(async () => ({
    title: "배송 부탁드립니다",
    content: "책을 전달해주세요.",
  }));
  const h = await mount("app/features/(tabs)/errands-write.js", { draftRequest });
  h.launchImageLibraryAsync.mockResolvedValueOnce({
    canceled: false,
    assets: [
      { uri: "file:///book.png", mimeType: "image/png", fileSize: 100, width: 10, height: 10 },
    ],
  });
  const press = label =>
    act(async () => h.tree.root.findByProps({ accessibilityLabel: label }).props.onPress());
  const input = label => h.tree.root.findByProps({ accessibilityLabel: label }).props;
  try {
    await act(async () => {
      input("제목").onChangeText("기존 제목");
      input("자세한 설명").onChangeText("기존 설명");
      input("가격").onChangeText("300");
      input("장소").onChangeText("본관 2층");
    });
    await press("AI 초안 사진 선택");
    await press("초안 생성");
    await press("동의하고 생성");
    expect(draftRequest.mock.calls[0][2].query.postType).toBe("ERRAND");
    expect(input("제목").value).toBe("기존 제목");
    expect(input("자세한 설명").value).toBe("기존 설명");
    await press("초안 적용");
    expect(input("제목").value).toBe("배송 부탁드립니다");
    expect(input("자세한 설명").value).toBe("책을 전달해주세요.");
    expect(input("가격").value).toBe("300");
    expect(input("장소").value).toBe("본관 2층");
    expect(draftRequest).toHaveBeenCalledTimes(1);
  } finally {
    await h.dispose();
  }
});

test("errand photo picker preserves valid attachments after invalid or canceled selection", async () => {
  const h = await mount("app/features/(tabs)/errands-write.js", {});
  const uri = "file:///photo.jpg";
  h.launchImageLibraryAsync
    .mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri, mimeType: "image/jpeg", fileSize: 1024, width: 100, height: 100 }],
    })
    .mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: "file:///invalid.jpg",
          mimeType: "image/jpeg",
          fileSize: 1024,
          width: 0,
          height: 100,
        },
      ],
    })
    .mockResolvedValueOnce({ canceled: true, assets: null });
  try {
    const press = label =>
      act(async () => h.tree.root.findByProps({ accessibilityLabel: label }).props.onPress());

    await press("AI 초안 사진 선택");
    expect(h.launchImageLibraryAsync).toHaveBeenCalledWith({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: 5,
    });
    expect(h.tree.root.findByType("Image").props.source.uri).toBe(uri);
    expect(texts(h.tree)).toContain("초안 생성");

    await press("AI 초안 사진 변경");
    expect(texts(h.tree).join(" ")).toContain("2,000만 화소 이하");
    expect(h.tree.root.findByType("Image").props.source.uri).toBe(uri);
    await press("AI 초안 사진 변경");
    expect(h.tree.root.findByType("Image").props.source.uri).toBe(uri);
  } finally {
    await h.dispose();
  }
});

test("my_history_links_to_detail_id_and_does_not_accept_a_previous_tabs_late_page", async () => {
  const oldPage = deferred();
  const listHistory = jest.fn(({ page: number }) =>
    number === 1 ? oldPage.promise : Promise.resolve(page([errand(15)], 0, 2))
  );
  const h = await mount("app/features/mypage/myerrand.js", {
    listMyErrandsHistory: listHistory,
    listMyErrands: async () => page([errand(9)]),
  });
  try {
    await act(async () => card(h.tree, "심부름 15").props.onPress());
    expect(h.router.navigate).toHaveBeenCalledWith({
      pathname: "/features/(tabs)/errand-detail",
      params: { id: "15" },
    });
    await act(async () => h.tree.root.findByType("FlatList").props.onEndReached());
    await act(async () => card(h.tree, "완료됨").props.onPress());
    expect(ids(h.tree)).toEqual([]);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "내가 등록한 일" }).props.onPress()
    );
    expect(ids(h.tree)).toEqual(["9"]);
    await act(async () => oldPage.resolve(page([errand(16)], 1, 2)));
    expect(ids(h.tree)).toEqual(["9"]);
  } finally {
    oldPage.resolve(page([]));
    await h.dispose();
  }
});

test("detail_route_change_ignores_old_result_and_requester_cannot_apply", async () => {
  const old = deferred();
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    { getErrand: async id => (id === "15" ? old.promise : errand(16)) },
    { id: "15" }
  );
  try {
    await h.params({ id: "16" });
    expect(texts(h.tree)).toContain("심부름 16");
    await act(async () => old.resolve(errand(15)));
    expect(texts(h.tree)).toContain("심부름 16");
    expect(texts(h.tree)).not.toContain("심부름 15");
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "심부름 도움 신청" })).toHaveLength(0);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "게시글 더보기" }).props.onPress()
    );
    expect(h.tree.root.findByProps({ accessibilityLabel: "심부름 수정" })).toBeDefined();
  } finally {
    old.resolve(errand(15));
    await h.dispose();
  }
});

test("owner_can_open_the_editor_and_confirm_deletion_for_a_matching_errand", async () => {
  const deleteErrand = jest.fn();
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    { getErrand: async () => errand(15), deleteErrand },
    { id: "15" }
  );
  try {
    const press = label =>
      act(async () => h.tree.root.findByProps({ accessibilityLabel: label }).props.onPress());
    expect(texts(h.tree)).toContain("내 닉네임");
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "심부름 수정" })).toHaveLength(0);
    await press("게시글 더보기");
    await press("심부름 수정");
    expect(h.router.push).toHaveBeenCalledWith({
      pathname: "/features/(tabs)/errands-write",
      params: { id: "15" },
    });
    await press("심부름 삭제");
    expect(deleteErrand).not.toHaveBeenCalled();
    await press("심부름 삭제 확인");
    expect(deleteErrand).toHaveBeenCalledWith("15", "token");
    expect(h.router.back).toHaveBeenCalledTimes(1);
  } finally {
    await h.dispose();
  }
});

test("errand detail tools share the post, open its board and report another author's errand", async () => {
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    { getErrand: async () => errand(15, { requesterId: 2, performerId: null }) },
    { id: "15" },
    "android"
  );
  try {
    await pressLabel(h, "게시글 공유");
    await pressLabel(h, "외부로 공유");
    expect(h.share).toHaveBeenCalledWith({
      title: "심부름 15",
      message: "haazyrn:///features/errand-detail?id=15",
    });
    await pressLabel(h, "게시글 공유");
    await pressLabel(h, "채팅으로 공유");
    expect(h.tree.root.findByType("SharePostToChat").props.post).toMatchObject({
      path: "/features/(tabs)/errand-detail",
      params: { id: "15" },
    });
    await pressLabel(h, "심부름 홈");
    expect(h.router.navigate).toHaveBeenCalledWith({
      pathname: "/features/(tabs)/lost-found",
      params: { board: "errand" },
    });
    await pressLabel(h, "게시글 더보기");
    await pressLabel(h, "게시글 신고");
    expect(h.router.push).toHaveBeenCalledWith({
      pathname: "/features/mypage/report",
      params: { targetType: "ERRAND", targetId: "15" },
    });
  } finally {
    await h.dispose();
  }
});

test("edit_prefills_existing_errand_and_updates_its_original_category", async () => {
  const updateErrand = jest.fn();
  const h = await mount(
    "app/features/(tabs)/errands-write.js",
    { getErrand: async () => errand(15, { categoryId: 3 }), updateErrand },
    { id: "15" }
  );
  try {
    const fields = h.tree.root.findAllByType("TextInput");
    expect(fields.map(field => field.props.value)).toEqual(["심부름 15", "본관 앞", "", "20"]);
    await act(async () => fields[1].props.onChangeText("  "));
    await act(async () => card(h.tree, "수정 완료").props.onPress());
    expect(h.alerts).toHaveBeenCalledWith("자세한 설명을 입력해 주세요.");
    expect(updateErrand).not.toHaveBeenCalled();
    await act(async () => {
      fields[0].props.onChangeText("수정한 제목");
      fields[1].props.onChangeText("본관 앞");
    });
    await act(async () => card(h.tree, "수정 완료").props.onPress());
    expect(updateErrand).toHaveBeenCalledWith(
      "15",
      { categoryId: 3, title: "수정한 제목", content: "본관 앞", price: 20 },
      "token"
    );
    expect(h.router.back).toHaveBeenCalledTimes(1);
  } finally {
    await h.dispose();
  }
});

test.each(["android", "ios"])(
  "%s errand uses only the checked Korean place, never the GPS coordinates",
  async platform => {
    const coords = { latitude: 35.67, longitude: 128.44, accuracy: 10, altitude: 5 };
    const createErrand = jest.fn(async () => 15);
    const location = {
      Accuracy: { High: 4 },
      hasServicesEnabledAsync: jest.fn(async () => true),
      requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
      getCurrentPositionAsync: jest.fn(async () => ({ coords })),
      reverseGeocodeAsync: jest.fn(async () => [
        { city: "Daegu" },
        { formattedAddress: "대한민국 대구광역시 달성군 현풍읍 예시로 3" },
      ]),
    };
    const postAddress = {
      reverseGeocodeAsync: jest.fn(async () => {
        throw new Error("No local result");
      }),
    };
    const h = await mount(
      "app/features/(tabs)/errands-write.js",
      { createErrand, location, postAddress },
      {},
      platform
    );
    try {
      expect(location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
      const fields = h.tree.root.findAllByType("TextInput");
      await act(async () => {
        fields[0].props.onChangeText("심부름");
        fields[1].props.onChangeText("책 가져오기");
        fields[3].props.onChangeText("100");
      });
      await act(async () =>
        h.tree.root.findByProps({ accessibilityLabel: "현재 위치 선택" }).props.onPress()
      );
      expect(location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
      expect(location.getCurrentPositionAsync).toHaveBeenCalledWith({ accuracy: 4 });
      expect(postAddress.reverseGeocodeAsync).toHaveBeenCalledWith(35.67, 128.44);
      expect(location.reverseGeocodeAsync).toHaveBeenCalledWith({
        latitude: 35.67,
        longitude: 128.44,
      });
      const address = "대구광역시 달성군 현풍읍 예시로 3";
      expect(fields[2].props.value).toBe(address);
      expect(fields[2].props.editable).toBe(true);
      await act(async () => fields[2].props.onChangeText(address + " 본관"));
      await act(async () => card(h.tree, "작성 완료").props.onPress());
      expect(createErrand).toHaveBeenCalledWith(
        {
          categoryId: 1,
          title: "심부름",
          content: "책 가져오기",
          location: address + " 본관",
          price: 100,
        },
        "token"
      );
    } finally {
      await h.dispose();
    }
  }
);

test("web errand creation accepts a typed place without requesting coordinates", async () => {
  const createErrand = jest.fn(async () => 15);
  const getCurrentPosition = jest.fn();
  const h = await mount("app/features/(tabs)/errands-write.js", { createErrand }, {}, "web", {
    globalThis: { navigator: { geolocation: { getCurrentPosition } } },
  });
  try {
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "현재 위치 선택" })).toHaveLength(0);
    const fields = h.tree.root.findAllByType("TextInput");
    await act(async () => {
      fields[0].props.onChangeText("제목");
      fields[1].props.onChangeText("설명");
      fields[2].props.onChangeText("본관 앞");
      fields[3].props.onChangeText("20");
    });
    await act(async () => card(h.tree, "작성 완료").props.onPress());
    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(createErrand).toHaveBeenCalledWith(
      { categoryId: 1, title: "제목", content: "설명", price: 20, location: "본관 앞" },
      "token"
    );
  } finally {
    await h.dispose();
  }
});

test.each(["ios", "web"])("creates_once_and_returns_after_confirmation (%s)", async platform => {
  const saved = deferred();
  const createErrand = jest.fn(() => saved.promise);
  const h = await mount("app/features/(tabs)/errands-write.js", { createErrand }, {}, platform);
  try {
    expect(h.tree.root.findByProps({ accessibilityRole: "header" }).props.children).toBe(
      "내 심부름 올리기"
    );
    const fields = h.tree.root.findAllByType("TextInput");
    await act(async () => {
      fields[0].props.onChangeText("제목");
      fields[1].props.onChangeText("설명");
      fields[2].props.onChangeText("본관 앞");
      fields[3].props.onChangeText("20");
    });
    const submit = card(h.tree, "작성 완료");
    let first;
    await act(async () => {
      first = submit.props.onPress();
      submit.props.onPress();
    });
    expect(h.tree.root.findByProps({ accessibilityLabel: "뒤로 가기" }).props.disabled).toBe(true);
    expect(createErrand).toHaveBeenCalledTimes(1);
    expect(createErrand.mock.calls[0][0]).not.toHaveProperty("requesterId");
    expect(createErrand.mock.calls[0][0].location).toBe("본관 앞");
    await act(async () => {
      saved.resolve(15);
      await first;
    });
    if (platform === "web") {
      expect(h.alerts).toHaveBeenCalledWith("작성 완료\n게시물이 등록되었습니다.");
    } else {
      expect(h.router.back).not.toHaveBeenCalled();
      const [title, , [confirm]] = h.alerts.mock.calls.at(-1);
      expect(title).toBe("작성 완료");
      await act(async () => confirm.onPress());
    }
    expect(h.router.back).toHaveBeenCalledTimes(1);
    expect(h.tree.root.findAllByType("TextInput").map(input => input.props.value)).toEqual([
      "",
      "",
      "",
      "",
    ]);
  } finally {
    saved.resolve(15);
    await h.dispose();
  }
});

const applicationPage = (content, page = 0, totalPages = 1) => ({ content, page, totalPages });
test.each(["ios", "web"])(
  "creation attaches selected photos and retries only the failed photo (%s)",
  async platform => {
    const createErrand = jest.fn(async () => 15);
    const attached = deferred();
    const uploadErrandPhoto = jest
      .fn()
      .mockResolvedValueOnce({ id: "1" })
      .mockRejectedValueOnce(new Error("통신 오류"))
      .mockReturnValueOnce(attached.promise);
    const h = await mount(
      "app/features/(tabs)/errands-write.js",
      { createErrand, uploadErrandPhoto },
      {},
      platform
    );
    const assets = [1, 2].map(index => ({
      uri: `file:///${index}.png`,
      mimeType: "image/png",
      fileSize: 100,
      width: 100,
      height: 100,
      ...(platform === "web" ? { file: { type: "image/png", size: 100 } } : {}),
    }));
    try {
      h.launchImageLibraryAsync.mockResolvedValueOnce({ canceled: false, assets });
      await act(async () =>
        h.tree.root.findByProps({ accessibilityLabel: "AI 초안 사진 선택" }).props.onPress()
      );
      await act(async () => {
        const fields = h.tree.root.findAllByType("TextInput");
        fields[0].props.onChangeText("제목");
        fields[1].props.onChangeText("설명");
        fields[3].props.onChangeText("20");
      });
      await act(async () => card(h.tree, "작성 완료").props.onPress());
      expect(createErrand).toHaveBeenCalledTimes(1);
      expect(uploadErrandPhoto.mock.calls.map(call => call.slice(0, 3))).toEqual([
        ["15", assets[0], { requestId: "photo-1" }],
        ["15", assets[1], { requestId: "photo-2" }],
      ]);
      expect(h.router.back).not.toHaveBeenCalled();
      expect(h.alerts.mock.calls.at(-1).join(" ")).toMatch(/게시글은 등록/);
      expect(h.tree.root.findAllByType("TextInput")[0].props.editable).toBe(false);
      expect(
        h.tree.root.findByProps({ accessibilityLabel: "AI 초안 사진 변경" }).props.disabled
      ).toBe(true);
      expect(
        h.tree.root.findByProps({ accessibilityLabel: "사진 첨부 모두 지우기" }).props.disabled
      ).toBe(true);
      let retry;
      await act(async () => {
        retry = card(h.tree, "작성 완료").props.onPress();
        card(h.tree, "작성 완료").props.onPress();
      });
      expect(createErrand).toHaveBeenCalledTimes(1);
      expect(uploadErrandPhoto).toHaveBeenCalledTimes(3);
      expect(uploadErrandPhoto.mock.calls[2]).toEqual(uploadErrandPhoto.mock.calls[1]);
      expect(h.alerts).toHaveBeenCalledTimes(1);
      expect(h.router.back).not.toHaveBeenCalled();
      await act(async () => {
        attached.resolve({ id: "2" });
        await retry;
      });
      expect(h.alerts.mock.calls.at(-1)[0]).toMatch(/작성 완료/);
    } finally {
      await h.dispose();
    }
  }
);
const workflowOf = (extra = {}) => ({
  errandId: "15",
  workflowStatus: "IN_PROGRESS",
  requesterId: 3,
  performerId: 1,
  currentAction: null,
  permissions: {
    canRequestCompletion: false,
    canRequestCancellation: false,
    canRespond: false,
    canSubmitOpinion: false,
    canResolveReview: false,
  },
  ...extra,
});
const pressLabel = (h, label) =>
  act(async () => h.tree.root.findByProps({ accessibilityLabel: label }).props.onPress());

test.each([false, true])("only uploads the remaining errand photos (clear all: %s)", async all => {
  const createErrand = jest.fn(async () => 15);
  const uploadErrandPhoto = jest.fn(async () => ({ id: "5" }));
  const h = await mount("app/features/(tabs)/errands-write.js", {
    createErrand,
    uploadErrandPhoto,
  });
  const assets = [1, 2, 3].map(index => ({
    uri: `file:///${index}.png`,
    mimeType: "image/png",
    fileSize: 100,
    width: 100,
    height: 100,
  }));
  try {
    h.launchImageLibraryAsync.mockResolvedValueOnce({ canceled: false, assets });
    await pressLabel(h, "AI 초안 사진 선택");
    await act(async () => {
      const fields = h.tree.root.findAllByType("TextInput");
      fields[0].props.onChangeText("제목");
      fields[1].props.onChangeText("직접 쓴 본문");
      fields[3].props.onChangeText("20");
    });
    await pressLabel(h, "AI에 보낼 사진 2");
    await pressLabel(h, all ? "사진 첨부 모두 지우기" : "2번 사진 빼기");
    expect(h.tree.root.findAllByType("TextInput")[1].props.value).toBe("직접 쓴 본문");
    await act(async () => card(h.tree, "작성 완료").props.onPress());
    expect(createErrand).toHaveBeenCalledTimes(1);
    expect(uploadErrandPhoto.mock.calls.map(call => call[1])).toEqual(
      all ? [] : [assets[0], assets[2]]
    );
  } finally {
    await h.dispose();
  }
});

test("applicant_retry_reuses_request_id_and_success_offers_withdrawal", async () => {
  let applied = false;
  let failOnce = true;
  const createRequestId = jest.fn().mockReturnValueOnce("request-1").mockReturnValue("request-2");
  const applyToErrand = jest.fn(async () => {
    if (failOnce) {
      failOnce = false;
      throw new Error("offline");
    }
    applied = true;
    return { id: "7", errandId: "15", status: "APPLIED" };
  });
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15, { requesterId: 3, performerId: null }),
      listMyErrandApplications: async () =>
        applicationPage(applied ? [{ id: "7", errandId: "15", status: "APPLIED" }] : []),
      applyToErrand,
      createRequestId,
    },
    { id: "15" }
  );
  try {
    await pressLabel(h, "심부름 도움 신청");
    expect(texts(h.tree)).toContain("offline");
    await pressLabel(h, "심부름 도움 신청");
    expect(applyToErrand.mock.calls.map(([, body]) => body.requestId)).toEqual([
      "request-1",
      "request-1",
    ]);
    expect(h.tree.root.findByProps({ accessibilityLabel: "심부름 신청 취소" })).toBeDefined();
  } finally {
    await h.dispose();
  }
});

test("owner_selects_an_applicant_only_after_confirmation", async () => {
  const selectErrandApplication = jest.fn(async () => workflowOf());
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15),
      listErrandApplications: async (_errandId, { page }) =>
        page === 0
          ? applicationPage(
              [{ id: "8", errandId: "15", nickname: "철회한 사람", status: "WITHDRAWN" }],
              0,
              2
            )
          : applicationPage(
              [{ id: "7", errandId: "15", nickname: "도우미", status: "APPLIED" }],
              1,
              2
            ),
      selectErrandApplication,
    },
    { id: "15" }
  );
  try {
    expect(texts(h.tree)).toContain("도우미");
    expect(texts(h.tree)).not.toContain("철회한 사람");
    await pressLabel(h, "도우미 선정");
    expect(selectErrandApplication).not.toHaveBeenCalled();
    await pressLabel(h, "도우미 선정 확인");
    expect(selectErrandApplication).toHaveBeenCalledWith("15", "7", "token");
  } finally {
    await h.dispose();
  }
});

test("performer_sees_only_permitted_actions_and_requests_completion", async () => {
  const requestErrandCompletion = jest.fn(async () =>
    workflowOf({ workflowStatus: "COMPLETION_PENDING" })
  );
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15, { requesterId: 3, performerId: 1, status: "IN_PROGRESS" }),
      getErrandWorkflow: async () =>
        workflowOf({
          permissions: { ...workflowOf().permissions, canRequestCompletion: true },
        }),
      requestErrandCompletion,
    },
    { id: "15" }
  );
  try {
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "취소 요청" })).toHaveLength(0);
    await pressLabel(h, "완료 요청");
    expect(requestErrandCompletion).toHaveBeenCalledWith("15", { requestId: "request-1" }, "token");
  } finally {
    await h.dispose();
  }
});

test("requester_disagreement_requires_a_reason_and_agreement_sends_agree", async () => {
  const respondToErrandAction = jest.fn(async () => workflowOf({ workflowStatus: "COMPLETED" }));
  const pending = workflowOf({
    workflowStatus: "COMPLETION_PENDING",
    currentAction: { id: 5, kind: "COMPLETION", status: "PENDING", reason: "전달했어요" },
    permissions: { ...workflowOf().permissions, canRespond: true },
  });
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15, { requesterId: 1, performerId: 2, status: "IN_PROGRESS" }),
      getErrandWorkflow: async () => pending,
      respondToErrandAction,
    },
    { id: "15" }
  );
  try {
    expect(texts(h.tree).join(" ")).toContain("전달했어요");
    await pressLabel(h, "이견 있어요");
    expect(h.tree.root.findByProps({ accessibilityLabel: "이견 보내기" }).props.disabled).toBe(
      true
    );
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "이견 사유" }).props.onChangeText("못 받았어요")
    );
    await pressLabel(h, "이견 보내기");
    expect(respondToErrandAction).toHaveBeenLastCalledWith(
      "15",
      5,
      { decision: "DISAGREE", reason: "못 받았어요" },
      "token"
    );
  } finally {
    await h.dispose();
  }

  const agree = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15, { requesterId: 1, performerId: 2, status: "IN_PROGRESS" }),
      getErrandWorkflow: async () => pending,
      respondToErrandAction,
    },
    { id: "15" }
  );
  try {
    await pressLabel(agree, "완료 확인");
    expect(respondToErrandAction).toHaveBeenLastCalledWith("15", 5, { decision: "AGREE" }, "token");
  } finally {
    await agree.dispose();
  }
});

test("non_party_cannot_act_on_an_errand_in_progress", async () => {
  const getErrandWorkflow = jest.fn();
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15, { requesterId: 3, performerId: 4, status: "IN_PROGRESS" }),
      getErrandWorkflow,
    },
    { id: "15" }
  );
  try {
    expect(texts(h.tree)).toContain("진행중");
    expect(getErrandWorkflow).not.toHaveBeenCalled();
  } finally {
    await h.dispose();
  }
});

test("review_opinion_reuses_request_id_for_same_text_and_renews_it_after_edit", async () => {
  let ids = 0;
  const createRequestId = jest.fn(() => `request-${++ids}`);
  const submitErrandActionOpinion = jest.fn(async () => {
    throw new Error("offline");
  });
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15, { requesterId: 1, performerId: 2, status: "IN_PROGRESS" }),
      getErrandWorkflow: async () =>
        workflowOf({
          workflowStatus: "UNDER_REVIEW",
          currentAction: { id: 5, kind: "COMPLETION", status: "ESCALATED" },
          permissions: { ...workflowOf().permissions, canSubmitOpinion: true },
        }),
      listErrandActionOpinions: async (_errandId, _actionId, { page }) =>
        page === 0
          ? applicationPage([], 0, 2)
          : applicationPage([{ id: "1", content: "상대 의견입니다" }], 1, 2),
      submitErrandActionOpinion,
      createRequestId,
    },
    { id: "15" }
  );
  try {
    const write = text =>
      act(async () =>
        h.tree.root.findByProps({ accessibilityLabel: "검토 의견" }).props.onChangeText(text)
      );
    expect(texts(h.tree)).toContain("운영자가 검토하고 있어요");
    expect(texts(h.tree)).toContain("상대 의견입니다");
    expect(
      h.tree.root.findByType("ScrollView").findByProps({ accessibilityLabel: "검토 의견 보내기" })
    ).toBeDefined();
    expect(h.tree.root.findByProps({ accessibilityLabel: "검토 의견 보내기" }).props.disabled).toBe(
      true
    );
    await write("받은 물건 사진 첨부해요");
    await pressLabel(h, "검토 의견 보내기");
    await pressLabel(h, "검토 의견 보내기");
    await write("받은 물건 사진을 다시 확인해 주세요");
    await pressLabel(h, "검토 의견 보내기");
    expect(
      submitErrandActionOpinion.mock.calls.map(([, actionId, body]) => [actionId, body])
    ).toEqual([
      [5, { requestId: "request-1", content: "받은 물건 사진 첨부해요" }],
      [5, { requestId: "request-1", content: "받은 물건 사진 첨부해요" }],
      [5, { requestId: "request-2", content: "받은 물건 사진을 다시 확인해 주세요" }],
    ]);
  } finally {
    await h.dispose();
  }
});

test("party_without_opinion_permission_sees_review_without_input", async () => {
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15, { requesterId: 1, performerId: 2, status: "IN_PROGRESS" }),
      getErrandWorkflow: async () =>
        workflowOf({
          workflowStatus: "UNDER_REVIEW",
          currentAction: { id: 5, kind: "CANCELLATION", status: "ESCALATED" },
        }),
      listErrandActionOpinions: async () => applicationPage([]),
    },
    { id: "15" }
  );
  try {
    expect(texts(h.tree)).toContain("운영자가 검토하고 있어요");
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "검토 의견" })).toHaveLength(0);
  } finally {
    await h.dispose();
  }
});

test("applied_tab_lists_my_applications_and_opens_the_errand_not_the_application", async () => {
  const listMyErrandApplications = jest.fn(async () =>
    applicationPage([
      { id: "7", errandId: "15", errandTitle: "물 가져다 주세요", status: "APPLIED" },
      { id: "8", errandId: "16", errandTitle: "책 반납", status: "REJECTED" },
    ])
  );
  const h = await mount(
    "app/features/mypage/myerrand.js",
    {
      listMyErrandsHistory: async () => page([]),
      listMyErrands: async () => page([]),
      listMyErrandApplications,
    },
    { tab: "applied" }
  );
  try {
    expect(listMyErrandApplications).toHaveBeenCalledWith(
      { page: 0, size: 20 },
      "token",
      expect.anything()
    );
    expect(ids(h.tree)).toEqual(["7", "8"]);
    expect(texts(h.tree)).toContain("선정 대기");
    await act(async () => card(h.tree, "선정 안 됨").props.onPress());
    expect(ids(h.tree)).toEqual(["8"]);
    await act(async () => card(h.tree, "책 반납").props.onPress());
    expect(h.router.navigate).toHaveBeenCalledWith({
      pathname: "/features/(tabs)/errand-detail",
      params: { id: "16" },
    });
  } finally {
    await h.dispose();
  }
});

test("a matching application on a later page can be withdrawn", async () => {
  const withdrawErrandApplication = jest.fn(async () => ({ status: "WITHDRAWN" }));
  const listMyErrandApplications = jest.fn(async ({ page }) =>
    page === 0
      ? applicationPage([], 0, 3)
      : applicationPage([{ id: "7", errandId: "15", status: "APPLIED" }], 1, 3)
  );
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15, { requesterId: 3, performerId: null }),
      listMyErrandApplications,
      withdrawErrandApplication,
    },
    { id: "15" }
  );
  try {
    expect(listMyErrandApplications.mock.calls.map(([query]) => query.page)).toEqual([0, 1]);
    await pressLabel(h, "심부름 신청 취소");
    expect(withdrawErrandApplication).toHaveBeenCalledWith("15", "7", "token");
  } finally {
    await h.dispose();
  }
});

test.each([true, false])(
  "owner cancellation before selection follows server permission (%s)",
  async allowed => {
    let status = "MATCHING";
    const getErrandWorkflow = async () =>
      workflowOf({
        workflowStatus: status,
        permissions: {
          ...workflowOf().permissions,
          canRequestCancellation: allowed && status === "MATCHING",
        },
      });
    const requestErrandCancellation = jest.fn(async () => {
      status = "CANCELLED";
      return getErrandWorkflow();
    });
    const h = await mount(
      "app/features/(tabs)/errand-detail.js",
      {
        getErrand: async () => errand(15, { performerId: null, status }),
        listErrandApplications: async () => applicationPage([]),
        getErrandWorkflow,
        requestErrandCancellation,
      },
      { id: "15" }
    );
    try {
      expect(h.tree.root.findAllByProps({ accessibilityLabel: "취소 요청" })).toHaveLength(
        allowed ? 1 : 0
      );
      if (allowed) {
        await pressLabel(h, "취소 요청");
        await act(async () =>
          h.tree.root
            .findByProps({ accessibilityLabel: "취소 사유" })
            .props.onChangeText("일정 변경")
        );
        await pressLabel(h, "취소 요청 보내기");
        expect(requestErrandCancellation).toHaveBeenCalledWith(
          "15",
          { requestId: "request-1", reason: "일정 변경" },
          "token"
        );
        expect(texts(h.tree)).toContain("취소된 심부름이에요");
        expect(h.tree.root.findAllByProps({ accessibilityLabel: "심부름 삭제" })).toHaveLength(0);
      }
    } finally {
      await h.dispose();
    }
  }
);

test("an expired response reloads the detail and shows the review form", async () => {
  const getErrand = jest.fn(async () =>
    errand(15, { requesterId: 1, performerId: 2, status: "IN_PROGRESS" })
  );
  const getErrandWorkflow = jest
    .fn()
    .mockResolvedValueOnce(
      workflowOf({
        workflowStatus: "COMPLETION_PENDING",
        currentAction: { id: 5, kind: "COMPLETION", status: "PENDING" },
        permissions: { ...workflowOf().permissions, canRespond: true },
      })
    )
    .mockResolvedValue(
      workflowOf({
        workflowStatus: "UNDER_REVIEW",
        currentAction: { id: 5, kind: "COMPLETION", status: "ESCALATED" },
        permissions: { ...workflowOf().permissions, canSubmitOpinion: true },
      })
    );
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand,
      getErrandWorkflow,
      listErrandActionOpinions: async () => applicationPage([]),
      respondToErrandAction: async () => {
        throw Object.assign(new Error("검토 이관"), {
          status: 409,
          data: { code: "ERRAND_REVIEW_REQUIRED" },
        });
      },
    },
    { id: "15" }
  );
  try {
    await pressLabel(h, "완료 확인");
    expect(getErrand).toHaveBeenCalledTimes(2);
    expect(getErrandWorkflow).toHaveBeenCalledTimes(2);
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "완료 확인" })).toHaveLength(0);
    expect(h.tree.root.findByProps({ accessibilityLabel: "검토 의견" })).toBeDefined();
  } finally {
    await h.dispose();
  }
});

const photoOf = id => ({ id, url: `/api/errands/15/photos/${id}`, contentType: "image/jpeg" });
const pickedImage = (extra = {}) => ({
  canceled: false,
  assets: [
    {
      uri: "blob:new",
      mimeType: "image/jpeg",
      fileSize: 1024,
      width: 800,
      height: 600,
      file: { type: "image/jpeg", size: 1024 },
      ...extra,
    },
  ],
});

test("detail_shows_only_this_errands_photos_with_authenticated_source", async () => {
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () =>
        errand(15, {
          requesterId: 3,
          photos: [photoOf(1), photoOf(2), { id: 9, url: "/api/errands/99/photos/9" }],
        }),
      listMyErrandApplications: async () => applicationPage([]),
    },
    { id: "15" }
  );
  try {
    const hero = () => h.tree.root.findByProps({ accessibilityLabel: "심부름 사진" });
    expect(hero().props.source).toEqual({ uri: "/api/errands/15/photos/1" });
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "사진 3번 보기" })).toHaveLength(0);
    await pressLabel(h, "사진 2번 보기");
    expect(hero().props.source).toEqual({ uri: "/api/errands/15/photos/2" });
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "사진 추가" })).toHaveLength(0);
  } finally {
    await h.dispose();
  }
});

test("owner_photo_upload_retries_with_the_same_request_id_then_reloads", async () => {
  let ids = 0;
  let attempts = 0;
  const getErrand = jest.fn(async () => errand(15));
  const uploadErrandPhoto = jest.fn(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error("업로드 실패");
    return photoOf(3);
  });
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand,
      listErrandApplications: async () => applicationPage([]),
      uploadErrandPhoto,
      createRequestId: () => `request-${++ids}`,
    },
    { id: "15" }
  );
  try {
    h.launchImageLibraryAsync.mockResolvedValue(pickedImage());
    await pressLabel(h, "사진 추가");
    expect(texts(h.tree)).toContain("업로드 실패");
    expect(h.tree.root.findAllByProps({ accessibilityLabel: "사진 추가" })).toHaveLength(0);
    const loadsBefore = getErrand.mock.calls.length;
    await pressLabel(h, "사진 다시 올리기");
    expect(uploadErrandPhoto.mock.calls.map(([id, , body]) => [id, body.requestId])).toEqual([
      ["15", "request-1"],
      ["15", "request-1"],
    ]);
    expect(getErrand.mock.calls.length).toBeGreaterThan(loadsBefore);
  } finally {
    await h.dispose();
  }
});

test("invalid_photo_is_rejected_before_upload_and_full_errand_hides_add", async () => {
  const uploadErrandPhoto = jest.fn();
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15),
      listErrandApplications: async () => applicationPage([]),
      uploadErrandPhoto,
    },
    { id: "15" }
  );
  try {
    h.launchImageLibraryAsync.mockResolvedValue(
      pickedImage({ mimeType: "image/gif", file: { type: "image/gif", size: 1024 } })
    );
    await pressLabel(h, "사진 추가");
    expect(uploadErrandPhoto).not.toHaveBeenCalled();
    expect(texts(h.tree).join(" ")).toContain("JPEG 또는 PNG");
  } finally {
    await h.dispose();
  }

  const full = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15, { photos: [1, 2, 3, 4, 5].map(photoOf) }),
      listErrandApplications: async () => applicationPage([]),
    },
    { id: "15" }
  );
  try {
    expect(texts(full.tree).flat().join("")).toContain("사진 5/5");
    expect(full.tree.root.findAllByProps({ accessibilityLabel: "사진 추가" })).toHaveLength(0);
  } finally {
    await full.dispose();
  }
});

test("owner_photo_delete_requires_confirmation", async () => {
  const deleteErrandPhoto = jest.fn(async () => null);
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15, { photos: [photoOf(1)] }),
      listErrandApplications: async () => applicationPage([]),
      deleteErrandPhoto,
    },
    { id: "15" }
  );
  try {
    await pressLabel(h, "사진 삭제");
    expect(deleteErrandPhoto).not.toHaveBeenCalled();
    await pressLabel(h, "사진 삭제 확인");
    expect(deleteErrandPhoto).toHaveBeenCalledWith("15", "1", "token");
  } finally {
    await h.dispose();
  }
});

test("detail_shows_author_public_profile_and_falls_back_when_unavailable", async () => {
  const getPublicProfile = jest.fn(async id => ({
    id,
    nickname: "작성자 닉네임",
    tier: "실버",
    completedErrandCount: 4,
  }));
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15, { requesterId: 3, performerId: null }),
      listMyErrandApplications: async () => applicationPage([]),
      getPublicProfile,
    },
    { id: "15" }
  );
  try {
    expect(getPublicProfile).toHaveBeenCalledWith(3, { size: 1 }, "token", expect.anything());
    expect(texts(h.tree)).toContain("작성자 닉네임");
    expect(texts(h.tree)).toContain("실버 · 심부름 4건 완료");
  } finally {
    await h.dispose();
  }

  const failed = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15, { requesterId: 3, performerId: null }),
      listMyErrandApplications: async () => applicationPage([]),
    },
    { id: "15" }
  );
  try {
    expect(texts(failed.tree)).toContain("심부름 작성자");
    expect(texts(failed.tree)).toContain("프로필 정보 준비 중");
    expect(texts(failed.tree)).toContain("심부름 15");
  } finally {
    await failed.dispose();
  }
});

test("photo picker failures appear on the detail screen and selecting again is possible", async () => {
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    { getErrand: async () => errand(15), listErrandApplications: async () => applicationPage([]) },
    { id: "15" }
  );
  try {
    h.launchImageLibraryAsync.mockRejectedValueOnce(new Error("사진 선택 실패"));
    await pressLabel(h, "사진 추가");
    expect(texts(h.tree)).toContain("사진 선택 실패");
    expect(h.tree.root.findByProps({ accessibilityLabel: "사진 추가" }).props.disabled).toBe(false);
  } finally {
    await h.dispose();
  }
});

test("web picker releases invalid selections and selections returned after leaving the detail", async () => {
  const revokeObjectURL = jest.fn();
  const uploadErrandPhoto = jest.fn();
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15),
      listErrandApplications: async () => applicationPage([]),
      uploadErrandPhoto,
    },
    { id: "15" },
    "web",
    { URL: { revokeObjectURL } }
  );
  const selection = deferred();
  h.launchImageLibraryAsync
    .mockResolvedValueOnce(pickedImage({ uri: "blob:invalid", height: 0 }))
    .mockReturnValueOnce(selection.promise);
  try {
    await pressLabel(h, "사진 추가");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:invalid");
    expect(texts(h.tree).join(" ")).toContain("해상도를 확인할 수 있는");
    await act(async () => {
      h.tree.root.findByProps({ accessibilityLabel: "사진 추가" }).props.onPress();
    });
  } finally {
    await h.dispose();
  }
  await act(async () => selection.resolve(pickedImage({ uri: "blob:late" })));
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:late");
  expect(uploadErrandPhoto).not.toHaveBeenCalled();
});

test("web photo object URLs are released when a displayed photo is removed", async () => {
  const revokeObjectURL = jest.fn();
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand: async () => errand(15, { requesterId: 3, photos: [photoOf(1)] }),
      listMyErrandApplications: async () => applicationPage([]),
      getErrandPhotoSource: async () => ({ uri: "blob:displayed" }),
    },
    { id: "15" },
    "web",
    { URL: { revokeObjectURL } }
  );
  try {
    expect(h.tree.root.findByProps({ accessibilityLabel: "심부름 사진" }).props.source.uri).toBe(
      "blob:displayed"
    );
  } finally {
    await h.dispose();
  }
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:displayed");
});

test("grid_filters_real_boards_with_colliding_ids_and_opens_the_matching_detail", async () => {
  const lost = {
    id: "15",
    title: "검은 지갑",
    type: "LOST",
    status: "SEARCHING",
    createdAt: "2026-12-02T00:00:00Z",
  };
  const h = await mount("app/features/(tabs)/lost-found.js", {
    listErrands: async () => page([errand(15)]),
    listLostItems: async () => [lost],
  });
  try {
    const list = () => h.tree.root.findByType("FlatList");
    expect(list().props.numColumns).toBe(2);
    expect(list().props.data.map(item => item.board)).toEqual(["lost", "errand"]);
    expect(list().props.data.map(list().props.keyExtractor)).toEqual(["lost-15", "errand-15"]);
    await act(async () => card(h.tree, "검은 지갑").props.onPress());
    expect(h.router.push).toHaveBeenLastCalledWith({
      pathname: "/features/lost-found/detail",
      params: { id: "15" },
    });
    await act(async () => card(h.tree, "심부름 15").props.onPress());
    expect(h.router.push).toHaveBeenLastCalledWith({
      pathname: "/features/(tabs)/errand-detail",
      params: { id: "15" },
    });
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "분실물" }).props.onPress()
    );
    expect(list().props.data.map(item => item.board)).toEqual(["lost"]);
    expect(
      h.tree.root.findByProps({ accessibilityLabel: "분실물" }).props.accessibilityState.selected
    ).toBe(true);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "심부름" }).props.onPress()
    );
    expect(list().props.data.map(item => item.board)).toEqual(["errand"]);
  } finally {
    await h.dispose();
  }
});

test("lost_search_filters_titles_and_locations_and_clearing_restores_the_list", async () => {
  const h = await mount("app/features/(tabs)/lost-found.js", {
    listErrands: async () => page([]),
    listLostItems: async () => [
      { id: "1", title: "지갑", type: "LOST", location: "도서관", status: "SEARCHING" },
      { id: "2", title: "이어폰", type: "FOUND", location: "본관", status: "KEEPING" },
    ],
  });
  try {
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "심부름 검색" }).props.onChangeText("도서관")
    );
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "심부름 검색" }).props.onSubmitEditing()
    );
    expect(ids(h.tree)).toEqual(["1"]);
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "검색어 지우기" }).props.onPress()
    );
    expect(ids(h.tree)).toEqual(["1", "2"]);
  } finally {
    await h.dispose();
  }
});

test("switching_boards_ignores_the_previous_request_and_an_unavailable_lost_feed", async () => {
  const old = deferred();
  const listLostItems = jest.fn(() => old.promise);
  const h = await mount("app/features/(tabs)/lost-found.js", {
    listErrands: async () => page([errand(2)]),
    listLostItems,
  });
  try {
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "심부름" }).props.onPress()
    );
    expect(ids(h.tree)).toEqual(["2"]);
    expect(listLostItems).toHaveBeenCalledTimes(1);
    await act(async () => old.resolve([{ id: "1", title: "늦은 분실물", type: "LOST" }]));
    expect(ids(h.tree)).toEqual(["2"]);
  } finally {
    old.resolve([]);
    await h.dispose();
  }
});

test("switching to empty errands clears a displayed lost-feed error", async () => {
  const listErrands = jest.fn(async () => page([]));
  const listLostItems = jest.fn().mockRejectedValue(new Error("분실물 응답 실패"));
  const h = await mount("app/features/(tabs)/lost-found.js", { listErrands, listLostItems });
  try {
    expect(texts(h.tree)).toContain("분실물 응답 실패");
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "심부름" }).props.onPress()
    );
    expect(texts(h.tree)).toContain("아직 등록된 게시글이 없어요");
    expect(texts(h.tree)).not.toContain("분실물 응답 실패");
    expect(
      h.tree.root.findAllByProps({ accessibilityLabel: "심부름 목록 다시 불러오기" })
    ).toHaveLength(0);
    expect(listErrands).toHaveBeenCalledTimes(2);
    expect(listLostItems).toHaveBeenCalledTimes(1);
  } finally {
    await h.dispose();
  }
});

test("retrying errands on the same board preserves a pending lost-feed error", async () => {
  const listErrands = jest
    .fn()
    .mockRejectedValueOnce(new Error("심부름 응답 실패"))
    .mockResolvedValue(page([]));
  const listLostItems = jest
    .fn()
    .mockRejectedValueOnce(new Error("분실물 응답 실패"))
    .mockResolvedValue([]);
  const h = await mount("app/features/(tabs)/lost-found.js", { listErrands, listLostItems });
  try {
    const retry = () =>
      h.tree.root.findByProps({ accessibilityLabel: "심부름 목록 다시 불러오기" }).props.onPress();
    expect(texts(h.tree)).toContain("심부름 응답 실패");
    await act(async () => retry());
    expect(texts(h.tree)).toContain("분실물 응답 실패");
    expect(listLostItems).toHaveBeenCalledTimes(1);
    await act(async () => retry());
    expect(texts(h.tree)).toContain("아직 등록된 게시글이 없어요");
    expect(listErrands).toHaveBeenCalledTimes(2);
    expect(listLostItems).toHaveBeenCalledTimes(2);
  } finally {
    await h.dispose();
  }
});

test("retrying failed errands keeps lost items and resumes errand pagination", async () => {
  const listErrands = jest
    .fn()
    .mockRejectedValueOnce(new Error("심부름 응답 실패"))
    .mockImplementation(async ({ page: number }) => page([errand(number + 1)], number, 2));
  const listLostItems = jest.fn(async () => [{ id: "9", title: "지갑", type: "LOST" }]);
  const h = await mount("app/features/(tabs)/lost-found.js", { listErrands, listLostItems });
  try {
    const retryLabel = "일부 게시글을 불러오지 못했습니다. 다시 시도";
    expect(ids(h.tree)).toEqual(["9"]);
    await act(async () => card(h.tree, retryLabel).props.onPress());
    expect(listLostItems).toHaveBeenCalledTimes(1);
    expect(ids(h.tree)).toEqual(["1"]);
    expect(texts(h.tree)).not.toContain(retryLabel);
    await act(async () => h.tree.root.findByType("FlatList").props.onEndReached());
    expect(listErrands.mock.calls.map(([query]) => query.page)).toEqual([0, 0, 1]);
    expect(ids(h.tree).sort()).toEqual(["1", "2", "9"]);
    expect(listLostItems).toHaveBeenCalledTimes(1);
  } finally {
    await h.dispose();
  }
});

test("a lost-feed error leaves errands visible and their next page available", async () => {
  const listLostItems = jest
    .fn()
    .mockRejectedValueOnce(new Error("분실물 응답 실패"))
    .mockResolvedValue([{ id: "9", title: "지갑", type: "LOST" }]);
  const listErrands = jest.fn(async ({ page: number }) => page([errand(number + 1)], number, 2));
  const h = await mount("app/features/(tabs)/lost-found.js", {
    listErrands,
    listLostItems,
  });
  try {
    expect(ids(h.tree)).toEqual(["1"]);
    const retryLabel = "일부 게시글을 불러오지 못했습니다. 다시 시도";
    expect(texts(h.tree)).toContain(retryLabel);
    await act(async () => h.tree.root.findByType("FlatList").props.onEndReached());
    expect(ids(h.tree)).toEqual(["1", "2"]);
    expect(texts(h.tree)).toContain(retryLabel);
    await act(async () => card(h.tree, retryLabel).props.onPress());
    expect(ids(h.tree)).toEqual(["1", "2", "9"]);
    expect(listErrands).toHaveBeenCalledTimes(2);
    expect(texts(h.tree)).not.toContain(retryLabel);
  } finally {
    await h.dispose();
  }
});

test("opening the errands section replaces the previous board and search", async () => {
  const listErrands = jest.fn(async () => page([errand(2)]));
  const h = await mount(
    "app/features/(tabs)/lost-found.js",
    { listErrands, listLostItems: async () => [{ id: "1", title: "지갑", type: "LOST" }] },
    { board: "lost", q: "지갑" }
  );
  try {
    expect(ids(h.tree)).toEqual(["1"]);
    expect(listErrands).not.toHaveBeenCalled();
    await h.params({ board: "errand" });
    expect(ids(h.tree)).toEqual(["2"]);
    expect(listErrands.mock.calls.at(-1)[0].keyword).toBeUndefined();
    expect(h.tree.root.findByProps({ accessibilityLabel: "심부름 검색" }).props.value).toBe("");
    const search = h.tree.root.findByProps({ accessibilityLabel: "심부름 검색" });
    await act(async () => search.props.onChangeText("%20"));
    await act(async () => search.props.onSubmitEditing());
    expect(listErrands.mock.calls.at(-1)[0].keyword).toBe("%20");
  } finally {
    await h.dispose();
  }
});

test("registration_tab_opens_each_existing_registration_form", async () => {
  const h = await mount("app/features/(tabs)/register.js", {});
  try {
    await act(async () => card(h.tree, "심부름 등록").props.onPress());
    expect(h.router.push).toHaveBeenLastCalledWith("/features/(tabs)/errands-write");
    await act(async () => card(h.tree, "분실물·습득물 등록").props.onPress());
    expect(h.router.push).toHaveBeenLastCalledWith("/features/lost-found/write");
  } finally {
    await h.dispose();
  }
});

test("owner confirms random selection and can retry a failed selection", async () => {
  const randomMatchErrand = jest
    .fn()
    .mockRejectedValueOnce(new Error("후보가 없습니다."))
    .mockResolvedValueOnce({ errandId: "15", performerId: "2", newlyMatched: false });
  const getErrand = jest.fn(async () => errand(15));
  const h = await mount(
    "app/features/(tabs)/errand-detail.js",
    {
      getErrand,
      listErrandApplications: async () =>
        applicationPage([{ id: "7", errandId: "15", nickname: "도우미", status: "APPLIED" }]),
      randomMatchErrand,
    },
    { id: "15" }
  );
  try {
    await pressLabel(h, "무작위로 선정");
    expect(randomMatchErrand).not.toHaveBeenCalled();
    await pressLabel(h, "무작위 선정 취소");
    expect(randomMatchErrand).not.toHaveBeenCalled();
    await pressLabel(h, "무작위로 선정");
    await pressLabel(h, "무작위 선정 확인");
    expect(texts(h.tree)).toContain("후보가 없습니다.");
    await pressLabel(h, "무작위 선정 확인");
    expect(randomMatchErrand).toHaveBeenCalledTimes(2);
    expect(randomMatchErrand).toHaveBeenLastCalledWith("15", "token");
    expect(getErrand.mock.calls.length).toBeGreaterThan(1);
  } finally {
    await h.dispose();
  }
});

test.each(["COMPLETION", "CANCELLATION"])(
  "parties can request review of a pending %s action",
  async kind => {
    const flight = deferred();
    const requestErrandReview = jest
      .fn()
      .mockRejectedValueOnce(new Error("서버 연결 실패"))
      .mockReturnValueOnce(flight.promise);
    const pending = workflowOf({
      workflowStatus: kind === "COMPLETION" ? "COMPLETION_PENDING" : "CANCELLATION_PENDING",
      currentAction: { id: 5, kind, status: "PENDING" },
      permissions: { ...workflowOf().permissions, canRespond: false },
    });
    let serverWorkflow = pending;
    const h = await mount(
      "app/features/(tabs)/errand-detail.js",
      {
        getErrand: async () => errand(15, { status: "IN_PROGRESS" }),
        getErrandWorkflow: async () => serverWorkflow,
        listErrandActionOpinions: async () => applicationPage([]),
        requestErrandReview,
      },
      { id: "15" }
    );
    try {
      await pressLabel(h, "운영자 검토 요청");
      expect(requestErrandReview).not.toHaveBeenCalled();
      expect(
        h.tree.root.findByProps({ accessibilityLabel: "운영자 검토 요청 보내기" }).props.disabled
      ).toBe(true);
      await act(async () =>
        h.tree.root
          .findByProps({ accessibilityLabel: "검토 요청 사유" })
          .props.onChangeText(" 확인이 필요해요 ")
      );
      await pressLabel(h, "운영자 검토 요청 보내기");
      expect(texts(h.tree)).toContain("서버 연결 실패");
      expect(h.tree.root.findByProps({ accessibilityLabel: "검토 요청 사유" }).props.value).toBe(
        " 확인이 필요해요 "
      );
      let sending;
      await act(async () => {
        const submit = h.tree.root.findByProps({ accessibilityLabel: "운영자 검토 요청 보내기" });
        sending = submit.props.onPress();
        submit.props.onPress();
      });
      expect(requestErrandReview).toHaveBeenCalledTimes(2);
      expect(requestErrandReview).toHaveBeenLastCalledWith(
        "15",
        5,
        { reason: "확인이 필요해요" },
        "token"
      );
      await act(async () => {
        serverWorkflow = workflowOf({
          workflowStatus: "UNDER_REVIEW",
          currentAction: {
            id: 5,
            kind,
            status: "ESCALATED",
            reviewRequestedBy: 1,
            reviewReason: "확인이 필요해요",
          },
        });
        flight.resolve(serverWorkflow);
        await sending;
      });
      expect(texts(h.tree)).toContain("운영자가 검토하고 있어요");
      expect(h.tree.root.findAllByProps({ accessibilityLabel: "검토 요청 사유" })).toHaveLength(0);
    } finally {
      await h.dispose();
    }
  }
);

test.each(["IN_PROGRESS", "UNDER_REVIEW", "COMPLETED", "CANCELLED"])(
  "review request is hidden outside a pending completion or cancellation (%s)",
  async workflowStatus => {
    const h = await mount(
      "app/features/(tabs)/errand-detail.js",
      {
        getErrand: async () => errand(15, { status: "IN_PROGRESS" }),
        getErrandWorkflow: async () => workflowOf({ workflowStatus }),
      },
      { id: "15" }
    );
    try {
      expect(h.tree.root.findAllByProps({ accessibilityLabel: "운영자 검토 요청" })).toHaveLength(
        0
      );
    } finally {
      await h.dispose();
    }
  }
);

test.each([
  { reviewRequestedBy: 2, reviewReason: "상대 사유" },
  { reviewRequestedBy: null, reviewReason: null },
  { reviewRequestedBy: 1, reviewReason: "이전에 보낸 다른 사유" },
])(
  "existing review preserves unrecorded reason and lets it be sent as an opinion (%j)",
  async receipt => {
    const flight = deferred();
    const requestErrandReview = jest.fn(() => flight.promise);
    const submitErrandActionOpinion = jest
      .fn()
      .mockRejectedValueOnce(new Error("의견 전송 실패"))
      .mockResolvedValueOnce({ id: "9", content: "내 검토 사유" });
    const getErrand = jest.fn(async () => errand(15, { requesterId: 1, status: "IN_PROGRESS" }));
    const h = await mount(
      "app/features/(tabs)/errand-detail.js",
      {
        getErrand,
        getErrandWorkflow: async () =>
          workflowOf({
            workflowStatus: "COMPLETION_PENDING",
            currentAction: { id: 5, kind: "COMPLETION", status: "PENDING" },
          }),
        requestErrandReview,
        listErrandActionOpinions: async () => applicationPage([]),
        submitErrandActionOpinion,
      },
      { id: "15" }
    );
    try {
      await pressLabel(h, "운영자 검토 요청");
      await act(async () =>
        h.tree.root
          .findByProps({ accessibilityLabel: "검토 요청 사유" })
          .props.onChangeText("내 검토 사유")
      );
      let sending;
      await act(async () => {
        sending = h.tree.root
          .findByProps({ accessibilityLabel: "운영자 검토 요청 보내기" })
          .props.onPress();
      });
      await act(async () => {
        flight.resolve(
          workflowOf({
            workflowStatus: "UNDER_REVIEW",
            currentAction: { id: 5, kind: "COMPLETION", status: "ESCALATED", ...receipt },
            permissions: { ...workflowOf().permissions, canSubmitOpinion: true },
          })
        );
        await sending;
      });
      expect(getErrand).toHaveBeenCalledTimes(1);
      expect(h.tree.root.findByProps({ accessibilityLabel: "검토 의견" }).props.value).toBe(
        "내 검토 사유"
      );
      expect(submitErrandActionOpinion).not.toHaveBeenCalled();
      await pressLabel(h, "검토 의견 보내기");
      expect(h.tree.root.findByProps({ accessibilityLabel: "검토 의견" }).props.value).toBe(
        "내 검토 사유"
      );
      await pressLabel(h, "검토 의견 보내기");
      expect(submitErrandActionOpinion).toHaveBeenLastCalledWith(
        "15",
        5,
        { requestId: "request-1", content: "내 검토 사유" },
        "token"
      );
      expect(h.tree.root.findByProps({ accessibilityLabel: "검토 의견" }).props.value).toBe("");
    } finally {
      await h.dispose();
    }
  }
);

test("uncertain errand creation locks resubmission and links to my errands", async () => {
  const createErrand = jest.fn(async () => {
    throw Object.assign(new Error("응답 시간 초과"), { code: "REQUEST_TIMEOUT", status: 0 });
  });
  const h = await mount("app/features/(tabs)/errands-write.js", { createErrand });
  try {
    await act(async () => {
      const fields = h.tree.root.findAllByType("TextInput");
      fields[0].props.onChangeText("제목");
      fields[1].props.onChangeText("설명");
      fields[3].props.onChangeText("20");
    });
    const submit = card(h.tree, "작성 완료").props.onPress;
    await act(async () => submit());
    expect(card(h.tree, "작성 완료").props.disabled).toBe(true);
    expect(h.tree.root.findByProps({ accessibilityLabel: "제목" }).props.editable).toBe(false);
    await act(async () => submit());
    expect(createErrand).toHaveBeenCalledTimes(1);
    await pressLabel(h, "내 심부름에서 등록 결과 확인");
    expect(h.router.replace).toHaveBeenCalledWith("/features/mypage/myerrand");
  } finally {
    await h.dispose();
  }
});
