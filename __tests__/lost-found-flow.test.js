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
  { id: 87, name: "기타" },
];
const photoResponse = { bytes: Uint8Array.of(116, 101, 115, 116), type: "image/jpeg", size: 4 };

async function mount(
  file,
  api,
  initialParams = {},
  scheme = "light",
  pick = jest.fn(),
  native = {}
) {
  let params = initialParams,
    focused = true;
  const router = {
    push: jest.fn(),
    replace: jest.fn(),
    navigate: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    setParams: updates => {
      params = { ...params, ...updates };
      tree.update(React.createElement(Screen));
    },
  };
  const appStateListeners = new Set();
  const appState = {
    currentState: "active",
    addEventListener: (_, listener) => {
      appStateListeners.add(listener);
      return { remove: () => appStateListeners.delete(listener) };
    },
  };
  const alerts = jest.fn();
  const share = jest.fn(async () => ({}));
  const loadLocation = jest.fn();
  const load = createLoader(
    {
      "../../components/chat/OpenChatButton": { default: "OpenChatButton", __esModule: true },
      "./chat/SharePostToChat": { __esModule: true, default: "SharePostToChat" },
      "expo-image-picker": {
        launchImageLibraryAsync: pick,
        getPendingResultAsync: native.recover ?? (async () => null),
      },
      "expo-linking": {
        createURL: (path, { queryParams }) =>
          `haazyrn://${path}?${new URLSearchParams(queryParams)}`,
      },
      ...(native.storage ? { "@react-native-async-storage/async-storage": native.storage } : {}),
      "expo-modules-core": {
        uuid: { v4: () => "11111111-1111-4111-8111-111111111111" },
        requireOptionalNativeModule: name =>
          name === "PostAddress"
            ? (native.postAddress ?? null)
            : native.locationUnavailable
              ? null
              : {},
      },
      "../services/session": {
        subscribeSession: () => () => {},
        getSession: async () => ({ accessToken: "token-a", identityRevision: 1 }),
        withCurrentSession: async (_, apply) => apply(),
      },
      ...(api.draftRequest ? { "../api": { request: api.draftRequest } } : {}),
      "react-native": {
        ...Object.fromEntries(
          [
            "View",
            "Text",
            "TextInput",
            "Modal",
            "Pressable",
            "ScrollView",
            "KeyboardAvoidingView",
            "TouchableOpacity",
            "ActivityIndicator",
            "Image",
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
              : props.ListEmptyComponent
          ),
        AppState: appState,
        StyleSheet: { create: styles => styles },
        Platform: { OS: native.platform ?? "ios", select: values => values.ios || values.default },
        TurboModuleRegistry: { get: () => (native.pickerAvailable === false ? null : {}) },
        UIManager: { hasViewManagerConfig: () => native.pickerAvailable !== false },
        useColorScheme: () => scheme,
        useWindowDimensions: () => ({ width: 390, height: 844 }),
        Dimensions: { get: () => ({ width: 390, height: 844 }) },
        Alert: { alert: alerts },
        Share: { share },
      },
      "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
      "@expo/vector-icons": { Ionicons: "Ionicons" },
      "expo-linear-gradient": { LinearGradient: "LinearGradient" },
      get "expo-location"() {
        loadLocation();
        if (native.locationUnavailable) throw new Error("Cannot find native module 'ExpoLocation'");
        return native.location ?? {};
      },
      ...(native.picker
        ? {
            "@react-native-community/datetimepicker": native.picker,
            "../../components/DateTimeField": {
              __esModule: true,
              default: props =>
                React.createElement(load("src/components/DateTimeField.native.js").default, props),
            },
          }
        : {}),
      "@services/requestId": { createRequestId: () => "request-1" },
      "../services/requestId": {
        createRequestId: (() => {
          let next = 0;
          return () => `photo-${++next}`;
        })(),
      },
      "../../services/api/errand/errandApi": {
        listErrands: api.listErrands ?? (async () => ({ content: [], totalPages: 0 })),
        getErrandPhotos: () => [],
      },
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
        getLostPhoto: async () => photoResponse,
        listLostPage: async (...args) => ({
          items: (await api.listLostItems?.(...args)) ?? [],
          hasMore: false,
        }),
        ...api,
      },
      "../../providers/CurrentUserProvider": {
        useIdentityRevision: () => 1,
        useCurrentUser: () => ({ profile: { id: 1, nickname: "내별명" } }),
      },
      "../../services/session": { getAccessToken: async () => "token-a" },
    },
    {
      window: { alert: alerts },
      FormData,
      FileReader: class {
        readAsDataURL() {
          this.result = "data:image/jpeg;base64,dGVzdA==";
          this.onload();
        }
      },
    }
  );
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
    loadLocation,
    async params(value) {
      params = value;
      await act(async () => tree.update(React.createElement(Screen)));
    },
    async changeAppState(value) {
      await act(async () => {
        appState.currentState = value;
        for (const listener of appStateListeners) listener(value);
      });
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
  h.tree.root.findAllByType("TextInput").find(node => node.props.accessibilityLabel === label) ??
  h.tree.root.findAllByType("input").find(node => node.props["aria-label"] === label);
const button = (h, label) =>
  h.tree.root.findAllByType("Pressable").find(node => node.props.accessibilityLabel === label);
const ids = h => h.tree.root.findByType("FlatList").props.data.map(item => item.id);
const texts = h => h.tree.root.findAllByType("Text").map(node => node.props.children);

test("lost_board_tab_includes_lost_and_found_items_and_routes_with_only_the_item_id", async () => {
  const h = await mount("src/screens/lostFound/LostFoundScreen.js", {
    listLostItems: async () => [lostItem(15), lostItem(16, { type: "FOUND", status: "KEEPING" })],
  });
  try {
    const { background } = createLoader()("src/constants/theme/color.js").SEMANTIC;
    expect(h.tree.root.findAllByType("View")[0].props.style.backgroundColor).toBe(background);
    expect(h.tree.root.findByType("LinearGradient").props.colors).toEqual([
      `${background}00`,
      background,
    ]);
    expect(ids(h)).toEqual(["15", "16"]);
    await act(async () => button(h, "분실물").props.onPress());
    expect(ids(h)).toEqual(["15", "16"]);
    await act(async () => button(h, "물건 16, 습득물, 주인 찾는 중").props.onPress());
    expect(h.router.push).toHaveBeenCalledWith({
      pathname: "/features/lost-found/detail",
      params: { id: "16" },
    });
  } finally {
    await h.dispose();
  }
});

test("lost and found cards use the first attachment after the board regains focus", async () => {
  const photo = (itemId, id) => ({ id, url: `/lost/items/${itemId}/photos/${id}` });
  const getLostPhoto = jest.fn(async () => photoResponse);
  const listLostItems = jest
    .fn()
    .mockResolvedValueOnce([
      lostItem(15),
      lostItem(16, { type: "FOUND", status: "KEEPING" }),
      lostItem(17),
    ])
    .mockResolvedValueOnce([
      lostItem(15, { photos: [photo(15, "1"), photo(15, "2")] }),
      lostItem(16, { type: "FOUND", status: "KEEPING", photos: [photo(16, "3")] }),
      lostItem(17),
    ]);
  const h = await mount("src/screens/lostFound/LostFoundScreen.js", {
    listLostItems,
    getLostPhoto,
  });
  try {
    const image = label => button(h, label).findByType("Image").props.source;
    const logo = image("물건 17, 분실물, 찾는 중");
    expect(image("물건 15, 분실물, 찾는 중")).toEqual(logo);
    expect(getLostPhoto).not.toHaveBeenCalled();

    await h.focus(false);
    await h.focus(true);

    expect(getLostPhoto.mock.calls.map(([itemId, photoId]) => [itemId, photoId])).toEqual([
      ["15", "1"],
      ["16", "3"],
    ]);
    const thumbnail = { uri: "data:image/jpeg;base64,dGVzdA==" };
    expect(image("물건 15, 분실물, 찾는 중")).toEqual(thumbnail);
    expect(image("물건 16, 습득물, 주인 찾는 중")).toEqual(thumbnail);
    expect(image("물건 17, 분실물, 찾는 중")).toEqual(logo);
  } finally {
    await h.dispose();
  }
});

const createCases = [
  ["LOST", "ios", true],
  ["FOUND", "android", true],
  ["LOST", "ios", false],
  ["FOUND", "android", false],
  ["LOST", "web", false],
];
test("uncertain lost-item creation preserves draft and blocks another registration", async () => {
  const createLostItem = jest.fn(async () => {
    throw Object.assign(new Error("네트워크 오류"), { code: "NETWORK_ERROR", status: 0 });
  });
  const h = await mount(
    "app/features/(tabs)/lost-found/write.js",
    { createLostItem },
    {},
    "light",
    jest.fn(),
    { pickerAvailable: false, picker: { __esModule: true, default: "NativeDateTimePicker" } }
  );
  try {
    await act(async () => {
      field(h, "제목").props.onChangeText("지갑");
      field(h, "설명").props.onChangeText("검은 지갑");
      field(h, "장소").props.onChangeText("본관");
      field(h, "날짜").props.onChangeText("2026-11-07");
    });
    const submit = button(h, "게시글 저장").props.onPress;
    await act(async () => submit());
    expect(button(h, "게시글 저장").props.disabled).toBe(true);
    expect(field(h, "제목").props.value).toBe("지갑");
    expect(field(h, "제목").props.editable).toBe(false);
    await act(async () => submit());
    expect(createLostItem).toHaveBeenCalledTimes(1);
    await act(async () => button(h, "목록에서 등록 결과 확인").props.onPress());
    expect(h.router.replace).toHaveBeenCalledWith("/features/(tabs)/lost-found");
  } finally {
    await h.dispose();
  }
});

test.each(["LOST", "FOUND"])(
  "%s creation applies both reviewed fields and preserves the selected type and location",
  async type => {
    const draftRequest = jest.fn(async () => ({
      title: "검은 지갑",
      content: "모서리에 흠집이 있어요.",
    }));
    const pick = async () => ({
      canceled: false,
      assets: [
        { uri: "file:///wallet.png", mimeType: "image/png", fileSize: 100, width: 10, height: 10 },
      ],
    });
    const h = await mount(
      "app/features/(tabs)/lost-found/write.js",
      { draftRequest },
      {},
      "light",
      pick
    );
    const press = label => act(async () => button(h, label).props.onPress());
    try {
      if (type === "FOUND") await press("습득물");
      await act(async () => {
        field(h, "제목").props.onChangeText("직접 쓴 제목");
        field(h, "설명").props.onChangeText("직접 쓴 설명");
        field(h, "장소").props.onChangeText("본관");
      });
      await press("AI 초안 사진 선택");
      await press("초안 생성");
      await press("동의하고 생성");
      expect(draftRequest.mock.calls[0][2].query.postType).toBe(type);
      expect(field(h, "제목").props.value).toBe("직접 쓴 제목");
      expect(field(h, "설명").props.value).toBe("직접 쓴 설명");
      await press("초안 적용");
      expect(field(h, "제목").props.value).toBe("검은 지갑");
      expect(field(h, "설명").props.value).toBe("모서리에 흠집이 있어요.");
      expect(field(h, "장소").props.value).toBe("본관");
      expect(
        button(h, type === "FOUND" ? "습득물" : "분실물").props.accessibilityState.checked
      ).toBe(true);
      expect(draftRequest).toHaveBeenCalledTimes(1);
    } finally {
      await h.dispose();
    }
  }
);

test.each(["LOST", "FOUND"])(
  "%s creation uploads every selected photo and resumes after failure",
  async type => {
    const createLostItem = jest.fn(async () => lostItem(20, { type }));
    const uploadLostPhoto = jest
      .fn()
      .mockResolvedValueOnce({ id: "1" })
      .mockRejectedValueOnce(new Error("통신 오류"))
      .mockResolvedValueOnce({ id: "2" });
    const assets = [1, 2].map(index => ({
      uri: `file:///${index}.png`,
      mimeType: "image/png",
      fileSize: 100,
      width: 100,
      height: 100,
    }));
    const h = await mount(
      "app/features/(tabs)/lost-found/write.js",
      { createLostItem, uploadLostPhoto },
      {},
      "light",
      jest.fn(async () => ({ canceled: false, assets })),
      {
        pickerAvailable: false,
        picker: { __esModule: true, default: "NativeDateTimePicker" },
      }
    );
    try {
      await act(async () => button(h, "AI 초안 사진 선택").props.onPress());
      await act(async () => {
        if (type === "FOUND") button(h, "습득물").props.onPress();
        field(h, "제목").props.onChangeText("지갑");
        field(h, "설명").props.onChangeText("검은 지갑");
        field(h, "장소").props.onChangeText("본관");
        field(h, "날짜").props.onChangeText("2026-11-07");
      });
      await act(async () => button(h, "게시글 저장").props.onPress());
      expect(createLostItem).toHaveBeenCalledTimes(1);
      expect(uploadLostPhoto.mock.calls).toEqual([
        ["20", assets[0], "photo-1", "token-a"],
        ["20", assets[1], "photo-2", "token-a"],
      ]);
      expect(button(h, "사진 첨부 모두 지우기").props.disabled).toBe(true);
      expect(
        texts(h).some(value => typeof value === "string" && value.includes("게시글은 등록"))
      ).toBe(true);
      expect(h.alerts).not.toHaveBeenCalled();
      await h.focus(false);
      await h.focus(true);
      await act(async () => button(h, "게시글 저장").props.onPress());
      expect(createLostItem).toHaveBeenCalledTimes(1);
      expect(uploadLostPhoto).toHaveBeenCalledTimes(3);
      expect(uploadLostPhoto.mock.calls[2]).toEqual(uploadLostPhoto.mock.calls[1]);
      expect(h.alerts.mock.calls.at(-1)[0]).toBe("작성 완료");
    } finally {
      await h.dispose();
    }
  }
);
test.each(createCases)(
  "lost_editor_saves_required_fields_once_and_returns_after_confirmation (%s, %s, native picker: %s)",
  async (type, platform, pickerAvailable) => {
    const response = pending(),
      createLostItem = jest.fn(() => response.promise);
    const open = jest.fn();
    const picker =
      platform === "web"
        ? undefined
        : {
            __esModule: true,
            default: "NativeDateTimePicker",
            DateTimePickerAndroid: { open, dismiss: jest.fn() },
          };
    const h = await mount(
      "app/features/(tabs)/lost-found/write.js",
      { createLostItem },
      {},
      "light",
      undefined,
      {
        platform,
        picker,
        pickerAvailable,
        locationUnavailable: platform !== "web" && !pickerAvailable,
      }
    );
    try {
      await act(async () => {
        if (type === "FOUND") button(h, "습득물").props.onPress();
        expect(button(h, "전자기기")).toBeUndefined();
        expect(button(h, "기타")).toBeUndefined();
        expect(texts(h)).not.toContain("분류");
        field(h, "제목").props.onChangeText("이어폰");
        field(h, "설명").props.onChangeText("흰색 이어폰입니다.");
        field(h, "장소").props.onChangeText("본관 3층");
      });
      if (platform === "web") {
        await act(async () => {
          field(h, "날짜").props.onChange({ target: { value: "2026-11-07" } });
          field(h, "시간").props.onChange({ target: { value: "15:30" } });
        });
      } else if (!pickerAvailable) {
        await act(async () => button(h, "현재 위치 선택").props.onPress());
        expect(texts(h)).toContain("현재 위치를 확인하지 못했어요. 장소를 직접 입력해주세요.");
        expect(h.loadLocation).not.toHaveBeenCalled();
        await act(async () => {
          field(h, "날짜").props.onChangeText("2026-11-07");
          field(h, "시간").props.onChangeText("15:30");
        });
        expect(open).not.toHaveBeenCalled();
      } else {
        const selection = new Date(2026, 10, 7, 15, 30);
        for (const label of ["날짜", "시간"]) {
          await act(async () => button(h, `${label} 선택`).props.onPress());
          if (platform === "android") {
            await act(async () => open.mock.calls.at(-1)[0].onValueChange({}, selection));
          } else {
            const input = h.tree.root.findByType("NativeDateTimePicker");
            expect(input.props.themeVariant).toBe("light");
            await act(async () => input.props.onValueChange({}, selection));
            const confirm = h.tree.root
              .findAllByType("Text")
              .find(node => node.props.children === "확인");
            await act(async () => confirm.parent.props.onPress());
          }
        }
      }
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
          categoryId: 87,
          title: "이어폰",
          content: "흰색 이어폰입니다.",
          location: "본관 3층",
          occurredDate: "2026-11-07",
          occurredTime: "15:30",
          characteristics: "",
        },
        "token-a",
      ]);
      expect(button(h, "뒤로 가기").props.disabled).toBe(true);
      expect(h.router.back).not.toHaveBeenCalled();
      await act(async () => {
        response.resolve(lostItem(20, { type, categoryId: 87 }));
        await saving;
      });
      if (platform !== "web") {
        expect(h.router.back).not.toHaveBeenCalled();
        const [title, message, [confirm]] = h.alerts.mock.calls.at(-1);
        expect([title, message, confirm.text]).toEqual([
          "작성 완료",
          "게시물이 등록되었습니다.",
          "확인",
        ]);
        await act(async () => confirm.onPress());
      } else {
        expect(h.alerts).toHaveBeenCalledWith("작성 완료\n게시물이 등록되었습니다.");
      }
      expect(h.router.back).toHaveBeenCalledTimes(1);
      expect(h.router.replace).not.toHaveBeenCalled();
      await h.focus(false);
      await h.focus(true);
      expect(field(h, "제목").props.value).toBe("");
    } finally {
      response.resolve(lostItem(20));
      await h.dispose();
    }
  }
);

test("lost editor goes back to its source or to the list when opened directly", async () => {
  const h = await mount("app/features/(tabs)/lost-found/write.js", {});
  try {
    await act(async () => button(h, "뒤로 가기").props.onPress());
    expect(h.router.back).toHaveBeenCalledTimes(1);
    h.router.canGoBack.mockReturnValue(false);
    await act(async () => button(h, "뒤로 가기").props.onPress());
    expect(h.router.replace).toHaveBeenCalledWith("/features/(tabs)/lost-found");
  } finally {
    await h.dispose();
  }
});

test("saving an edit goes back to the existing detail and reloads the saved item on reopening", async () => {
  let item = lostItem(15);
  const updateLostItem = jest.fn(async () => (item = lostItem(15, { title: "서버의 제목" })));
  const h = await mount(
    "app/features/(tabs)/lost-found/write.js",
    { getLostItem: async () => item, updateLostItem },
    { id: "15" }
  );
  try {
    await act(async () => field(h, "제목").props.onChangeText("바꾼 제목"));
    await act(async () => button(h, "게시글 저장").props.onPress());
    expect(h.router.back).toHaveBeenCalledTimes(1);
    expect(h.router.replace).not.toHaveBeenCalled();
    expect(h.alerts).not.toHaveBeenCalled();
    await h.focus(false);
    await h.focus(true);
    expect(field(h, "제목").props.value).toBe("서버의 제목");
  } finally {
    await h.dispose();
  }
});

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
    expect(button(h, "찾았어요").props.disabled).toBe(false);
    expect(button(h, "게시글 삭제")).toBeUndefined();
    await act(async () => button(h, "게시글 더보기").props.onPress());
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

test.each(["LOST", "FOUND"])(
  "completion is confirmed once and preserves state on failure (%s)",
  async type => {
    const result = pending();
    const completeLostItem = jest
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockImplementation(() => result.promise);
    const h = await mount(
      "src/screens/lostFound/LostItemDetailScreen.js",
      { getLostItem: async () => lostItem(15, { type }), completeLostItem },
      { id: "15" }
    );
    const label = type === "LOST" ? "찾았어요" : "반환 완료";
    try {
      await act(async () => button(h, label).props.onPress());
      expect(completeLostItem).not.toHaveBeenCalled();
      await act(async () => button(h, "완료 확인 취소").props.onPress());
      await act(async () => button(h, label).props.onPress());
      await act(async () => button(h, "완료 처리 확인").props.onPress());
      expect(texts(h)).toContain("offline");
      let saving;
      await act(async () => {
        const confirm = button(h, "완료 처리 확인");
        saving = confirm.props.onPress();
        confirm.props.onPress();
      });
      expect(completeLostItem).toHaveBeenCalledTimes(2);
      await act(async () => {
        result.resolve(
          lostItem(15, { type, status: "COMPLETED", completedAt: "2026-11-17T12:00:00Z" })
        );
        await saving;
      });
      expect(button(h, label)).toBeUndefined();
      expect(texts(h).join(" ")).toContain(label);
      expect(h.router.replace).not.toHaveBeenCalled();
    } finally {
      result.resolve(lostItem(15));
      await h.dispose();
    }
  }
);

test("completed type is locked and other authors have no photo or completion controls", async () => {
  const editor = await mount(
    "src/screens/lostFound/LostItemEditorScreen.js",
    { getLostItem: async () => lostItem(15, { status: "COMPLETED" }) },
    { id: "15" }
  );
  expect(button(editor, "습득물").props.disabled).toBe(true);
  await editor.params({});
  expect(button(editor, "습득물").props.disabled).toBe(false);
  await editor.dispose();
  const h = await mount(
    "src/screens/lostFound/LostItemDetailScreen.js",
    { getLostItem: async () => lostItem(15, { authorId: 2 }) },
    { id: "15" }
  );
  expect(button(h, "찾았어요")).toBeUndefined();
  expect(button(h, "사진 추가")).toBeUndefined();
  await h.dispose();
});

test("failed photo upload retries the same selection and adds the photo to the gallery", async () => {
  const asset = {
    uri: "file:///photo.jpg",
    mimeType: "image/jpeg",
    fileSize: 100,
    width: 100,
    height: 100,
  };
  const pick = jest.fn(async () => ({ canceled: false, assets: [asset] }));
  const uploadLostPhoto = jest
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ id: "3", url: "/lost/items/15/photos/3" });
  const h = await mount(
    "src/screens/lostFound/LostItemDetailScreen.js",
    { getLostItem: async () => lostItem(15), uploadLostPhoto },
    { id: "15" },
    "light",
    pick
  );
  try {
    await act(async () => button(h, "사진 추가").props.onPress());
    await act(async () => button(h, "같은 사진 첨부 재시도").props.onPress());
    expect(pick).toHaveBeenCalledTimes(1);
    expect(uploadLostPhoto).toHaveBeenCalledTimes(2);
    expect(uploadLostPhoto.mock.calls[0].slice(0, 4)).toEqual(
      uploadLostPhoto.mock.calls[1].slice(0, 4)
    );
    expect(h.tree.root.findAllByType("Image")).toHaveLength(1);
    expect(button(h, "사진 1 삭제")).toBeDefined();
    expect(button(h, "같은 사진 첨부 재시도")).toBeUndefined();
    expect(button(h, "사진 추가").props.disabled).toBe(false);
  } finally {
    await h.dispose();
  }
});

test("gallery displays authenticated photos, enforces five and confirms deletion once", async () => {
  const deletion = pending();
  const photos = Array.from({ length: 5 }, (_, index) => ({
    id: String(index + 1),
    url: `/lost/items/15/photos/${index + 1}`,
  }));
  const deleteLostPhoto = jest.fn(() => deletion.promise);
  const h = await mount(
    "src/screens/lostFound/LostItemDetailScreen.js",
    { getLostItem: async () => lostItem(15, { photos }), deleteLostPhoto },
    { id: "15" }
  );
  try {
    expect(h.tree.root.findAllByType("Image")).toHaveLength(5);
    expect(texts(h)).toContain("사진 5/5");
    expect(button(h, "사진 추가")).toBeUndefined();
    await act(async () => button(h, "사진 1 삭제").props.onPress());
    await act(async () => button(h, "사진 삭제 취소").props.onPress());
    expect(deleteLostPhoto).not.toHaveBeenCalled();
    await act(async () => button(h, "사진 1 삭제").props.onPress());
    let removing;
    await act(async () => {
      const confirm = button(h, "사진 삭제 확인");
      removing = confirm.props.onPress();
      confirm.props.onPress();
    });
    expect(deleteLostPhoto).toHaveBeenCalledTimes(1);
    await act(async () => {
      deletion.resolve(null);
      await removing;
    });
    expect(h.tree.root.findAllByType("Image")).toHaveLength(4);
    expect(texts(h)).toContain("사진 4/5");
    expect(button(h, "사진 추가").props.disabled).toBe(false);
  } finally {
    deletion.resolve(null);
    await h.dispose();
  }
});

test("a reader can retry and enlarge an attachment with no editing controls", async () => {
  const photo = { id: "3", url: "/lost/items/15/photos/3" };
  const getLostPhoto = jest
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue(photoResponse);
  const h = await mount(
    "src/screens/lostFound/LostItemDetailScreen.js",
    { getLostItem: async () => lostItem(15, { authorId: 2, photos: [photo] }), getLostPhoto },
    { id: "15" }
  );
  try {
    expect(button(h, "사진 추가")).toBeUndefined();
    expect(button(h, "사진 1 삭제")).toBeUndefined();
    await act(async () => button(h, "사진 1 다시 불러오기").props.onPress());
    await act(async () => button(h, "첨부 사진 1 크게 보기").props.onPress());
    expect(h.tree.root.findByType("Modal").findByType("Image").props.resizeMode).toBe("contain");
    await act(async () => button(h, "사진 닫기").props.onPress());
    expect(h.tree.root.findAllByType("Modal")).toHaveLength(0);
    await act(async () => button(h, "첨부 사진 1 크게 보기").props.onPress());
    expect(h.tree.root.findAllByType("Modal")).toHaveLength(1);
    await h.focus(false);
    await h.focus(true);
    expect(button(h, "첨부 사진 1 크게 보기")).toBeDefined();
    expect(h.tree.root.findAllByType("Modal")).toHaveLength(0);
    expect(getLostPhoto).toHaveBeenCalledTimes(4);
  } finally {
    await h.dispose();
  }
});

test("completion response after navigation cannot complete a different item", async () => {
  const response = pending();
  const h = await mount(
    "src/screens/lostFound/LostItemDetailScreen.js",
    { getLostItem: async id => lostItem(id), completeLostItem: () => response.promise },
    { id: "15" }
  );
  try {
    await act(async () => button(h, "찾았어요").props.onPress());
    let completing;
    await act(async () => {
      completing = button(h, "완료 처리 확인").props.onPress();
    });
    await h.params({ id: "16" });
    await act(async () => {
      response.resolve(lostItem(15, { status: "COMPLETED" }));
      await completing;
    });
    expect(texts(h)).toContain("물건 16");
    expect(button(h, "찾았어요")).toBeDefined();
  } finally {
    response.resolve(lostItem(15));
    await h.dispose();
  }
});

test.each([true, false])(
  "Android restores a pending photo only for the original owner (%s)",
  async matches => {
    const asset = {
      uri: "file:///restored.jpg",
      mimeType: "image/jpeg",
      fileSize: 100,
      width: 100,
      height: 100,
    };
    const requestId = "11111111-1111-4111-8111-111111111111";
    const storage = {
      getItem: async () => JSON.stringify({ itemId: "15", userId: matches ? 1 : 2, requestId }),
      removeItem: jest.fn(async () => {}),
    };
    const uploadLostPhoto = jest.fn().mockRejectedValue(new Error("offline"));
    const h = await mount(
      "src/screens/lostFound/LostItemDetailScreen.js",
      { getLostItem: async () => lostItem(15), uploadLostPhoto },
      { id: "15" },
      "light",
      jest.fn(),
      { platform: "android", storage, recover: async () => ({ canceled: false, assets: [asset] }) }
    );
    try {
      expect(uploadLostPhoto).not.toHaveBeenCalled();
      expect(Boolean(button(h, "같은 사진 첨부 재시도"))).toBe(matches);
      if (matches) {
        await act(async () => button(h, "같은 사진 첨부 재시도").props.onPress());
        expect(uploadLostPhoto.mock.calls[0].slice(0, 3)).toEqual(["15", asset, requestId]);
      }
    } finally {
      await h.dispose();
    }
  }
);

test("Android serializes pending recovery and keeps another item's native result untouched", async () => {
  const recovery = pending(),
    pick = jest.fn(),
    recover = jest.fn(() => recovery.promise);
  const storage = {
    getItem: async () =>
      JSON.stringify({
        itemId: "15",
        userId: 1,
        requestId: "11111111-1111-4111-8111-111111111111",
      }),
    removeItem: jest.fn(async () => {}),
  };
  const h = await mount(
    "src/screens/lostFound/LostItemDetailScreen.js",
    { getLostItem: async id => lostItem(id) },
    { id: "15" },
    "light",
    pick,
    { platform: "android", storage, recover }
  );
  try {
    expect(button(h, "사진 추가").props.disabled).toBe(true);
    expect(pick).not.toHaveBeenCalled();
    await act(async () => recovery.resolve({ canceled: true }));
    await h.params({ id: "16" });
    expect(recover).toHaveBeenCalledTimes(1);
  } finally {
    recovery.resolve(null);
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

test("lost detail tools share the post, open its board and report another author's item", async () => {
  const h = await mount(
    "src/screens/lostFound/LostItemDetailScreen.js",
    { getLostItem: async () => lostItem(15, { type: "FOUND", authorId: 2 }) },
    { id: "15" }
  );
  try {
    await act(async () => button(h, "게시글 공유").props.onPress());
    await act(async () => button(h, "외부로 공유").props.onPress());
    expect(h.share).toHaveBeenCalledWith({
      title: "물건 15",
      url: "haazyrn:///features/lost-found/detail?id=15",
    });
    await act(async () => button(h, "게시글 공유").props.onPress());
    await act(async () => button(h, "채팅으로 공유").props.onPress());
    expect(h.tree.root.findByType("SharePostToChat").props.post).toMatchObject({
      path: "/features/lost-found/detail",
      params: { id: "15" },
    });
    await act(async () => button(h, "분실물·습득물 홈").props.onPress());
    expect(h.router.navigate).toHaveBeenCalledWith({
      pathname: "/features/(tabs)/lost-found",
      params: { board: "lost" },
    });
    await act(async () => button(h, "게시글 더보기").props.onPress());
    expect(button(h, "게시글 수정")).toBeUndefined();
    expect(button(h, "게시글 삭제")).toBeUndefined();
    await act(async () => button(h, "게시글 신고").props.onPress());
    expect(h.router.push).toHaveBeenCalledWith({
      pathname: "/features/mypage/report",
      params: { targetType: "LOST_ITEM", targetId: "15" },
    });
  } finally {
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
    await act(async () => button(h, "게시글 더보기").props.onPress());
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

test.each(["dark", "light"])(
  "the editor keeps its light surface and text contrast in %s mode",
  async scheme => {
    const h = await mount("src/screens/lostFound/LostItemEditorScreen.js", {}, {}, scheme);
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
      const { Colors } = createLoader()("src/constants/theme/color.js");
      const pageColor = flatten(
        h.tree.root.findByType("KeyboardAvoidingView").props.style
      ).backgroundColor;
      expect(pageColor).toBe(Colors.light.background);
      const background = luminance(pageColor);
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
  }
);

test("editing preserves category changes and unsaved text across a focus change", async () => {
  const updateLostItem = jest.fn(async () => lostItem(15));
  const h = await mount(
    "src/screens/lostFound/LostItemEditorScreen.js",
    {
      getLostItem: async () => lostItem(15),
      getLostCategories: async () => categories.slice(0, 2),
      updateLostItem,
    },
    { id: "15" }
  );
  try {
    await act(async () => {
      field(h, "제목").props.onChangeText("저장하지 않은 초안");
      button(h, "전자기기").props.onPress();
    });
    await h.focus(false);
    await h.focus(true);
    expect(field(h, "제목").props.value).toBe("저장하지 않은 초안");
    expect(button(h, "전자기기").props.accessibilityState.checked).toBe(true);
    await act(async () => button(h, "게시글 저장").props.onPress());
    expect(updateLostItem).toHaveBeenCalledWith(
      "15",
      expect.objectContaining({ categoryId: 12 }),
      "token-a"
    );
  } finally {
    await h.dispose();
  }
});

test.each([
  ["LOST", "ios", "localized", "대구 달성군 현풍읍 예시로 1"],
  ["FOUND", "android", "localized", "대구 달성군 현풍읍 예시로 1"],
  ["FOUND", "android", "slow", "대구 달성군 현풍읍 예시로 1"],
  ["FOUND", "android", "malformed", "대구 달성군 현풍읍 예시로"],
  ["LOST", "ios", "locality", "대구 달성군 현풍읍"],
  ["FOUND", "android", "timeout", "본관 앞"],
  ["LOST", "ios", "english", "본관 앞"],
  ["FOUND", "android", "legacy", ""],
])("%s uses GPS location on %s (%s)", async (type, platform, result, expected) => {
  jest.useFakeTimers();
  const coords = { latitude: 35.67123, longitude: 128.44123 };
  const createLostItem = jest.fn(async () => lostItem(20, { type }));
  const systemAddress = jest.fn(async () => [
    { city: "Daegu", street: "Yesi-ro", streetNumber: "1" },
  ]);
  const address = { city: "대구", subregion: "달성군", district: "현풍읍" };
  const detailedAddress = { ...address, street: "예시로", streetNumber: "1" };
  const koreanAddress = jest.fn(() => {
    if (result === "timeout") return new Promise(() => {});
    if (result === "legacy") return Promise.resolve(null);
    if (result === "malformed")
      return Promise.resolve({
        ...detailedAddress,
        city: "\u202e대구\u202c",
        street: "  예시로  ",
        streetNumber: 1,
      });
    if (result === "slow")
      return new Promise(resolve => setTimeout(() => resolve(detailedAddress), 4500));
    return Promise.resolve(
      result === "locality" ? { ...address, street: "Yesi-ro" } : detailedAddress
    );
  });
  const h = await mount(
    "app/features/(tabs)/lost-found/write.js",
    { createLostItem },
    {},
    "light",
    undefined,
    {
      platform,
      picker: {},
      pickerAvailable: false,
      postAddress: result === "english" ? null : { reverseGeocodeAsync: koreanAddress },
      location: {
        Accuracy: { High: 4 },
        requestForegroundPermissionsAsync: async () => ({ granted: true }),
        hasServicesEnabledAsync: async () => true,
        getCurrentPositionAsync: async () => ({ coords }),
        reverseGeocodeAsync: systemAddress,
      },
    }
  );
  try {
    await act(async () => {
      if (type === "FOUND") button(h, "습득물").props.onPress();
      field(h, "제목").props.onChangeText("지갑");
      field(h, "설명").props.onChangeText("검은 지갑");
      field(h, "장소").props.onChangeText(
        result === "legacy" ? "위도 35.67123, 경도 128.44123" : "본관 앞"
      );
      field(h, "날짜").props.onChangeText("2026-11-07");
    });
    let selecting;
    await act(async () => {
      selecting = button(h, "현재 위치 선택").props.onPress();
    });
    if (result !== "english")
      expect(koreanAddress).toHaveBeenCalledWith(coords.latitude, coords.longitude);
    if (result === "english" || result === "legacy")
      expect(systemAddress).toHaveBeenCalledWith(coords);
    else expect(systemAddress).not.toHaveBeenCalled();
    if (result === "timeout") {
      expect(button(h, "게시글 저장").props.disabled).toBe(true);
      await act(async () => jest.advanceTimersByTimeAsync(8000));
    }
    if (result === "slow") {
      await act(async () => jest.advanceTimersByTimeAsync(4500));
    }
    if (result === "english" || result === "timeout" || result === "legacy") {
      expect(texts(h)).toContain("한국어 주소를 확인하지 못했어요. 장소를 직접 입력해주세요.");
    }
    expect(field(h, "장소").props.value).toBe(expected);
    await selecting;
    if (result === "legacy") {
      await act(async () => button(h, "게시글 저장").props.onPress());
      expect(createLostItem).not.toHaveBeenCalled();
      await act(async () => field(h, "장소").props.onChangeText("본관 앞"));
    }
    await act(async () => button(h, "게시글 저장").props.onPress());
    expect(createLostItem).toHaveBeenCalledWith(
      expect.objectContaining({ type, location: expected || "본관 앞" }),
      "token-a"
    );
  } finally {
    await h.dispose();
    jest.useRealTimers();
  }
});

test("a manual edit stops a late localized lookup from starting a second geocoder", async () => {
  const waiting = pending();
  const reverseGeocodeAsync = jest.fn();
  const local = jest.fn(() => waiting.promise);
  const h = await mount("app/features/(tabs)/lost-found/write.js", {}, {}, "light", undefined, {
    platform: "ios",
    postAddress: { reverseGeocodeAsync: local },
    location: {
      Accuracy: { High: 4 },
      hasServicesEnabledAsync: async () => true,
      requestForegroundPermissionsAsync: async () => ({ granted: true }),
      getCurrentPositionAsync: async () => ({ coords: { latitude: 35.67, longitude: 128.44 } }),
      reverseGeocodeAsync,
    },
  });
  try {
    let selecting;
    await act(async () => {
      selecting = button(h, "현재 위치 선택").props.onPress();
    });
    expect(local).toHaveBeenCalledTimes(1);
    await act(async () => field(h, "장소").props.onChangeText("직접 입력한 장소"));
    await act(async () => {
      waiting.resolve(null);
      await selecting;
    });
    expect(reverseGeocodeAsync).not.toHaveBeenCalled();
    expect(field(h, "장소").props.value).toBe("직접 입력한 장소");
    expect(button(h, "게시글 저장").props.disabled).toBe(false);
  } finally {
    waiting.resolve(null);
    await h.dispose();
  }
});

test.each(["position", "address"])(
  "a GPS %s result arriving after backgrounding cannot populate the form",
  async stage => {
    const coords = { latitude: 35.67, longitude: 128.44 };
    const address = { city: "대구", district: "달성군", street: "예시로" };
    const result = pending();
    const getCurrentPositionAsync = jest.fn(async () => ({ coords }));
    const reverseGeocodeAsync = jest.fn(async () => address);
    if (stage === "position") getCurrentPositionAsync.mockReturnValueOnce(result.promise);
    else reverseGeocodeAsync.mockReturnValueOnce(result.promise);

    const h = await mount(
      "src/screens/lostFound/LostItemEditorScreen.js",
      {},
      {},
      "light",
      undefined,
      {
        platform: "android",
        postAddress: { reverseGeocodeAsync },
        location: {
          Accuracy: { High: 4 },
          requestForegroundPermissionsAsync: async () => ({ granted: true }),
          hasServicesEnabledAsync: async () => true,
          getCurrentPositionAsync,
        },
      }
    );
    try {
      await act(async () => field(h, "장소").props.onChangeText("본관 앞"));
      let selecting;
      await act(async () => {
        selecting = button(h, "현재 위치 선택").props.onPress();
      });
      await h.changeAppState("background");
      if (stage === "address") await h.changeAppState("active");
      await act(async () => {
        result.resolve(stage === "position" ? { coords } : address);
        await selecting;
      });
      expect(reverseGeocodeAsync).toHaveBeenCalledTimes(stage === "position" ? 0 : 1);
      expect(field(h, "장소").props.value).toBe("본관 앞");
      await h.changeAppState("active");
      await act(async () => button(h, "현재 위치 선택").props.onPress());
      expect(field(h, "장소").props.value).toBe("대구 달성군 예시로");
    } finally {
      await h.dispose();
    }
  }
);

test.each([
  ["ios", "inactive"],
  ["android", "background"],
])(
  "%s location permission can return from %s without losing the request",
  async (platform, state) => {
    const permission = pending();
    const h = await mount(
      "src/screens/lostFound/LostItemEditorScreen.js",
      {},
      {},
      "light",
      undefined,
      {
        platform,
        postAddress: {
          reverseGeocodeAsync: async () => ({ city: "대구", street: "예시로" }),
        },
        location: {
          Accuracy: { High: 4 },
          requestForegroundPermissionsAsync: () => permission.promise,
          hasServicesEnabledAsync: async () => true,
          getCurrentPositionAsync: async () => ({
            coords: { latitude: 35.67, longitude: 128.44 },
          }),
        },
      }
    );
    try {
      let selecting;
      await act(async () => {
        selecting = button(h, "현재 위치 선택").props.onPress();
      });
      await h.changeAppState(state);
      await h.changeAppState("active");
      await act(async () => {
        permission.resolve({ granted: true });
        await selecting;
      });
      expect(field(h, "장소").props.value).toBe("대구 예시로");
    } finally {
      await h.dispose();
    }
  }
);

test.each(["denied", "blocked", "timeout", "invalid"])(
  "location %s keeps a manual place, releases save and does not resolve an address",
  async result => {
    jest.useFakeTimers();
    const permission = pending();
    const getCurrentPositionAsync = jest.fn(async () => ({
      coords: { latitude: 91, longitude: 128 },
    }));
    const reverseGeocodeAsync = jest.fn();
    const h = await mount("app/features/(tabs)/lost-found/write.js", {}, {}, "light", undefined, {
      platform: "android",
      location: {
        Accuracy: { High: 4 },
        hasServicesEnabledAsync: async () => true,
        requestForegroundPermissionsAsync: () =>
          result === "timeout"
            ? permission.promise
            : Promise.resolve({ granted: result === "invalid", canAskAgain: result !== "blocked" }),
        getCurrentPositionAsync,
        reverseGeocodeAsync,
      },
    });
    try {
      await act(async () => field(h, "장소").props.onChangeText("본관 3층"));
      let selecting;
      await act(async () => {
        selecting = button(h, "현재 위치 선택").props.onPress();
      });
      if (result === "timeout") {
        expect(button(h, "게시글 저장").props.disabled).toBe(true);
        await act(async () => jest.advanceTimersByTimeAsync(30000));
        expect(button(h, "게시글 저장").props.disabled).toBe(false);
        await act(async () => permission.resolve({ granted: true }));
      }
      await selecting;
      expect(texts(h).join(" ")).toContain("장소를 직접 입력해주세요.");
      if (result === "blocked") expect(texts(h).join(" ")).toContain("설정");
      expect(button(h, "게시글 저장").props.disabled).toBe(false);
      expect(field(h, "장소").props.value).toBe("본관 3층");
      expect(field(h, "장소").props.editable).toBe(true);
      expect(getCurrentPositionAsync).toHaveBeenCalledTimes(result === "invalid" ? 1 : 0);
      expect(reverseGeocodeAsync).not.toHaveBeenCalled();
    } finally {
      permission.resolve({ granted: false });
      await h.dispose();
      jest.useRealTimers();
    }
  }
);

test("unavailable or stalled device location preserves the typed place and re-enables saving", async () => {
  jest.useFakeTimers();
  const result = pending();
  const hasServicesEnabledAsync = jest.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  const getCurrentPositionAsync = jest.fn(() => result.promise);
  const reverseGeocodeAsync = jest.fn();
  const h = await mount(
    "src/screens/lostFound/LostItemEditorScreen.js",
    {},
    {},
    "light",
    undefined,
    {
      location: {
        Accuracy: { High: 4 },
        requestForegroundPermissionsAsync: async () => ({ granted: true }),
        hasServicesEnabledAsync,
        getCurrentPositionAsync,
        reverseGeocodeAsync,
      },
    }
  );
  try {
    await act(async () => field(h, "장소").props.onChangeText("본관 2층"));
    let selecting;
    await act(async () => {
      selecting = button(h, "현재 위치 선택").props.onPress();
    });
    expect(getCurrentPositionAsync).not.toHaveBeenCalled();
    expect(texts(h)).toContain("기기의 위치 서비스를 켜거나 장소를 직접 입력해주세요.");
    await selecting;
    await act(async () => {
      selecting = button(h, "현재 위치 선택").props.onPress();
    });
    expect(getCurrentPositionAsync).toHaveBeenCalledWith({ accuracy: 4 });
    expect(button(h, "게시글 저장").props.disabled).toBe(true);
    await act(async () => jest.advanceTimersByTimeAsync(15000));
    expect(button(h, "게시글 저장").props.disabled).toBe(false);
    await selecting;
    expect(texts(h)).toContain("현재 위치를 확인하지 못했어요. 장소를 직접 입력해주세요.");
    await act(async () => result.resolve({ coords: { latitude: 35.67, longitude: 128.44 } }));
    expect(reverseGeocodeAsync).not.toHaveBeenCalled();
    expect(field(h, "장소").props.value).toBe("본관 2층");
  } finally {
    await h.dispose();
    jest.useRealTimers();
  }
});

test("current location is selected explicitly, and a pending result cannot replace typed location", async () => {
  const result = pending();
  const coords = { latitude: 35.67, longitude: 128.44 };
  const getCurrentPositionAsync = jest
    .fn()
    .mockResolvedValueOnce({ coords })
    .mockReturnValueOnce(result.promise);
  const h = await mount(
    "src/screens/lostFound/LostItemEditorScreen.js",
    {},
    {},
    "light",
    undefined,
    {
      location: {
        Accuracy: { High: 4 },
        hasServicesEnabledAsync: async () => true,
        requestForegroundPermissionsAsync: async () => ({ granted: true }),
        getCurrentPositionAsync,
        reverseGeocodeAsync: async () => [
          { city: "대구", district: "달성군", street: "예시로", streetNumber: "1" },
        ],
      },
    }
  );
  try {
    expect(getCurrentPositionAsync).not.toHaveBeenCalled();
    await act(async () => button(h, "현재 위치 선택").props.onPress());
    expect(field(h, "장소").props.value).toBe("대구 달성군 예시로 1");
    let locating;
    await act(async () => {
      locating = button(h, "현재 위치 선택").props.onPress();
    });
    expect(button(h, "게시글 저장").props.disabled).toBe(true);
    await act(async () => field(h, "장소").props.onChangeText("본관 2층"));
    expect(button(h, "게시글 저장").props.disabled).toBe(false);
    await act(async () => {
      result.resolve({ coords });
      await locating;
    });
    expect(field(h, "장소").props.value).toBe("본관 2층");
  } finally {
    result.resolve({ coords });
    await h.dispose();
  }
});

test.each([
  ["date", "날짜", "2026-12-02"],
  ["time", "시간", "07:05"],
])(
  "native picker stores the selected local %s in the API format",
  async (mode, label, expected) => {
    const open = jest.fn(),
      onChange = jest.fn();
    const load = createLoader({
      "@react-native-community/datetimepicker": {
        DateTimePickerAndroid: { open, dismiss: jest.fn() },
      },
      "expo-router": { useFocusEffect: callback => React.useEffect(callback, [callback]) },
      "react-native": {
        View: "View",
        Text: "Text",
        Pressable: "Pressable",
        Platform: { OS: "android" },
        TurboModuleRegistry: { get: () => ({}) },
        StyleSheet: { create: styles => styles },
      },
    });
    const Picker = load("src/components/DateTimeField.native.js").default;
    const { Colors } = load("src/constants/theme/color.js");
    let tree;
    try {
      await act(async () => {
        tree = create(
          React.createElement(Picker, { mode, label, value: "", onChange, palette: Colors.light })
        );
      });
      await act(async () => tree.root.findByType("Pressable").props.onPress());
      const options = open.mock.calls[0][0];
      expect(options.mode).toBe(mode);
      expect(onChange).not.toHaveBeenCalled();
      await act(async () => options.onValueChange({}, new Date(2026, 11, 2, 7, 5)));
      expect(onChange).toHaveBeenCalledWith(expected);
    } finally {
      if (tree) await act(async () => tree.unmount());
    }
  }
);

test("all board advances the newer cursor first without moving visible rows or duplicating posts", async () => {
  const stamp = minute => new Date(Date.UTC(2026, 10, 7, 0, minute)).toISOString();
  const errand = minute => ({
    id: String(minute),
    title: "요청",
    price: 1,
    createdAt: stamp(minute),
  });
  const lost = minute => lostItem(100 + minute, { createdAt: stamp(minute) });
  const listErrands = jest.fn(async ({ page }) => ({
    content: page === 0 ? [errand(9), errand(4)] : [errand(2)],
    number: page,
    totalPages: 2,
  }));
  const listLostPage = jest.fn(async (_, _signal, { page }) => ({
    items: page === 0 ? [lost(10), lost(8)] : page === 1 ? [lost(8), lost(6), lost(3)] : [lost(1)],
    hasMore: page < 2,
  }));
  const h = await mount("src/screens/lostFound/LostFoundScreen.js", { listErrands, listLostPage });
  try {
    const more = () => h.tree.root.findByType("FlatList").props.onEndReached();
    expect(ids(h)).toEqual(["110", "9", "108"]);
    await act(async () => {
      more();
      more();
    });
    expect(ids(h)).toEqual(["110", "9", "108", "106", "4"]);
    expect(listErrands).toHaveBeenCalledTimes(1);
    await act(async () => more());
    expect(ids(h)).toEqual(["110", "9", "108", "106", "4", "103"]);
    expect(listLostPage).toHaveBeenCalledTimes(2);
    await act(async () => more());
    expect(ids(h)).toEqual(["110", "9", "108", "106", "4", "103", "2", "101"]);
    await act(async () => more());
    expect(listLostPage.mock.calls.map(([, , options]) => options.page)).toEqual([0, 1, 2]);
    expect(listErrands.mock.calls.map(([options]) => options.page)).toEqual([0, 1]);
  } finally {
    await h.dispose();
  }
});

test("matching cursor dates leave a manual next-page action when automatic loading adds no visible rows", async () => {
  const same = "2026-12-01T00:00:00Z";
  const h = await mount("src/screens/lostFound/LostFoundScreen.js", {
    listErrands: async ({ page }) => ({
      content: [
        {
          id: String(page + 1),
          title: "심부름",
          price: 1,
          createdAt: page ? "2026-11-10T00:00:00Z" : same,
        },
      ],
      number: page,
      totalPages: 2,
    }),
    listLostPage: async (_, _signal, { page }) =>
      page
        ? { items: [lostItem(4)], hasMore: false }
        : { items: [lostItem(3, { createdAt: same })], hasMore: true },
  });
  try {
    const list = () => h.tree.root.findByType("FlatList").props;
    expect(ids(h)).toEqual(["1", "3"]);
    await act(async () => list().onEndReached());
    expect(ids(h)).toEqual(["1", "3"]);
    expect(list().ListFooterComponent.props.accessibilityLabel).toBe("게시글 더 불러오기");
    await act(async () => list().ListFooterComponent.props.onPress());
    expect(ids(h)).toEqual(["1", "3", "2", "4"]);
    expect(list().ListFooterComponent).toBeNull();
  } finally {
    await h.dispose();
  }
});

test("a repeated lost page pauses scrolling until retry, then a denial removes its rows", async () => {
  const first = { items: [lostItem(21)], hasMore: true };
  const listLostPage = jest
    .fn()
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce({ items: [lostItem(22)], hasMore: true })
    .mockRejectedValueOnce(Object.assign(new Error("권한 없음"), { status: 403 }))
    .mockResolvedValueOnce({ items: [lostItem(23)], hasMore: false });
  const h = await mount(
    "src/screens/lostFound/LostFoundScreen.js",
    { listLostPage },
    { board: "lost" }
  );
  try {
    const list = () => h.tree.root.findByType("FlatList").props;
    await act(async () => list().onEndReached());
    await act(async () => list().onEndReached());
    expect(ids(h)).toEqual(["21"]);
    expect(listLostPage).toHaveBeenCalledTimes(2);
    await act(async () => list().ListFooterComponent.props.onPress());
    expect(ids(h)).toEqual(["21", "22"]);
    await act(async () => list().onEndReached());
    expect(ids(h)).toEqual([]);
    await act(async () => button(h, "심부름 목록 다시 불러오기").props.onPress());
    expect(ids(h)).toEqual(["23"]);
    expect(listLostPage.mock.calls.map(([, , options]) => options.page)).toEqual([0, 1, 1, 2, 0]);
  } finally {
    await h.dispose();
  }
});

test("a search aborts pending lost pagination and searches beyond the visible range", async () => {
  const late = pending();
  const listLostPage = jest
    .fn()
    .mockResolvedValueOnce({ items: [lostItem(1)], hasMore: true })
    .mockReturnValueOnce(late.promise);
  const listLostItems = jest.fn(async () => [lostItem(1), lostItem(320)]);
  const h = await mount(
    "src/screens/lostFound/LostFoundScreen.js",
    { listLostPage, listLostItems },
    { board: "lost" }
  );
  try {
    expect(listLostItems).not.toHaveBeenCalled();
    await act(async () => {
      h.tree.root.findByType("FlatList").props.onEndReached();
    });
    await h.params({ board: "lost", q: "물건 320" });
    expect(listLostPage.mock.calls[1][1].aborted).toBe(true);
    await act(async () => late.resolve({ items: [lostItem(2)], hasMore: false }));
    expect(ids(h)).toEqual(["320"]);
    expect(listLostItems).toHaveBeenCalledTimes(1);
  } finally {
    late.resolve({ items: [], hasMore: false });
    await h.dispose();
  }
});

test("all board buffers older lost posts until newer errand pages are displayed", async () => {
  const errands = Array.from({ length: 40 }, (_, i) => ({
    id: String(1000 + i),
    title: `심부름 ${i}`,
    price: 1,
    createdAt: new Date(Date.UTC(2026, 11, 7) - i * 60000).toISOString(),
  }));
  let failAppend = true;
  const listErrands = jest.fn(async ({ page }) => {
    if (page === 1 && failAppend) {
      failAppend = false;
      throw new Error("다음 페이지 통신 실패");
    }
    return {
      content: errands.slice(page * 20, page * 20 + 20),
      number: page,
      totalPages: 2,
    };
  });
  const recentLost = lostItem(200, { createdAt: errands[10].createdAt });
  const oldLost = Array.from({ length: 100 }, (_, i) => lostItem(i + 1));
  const h = await mount("src/screens/lostFound/LostFoundScreen.js", {
    listErrands,
    listLostItems: async () => [recentLost, ...oldLost],
  });
  try {
    const list = () => h.tree.root.findByType("FlatList");
    expect(list().props.data).toHaveLength(21);
    expect(ids(h)).toContain("200");
    expect(ids(h)).not.toContain("1");
    const before = ids(h);
    await act(async () => list().props.onEndReached());
    expect(ids(h)).toEqual(before);
    await act(async () => list().props.ListFooterComponent.props.onPress());
    expect(ids(h).slice(0, before.length)).toEqual(before);
    expect(list().props.data).toHaveLength(141);
    expect(ids(h).slice(21, 41)).toEqual(errands.slice(20).map(item => item.id));
    expect(ids(h).slice(41)).toEqual(oldLost.map(item => item.id));
    expect(listErrands).toHaveBeenCalledTimes(3);
  } finally {
    await h.dispose();
  }
});

test("all board orders page boundaries at server microsecond precision", async () => {
  const errands = [
    { id: "501", title: "첫 심부름", price: 1, createdAt: "2026-12-07T09:00:00.123800+09:00" },
    { id: "502", title: "다음 심부름", price: 2, createdAt: "2026-12-07T00:00:00.123500Z" },
  ];
  const h = await mount("src/screens/lostFound/LostFoundScreen.js", {
    listErrands: async ({ page }) => ({ content: [errands[page]], number: page, totalPages: 2 }),
    listLostItems: async () => [lostItem(701, { createdAt: "2026-12-07T00:00:00.123400Z" })],
  });
  try {
    expect(ids(h)).toEqual(["501"]);
    await act(async () => h.tree.root.findByType("FlatList").props.onEndReached());
    expect(ids(h)).toEqual(["501", "502", "701"]);
  } finally {
    await h.dispose();
  }
});

test("missing default blocks creation until retry, without choosing an unrelated category", async () => {
  const getLostCategories = jest
    .fn()
    .mockResolvedValueOnce([
      { id: 8, name: "가방" },
      { id: 0, name: "기타" },
    ])
    .mockResolvedValueOnce(categories);
  const createLostItem = jest.fn();
  const h = await mount("app/features/(tabs)/lost-found/write.js", {
    getLostCategories,
    createLostItem,
  });
  try {
    expect(button(h, "게시글 저장").props.disabled).toBe(true);
    expect(texts(h)).toContain("등록에 필요한 기본 분류를 찾지 못했습니다.");
    expect(button(h, "게시글 저장").props.onPress).toBeUndefined();
    expect(createLostItem).not.toHaveBeenCalled();
    await act(async () => button(h, "작성 정보 다시 불러오기").props.onPress());
    expect(button(h, "게시글 저장").props.disabled).toBe(false);
  } finally {
    await h.dispose();
  }
});
