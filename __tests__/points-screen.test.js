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

async function screen(
  check,
  summary = async () => ({
    confirmedBalance: 0,
    reservedPoints: 0,
    availableBalance: 0,
    pendingRewardPoints: 0,
  })
) {
  const requests = [];
  const refreshProfile = jest.fn(async () => {});
  let balance = null;
  let owner = 1,
    focused = true;
  const load = createLoader({
    "react-native": {
      ...Object.fromEntries(
        ["View", "Text", "TextInput", "Pressable", "Modal", "ActivityIndicator"].map(type => [
          type,
          type,
        ])
      ),
      StyleSheet: { create: x => x },
      Platform: { OS: "ios" },
      Alert: { alert: jest.fn() },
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
    "@/providers/CurrentUserProvider": {
      useCurrentUser: () => ({
        profile: { id: owner },
        stats: { points: balance },
        refreshProfile,
        previewPointsDelta: 0,
        updatePreviewPoints: jest.fn(),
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
  });
  const MyPoint = load("app/features/mypage/mypoint.js").default;
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(MyPoint));
    });
    await check({
      requests,
      refreshProfile,
      setBalance: async value => {
        balance = value;
        await act(async () => tree.update(React.createElement(MyPoint)));
      },
      root: () => tree.root,
      list: () => tree.root.findByType("FlatList"),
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
