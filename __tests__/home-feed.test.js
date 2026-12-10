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
  const recommendErrand = jest.fn();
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
    "expo-image-picker": {},
    "@services/requestId": {},
    "@services/api/errand/errandApi": {
      getErrandPhotoSource: async url => ({ uri: `https://fixture.invalid${url}` }),
    },
    "../../services/api/errand/errandApi": {
      getErrandPhotos: item => item?.photos ?? [],
      recommendErrand,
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
      token: "token",
      userId: 7,
      community,
      onCommunityChange,
      searchQuery,
      onSearchQueryChange,
      onOpen,
      onCompose,
      hasMore: true,
      onLoadMore,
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
    const home = root.findByProps({ accessibilityLabel: "홈" });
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
    timing.mockClear();
    await act(async () => matching.props.onPress());
    expect(matching.props.accessibilityState.selected).toBe(true);
    expect(root.findAllByType("RandomMatchIcon").some(icon => icon.props.width === 27)).toBe(true);
    expect(timing.mock.calls.map(([, config]) => config.toValue)).toEqual([48, 21, 0]);
    expect(timing.mock.calls.every(([, config]) => config.duration === 300)).toBe(true);

    const button = label => root.findByProps({ accessibilityLabel: label });
    expect(recommendErrand).not.toHaveBeenCalled();
    let finishDraw;
    recommendErrand.mockReturnValueOnce(
      new Promise(resolve => {
        finishDraw = resolve;
      })
    );
    await act(async () => {
      const draw = button("심부름 뽑기").props.onPress;
      draw();
      draw();
    });
    expect(recommendErrand).toHaveBeenCalledTimes(1);
    expect(button("심부름 뽑는 중").props.disabled).toBe(true);
    expect(recommendErrand).toHaveBeenCalledWith(7, "token", expect.any(AbortSignal));

    await act(async () => finishDraw(previews.errands.items[0]));
    await act(async () => button("책 가져다주세요, 1,000P, 모집중").props.onPress());
    expect(push).toHaveBeenLastCalledWith({
      pathname: "/features/(tabs)/errand-detail",
      params: { id: "1" },
    });
    push.mockClear();

    recommendErrand.mockResolvedValueOnce(null);
    await act(async () => button("다시 뽑기").props.onPress());
    expect(root.findByProps({ accessibilityLiveRegion: "polite" }).props.children).toBe(
      "지금 신청할 수 있는 심부름이 없어요."
    );
    recommendErrand.mockRejectedValueOnce(new Error("offline"));
    await act(async () => button("다시 뽑기").props.onPress());
    expect(root.findByProps({ accessibilityRole: "alert" }).props.children).toBe(
      "심부름을 불러오지 못했어요. 다시 시도해주세요."
    );

    recommendErrand.mockReturnValueOnce(
      new Promise(resolve => {
        finishDraw = resolve;
      })
    );
    await act(async () => {
      button("다시 뽑기").props.onPress();
    });
    const signal = recommendErrand.mock.lastCall[2];

    timing.mockClear();
    await act(async () => home.props.onPress());
    expect(timing.mock.calls.map(([, config]) => config.toValue)).toEqual([0, 0, -18]);
    expect(signal.aborted).toBe(true);
    await act(async () => finishDraw(previews.errands.items[0]));

    timing.mockClear();
    await act(async () => setReduceMotion(true));
    await act(async () => matching.props.onPress());
    expect(matching.props.accessibilityState.selected).toBe(true);
    expect(timing).not.toHaveBeenCalled();
    const indicator = root
      .findAllByType("Animated.View")
      .find(view => view.props.pointerEvents === "none");
    expect(indicator.props.style[1].transform[0].translateX.value).toBe(48);
    await act(async () => home.props.onPress());
    expect(root.findByType("FlatList").props.data).toEqual([]);
    expect(root.findByType("FlatList").props.onEndReached).toBeUndefined();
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
    await act(async () =>
      root.findByProps({ accessibilityLabel: "새 게시글 쓰기" }).props.onPress()
    );
    expect(onCompose).toHaveBeenCalledTimes(1);
    await act(async () => root.findByProps({ accessibilityLabel: "홈 검색" }).props.onPress());
    await act(async () => header.props.onLayout({ nativeEvent: { layout: { height: 140 } } }));
    expect(root.findByType("FlatList").props.contentContainerStyle).toContainEqual({
      paddingTop: 140,
    });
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
  } finally {
    if (tree) await act(async () => tree.unmount());
    jest.useRealTimers();
  }
});
