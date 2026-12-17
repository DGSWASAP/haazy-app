/* global test, expect, jest */
const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

test("home switches community modes, searches, and opens existing detail routes", async () => {
  jest.useFakeTimers();
  const push = jest.fn();
  const navigate = jest.fn();
  const onOpen = jest.fn();
  const onCompose = jest.fn();
  const onLoadMore = jest.fn();
  const onCommunityApproach = jest.fn();
  let reduceMotion = false;
  const reduceMotionListeners = new Set();
  function setReduceMotion(enabled) {
    reduceMotion = enabled;
    reduceMotionListeners.forEach(listener => listener(enabled));
  }
  const timing = jest.fn((offset, { toValue }) => ({
    start(onEnd) {
      offset.setValue(toValue);
      onEnd?.({ finished: true });
    },
    stop() {},
  }));
  const previews = {
    errands: {
      items: [
        {
          id: "1",
          title: "책 가져다주세요",
          status: "MATCHING",
          price: 1000,
          photos: [{ id: "11", url: "/api/errands/1/photos/11" }],
        },
        { id: "2", title: "완료된 심부름", status: "COMPLETED", price: 2000 },
        { id: "5", title: "진행중인 심부름", status: "IN_PROGRESS", price: 3000 },
      ],
      loading: false,
      error: "",
    },
    lost: {
      items: [
        {
          id: "3",
          title: "지갑 찾아주세요",
          type: "LOST",
          status: "SEARCHING",
          location: "도서관",
          photos: [{ id: "31", url: "/lost/items/3/photos/31" }],
        },
        { id: "4", title: "찾은 지갑", type: "LOST", status: "COMPLETED" },
      ],
      loading: false,
      error: "",
    },
    refresh: jest.fn(),
  };
  const mocks = {
    "../../providers/CurrentUserProvider": { useIdentityRevision: () => 1 },
    "expo-image-picker": {},
    "@services/requestId": {},
    "@services/api/errand/errandApi": {
      getErrandPhotoSource: async url => ({ uri: `https://fixture.invalid${url}` }),
    },
    "../../services/api/lostFound/lostFoundApi": {
      getLostPhoto: async () => ({
        bytes: Uint8Array.of(116, 101, 115, 116),
        type: "image/jpeg",
        size: 4,
      }),
    },
    "react-native": {
      View: "View",
      Text: "Text",
      Image: "Image",
      Pressable: "Pressable",
      ScrollView: "ScrollView",
      TextInput: "TextInput",
      ActivityIndicator: "ActivityIndicator",
      AppState: { currentState: "active", addEventListener: () => ({ remove: () => {} }) },
      Platform: { OS: "ios" },
      useColorScheme: () => "light",
      StyleSheet: {
        create: value => value,
        absoluteFill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
      },
      AccessibilityInfo: {
        isReduceMotionEnabled: async () => reduceMotion,
        addEventListener: (_, listener) => {
          reduceMotionListeners.add(listener);
          return { remove: () => reduceMotionListeners.delete(listener) };
        },
      },
      Animated: {
        View: "Animated.View",
        Value: class {
          constructor(value) {
            this.setValue(value);
          }
          setValue(value) {
            this.value = value;
          }
          interpolate() {
            return this.value;
          }
        },
        add: (offset, shift) => ({ offset, shift }),
        multiply: (offset, scale) => ({ offset, scale }),
        timing,
      },
      Easing: { bezier: jest.fn(), back: jest.fn(), in: jest.fn(), out: jest.fn() },
      FlatList: props =>
        React.createElement(
          "FlatList",
          props,
          React.createElement("ListHeader", null, props.ListHeaderComponent),
          props.ListEmptyComponent,
          props.ListFooterComponent
        ),
    },
    "expo-router": {
      useRouter: () => ({ push, navigate }),
      useFocusEffect: callback => React.useEffect(callback, [callback]),
    },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "@callstack/liquid-glass": {
      LiquidGlassView: "LiquidGlassView",
      isLiquidGlassSupported: true,
    },
    "../../../assets/images/figma/rmicon.svg": "RandomMatchIcon",
    "../../hooks/useHomePreviews": { __esModule: true, default: () => previews },
    "./ErrandCarousel": { __esModule: true, default: "ErrandCarousel" },
    "./HomeHighlights": { __esModule: true, default: "HomeHighlights" },
    "../community/PostCard": { __esModule: true, default: "PostCard" },
  };
  const load = createLoader(mocks, {
    FileReader: class {
      readAsDataURL() {
        this.result = "data:image/jpeg;base64,dGVzdA==";
        this.onload();
      }
    },
  });
  const HomeFeed = load("src/components/home/HomeFeed.js").default;
  const posts = [{ id: "10", title: "도서관 이야기", body: "안녕하세요", name: "친구" }];
  function Home() {
    const [community, onCommunityChange] = React.useState("highlights");
    const [searchQuery, onSearchQueryChange] = React.useState(null);
    return React.createElement(HomeFeed, {
      posts,
      community,
      onCommunityChange,
      searchQuery,
      onSearchQueryChange,
      onOpen,
      onCompose,
      hasMore: true,
      onLoadMore,
      onCommunityApproach,
      canCompose: true,
      onRefresh() {},
    });
  }
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(Home));
    });
    const root = tree.root;
    const header = root
      .findAllByType("View")
      .find(view => view.props.pointerEvents === "box-none" && view.props.onLayout);
    expect(header.props.style).toMatchObject({ position: "absolute", top: 0 });
    expect(header.props.style.backgroundColor).toBeUndefined();
    const matching = root.findByProps({ accessibilityLabel: "랜덤 매칭" });
    expect(root.findAllByType("LiquidGlassView")).toHaveLength(1);
    expect(timing).not.toHaveBeenCalled();
    const hints = () =>
      root.findAllByProps({
        accessibilityLabel: "초록색 점은 모집 중, 노란색 점은 거래 협의 중이에요.",
      });
    expect(hints()).toHaveLength(1);
    const touchSurface = root.findAllByType("View").find(view => view.props.onTouchStartCapture);
    await act(async () => jest.advanceTimersByTime(9999));
    expect(hints()[0].props.accessibilityElementsHidden).toBe(true);
    await act(async () => jest.advanceTimersByTime(1));
    expect(hints()[0].props.accessibilityElementsHidden).toBe(false);
    expect(timing.mock.calls.at(-1)[1]).toMatchObject({ toValue: 1, duration: 200 });
    await act(async () => touchSurface.props.onTouchStartCapture());
    expect(hints()[0].props.accessibilityElementsHidden).toBe(true);
    expect(timing.mock.calls.at(-1)[1]).toMatchObject({ toValue: 0.5, duration: 200 });
    await act(async () => jest.advanceTimersByTime(10000));
    expect(hints()[0].props.accessibilityElementsHidden).toBe(true);
    await act(async () => touchSurface.props.onTouchEndCapture({ nativeEvent: { touches: [] } }));
    await act(async () => jest.advanceTimersByTime(10000));
    expect(hints()[0].props.accessibilityElementsHidden).toBe(false);
    await act(async () => {
      matching.props.onPress();
      matching.props.onPress();
    });
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith("/features/random-matching");
    push.mockClear();

    expect(root.findByType("FlatList").props.data).toEqual([]);
    expect(root.findByType("FlatList").props.onEndReached).toBeUndefined();
    const section = root
      .findAllByType("View")
      .find(node => node.props.onLayout && node.props.collapsable === false);
    const scroll = y =>
      root.findByType("FlatList").props.onScroll({
        nativeEvent: { contentOffset: { y }, layoutMeasurement: { height: 720 } },
      });
    await act(async () => section.props.onLayout({ nativeEvent: { layout: { y: 1460 } } }));
    await act(async () => scroll(50));
    expect(onCommunityApproach).not.toHaveBeenCalled();
    await act(async () => scroll(860));
    expect(onCommunityApproach).toHaveBeenCalledTimes(1);
    await act(async () => section.props.onLayout({ nativeEvent: { layout: { y: 480 } } }));
    expect(onCommunityApproach).toHaveBeenCalledTimes(2);
    expect(root.findByType("ErrandCarousel").props.items.map(item => item.id)).toEqual(["1"]);
    const thumbnail = label => root.findByProps({ accessibilityLabel: label }).findByType("Image");
    expect(thumbnail("책 가져다주세요, 1,000P, 모집중").props.source.uri).toBe(
      "https://fixture.invalid/api/errands/1/photos/11"
    );
    const lostCard = () => thumbnail("지갑 찾아주세요, 도서관 · 찾는 중");
    expect(lostCard().props.source.uri).toBe("data:image/jpeg;base64,dGVzdA==");
    const fallback = thumbnail("진행중인 심부름, 3,000P, 진행중").props.source;
    expect(fallback).toContain("logo.png");
    await act(async () => lostCard().props.onError());
    expect(lostCard().props.source).toBe(fallback);
    expect(
      root.findAllByProps({ accessibilityLabel: "진행중인 심부름, 3,000P, 진행중" })
    ).toHaveLength(1);
    expect(
      root.findAllByProps({ accessibilityLabel: "지갑 찾아주세요, 도서관 · 찾는 중" })
    ).toHaveLength(1);
    expect(root.findAllByProps({ accessibilityLabel: "완료된 심부름, 2,000P, 완료" })).toHaveLength(
      0
    );
    for (const [label, board] of [
      ["모집중인 심부름 전체보기", "errand"],
      ["현재 찾는 분실물 전체보기", "lost"],
    ]) {
      await act(async () => root.findByProps({ accessibilityLabel: label }).props.onPress());
      expect(navigate).toHaveBeenLastCalledWith({
        pathname: "/features/(tabs)/lost-found",
        params: { board },
      });
    }
    await act(async () =>
      root.findByProps({ accessibilityLabel: "책 가져다주세요, 1,000P, 모집중" }).props.onPress()
    );
    expect(push).toHaveBeenCalledWith({
      pathname: "/features/(tabs)/errand-detail",
      params: { id: "1" },
    });
    await act(async () => setReduceMotion(false));
    timing.mockClear();
    await act(async () =>
      root.findByProps({ accessibilityLabel: "커뮤니티 피드" }).props.onPress()
    );
    expect(timing.mock.calls.map(([, config]) => config.toValue)).toEqual([48, 21, 0]);
    expect(root.findByType("FlatList").props.data).toEqual(posts);
    expect(
      root.findByType("ListHeader").findByProps({ accessibilityLabel: "새 게시글 쓰기" })
    ).toBeDefined();
    await act(async () => root.findByType("FlatList").props.onEndReached());
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    const post = root.findByType("FlatList").props.renderItem({ item: posts[0] });
    post.props.onOpen("10");
    expect(onOpen).toHaveBeenCalledWith("10");
    const near = index =>
      root.findByType("FlatList").props.renderItem({ item: posts[0], index }).props.near;
    const visible = root.findByType("FlatList").props.onViewableItemsChanged;
    expect(near(0)).toBe(true);
    expect(near(8)).toBe(false);
    await act(async () => visible({ viewableItems: [{ index: 7 }, { index: 5 }] }));
    expect(near(4)).toBe(true);
    expect(near(8)).toBe(true);
    expect(near(9)).toBe(false);
    expect(root.findByType("FlatList").props.onViewableItemsChanged).toBe(visible);
    await act(async () =>
      root.findByProps({ accessibilityLabel: "새 게시글 쓰기" }).props.onPress()
    );
    expect(onCompose).toHaveBeenCalledTimes(1);
    const list = root.findByType("FlatList");
    const beforeSearch = list.props.contentContainerStyle;
    await act(async () => root.findByProps({ accessibilityLabel: "홈 검색" }).props.onPress());
    const search = root.findByProps({ accessibilityLabel: "홈 검색어" });
    expect(search.parent).toBe(root.findByProps({ accessibilityLabel: "홈 검색 닫기" }).parent);
    expect(search.props.style.height).toBeLessThanOrEqual(search.parent.props.style.minHeight);
    expect(list.props.contentContainerStyle).toEqual(beforeSearch);
    expect(search.props.autoFocus).toBe(true);
    await act(async () =>
      root.findByProps({ accessibilityLabel: "홈 검색어" }).props.onChangeText("진행중인")
    );
    expect(root.findAllByProps({ children: "검색된 심부름이 없어요." })).toHaveLength(0);
    await act(async () =>
      root.findByProps({ accessibilityLabel: "홈 검색어" }).props.onChangeText("없는 글")
    );
    expect(root.findByType("FlatList").props.data).toEqual([]);
    expect(root.findByType("ErrandCarousel").props.items).toEqual([]);
    expect(root.findByType("FlatList").props.onEndReached).toBeUndefined();
    await act(async () =>
      root.findByProps({ accessibilityLabel: "이전 게시글 더 불러오기" }).props.onPress()
    );
    expect(onLoadMore).toHaveBeenCalledTimes(2);
    await act(async () => root.findByProps({ accessibilityLabel: "홈 검색 닫기" }).props.onPress());
    expect(root.findAllByProps({ accessibilityLabel: "홈 검색어" })).toHaveLength(0);
    expect(list.props.contentContainerStyle).toEqual(beforeSearch);
  } finally {
    if (tree) await act(async () => tree.unmount());
    jest.useRealTimers();
  }
});
