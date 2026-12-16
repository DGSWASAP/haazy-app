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
async function mount(postType = "COMMUNITY", extraProps = {}, platform = "ios") {
  let focused = true,
    listener,
    identity = 1;
  const pick = jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: "file:///photo.png", mimeType: "image/png", fileSize: 100 }],
  }));
  const generate = jest.fn(async () => ({ title: "AI 제목", content: "AI 내용" }));
  const apply = jest.fn();
  const revokeObjectURL = jest.fn();
  const load = createLoader(
    {
      "react-native": {
        ...Object.fromEntries(
          ["Image", "View", "Text", "Modal", "ScrollView", "ActivityIndicator", "Pressable"].map(
            x => [x, x]
          )
        ),
        StyleSheet: { create: x => x },
        Platform: { OS: platform },
      },
      "expo-image-picker": { launchImageLibraryAsync: pick },
      "@expo/vector-icons": { Ionicons: "Ionicons" },
      "expo-router": {
        useFocusEffect: callback =>
          React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
      },
      "../services/session": {
        getSession: async () =>
          identity ? { identityRevision: identity, accessToken: "fixture-token" } : null,
        subscribeSession: callback => {
          listener = callback;
          return () => {};
        },
        withCurrentSession: async (expected, callback) => {
          if (!identity || expected !== identity)
            throw Object.assign(new Error("계정 변경"), { status: 401 });
          return callback();
        },
      },
      "../services/api/ai/postDraftApi": {
        generatePostDraft: generate,
        validateDraftImage: image => {
          if (image.mimeType !== "image/png") throw new Error("사진 형식 오류");
        },
        draftErrorMessage: e => (e.status === 401 ? "다시 로그인해주세요." : e.message),
      },
    },
    { URL: { revokeObjectURL } }
  );
  const Component = load("src/components/PhotoPostDraft.js").default;
  let props = { title: "기존 제목", content: "기존 내용", postType, onApply: apply, ...extraProps },
    tree;
  await act(async () => {
    tree = create(React.createElement(Component, props));
  });
  const render = async next => {
    props = { ...props, ...next };
    await act(async () => tree.update(React.createElement(Component, props)));
  };
  return {
    tree,
    pick,
    generate,
    apply,
    revokeObjectURL,
    render,
    button: label =>
      tree.root.findAllByType("Pressable").find(x => x.props.accessibilityLabel === label),
    async press(label) {
      await act(async () => this.button(label).props.onPress());
    },
    async confirm() {
      await this.press(createDraft);
      await this.press(consent);
    },
    async focus(value) {
      focused = value;
      await render({});
    },
    async session(value) {
      identity = value;
      await act(async () =>
        listener(value ? "other-token" : null, { reason: value ? "login" : "logout" })
      );
    },
    async dispose() {
      await act(async () => tree.unmount());
    },
  };
}
const select = "AI 초안 사진 선택",
  createDraft = "초안 생성",
  consent = "동의하고 생성",
  apply = "초안 적용";
test("selected attachments reach the form and respect its photo limit", async () => {
  const onPhotosChange = jest.fn();
  const h = await mount("ERRAND", { onPhotosChange, maxPhotos: 5 });
  try {
    await h.press(select);
    expect(onPhotosChange).toHaveBeenCalledWith((await h.pick.mock.results[0].value).assets);
    expect(h.pick).toHaveBeenCalledWith(expect.objectContaining({ selectionLimit: 5 }));
    h.pick.mockResolvedValueOnce({
      canceled: false,
      assets: Array.from({ length: 6 }, (_, index) => ({
        uri: `file:///${index}.png`,
        mimeType: "image/png",
        fileSize: 100,
      })),
    });
    await h.press("AI 초안 사진 변경");
    expect(onPhotosChange).toHaveBeenCalledTimes(1);
    expect(h.tree.root.findByProps({ accessibilityRole: "alert" }).props.children).toMatch(/5장/);
    await h.session(null);
    expect(onPhotosChange).toHaveBeenLastCalledWith([]);
  } finally {
    await h.dispose();
  }
});
test.each(["ERRAND", "LOST", "FOUND", "COMMUNITY"])(
  "%s shows the camera, selected photos and one draft action in the form",
  async postType => {
    const h = await mount(postType);
    const texts = () => h.tree.root.findAllByType("Text").map(node => node.props.children);
    try {
      expect(h.button(select).props.accessibilityRole).toBe("button");
      expect(h.tree.root.findByType("Ionicons").props.name).toBe("camera");
      expect(h.button(createDraft).props.disabled).toBe(true);
      await h.press(select);
      expect(h.tree.root.findAllByType("Image")).toHaveLength(1);
      expect(texts()).toEqual([createDraft]);
      expect(h.button(createDraft).props.disabled).toBe(false);
      expect(h.generate).not.toHaveBeenCalled();
    } finally {
      await h.dispose();
    }
  }
);
test("selection needs explicit external-transfer consent, review and explicit apply", async () => {
  const h = await mount();
  try {
    await h.press(select);
    await h.press(createDraft);
    expect(h.generate).not.toHaveBeenCalled();
    expect(h.apply).not.toHaveBeenCalled();
    expect(h.tree.root.findByType("Modal").props.accessibilityLabel).toBe("외부 AI 전송");
    await h.press(consent);
    expect(h.generate).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: "image/png" }),
      "COMMUNITY",
      "",
      "fixture-token",
      expect.any(AbortSignal)
    );
    expect(h.apply).not.toHaveBeenCalled();
    expect(h.tree.root.findByType("Modal").props.accessibilityLabel).toBe("AI 초안 검토");
    await h.press(apply);
    expect(h.apply).toHaveBeenCalledWith({ title: "AI 제목", content: "AI 내용" });
  } finally {
    await h.dispose();
  }
});
test("after consent an AI response fills the body without opening a review", async () => {
  const onFillBody = jest.fn();
  const h = await mount("ERRAND", { onFillBody });
  try {
    await h.press(select);
    expect(h.generate).not.toHaveBeenCalled();
    await h.confirm();
    expect(h.generate).toHaveBeenCalledTimes(1);
    expect(onFillBody).toHaveBeenCalledTimes(1);
    expect(onFillBody).toHaveBeenCalledWith("AI 내용");
    expect(h.apply).not.toHaveBeenCalled();
    expect(h.button(apply)).toBeUndefined();
    expect(h.tree.root.findAllByType("Image")).toHaveLength(1);
    await h.confirm();
    expect(h.generate.mock.calls[1][0]).toBe(h.generate.mock.calls[0][0]);
  } finally {
    await h.dispose();
  }
});

test("a late AI response cannot replace a body edited while generating", async () => {
  const onFillBody = jest.fn();
  const h = await mount("LOST", { onFillBody });
  const flight = deferred();
  try {
    await h.press(select);
    h.generate.mockReturnValueOnce(flight.promise);
    await h.press(createDraft);
    let running;
    await act(async () => {
      running = h.button(consent).props.onPress();
    });
    await h.render({ content: "요청 중 입력한 본문" });
    await act(async () => {
      flight.resolve({ title: "AI 제목", content: "AI 내용" });
      await running;
    });
    expect(onFillBody).not.toHaveBeenCalled();
  } finally {
    await h.dispose();
  }
});
test("the picker previews multiple images and consent sends only the marked one", async () => {
  const h = await mount();
  try {
    h.pick.mockResolvedValueOnce({
      canceled: false,
      assets: [
        { uri: "file:///first.png", mimeType: "image/png", fileSize: 100 },
        { uri: "file:///next.png", mimeType: "image/png", fileSize: 200 },
      ],
    });
    await h.press(select);
    expect(h.tree.root.findAllByType("Image")).toHaveLength(2);
    expect(h.button("AI에 보낼 사진 1").props.accessibilityState.selected).toBe(true);
    await h.press("AI에 보낼 사진 2");
    expect(h.button("AI에 보낼 사진 2").props.accessibilityState.selected).toBe(true);
    h.pick.mockResolvedValueOnce({
      canceled: false,
      assets: Array.from({ length: 11 }, (_, index) => ({
        uri: `file:///photo-${index}.png`,
        mimeType: "image/png",
        fileSize: 100,
      })),
    });
    await h.press("AI 초안 사진 변경");
    expect(h.tree.root.findAllByType("Image")).toHaveLength(2);
    expect(h.tree.root.findByProps({ accessibilityRole: "alert" }).props.children).toMatch(/10장/);
    await h.press(createDraft);
    await act(async () => h.tree.root.findByType("Modal").props.onRequestClose());
    expect(h.generate).not.toHaveBeenCalled();
    expect(h.tree.root.findAllByType("Image")).toHaveLength(2);
    await h.confirm();
    expect(h.generate).toHaveBeenCalledTimes(1);
    expect(h.generate).toHaveBeenCalledWith(
      expect.objectContaining({ uri: "file:///next.png" }),
      "COMMUNITY",
      "",
      "fixture-token",
      expect.any(AbortSignal)
    );
  } finally {
    await h.dispose();
  }
});

test("cancelled selection and failed generation preserve existing editor text", async () => {
  const h = await mount();
  try {
    h.pick.mockResolvedValueOnce({ canceled: true });
    await h.press(select);
    expect(h.generate).not.toHaveBeenCalled();
    expect(h.button(createDraft).props.disabled).toBe(true);
    await h.press(select);
    h.generate.mockRejectedValueOnce(Object.assign(new Error("요청 제한"), { status: 429 }));
    await h.confirm();
    expect(h.tree.root.findAllByType("Text").some(x => x.props.children === "요청 제한")).toBe(
      true
    );
    expect(h.apply).not.toHaveBeenCalled();
    expect(h.button(apply)).toBeUndefined();
  } finally {
    await h.dispose();
  }
});

const pickedPhotos = (...names) => ({
  canceled: false,
  assets: names.map(name => ({ uri: "blob:" + name, mimeType: "image/png", fileSize: 100 })),
});

test.each(["ERRAND", "LOST", "FOUND", "COMMUNITY"])(
  "%s attachments keep their order and AI uses only the remaining checked photo",
  async type => {
    const attachmentMode = type === "COMMUNITY";
    const onPhotosChange = jest.fn();
    const h = await mount(type, { attachmentMode, onPhotosChange }, "web");
    const picked = pickedPhotos("first", "second", "last");
    try {
      h.pick.mockResolvedValueOnce(picked);
      await h.press(attachmentMode ? "첨부 사진 선택" : select);
      const note = () =>
        h.tree.root.findByProps({ accessibilityLiveRegion: "polite" }).props.children;
      expect(note()).toMatch(/사진 3장/);
      await h.press("AI에 보낼 사진 2");
      expect(note()).toMatch(/2번 사진만 AI/);
      await h.press("2번 사진 빼기");
      expect(onPhotosChange).toHaveBeenLastCalledWith([picked.assets[0], picked.assets[2]]);
      expect(h.revokeObjectURL.mock.calls).toEqual([["blob:second"]]);
      expect(h.button("AI에 보낼 사진 2").props.accessibilityState.selected).toBe(true);
      expect(h.tree.root.findAllByType("Image").map(node => node.props.source.uri)).toEqual([
        "blob:first",
        "blob:last",
      ]);
      expect(h.generate).not.toHaveBeenCalled();
      await h.confirm();
      expect(h.generate.mock.calls[0][0]).toEqual(picked.assets[2]);
      await act(async () => h.tree.root.findByType("Modal").props.onRequestClose());
      await h.press("2번 사진 빼기");
      expect(h.button("AI에 보낼 사진 1").props.accessibilityState.selected).toBe(true);
      await h.press("1번 사진 빼기");
      expect(h.button(createDraft).props.disabled).toBe(true);
      expect(onPhotosChange).toHaveBeenLastCalledWith([]);
      expect(h.apply).not.toHaveBeenCalled();
    } finally {
      await h.dispose();
    }
    expect(h.revokeObjectURL.mock.calls).toEqual([["blob:second"], ["blob:last"], ["blob:first"]]);
  }
);

test("clearing a selection preserves the editor and discards only unreferenced previews", async () => {
  const onPhotosChange = jest.fn();
  const h = await mount("FOUND", { onPhotosChange }, "web");
  try {
    h.pick.mockResolvedValueOnce(pickedPhotos("a", "a", "b"));
    await h.press(select);
    await h.press("1번 사진 빼기");
    expect(h.revokeObjectURL).not.toHaveBeenCalled();
    await h.press("사진 첨부 모두 지우기");
    expect(h.tree.root.findAllByType("Image")).toHaveLength(0);
    expect(onPhotosChange).toHaveBeenLastCalledWith([]);
    expect(h.button("사진 첨부 모두 지우기")).toBeUndefined();
    expect(h.button(createDraft).props.disabled).toBe(true);
    expect(h.apply).not.toHaveBeenCalled();
    expect(h.generate).not.toHaveBeenCalled();
    h.pick.mockResolvedValueOnce(pickedPhotos("c"));
    await h.press(select);
    expect(h.button("AI에 보낼 사진 1").props.accessibilityState.selected).toBe(true);
  } finally {
    await h.dispose();
  }
  expect(h.revokeObjectURL.mock.calls).toEqual([["blob:a"], ["blob:b"], ["blob:c"]]);
});

test("a locked or rejected change keeps the current selection until the owner leaves", async () => {
  const onPhotosChange = jest.fn();
  const h = await mount("ERRAND", { onPhotosChange }, "web");
  try {
    h.pick.mockResolvedValueOnce(pickedPhotos("a", "b"));
    await h.press(select);
    const clear = h.button("사진 첨부 모두 지우기").props.onPress;
    await h.render({ disabled: true });
    expect(h.button("1번 사진 빼기").props.disabled).toBe(true);
    expect(h.button("사진 첨부 모두 지우기").props.disabled).toBe(true);
    await act(async () => clear());
    expect(onPhotosChange).toHaveBeenCalledTimes(1);
    await h.render({ disabled: false });
    onPhotosChange.mockImplementationOnce(() => {
      throw new Error("사진 변경 실패");
    });
    await h.press("1번 사진 빼기");
    expect(h.tree.root.findByProps({ accessibilityRole: "alert" }).props.children).toBe(
      "사진 변경 실패"
    );
    expect(h.tree.root.findAllByType("Image")).toHaveLength(2);
    expect(h.revokeObjectURL).not.toHaveBeenCalled();
    await h.session(2);
    await act(async () => clear());
    expect(onPhotosChange).toHaveBeenCalledTimes(3);
    expect(onPhotosChange).toHaveBeenLastCalledWith([]);
    expect(h.tree.root.findAllByType("Image")).toHaveLength(0);
  } finally {
    await h.dispose();
  }
});

test("applying a community draft keeps the selected web photo until the editor closes", async () => {
  const h = await mount("COMMUNITY", {}, "web");
  h.pick.mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: "blob:attachment", mimeType: "image/png", fileSize: 100 }],
  });
  try {
    await h.press(select);
    await h.confirm();
    await h.press(apply);
    expect(h.apply).toHaveBeenCalledWith({ title: "AI 제목", content: "AI 내용" });
    await h.render({ title: "AI 제목", content: "AI 내용" });
    expect(h.tree.root.findByType("Image").props.source.uri).toBe("blob:attachment");
    expect(h.revokeObjectURL).not.toHaveBeenCalled();
  } finally {
    await h.dispose();
  }
  expect(h.revokeObjectURL).toHaveBeenCalledWith("blob:attachment");
});

test("web previews release replaced, rejected and abandoned object URLs", async () => {
  const h = await mount("LOST", {}, "web");
  const result = (uri, mimeType = "image/png") => ({
    canceled: false,
    assets: [{ uri, mimeType, fileSize: 100 }],
  });
  const late = deferred();
  h.pick
    .mockResolvedValueOnce(result("blob:first"))
    .mockResolvedValueOnce(result("blob:invalid", "image/gif"))
    .mockResolvedValueOnce(result("blob:second"))
    .mockReturnValueOnce(late.promise);
  try {
    await h.press(select);
    await h.press("AI 초안 사진 변경");
    expect(h.revokeObjectURL.mock.calls).toEqual([["blob:invalid"]]);
    await h.press("AI 초안 사진 변경");
    expect(h.revokeObjectURL).toHaveBeenLastCalledWith("blob:first");
    await act(async () => {
      h.button("AI 초안 사진 변경").props.onPress();
    });
    await h.focus(false);
    await act(async () => late.resolve(result("blob:late")));
    expect(h.revokeObjectURL).toHaveBeenLastCalledWith("blob:late");
  } finally {
    late.resolve(result("blob:late"));
    await h.dispose();
  }
  expect(h.revokeObjectURL).toHaveBeenLastCalledWith("blob:second");
});
test.each(["edit", "type", "blur", "account", "cancel", "unmount"])(
  "late AI response cannot apply after %s",
  async action => {
    const h = await mount(),
      flight = deferred();
    try {
      await h.press(select);
      h.generate.mockReturnValueOnce(flight.promise);
      await h.press(createDraft);
      const confirm = h.button(consent).props.onPress;
      let running;
      await act(async () => {
        running = confirm();
        confirm();
      });
      const signal = h.generate.mock.calls[0][4];
      expect(h.generate).toHaveBeenCalledTimes(1);
      if (action === "edit") await h.render({ title: "나중에 쓴 제목" });
      if (action === "type") await h.render({ postType: "FOUND" });
      if (action === "blur") await h.focus(false);
      if (action === "account") await h.session(2);
      if (action === "cancel") await h.press("초안 생성 취소");
      if (action === "unmount") await h.dispose();
      expect(signal.aborted).toBe(true);
      await act(async () => {
        flight.resolve({ title: "늦은 제목", content: "늦은 내용" });
        await running;
      });
      expect(h.apply).not.toHaveBeenCalled();
      if (action !== "unmount") expect(h.button(apply)).toBeUndefined();
    } finally {
      if (action !== "unmount") await h.dispose();
    }
  }
);
test("review is discarded after later typing and session expiration", async () => {
  const h = await mount();
  try {
    await h.press(select);
    await h.confirm();
    expect(h.button(apply)).toBeDefined();
    await h.render({ content: "사용자가 나중에 작성한 내용" });
    expect(h.button(apply)).toBeUndefined();
    await h.confirm();
    await h.session(null);
    expect(h.button(apply)).toBeUndefined();
    expect(h.apply).not.toHaveBeenCalled();
    await h.press(select);
    await h.confirm();
    expect(h.generate).toHaveBeenCalledTimes(2);
    expect(
      h.tree.root.findAllByType("Text").some(x => x.props.children === "다시 로그인해주세요.")
    ).toBe(true);
  } finally {
    await h.dispose();
  }
});
