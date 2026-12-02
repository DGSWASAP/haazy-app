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
async function mount(postType = "COMMUNITY", extraProps = {}) {
  let focused = true,
    listener,
    identity = 1;
  const pick = jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: "file:///photo.png", mimeType: "image/png", fileSize: 100 }],
  }));
  const generate = jest.fn(async () => ({ title: "AI 제목", content: "AI 내용" }));
  const apply = jest.fn();
  const load = createLoader({
    "react-native": {
      ...Object.fromEntries(
        ["Image", "View", "Text", "TextInput", "ActivityIndicator", "Pressable"].map(x => [x, x])
      ),
      StyleSheet: { create: x => x },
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
  });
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
    render,
    button: label =>
      tree.root.findAllByType("Pressable").find(x => x.props.accessibilityLabel === label),
    async press(label) {
      await act(async () => this.button(label).props.onPress());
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
  consent = "외부 AI 전송에 동의하고 초안 생성",
  replaceBody = "외부 AI 전송에 동의하고 본문 바꾸기",
  apply = "검토한 초안을 제목·내용에 적용",
  cancel = "AI 초안 취소";
test.each(["ERRAND", "LOST", "FOUND", "COMMUNITY"])(
  "%s uses the camera picker and updates its count on selection and cancellation",
  async postType => {
    const h = await mount(postType);
    const texts = () => h.tree.root.findAllByType("Text").map(node => node.props.children);
    try {
      expect(h.button(select).props.accessibilityRole).toBe("button");
      expect(h.tree.root.findByType("Ionicons").props.name).toBe("camera");
      expect(texts()).toContain("0/10");
      expect(texts()).not.toContain("사진으로 AI 초안 만들기");
      expect(texts()).not.toContain(select);
      await h.press(select);
      expect(texts()).toContain("1/10");
      expect(h.generate).not.toHaveBeenCalled();
      await h.press(cancel);
      expect(texts()).toContain("0/10");
      expect(h.tree.root.findAllByType("Image")).toHaveLength(0);
    } finally {
      await h.dispose();
    }
  }
);
test("selection needs explicit external-transfer consent, review and explicit apply", async () => {
  const h = await mount();
  try {
    await h.press(select);
    expect(h.generate).not.toHaveBeenCalled();
    expect(h.apply).not.toHaveBeenCalled();
    await h.press(consent);
    expect(h.generate).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: "image/png" }),
      "COMMUNITY",
      "",
      "fixture-token",
      expect.any(AbortSignal)
    );
    expect(h.apply).not.toHaveBeenCalled();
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
    expect(h.button(replaceBody)).toBeDefined();
    await h.press(replaceBody);
    expect(h.generate).toHaveBeenCalledTimes(1);
    expect(onFillBody).toHaveBeenCalledTimes(1);
    expect(onFillBody).toHaveBeenCalledWith("AI 내용");
    expect(h.apply).not.toHaveBeenCalled();
    expect(h.button(apply)).toBeUndefined();
    expect(h.tree.root.findAllByType("Image")).toHaveLength(1);
    await h.press(replaceBody);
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
    let running;
    await act(async () => {
      running = h.button(replaceBody).props.onPress();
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
test("cancelling an AI draft clears the previous photo description before another request", async () => {
  const h = await mount();
  try {
    await h.press(select);
    await act(async () =>
      h.tree.root
        .findByProps({ accessibilityLabel: "AI 추가 설명" })
        .props.onChangeText("이전 사진 설명")
    );
    await h.press(cancel);
    h.pick.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///next.png", mimeType: "image/png", fileSize: 100 }],
    });
    await h.press(select);
    await h.press(consent);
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
    expect(h.button(consent)).toBeUndefined();
    await h.press(select);
    h.generate.mockRejectedValueOnce(Object.assign(new Error("요청 제한"), { status: 429 }));
    await h.press(consent);
    expect(h.tree.root.findAllByType("Text").some(x => x.props.children === "요청 제한")).toBe(
      true
    );
    expect(h.apply).not.toHaveBeenCalled();
    await h.press(cancel);
    expect(h.button(apply)).toBeUndefined();
  } finally {
    await h.dispose();
  }
});
test.each(["edit", "type", "blur", "account", "cancel", "unmount"])(
  "late AI response cannot apply after %s",
  async action => {
    const h = await mount(),
      flight = deferred();
    try {
      await h.press(select);
      h.generate.mockReturnValueOnce(flight.promise);
      let running;
      await act(async () => {
        running = h.button(consent).props.onPress();
      });
      const signal = h.generate.mock.calls[0][4];
      // Even direct double invocation is guarded before the state update renders.
      await act(async () => h.button(consent).props.onPress?.());
      expect(h.generate).toHaveBeenCalledTimes(1);
      if (action === "edit") await h.render({ title: "나중에 쓴 제목" });
      if (action === "type") await h.render({ postType: "FOUND" });
      if (action === "blur") await h.focus(false);
      if (action === "account") await h.session(2);
      if (action === "cancel") await h.press(cancel);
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
    await h.press(consent);
    expect(h.button(apply)).toBeDefined();
    await h.render({ content: "사용자가 나중에 작성한 내용" });
    expect(h.button(apply)).toBeUndefined();
    await h.press(consent);
    await h.session(null);
    expect(h.button(apply)).toBeUndefined();
    expect(h.apply).not.toHaveBeenCalled();
    await h.press(select);
    await h.press(consent);
    expect(h.generate).toHaveBeenCalledTimes(2);
    expect(
      h.tree.root.findAllByType("Text").some(x => x.props.children === "다시 로그인해주세요.")
    ).toBe(true);
  } finally {
    await h.dispose();
  }
});
