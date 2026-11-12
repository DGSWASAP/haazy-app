const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

const pending = () => {
  let resolve;
  const promise = new Promise(done => {
    resolve = done;
  });
  return { promise, resolve };
};
const lostItem = (id, extra = {}) => ({
  id: String(id),
  authorId: 1,
  categoryId: 9,
  type: "LOST",
  status: "SEARCHING",
  title: `물건 ${id}`,
  content: "검은색 지갑입니다.",
  location: "본관 1층",
  occurredDate: "2026-11-07",
  occurredTime: "15:30:00",
  characteristics: "모서리에 흠집",
  createdAt: "2026-11-07T00:00:00Z",
  updatedAt: "2026-11-07T00:00:00Z",
  ...extra,
});
const categories = [
  { id: 9, name: "지갑" },
  { id: 12, name: "전자기기" },
];

async function mount(file, api, initialParams = {}, scheme = "light") {
  let params = initialParams,
    focused = true;
  const router = {
    push: jest.fn(),
    replace: jest.fn(),
    navigate: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
  };
  const alerts = jest.fn();
  const load = createLoader({
    "expo-image-picker": { launchImageLibraryAsync: jest.fn() },
    "../services/session": { subscribeSession: () => () => {} },
    "react-native": {
      ...Object.fromEntries(
        [
          "View",
          "Text",
          "TextInput",
          "Pressable",
          "ScrollView",
          "KeyboardAvoidingView",
          "TouchableOpacity",
          "ActivityIndicator",
          "Image",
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
            : props.ListEmptyComponent
        ),
      StyleSheet: { create: styles => styles },
      Platform: { OS: "ios", select: values => values.ios || values.default },
      useColorScheme: () => scheme,
      useWindowDimensions: () => ({ width: 390, height: 844 }),
      Dimensions: { get: () => ({ width: 390, height: 844 }) },
      Alert: { alert: alerts },
    },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
    "@expo/vector-icons/Ionicons": { default: "Ionicons", __esModule: true },
    "expo-router": {
      useRouter: () => router,
      useLocalSearchParams: () => params,
      // The test explicitly rerenders on focus change.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      useFocusEffect: callback =>
        React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
    },
    "../../services/api/lostFound/lostFoundApi": {
      getLostCategories: async () => categories,
      ...api,
    },
    "../../providers/CurrentUserProvider": {
      useCurrentUser: () => ({ profile: { id: 1, nickname: "내별명" } }),
    },
    "../../services/session": { getAccessToken: async () => "token-a" },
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
    async params(value) {
      params = value;
      await act(async () => tree.update(React.createElement(Screen)));
    },
    async focus(value) {
      focused = value;
      await act(async () => tree.update(React.createElement(Screen)));
    },
    async dispose() {
      await act(async () => tree.unmount());
    },
  };
}
const field = (h, label) =>
  h.tree.root.findAllByType("TextInput").find(node => node.props.accessibilityLabel === label);
const button = (h, label) =>
  h.tree.root.findAllByType("Pressable").find(node => node.props.accessibilityLabel === label);
const ids = h => h.tree.root.findByType("FlatList").props.data.map(item => item.id);
const texts = h => h.tree.root.findAllByType("Text").map(node => node.props.children);

test("lost_list_filters_real_types_and_routes_with_only_the_item_id", async () => {
  const h = await mount("src/screens/lostFound/LostFoundScreen.js", {
    listLostItems: async () => [lostItem(15), lostItem(16, { type: "FOUND", status: "KEEPING" })],
  });
  try {
    expect(ids(h)).toEqual(["15", "16"]);
    await act(async () => button(h, "습득물").props.onPress());
    expect(ids(h)).toEqual(["16"]);
    await act(async () => button(h, "물건 16 게시글 보기").props.onPress());
    expect(h.router.push).toHaveBeenCalledWith({
      pathname: "/features/lost-found/detail",
      params: { id: "16" },
    });
    await act(async () => button(h, "분실물·습득물 등록").props.onPress());
    expect(h.router.push).toHaveBeenCalledWith("/features/lost-found/write");
  } finally {
    await h.dispose();
  }
});

test.each(["LOST", "FOUND"])(
  "lost_editor_uses_real_category_and_saves_required_fields_once (%s)",
  async type => {
    const response = pending(),
      createLostItem = jest.fn(() => response.promise);
    const h = await mount("src/screens/lostFound/LostItemEditorScreen.js", { createLostItem });
    try {
      await act(async () => {
        if (type === "FOUND") button(h, "습득물").props.onPress();
        button(h, "전자기기").props.onPress();
        field(h, "제목").props.onChangeText("이어폰");
        field(h, "설명").props.onChangeText("흰색 이어폰입니다.");
        field(h, "장소").props.onChangeText("본관 3층");
        field(h, "날짜").props.onChangeText("2026-11-07");
        field(h, "시간").props.onChangeText("15:30");
      });
      const save = button(h, "게시글 저장");
      let saving;
      await act(async () => {
        saving = save.props.onPress();
        save.props.onPress();
      });
      expect(createLostItem).toHaveBeenCalledTimes(1);
      expect(createLostItem.mock.calls[0]).toEqual([
        {
          type,
          categoryId: 12,
          title: "이어폰",
          content: "흰색 이어폰입니다.",
          location: "본관 3층",
          occurredDate: "2026-11-07",
          occurredTime: "15:30",
          characteristics: "",
        },
        "token-a",
      ]);
      expect(h.router.replace).not.toHaveBeenCalled();
      await act(async () => {
        response.resolve(lostItem(20, { type, categoryId: 12 }));
        await saving;
      });
      expect(h.router.replace).toHaveBeenCalledWith({
        pathname: "/features/lost-found/detail",
        params: { id: "20" },
      });
    } finally {
      response.resolve(lostItem(20));
      await h.dispose();
    }
  }
);

test("failed_lost_save_preserves_draft_and_does_not_navigate", async () => {
  const h = await mount(
    "src/screens/lostFound/LostItemEditorScreen.js",
    {
      getLostItem: async () => lostItem(15),
      updateLostItem: async () => {
        throw new Error("offline");
      },
    },
    { id: "15" }
  );
  try {
    await act(async () => field(h, "제목").props.onChangeText("바꾼 제목"));
    await act(async () => button(h, "게시글 저장").props.onPress());
    expect(field(h, "제목").props.value).toBe("바꾼 제목");
    expect(field(h, "장소").props.value).toBe("본관 1층");
    expect(field(h, "날짜").props.value).toBe("2026-11-07");
    expect(
      texts(h).some(
        (_, index) => h.tree.root.findAllByType("Text")[index].props.accessibilityRole === "alert"
      )
    ).toBe(true);
    expect(h.router.replace).not.toHaveBeenCalled();
  } finally {
    await h.dispose();
  }
});

test("other_authors_cannot_edit_or_complete_and_own_delete_waits_for_server", async () => {
  const updateLostItem = jest.fn();
  const editor = await mount(
    "src/screens/lostFound/LostItemEditorScreen.js",
    { getLostItem: async () => lostItem(15, { authorId: 2 }), updateLostItem },
    { id: "15" }
  );
  try {
    expect(button(editor, "게시글 저장").props.disabled).toBe(true);
    expect(updateLostItem).not.toHaveBeenCalled();
  } finally {
    await editor.dispose();
  }
  const deletion = pending(),
    deleteLostItem = jest.fn(() => deletion.promise);
  const h = await mount(
    "src/screens/lostFound/LostItemDetailScreen.js",
    { getLostItem: async () => lostItem(15), deleteLostItem },
    { id: "15" }
  );
  try {
    expect(button(h, "찾았어요 (준비 중)").props.disabled).toBe(true);
    await act(async () => button(h, "게시글 삭제").props.onPress());
    const confirm = h.alerts.mock.calls.at(-1)[2].find(button => button.text === "삭제");
    let deleting;
    await act(async () => {
      deleting = confirm.onPress();
    });
    expect(h.router.replace).not.toHaveBeenCalled();
    await act(async () => {
      deletion.resolve(null);
      await deleting;
    });
    expect(deleteLostItem).toHaveBeenCalledWith("15", "token-a");
    expect(h.router.replace).toHaveBeenCalledWith("/features/(tabs)/lost-found");
  } finally {
    deletion.resolve(null);
    await h.dispose();
  }
});

test("an_old_items_pending_save_cannot_navigate_or_overwrite_the_new_editor", async () => {
  const response = pending();
  const h = await mount(
    "src/screens/lostFound/LostItemEditorScreen.js",
    { getLostItem: async id => lostItem(id), updateLostItem: () => response.promise },
    { id: "15" }
  );
  try {
    let saving;
    await act(async () => {
      saving = button(h, "게시글 저장").props.onPress();
    });
    await h.params({ id: "16" });
    await act(async () => {
      response.resolve(lostItem(15));
      await saving;
    });
    expect(field(h, "제목").props.value).toBe("물건 16");
    expect(h.router.replace).not.toHaveBeenCalled();
  } finally {
    response.resolve(lostItem(15));
    await h.dispose();
  }
});

test("failed_lost_delete_keeps_item_and_cancel_does_not_contact_server", async () => {
  let failed = true;
  const deleteLostItem = jest.fn(async () => {
    if (failed) throw new Error("권한 확인 실패");
    return null;
  });
  const h = await mount(
    "src/screens/lostFound/LostItemDetailScreen.js",
    { getLostItem: async () => lostItem(15), deleteLostItem },
    { id: "15" }
  );
  try {
    await act(async () => button(h, "게시글 삭제").props.onPress());
    h.alerts.mock.calls
      .at(-1)[2]
      .find(button => button.text === "취소")
      .onPress?.();
    expect(deleteLostItem).not.toHaveBeenCalled();
    await act(async () => {
      button(h, "게시글 삭제").props.onPress();
      await h.alerts.mock.calls
        .at(-1)[2]
        .find(button => button.text === "삭제")
        .onPress();
    });
    expect(texts(h)).toContain("물건 15");
    expect(h.router.replace).not.toHaveBeenCalled();
    failed = false;
    await act(async () => {
      button(h, "게시글 삭제").props.onPress();
      await h.alerts.mock.calls
        .at(-1)[2]
        .find(button => button.text === "삭제")
        .onPress();
    });
    expect(h.router.replace).toHaveBeenCalledWith("/features/(tabs)/lost-found");
  } finally {
    await h.dispose();
  }
});

test("lost_list_ignores_a_result_after_blur_and_reloads_on_return", async () => {
  const first = pending();
  const listLostItems = jest
    .fn()
    .mockImplementationOnce(() => first.promise)
    .mockResolvedValue([lostItem(16)]);
  const h = await mount("src/screens/lostFound/LostFoundScreen.js", { listLostItems });
  try {
    await h.focus(false);
    await act(async () => first.resolve([lostItem(15)]));
    expect(ids(h)).toEqual([]);
    await h.focus(true);
    expect(ids(h)).toEqual(["16"]);
  } finally {
    first.resolve([]);
    await h.dispose();
  }
});

test("dark_mode_form_text_and_labels_remain_readable_on_the_editor_surface", async () => {
  const h = await mount("src/screens/lostFound/LostItemEditorScreen.js", {}, {}, "dark");
  const flatten = value =>
    Object.assign({}, ...[value].flat(Infinity).filter(part => part && typeof part === "object"));
  const luminance = color => {
    const rgb = color
      .slice(1)
      .match(/../g)
      .map(channel => parseInt(channel, 16) / 255);
    const linear = rgb.map(value =>
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    );
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  };
  try {
    const background = luminance(
      flatten(h.tree.root.findByType("SafeAreaView").props.style).backgroundColor
    );
    for (const node of [
      field(h, "제목"),
      h.tree.root.findAllByType("Text").find(node => node.props.children === "제목"),
    ]) {
      const foreground = luminance(flatten(node.props.style).color);
      expect(
        (Math.max(background, foreground) + 0.05) / (Math.min(background, foreground) + 0.05)
      ).toBeGreaterThanOrEqual(4.5);
    }
  } finally {
    await h.dispose();
  }
});

test("returning_to_the_same_editor_keeps_unsaved_draft_and_category", async () => {
  const h = await mount("src/screens/lostFound/LostItemEditorScreen.js", {});
  try {
    await act(async () => {
      field(h, "제목").props.onChangeText("저장하지 않은 초안");
      button(h, "전자기기").props.onPress();
    });
    await h.focus(false);
    await h.focus(true);
    expect(field(h, "제목").props.value).toBe("저장하지 않은 초안");
    expect(button(h, "전자기기").props.accessibilityState.checked).toBe(true);
  } finally {
    await h.dispose();
  }
});
