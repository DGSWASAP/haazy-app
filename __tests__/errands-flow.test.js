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

async function mount(file, api, initialParams = {}) {
  let params = initialParams;
  const router = { push: jest.fn(), navigate: jest.fn(), back: jest.fn(), canGoBack: () => true };
  const alerts = jest.fn();
  const launchImageLibraryAsync = jest.fn();
  const { getErrandRole } = createLoader()("src/services/api/errand/errandApi.js");
  const load = createLoader({
    "react-native": {
      ...Object.fromEntries(
        [
          "Text",
          "View",
          "Pressable",
          "TextInput",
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
      StyleSheet: { create: styles => styles },
      Platform: { OS: "ios", select: values => values.ios || values.default },
      useWindowDimensions: () => ({ width: 390, height: 844 }),
      Alert: { alert: alerts },
    },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "expo-router": {
      useRouter: () => router,
      useLocalSearchParams: () => params,
      useFocusEffect: callback => React.useEffect(callback, [callback]),
    },
    "expo-image-picker": { launchImageLibraryAsync },
    "../../../src/services/session": { getAccessToken: async () => "token" },
    "@services/session": { getAccessToken: async () => "token" },
    "../../../src/services/api/errand/errandApi": api,
    "@services/api/errand/errandApi": { ...api, getErrandRole },
    "@services/api/mypageApi": {
      getMyErrandsHistory: async (...args) => (await api.listMyErrandsHistory(...args)).content,
      getMyErrands: async (...args) => (await api.listMyErrands(...args)).content,
    },
    "@/providers/CurrentUserProvider": { useCurrentUser: () => ({ profile: { id: 1 } }) },
  });
  const Screen = load(file).default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(Screen));
  });
  return {
    tree,
    router,
    alerts,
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

test("late_search_page_is_ignored_and_duplicate_load_more_merges_once", async () => {
  const old = deferred(),
    more = deferred();
  const listErrands = jest.fn(({ keyword, page: number }) =>
    !keyword ? old.promise : number === 1 ? more.promise : Promise.resolve(page([errand(2)], 0, 2))
  );
  const h = await mount("app/features/(tabs)/errands.js", { listErrands });
  try {
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "심부름 검색 열기" }).props.onPress()
    );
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
  const h = await mount("app/features/(tabs)/errands.js", { listErrands });
  try {
    await act(async () => h.tree.root.findByType("FlatList").props.onEndReached());
    await act(async () =>
      h.tree.root.findByProps({ accessibilityLabel: "심부름 검색 열기" }).props.onPress()
    );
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

test.each(["FUTURE_STATUS", "__proto__", "constructor"])(
  "unknown_errand_status_is_not_reported_as_recruiting (%s)",
  async status => {
    const h = await mount("app/features/(tabs)/errands.js", {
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
  const h = await mount("app/features/(tabs)/errands.js", {
    listErrands: async () => page([errand(15, { createdAt: undefined })]),
  });
  try {
    expect(texts(h.tree)).not.toContain("방금 전");
  } finally {
    await h.dispose();
  }
});

test("errand_photo_picker_previews_one_image_and_keeps_it_when_selection_is_canceled", async () => {
  const h = await mount("app/features/(tabs)/errands-write.js", {});
  const uri = "file:///photo.jpg";
  h.launchImageLibraryAsync
    .mockResolvedValueOnce({ canceled: false, assets: [{ uri }] })
    .mockResolvedValueOnce({ canceled: true, assets: null });
  try {
    const press = label =>
      act(async () => h.tree.root.findByProps({ accessibilityLabel: label }).props.onPress());

    await press("사진 선택");
    expect(h.launchImageLibraryAsync).toHaveBeenCalledWith({ mediaTypes: ["images"] });
    expect(h.tree.root.findByType("Image").props.source.uri).toBe(uri);
    expect(texts(h.tree)).toContain("미리보기용 사진은 게시물에 저장되지 않아요.");

    await press("사진 변경");
    expect(h.tree.root.findByType("Image").props.source.uri).toBe(uri);

    await press("선택한 사진 제거");
    expect(h.tree.root.findAllByType("Image")).toHaveLength(0);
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
    expect(h.tree.root.findByProps({ accessibilityLabel: "심부름 도움 신청" }).props.disabled).toBe(
      true
    );
  } finally {
    old.resolve(errand(15));
    await h.dispose();
  }
});

test("create_uses_JWT_author_and_prevents_duplicate_submission", async () => {
  const saved = deferred();
  const createErrand = jest.fn(() => saved.promise);
  const h = await mount("app/features/(tabs)/errands-write.js", { createErrand });
  try {
    const fields = h.tree.root.findAllByType("TextInput");
    await act(async () => {
      fields[0].props.onChangeText("제목");
      fields[1].props.onChangeText("설명");
      fields[2].props.onChangeText("20");
    });
    const submit = card(h.tree, "작성 완료");
    let first;
    await act(async () => {
      first = submit.props.onPress();
      submit.props.onPress();
    });
    expect(createErrand).toHaveBeenCalledTimes(1);
    expect(createErrand.mock.calls[0][0]).not.toHaveProperty("requesterId");
    await act(async () => {
      saved.resolve(15);
      await first;
    });
    expect(h.alerts.mock.calls.at(-1)[0]).toBe("작성 완료");
  } finally {
    saved.resolve(15);
    await h.dispose();
  }
});
