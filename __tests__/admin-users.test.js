const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;
const user = {
  id: 2,
  email: "member@example.com",
  name: "회원",
  nickname: "별명",
  grade: "BRONZE",
  createdAt: "2026-11-01T00:00:00Z",
};
const admin = { ...user, id: 1, email: "admin@example.com", grade: "ADMIN" };
const mounted = [];
afterEach(async () => {
  await act(async () => mounted.splice(0).forEach(tree => tree.unmount()));
});
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};

async function mountAdmin(overrides = {}, options = {}) {
  let focused = true;
  let session = { accessToken: "admin-token", identityRevision: 1 };
  const state = {
    status: "authenticated",
    profile: admin,
    refreshProfile: jest.fn(async () => admin),
  };
  const listeners = new Set();
  const alerts = jest.fn();
  const api = {
    getUser: jest.fn(async () => user),
    createUser: jest.fn(async () => user),
    updateUser: jest.fn(async () => ({ ...user, nickname: "수정별명", grade: "GOLD" })),
    deleteUser: jest.fn(async () => null),
    ...overrides,
  };
  const load = createLoader(
    {
      "@components/mypage/SubPageHeader": {
        __esModule: true,
        default: props => React.createElement("Header", props, props.rightAction),
      },
      "@/providers/CurrentUserProvider": { useCurrentUser: () => state },
      "@services/api/admin/adminApi": api,
      "@services/session": {
        getAccessToken: async () => session?.accessToken,
        getSession: async () => session,
        subscribeSession: fn => {
          listeners.add(fn);
          return () => listeners.delete(fn);
        },
      },
      "expo-router": {
        useFocusEffect: callback =>
          React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
      },
      "@expo/vector-icons": { Ionicons: "Ionicons" },
      "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
      "react-native": {
        ...Object.fromEntries(
          [
            "View",
            "Text",
            "Pressable",
            "TextInput",
            "Modal",
            "ScrollView",
            "ActivityIndicator",
            "KeyboardAvoidingView",
          ].map(name => [name, name])
        ),
        StyleSheet: { create: x => x },
        Platform: { OS: options.platform || "ios" },
        Alert: { alert: alerts },
      },
    },
    { window: { confirm: options.confirm || (() => true) } }
  );
  const Screen = load("app/features/mypage/admin.js").default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(Screen));
  });
  mounted.push(tree);
  const rerender = async () => act(async () => tree.update(React.createElement(Screen)));
  const press = label => tree.root.findByProps({ accessibilityLabel: label }).props.onPress();
  const change = async (placeholder, value) =>
    act(async () => tree.root.findByProps({ placeholder }).props.onChangeText(value));
  const search = async () => {
    await change("조회할 이메일 입력 (예: user@haazy.kr)", user.email);
    await act(async () => press("사용자 조회하기"));
  };
  const formButton = text =>
    tree.root.findByProps({
      accessibilityLabel: text === "생성하기" ? "사용자 생성하기" : "사용자 수정 저장하기",
    });
  return {
    tree,
    api,
    state,
    alerts,
    press,
    change,
    search,
    formButton,
    async focus(value) {
      focused = value;
      await rerender();
    },
    async accountChange() {
      session = { accessToken: "other-token", identityRevision: 2 };
      await act(async () =>
        listeners.forEach(fn => fn(session.accessToken, { reason: "login", identityRevision: 2 }))
      );
    },
    async rerender() {
      await rerender();
    },
  };
}

test.each([null, "BRONZE", "ADMIN"])(
  "admin deep link requires verified ADMIN grade (%s)",
  async grade => {
    const state = { status: "authenticated", profile: grade ? { ...admin, grade } : null };
    const load = createLoader({
      "expo-router": { useSegments: () => ["features", "mypage", "admin"], Redirect: "Redirect" },
      "../providers/CurrentUserProvider": { useCurrentUser: () => state },
    });
    const Gate = load("src/components/SessionGate.js").default;
    let tree;
    await act(async () => {
      tree = create(React.createElement(Gate, null, React.createElement("Private")));
    });
    mounted.push(tree);
    expect(tree.root.findAllByType("Private")).toHaveLength(grade === "ADMIN" ? 1 : 0);
  }
);

test.each(["BRONZE", "ADMIN"])("mypage shows admin entry only for ADMIN (%s)", async grade => {
  const push = jest.fn();
  const refreshProfile = jest.fn(async () => {});
  const load = createLoader({
    "@/providers/CurrentUserProvider": {
      useCurrentUser: () => ({
        status: "authenticated",
        profile: { ...admin, grade },
        stats: {},
        refreshProfile,
      }),
    },
    "expo-router": { useRouter: () => ({ push }), useFocusEffect: cb => React.useEffect(cb, [cb]) },
    "react-native": {
      Text: "Text",
      View: "View",
      Image: "Image",
      ScrollView: "ScrollView",
      RefreshControl: "RefreshControl",
      Pressable: "Pressable",
      StyleSheet: { create: x => x },
    },
    "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
    "@expo/vector-icons": {
      Ionicons: "Ionicons",
      MaterialCommunityIcons: "MaterialCommunityIcons",
    },
  });
  const Screen = load("app/features/(tabs)/mypage.js").default;
  let tree;
  await act(async () => {
    tree = create(React.createElement(Screen));
  });
  mounted.push(tree);
  const entries = tree.root
    .findAllByType("Pressable")
    .filter(node => node.props.accessibilityLabel?.startsWith("회원 관리"));
  expect(entries).toHaveLength(grade === "ADMIN" ? 1 : 0);
  if (entries.length) {
    entries[0].props.onPress();
    expect(push).toHaveBeenCalledWith("/features/mypage/admin");
  }
});

test("search rejects invalid email without request", async () => {
  const h = await mountAdmin();
  await h.change("조회할 이메일 입력 (예: user@haazy.kr)", "invalid");
  await act(async () => h.press("사용자 조회하기"));
  expect(h.api.getUser).not.toHaveBeenCalled();
  expect(h.alerts).toHaveBeenCalled();
});

test("search locks duplicate actions and clears an old result when query changes", async () => {
  const pending = deferred();
  const h = await mountAdmin({ getUser: jest.fn(() => pending.promise) });
  await h.change("조회할 이메일 입력 (예: user@haazy.kr)", user.email);
  let first, second;
  await act(async () => {
    const onPress = h.tree.root.findByProps({ accessibilityLabel: "사용자 조회하기" }).props
      .onPress;
    first = onPress();
    second = onPress();
  });
  expect(h.api.getUser).toHaveBeenCalledTimes(1);
  await h.change("조회할 이메일 입력 (예: user@haazy.kr)", "other@example.com");
  await act(async () => {
    pending.resolve(user);
    await Promise.all([first, second]);
  });
  expect(h.tree.root.findAllByProps({ accessibilityLabel: "사용자 정보 수정" })).toHaveLength(0);
});

test("network failure is not displayed as user not found", async () => {
  const h = await mountAdmin({
    getUser: async () => {
      throw new Error("offline");
    },
  });
  await h.search();
  expect(
    h.tree.root.findAllByType("Text").some(t => t.props.children === "사용자를 찾을 수 없습니다")
  ).toBe(false);
  expect(h.tree.root.findAllByProps({ accessibilityRole: "alert" }).length).toBeGreaterThan(0);
});

async function fillCreate(h) {
  await act(async () => h.press("새 사용자 생성"));
  await h.change("user@example.com", user.email);
  await h.change("8~72자, 영문/숫자/특수문자", "Password1!");
  await h.change("홍길동", user.name);
  await h.change("길동", user.nickname);
}

test.each([
  ["user@example.com", "bad"],
  ["홍길동", "가".repeat(31)],
  ["길동", "가".repeat(31)],
  ["8~72자, 영문/숫자/특수문자", "weakpass"],
])("create validates schema boundary %s", async (field, value) => {
  const h = await mountAdmin();
  await fillCreate(h);
  await h.change(field, value);
  await act(async () => h.formButton("생성하기").props.onPress());
  expect(h.api.createUser).not.toHaveBeenCalled();
  expect(h.tree.root.findAllByType("Modal")[0].props.visible).toBe(true);
});

test("create failure keeps inputs, modal and releases its synchronous lock", async () => {
  const pending = deferred();
  const h = await mountAdmin({ createUser: jest.fn(() => pending.promise) });
  await fillCreate(h);
  let saving;
  await act(async () => {
    const onPress = h.formButton("생성하기").props.onPress;
    saving = onPress();
    onPress();
  });
  expect(h.api.createUser).toHaveBeenCalledTimes(1);
  expect(h.tree.root.findByProps({ placeholder: "홍길동" }).props.editable).toBe(false);
  await act(async () => {
    pending.reject(Object.assign(new Error("중복 이메일"), { status: 409 }));
    await saving;
  });
  expect(h.tree.root.findByProps({ placeholder: "user@example.com" }).props.value).toBe(user.email);
  expect(h.tree.root.findAllByType("Modal")[0].props.visible).toBe(true);
  expect(h.formButton("생성하기").props.disabled).toBe(false);
  expect(h.alerts.mock.calls.some(([title]) => title === "성공")).toBe(false);
});

test("create displays returned user only after success and clears password", async () => {
  const h = await mountAdmin();
  await fillCreate(h);
  await act(async () => h.formButton("생성하기").props.onPress());
  expect(h.tree.root.findAllByType("Modal")[0].props.visible).toBe(false);
  expect(h.tree.root.findByProps({ placeholder: "8~72자, 영문/숫자/특수문자" }).props.value).toBe(
    ""
  );
  expect(h.tree.root.findByProps({ accessibilityLabel: "사용자 정보 수정" })).toBeDefined();
});

test("update preserves failed draft and displays server values after success", async () => {
  let failed = true;
  const h = await mountAdmin({
    updateUser: jest.fn(async () => {
      if (failed) throw Object.assign(new Error("권한 없음"), { status: 403 });
      return { ...user, nickname: "서버별명", grade: "GOLD" };
    }),
  });
  await h.search();
  await act(async () => h.press("사용자 정보 수정"));
  await h.change("닉네임 입력", "수정별명");
  await act(async () => h.formButton("저장하기").props.onPress());
  expect(h.tree.root.findAllByType("Modal")[1].props.visible).toBe(true);
  expect(h.tree.root.findByProps({ placeholder: "닉네임 입력" }).props.value).toBe("수정별명");
  failed = false;
  await act(async () => h.formButton("저장하기").props.onPress());
  expect(
    h.tree.root
      .findAllByType("Text")
      .some(t => Array.isArray(t.props.children) && t.props.children.join("") === "@서버별명")
  ).toBe(true);
  expect(
    h.tree.root
      .findAllByType("Text")
      .some(t => Array.isArray(t.props.children) && t.props.children.includes("GOLD"))
  ).toBe(true);
});

test("update rejects overlong fields without writing", async () => {
  const h = await mountAdmin();
  await h.search();
  await act(async () => h.press("사용자 정보 수정"));
  await h.change("이름 입력", "가".repeat(31));
  await act(async () => h.formButton("저장하기").props.onPress());
  expect(h.api.updateUser).not.toHaveBeenCalled();
});

test("own profile is refreshed after own user update", async () => {
  const h = await mountAdmin({
    getUser: async () => admin,
    updateUser: async () => ({ ...admin, grade: "BRONZE" }),
  });
  await h.search();
  await act(async () => h.press("사용자 정보 수정"));
  await act(async () => h.formButton("저장하기").props.onPress());
  expect(h.state.refreshProfile).toHaveBeenCalledTimes(1);
});

test("self deletion cannot reach confirmation or API", async () => {
  const h = await mountAdmin({ getUser: async () => admin });
  await h.search();
  expect(h.tree.root.findByProps({ accessibilityLabel: "사용자 삭제" }).props.disabled).toBe(true);
  await act(async () => h.press("사용자 삭제"));
  expect(h.api.deleteUser).not.toHaveBeenCalled();
});

test("delete captures target, locks duplicate confirmation and waits for 204", async () => {
  const pending = deferred();
  const h = await mountAdmin({ deleteUser: jest.fn(() => pending.promise) });
  await h.search();
  await act(async () => h.press("사용자 삭제"));
  const confirm = h.alerts.mock.calls.at(-1)[2].find(button => button.text === "삭제").onPress;
  let deleting;
  await act(async () => {
    deleting = confirm();
    confirm();
  });
  expect(h.api.deleteUser).toHaveBeenCalledTimes(1);
  expect(h.tree.root.findAllByProps({ accessibilityLabel: "사용자 정보 수정" })).toHaveLength(1);
  await act(async () => {
    pending.resolve(null);
    await deleting;
  });
  expect(h.tree.root.findAllByProps({ accessibilityLabel: "사용자 정보 수정" })).toHaveLength(0);
});

test("reserved-points delete rejection retains user and server reason", async () => {
  const h = await mountAdmin({
    deleteUser: async () => {
      throw Object.assign(new Error("포인트 지급 대기 중인 회원입니다."), {
        status: 409,
        data: { code: "USER_HAS_RESERVED_POINTS" },
      });
    },
  });
  await h.search();
  await act(async () => h.press("사용자 삭제"));
  await act(async () =>
    h.alerts.mock.calls
      .at(-1)[2]
      .find(button => button.text === "삭제")
      .onPress()
  );
  expect(h.tree.root.findAllByProps({ accessibilityLabel: "사용자 정보 수정" })).toHaveLength(1);
  expect(h.alerts).toHaveBeenLastCalledWith("삭제 실패", "포인트 지급 대기 중인 회원입니다.");
});

test.each(["blur", "account", "unmount"])(
  "late create result is ignored after %s",
  async reason => {
    const pending = deferred();
    const h = await mountAdmin({ createUser: () => pending.promise });
    await fillCreate(h);
    let saving;
    await act(async () => {
      saving = h.formButton("생성하기").props.onPress();
    });
    if (reason === "blur") {
      await h.focus(false);
      await h.focus(true);
    }
    if (reason === "account") await h.accountChange();
    if (reason === "unmount") await act(async () => h.tree.unmount());
    h.alerts.mockClear();
    await act(async () => {
      pending.resolve(user);
      await saving;
    });
    expect(h.alerts).not.toHaveBeenCalled();
    if (reason !== "unmount")
      expect(h.tree.root.findAllByProps({ accessibilityLabel: "사용자 정보 수정" })).toHaveLength(
        0
      );
  }
);

test("delete confirmation from an earlier focus cannot delete", async () => {
  const h = await mountAdmin();
  await h.search();
  await act(async () => h.press("사용자 삭제"));
  const confirm = h.alerts.mock.calls.at(-1)[2].find(button => button.text === "삭제").onPress;
  await h.focus(false);
  await h.focus(true);
  await act(async () => confirm());
  expect(h.api.deleteUser).not.toHaveBeenCalled();
});

test("completed request while blurred does not leave controls locked on return", async () => {
  const pending = deferred();
  const h = await mountAdmin({ getUser: () => pending.promise });
  await h.change("조회할 이메일 입력 (예: user@haazy.kr)", user.email);
  let loading;
  await act(async () => {
    loading = h.press("사용자 조회하기");
  });
  await h.focus(false);
  await act(async () => {
    pending.resolve(user);
    await loading;
  });
  await h.focus(true);
  expect(h.tree.root.findByProps({ accessibilityLabel: "사용자 조회하기" }).props.disabled).toBe(
    false
  );
  expect(h.tree.root.findAllByProps({ accessibilityLabel: "사용자 정보 수정" })).toHaveLength(0);
});

test.each(["update", "delete"])(
  "late %s failure after blur does not alert or replace selection",
  async kind => {
    const pending = deferred();
    const h = await mountAdmin({
      [kind === "update" ? "updateUser" : "deleteUser"]: () => pending.promise,
    });
    await h.search();
    let saving;
    if (kind === "update") {
      await act(async () => h.press("사용자 정보 수정"));
      await act(async () => {
        saving = h.formButton("저장하기").props.onPress();
      });
    } else {
      await act(async () => h.press("사용자 삭제"));
      await act(async () => {
        saving = h.alerts.mock.calls
          .at(-1)[2]
          .find(b => b.text === "삭제")
          .onPress();
      });
    }
    await h.focus(false);
    await h.focus(true);
    h.alerts.mockClear();
    await act(async () => {
      pending.reject(new Error("offline"));
      await saving;
    });
    expect(h.alerts).not.toHaveBeenCalled();
  }
);

test("web create failure is visible inside the open modal", async () => {
  const h = await mountAdmin(
    {
      createUser: async () => {
        throw new Error("서버 거절");
      },
    },
    { platform: "web" }
  );
  await fillCreate(h);
  await act(async () => h.formButton("생성하기").props.onPress());
  expect(
    h.tree.root.findAllByType("Modal")[0].findAllByProps({ accessibilityRole: "alert" }).length
  ).toBeGreaterThan(0);
});

test("unconfirmed create response keeps draft and asks to look up the result", async () => {
  const h = await mountAdmin({
    createUser: async () => {
      throw Object.assign(new Error("응답 확인 필요"), { code: "INVALID_ADMIN_USER_RESPONSE" });
    },
  });
  await fillCreate(h);
  await act(async () => h.formButton("생성하기").props.onPress());
  expect(h.tree.root.findAllByType("Modal")[0].props.visible).toBe(true);
  expect(h.tree.root.findByProps({ placeholder: "user@example.com" }).props.value).toBe(user.email);
  expect(h.alerts.mock.calls.at(-1)[0]).toBe("생성 결과 확인 필요");
});
