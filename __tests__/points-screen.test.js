const { createHash } = require("node:crypto");
const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;
const tx = id => ({
  id: String(id),
  title: `거래 ${id}`,
  type: "earn",
  amount: 100,
  balance: null,
  date: "서버 시각",
});
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};

function mockWebLocks() {
  const held = new Set();
  return {
    async request(key, options, task = options) {
      if (held.has(key)) return task(null);
      held.add(key);
      try {
        return await task({ name: key });
      } finally {
        held.delete(key);
      }
    },
  };
}

async function screen(
  check,
  summary = async () => ({
    confirmedBalance: 0,
    reservedPoints: 0,
    availableBalance: 0,
    pendingRewardPoints: 0,
  }),
  admin = {}
) {
  const requests = [];
  const updatePreviewPoints = jest.fn();
  const readPreviewPoints = admin.readPreviewPoints ?? jest.fn(async () => 0);
  const alerts = jest.fn();
  const refreshProfile = jest.fn(async () => {});
  const accountScope = async () => ({ token: "admin-token", signal: new AbortController().signal });
  const stored = admin.stored ?? new Map();
  const persistent = {
    getItem: key => stored.get(key) ?? null,
    setItem: admin.writePendingCharge ?? ((key, value) => stored.set(key, value)),
    removeItem: key => stored.delete(key),
  };
  let balance = null;
  let identityRevision = 1;
  let owner = 1,
    focused = true;
  const createPointLoader = createLoader.bind(
    null,
    {
      "react-native": {
        ...Object.fromEntries(
          [
            "View",
            "Text",
            "TextInput",
            "Pressable",
            "Modal",
            "ActivityIndicator",
            "ScrollView",
            "KeyboardAvoidingView",
          ].map(type => [type, type])
        ),
        StyleSheet: { create: x => x },
        Platform: { OS: admin.platform ?? "ios" },
        Alert: { alert: admin.platform === "web" ? () => {} : alerts },
        FlatList: props =>
          React.createElement(
            "FlatList",
            props,
            props.ListHeaderComponent,
            props.ListFooterComponent
          ),
      },
      "react-native-safe-area-context": { SafeAreaView: "SafeAreaView" },
      "@expo/vector-icons": {
        Ionicons: "Ionicons",
        MaterialCommunityIcons: "MaterialCommunityIcons",
      },
      "expo-router": {
        useRouter: () => ({}),
        useFocusEffect: callback =>
          React.useEffect(() => (focused ? callback() : undefined), [callback, focused]),
      },
      "@/hooks/useAccountScope": {
        default: () => accountScope,
        __esModule: true,
      },
      "@services/api/admin/adminApi": { MAX_POINT_CHARGE: 2_147_483_647, ...admin },
      "@services/requestId": {
        createRequestId: admin.createRequestId ?? (() => "00000000-0000-4000-8000-000000000001"),
      },
      "expo-crypto": {
        CryptoDigestAlgorithm: { SHA256: "sha256" },
        digestStringAsync: async (algorithm, value) =>
          createHash(algorithm).update(value).digest("hex"),
      },
      "expo-secure-store": {
        getItemAsync: persistent.getItem,
        setItemAsync: persistent.setItem,
        deleteItemAsync: persistent.removeItem,
      },
      "./session": { withCurrentSession: async (_revision, task) => task() },
      "@/providers/CurrentUserProvider": {
        useCurrentUser: () => ({
          status: "authenticated",
          identityRevision,
          profile: { id: owner, grade: admin.searchUsers ? "ADMIN" : "BRONZE" },
          stats: { points: balance },
          refreshProfile,
          readPreviewPoints,
          updatePreviewPoints,
        }),
      },
      "@services/api/mypageApi": {
        getMyPointSummary: summary,
        listMyPointTransactions: (options, token, signal) => {
          const result = deferred();
          requests.push({ ...result, options, signal });
          return result.promise;
        },
      },
    },
    {
      window: { alert: alerts },
      globalThis: {
        localStorage: persistent,
        navigator: { locks: admin.webLocks ?? mockWebLocks() },
      },
    }
  );
  const load = () => createPointLoader()("app/features/mypage/mypoint.js").default;
  let MyPoint = load();
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(MyPoint));
    });
    await check({
      requests,
      alerts,
      updatePreviewPoints,
      readPreviewPoints,
      refreshProfile,
      setBalance: async value => {
        balance = value;
        await act(async () => tree.update(React.createElement(MyPoint)));
      },
      root: () => tree.root,
      list: () => tree.root.findByType("FlatList"),
      restart: async (nextOwner = owner) => {
        await act(async () => tree.unmount());
        owner = nextOwner;
        identityRevision += 1;
        MyPoint = load();
        await act(async () => {
          tree = create(React.createElement(MyPoint));
        });
      },
      setFocused: async value => {
        focused = value;
        await act(async () => tree.update(React.createElement(MyPoint)));
      },
      switchOwner: async () => {
        owner = 2;
        await act(async () => tree.update(React.createElement(MyPoint)));
      },
    });
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
}

test.each(["ios", "web"])("admin selects and retries the same real charge on %s", platform => {
  const recipient = { id: 8, email: "student@example.com", name: "학생" };
  const searchUsers = jest.fn(async () => [recipient]);
  const chargeUserPoints = jest
    .fn()
    .mockRejectedValueOnce(new Error("연결 끊김"))
    .mockResolvedValue();
  return screen(
    async ({ root, alerts, updatePreviewPoints, readPreviewPoints }) => {
      const control = label => root().findByProps({ accessibilityLabel: label }).props;
      expect(readPreviewPoints).not.toHaveBeenCalled();
      await act(async () => control("포인트 충전하기").onPress());
      expect(control("포인트 금액 확인").disabled).toBe(true);
      await act(async () => control("충전 대상 이메일 검색").onChangeText("Stu"));
      await act(async () => new Promise(resolve => setTimeout(resolve, 300)));
      expect(searchUsers).toHaveBeenCalledWith("Stu", "admin-token", expect.anything());
      expect(allTexts(root())).toContain("학생");
      expect(allTexts(root())).toContain("student@example.com");
      await act(async () => control("학생, student@example.com").onPress());
      await act(async () => control("충전 금액").onChangeText("500"));
      await act(async () => control("포인트 금액 확인").onPress());
      expect(alerts.mock.calls.at(-1)?.[0]).toContain("충전 결과 확인 필요");
      await act(async () => control("포인트 금액 확인").onPress());
      expect(alerts.mock.calls.at(-1)[0]).toContain("포인트 충전 완료");
      expect(chargeUserPoints).toHaveBeenCalledTimes(2);
      expect(chargeUserPoints.mock.calls[0].slice(0, 3)).toEqual([
        8,
        { amount: 500, requestId: "00000000-0000-4000-8000-000000000001" },
        "admin-token",
      ]);
      expect(chargeUserPoints.mock.calls[1].slice(0, 3)).toEqual(
        chargeUserPoints.mock.calls[0].slice(0, 3)
      );
      expect(updatePreviewPoints).not.toHaveBeenCalled();
    },
    undefined,
    { searchUsers, chargeUserPoints, platform }
  );
});

test("admin suggestions filter immediately and refresh with the latest search results", async () => {
  const student = { id: 8, email: "student@example.com", name: "학생" };
  const staff = { id: 9, email: "staff@example.com", name: "교직원" };
  const anotherStudent = { id: 10, email: "student2@example.com", name: "다른 학생" };
  const latest = deferred();
  const searchUsers = jest
    .fn()
    .mockResolvedValueOnce([student, staff])
    .mockReturnValue(latest.promise);

  jest.useFakeTimers();
  try {
    await screen(
      async ({ root }) => {
        const control = label => root().findByProps({ accessibilityLabel: label }).props;
        const typeEmail = value =>
          act(async () => control("충전 대상 이메일 검색").onChangeText(value));
        const options = () =>
          root()
            .findAllByType("ScrollView")
            .flatMap(list =>
              list.findAllByType("Pressable").map(option => option.props.accessibilityLabel)
            );
        await act(async () => control("포인트 충전하기").onPress());
        await typeEmail("S");
        await act(async () => jest.advanceTimersByTimeAsync(250));
        expect(searchUsers).not.toHaveBeenCalled();
        await typeEmail("St");
        await act(async () => jest.advanceTimersByTimeAsync(250));
        expect(options()).toEqual(["학생, student@example.com", "교직원, staff@example.com"]);

        await typeEmail("  sTu ");
        expect(options()).toEqual(["학생, student@example.com"]);
        expect(searchUsers).toHaveBeenCalledTimes(1);
        await act(async () => jest.advanceTimersByTimeAsync(250));
        expect(searchUsers).toHaveBeenLastCalledWith("sTu", "admin-token", expect.anything());
        await act(async () => latest.resolve([student, anotherStudent]));
        expect(options()).toEqual(["학생, student@example.com", "다른 학생, student2@example.com"]);

        await act(async () => control("다른 학생, student2@example.com").onPress());
        expect(control("충전 대상 이메일 검색").value).toBe("student2@example.com");
        expect(control("포인트 금액 확인").disabled).toBe(false);
        expect(options()).toEqual([]);
      },
      undefined,
      { searchUsers }
    );
  } finally {
    jest.useRealTimers();
  }
});

test("page_two_appends_once_and_deduplicates_repeated_server_rows", () =>
  screen(async ({ requests, root, list }) => {
    await act(async () => requests[0].resolve({ content: [tx(1)], number: 0, totalPages: 2 }));
    const more = root().findByProps({ accessibilityLabel: "포인트 내역 더 보기" });
    await act(async () => {
      more.props.onPress();
      more.props.onPress();
    });
    expect(requests).toHaveLength(2);
    expect(requests[1].options.page).toBe(1);
    await act(async () =>
      requests[1].resolve({ content: [tx(1), tx(2)], number: 1, totalPages: 2 })
    );
    expect(list().props.data.map(x => x.id)).toEqual(["1", "2"]);
    expect(root().findAllByProps({ accessibilityLabel: "포인트 내역 더 보기" })).toHaveLength(0);
  }));
test("failed_next_page_retains_rows_and_retries_that_page", () =>
  screen(async ({ requests, root, list }) => {
    await act(async () => requests[0].resolve({ content: [tx(1)], number: 0, totalPages: 2 }));
    await act(async () => {
      root().findByProps({ accessibilityLabel: "포인트 내역 더 보기" }).props.onPress();
    });
    await act(async () => requests[1].reject(new Error("offline")));
    expect(list().props.data.map(x => x.id)).toEqual(["1"]);
    await act(async () => {
      root().findByProps({ accessibilityLabel: "포인트 내역 다시 시도" }).props.onPress();
    });
    expect(requests[2].options.page).toBe(1);
  }));
test("old_accounts_pending_history_is_aborted_and_cannot_appear_for_new_owner", () =>
  screen(async ({ requests, list, switchOwner }) => {
    await switchOwner();
    expect(requests[0].signal.aborted).toBe(true);
    await act(async () => requests[1].resolve({ content: [tx(2)], number: 0, totalPages: 1 }));
    await act(async () => requests[0].resolve({ content: [tx(1)], number: 0, totalPages: 1 }));
    expect(list().props.data.map(x => x.id)).toEqual(["2"]);
  }));

test("blur_aborts_pending_point_history_and_refocus_starts_a_fresh_request", () =>
  screen(async ({ requests, list, root, setFocused }) => {
    await setFocused(false);
    expect(requests[0].signal.aborted).toBe(true);
    await act(async () => requests[0].reject(new Error("late offline")));
    expect(
      root()
        .findAllByType("Text")
        .some(node => node.props.accessibilityRole === "alert")
    ).toBe(false);
    await setFocused(true);
    expect(requests).toHaveLength(2);
    expect(requests[1].options.page).toBe(0);
    await act(async () => requests[1].resolve({ content: [tx(2)], number: 0, totalPages: 1 }));
    expect(list().props.data.map(x => x.id)).toEqual(["2"]);
  }));
test("refocus_replaces_previous_pages_and_ignores_late_blurred_response", () =>
  screen(async ({ requests, root, list, setFocused }) => {
    await act(async () => requests[0].resolve({ content: [tx(1)], number: 0, totalPages: 2 }));
    await act(async () => {
      root().findByProps({ accessibilityLabel: "포인트 내역 더 보기" }).props.onPress();
    });
    await setFocused(false);
    expect(requests[1].signal.aborted).toBe(true);
    await setFocused(true);
    expect(requests[2].options.page).toBe(0);
    expect(list().props.data).toEqual([]);
    await act(async () => requests[2].resolve({ content: [tx(3)], number: 0, totalPages: 1 }));
    await act(async () => requests[1].resolve({ content: [tx(2)], number: 1, totalPages: 2 }));
    expect(list().props.data.map(x => x.id)).toEqual(["3"]);
  }));

test("point screen refreshes authoritative balance on focus and renders zero without combining preview data", () =>
  screen(async ({ root, refreshProfile, setFocused, setBalance }) => {
    expect(refreshProfile).toHaveBeenCalledTimes(1);
    await setBalance(0);
    expect(
      root()
        .findAllByType("Text")
        .some(node => [node.props.children].flat().includes("0"))
    ).toBe(true);
    await setFocused(false);
    await setFocused(true);
    expect(refreshProfile).toHaveBeenCalledTimes(2);
  }));

const allTexts = root =>
  root
    .findAllByType("Text")
    .map(node => [node.props.children].flat().join(""))
    .join(" | ");

test("reading the preview permits history but prevents charging against an unknown balance", () => {
  const pending = deferred();
  return screen(
    async ({ root, requests, updatePreviewPoints }) => {
      const charge = () => root().findByProps({ accessibilityLabel: "포인트 충전하기" }).props;
      expect(requests).toHaveLength(1);
      expect(charge().disabled).toBe(true);
      expect(allTexts(root())).toContain("충전 체험 포인트 확인 중");
      await act(async () => charge().onPress());
      expect(root().findByType("Modal").props.visible).toBe(false);
      await act(async () => pending.resolve(250));
      expect(allTexts(root())).toContain("충전 체험 포인트: 250 P");
      await act(async () => charge().onPress());
      await act(async () => root().findByType("TextInput").props.onChangeText("100"));
      await act(async () =>
        root().findByProps({ accessibilityLabel: "포인트 금액 확인" }).props.onPress()
      );
      expect(updatePreviewPoints).toHaveBeenCalledWith(350);
      expect(allTexts(root())).toContain("충전 체험 포인트: 350 P");
    },
    undefined,
    { readPreviewPoints: () => pending.promise }
  );
});

test("late previews from a blurred screen or another account are ignored", () => {
  const first = deferred();
  const second = deferred();
  const latest = deferred();
  const readPreviewPoints = jest
    .fn()
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise)
    .mockReturnValueOnce(latest.promise);
  return screen(
    async ({ root, setFocused, switchOwner }) => {
      await setFocused(false);
      await setFocused(true);
      await switchOwner();
      await act(async () => latest.resolve(88));
      await act(async () => first.resolve(123));
      await act(async () => second.resolve(456));
      expect(allTexts(root())).toContain("충전 체험 포인트: 88 P");
      expect(allTexts(root())).not.toMatch(/123 P|456 P/);
    },
    undefined,
    { readPreviewPoints }
  );
});

test("a failed point preview can be retried without refetching transaction history", () => {
  const readPreviewPoints = jest
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(0);
  return screen(
    async ({ root, requests }) => {
      const control = label => root().findByProps({ accessibilityLabel: label }).props;
      expect(control("포인트 충전하기").disabled).toBe(true);
      await act(async () => control("충전 체험 포인트 다시 확인").onPress());
      expect(allTexts(root())).toContain("충전 체험 포인트: 0 P");
      expect(control("포인트 충전하기").disabled).toBe(false);
      expect(requests).toHaveLength(1);
    },
    undefined,
    { readPreviewPoints }
  );
});

test("point_summary_shows_server_amounts_and_keeps_unknown_values_unknown", () =>
  screen(
    async ({ root }) => {
      const text = allTexts(root());
      expect(text).toContain("1,200 P");
      expect(text).toContain("300 P");
      expect(text).toContain("사용 가능");
      expect(text).toContain("받을 예정");
      expect(text).not.toContain("확인하지 못했습니다");
    },
    async () => ({
      confirmedBalance: 1500,
      reservedPoints: 300,
      availableBalance: 1200,
      pendingRewardPoints: null,
    })
  ));

test("point_summary_failure_is_reported_without_inventing_zero", () =>
  screen(
    async ({ root }) => {
      const text = allTexts(root());
      expect(text).toContain("보관·사용 가능 포인트를 확인하지 못했습니다.");
      expect(text).toContain("— | 사용 가능 | — | 심부름 보관 중 | — | 받을 예정");
    },
    async () => {
      throw new Error("offline");
    }
  ));

test("pull_to_refresh_reloads_point_summary_and_recovers_from_failure", () => {
  let calls = 0;
  return screen(
    async ({ root, list }) => {
      expect(allTexts(root())).toContain("확인하지 못했습니다");
      await act(async () => {
        list().props.onRefresh();
      });
      const text = allTexts(root());
      expect(calls).toBe(2);
      expect(text).toContain("700 P");
      expect(text).not.toContain("확인하지 못했습니다");
    },
    async () => {
      calls += 1;
      if (calls === 1) throw new Error("offline");
      return {
        confirmedBalance: 1000,
        reservedPoints: 300,
        availableBalance: 700,
        pendingRewardPoints: 0,
      };
    }
  );
});

test.each(["ios", "web"])(
  "admin retains an uncertain charge through an app restart on %s",
  platform => {
    const searchUsers = jest.fn(async () => [
      { id: 8, email: "student@example.com", name: "학생" },
    ]);
    const chargeUserPoints = jest
      .fn()
      .mockRejectedValueOnce(new Error("연결 끊김"))
      .mockResolvedValue(undefined);
    const createRequestId = jest
      .fn()
      .mockReturnValueOnce("00000000-0000-4000-8000-000000000001")
      .mockReturnValueOnce("00000000-0000-4000-8000-000000000002")
      .mockReturnValueOnce("00000000-0000-4000-8000-000000000003")
      .mockReturnValue("00000000-0000-4000-8000-000000000004");

    return screen(
      async ({ root, alerts, restart }) => {
        const control = label => root().findByProps({ accessibilityLabel: label }).props;
        const select = async () => {
          await act(async () => control("포인트 충전하기").onPress());
          await act(async () => control("충전 대상 이메일 검색").onChangeText("Stu"));
          await act(async () => new Promise(resolve => setTimeout(resolve, 300)));
          await act(async () => control("학생, student@example.com").onPress());
        };
        const charge = async amount => {
          await act(async () => control("충전 금액").onChangeText(amount));
          await act(async () => control("포인트 금액 확인").onPress());
        };
        await select();
        await charge("500");
        expect(alerts.mock.calls.at(-1)[0]).toContain("충전 결과 확인 필요");
        await charge("600");
        await restart(2);
        await select();
        await charge("500");
        await restart(1);
        await select();
        await charge("500");
        await restart();
        await select();
        await charge("500");
        expect(chargeUserPoints).toHaveBeenCalledTimes(5);
        const [first, second, otherAdmin, retry, next] = chargeUserPoints.mock.calls.map(
          call => call[1].requestId
        );
        expect(second).not.toBe(first);
        expect(otherAdmin).not.toBe(first);
        expect(retry).toBe(first);
        expect(next).not.toBe(first);
      },
      undefined,
      { searchUsers, chargeUserPoints, createRequestId, platform }
    );
  }
);

test("admin does not submit a charge when the retry ID cannot be stored", () => {
  const searchUsers = jest.fn(async () => [{ id: 8, email: "student@example.com", name: "학생" }]);
  const chargeUserPoints = jest.fn();
  const writePendingCharge = () => {
    throw new Error("storage unavailable");
  };
  return screen(
    async ({ root, alerts }) => {
      const control = label => root().findByProps({ accessibilityLabel: label }).props;
      await act(async () => control("포인트 충전하기").onPress());
      await act(async () => control("충전 대상 이메일 검색").onChangeText("Stu"));
      await act(async () => new Promise(resolve => setTimeout(resolve, 300)));
      await act(async () => control("학생, student@example.com").onPress());
      await act(async () => control("충전 금액").onChangeText("500"));
      await act(async () => control("포인트 금액 확인").onPress());
      expect(chargeUserPoints).not.toHaveBeenCalled();
      expect(alerts.mock.calls.at(-1)[0]).toContain("충전 실패");
    },
    undefined,
    { searchUsers, chargeUserPoints, writePendingCharge }
  );
});

test("a second web tab waits for an in-flight charge and can then retry the original ID", () => {
  const firstResponse = deferred();
  const shared = {
    platform: "web",
    searchUsers: jest.fn(async () => [{ id: 8, email: "student@example.com", name: "학생" }]),
    chargeUserPoints: jest.fn().mockReturnValueOnce(firstResponse.promise).mockResolvedValue(null),
    createRequestId: jest.fn(() => "00000000-0000-4000-8000-000000000001"),
    stored: new Map(),
    webLocks: mockWebLocks(),
  };
  const prepareCharge = async ({ root }) => {
    const control = label => root().findByProps({ accessibilityLabel: label }).props;
    await act(async () => control("포인트 충전하기").onPress());
    await act(async () => control("충전 대상 이메일 검색").onChangeText("Stu"));
    await act(async () => new Promise(resolve => setTimeout(resolve, 300)));
    await act(async () => control("학생, student@example.com").onPress());
    await act(async () => control("충전 금액").onChangeText("500"));
    return () => control("포인트 금액 확인").onPress();
  };
  return screen(
    firstTab =>
      screen(
        async secondTab => {
          const firstCharge = await prepareCharge(firstTab);
          const secondCharge = await prepareCharge(secondTab);
          let pending;
          await act(async () => {
            pending = firstCharge();
          });
          try {
            expect(shared.chargeUserPoints).toHaveBeenCalledTimes(1);
            await act(async () => secondCharge());
            expect(shared.chargeUserPoints).toHaveBeenCalledTimes(1);
            expect(secondTab.alerts.mock.calls.at(-1)[0]).toContain("충전 처리 중");
          } finally {
            await act(async () => {
              firstResponse.reject(new Error("응답 유실"));
              await pending;
            });
          }
          await act(async () => secondCharge());
          expect(shared.chargeUserPoints).toHaveBeenCalledTimes(2);
          expect(shared.chargeUserPoints.mock.calls[1][1]).toEqual(
            shared.chargeUserPoints.mock.calls[0][1]
          );
          expect(shared.createRequestId).toHaveBeenCalledTimes(1);
        },
        undefined,
        shared
      ),
    undefined,
    shared
  );
});
