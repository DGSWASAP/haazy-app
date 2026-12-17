const { test } = require("node:test");
const assert = require("node:assert/strict");
const createLoader = require("./helpers/load-module.cjs");

test("board uses the current time zone when appending and refreshing items", async () => {
  const previousZone = process.env.TZ;
  const row = (id, createdAt) => ({ id, title: id, createdAt });
  let list,
    focus,
    cursor,
    refreshing = false;
  const slots = [];
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = initial;
      return [
        slots[i],
        value => {
          slots[i] = typeof value === "function" ? value(slots[i]) : value;
        },
      ];
    },
    useRef(initial) {
      const i = cursor++;
      return (slots[i] ??= { current: initial });
    },
    useCallback: callback => callback,
    useMemo: factory => factory(),
  };
  function jsx(type, props) {
    if (type === "FlatList") list = props;
    return { type, props };
  }
  const pages = [];
  const load = createLoader({
    react,
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "expo-router": {
      useFocusEffect: effect => {
        focus = effect;
      },
      useLocalSearchParams: () => ({}),
      useRouter: () => ({}),
    },
    "react-native": {
      Platform: { OS: "ios" },
      FlatList: "FlatList",
      StyleSheet: { create: styles => styles },
    },
    "../../providers/CurrentUserProvider": { useIdentityRevision: () => 1 },
    "../../services/session": { getAccessToken: async () => "mock" },
    "../../services/api/errand/errandApi": {
      listErrands: async ({ page }) => {
        pages.push(page);
        const item =
          page === 0 ? row("first", "2026-12-10T05:00:00Z") : row("second", "2026-12-10T04:00:00Z");
        return { number: page, totalPages: refreshing ? 1 : 2, content: [item] };
      },
    },
    "../../services/api/lostFound/lostFoundApi": {
      listLostPage: async () => ({
        items: [row("local", refreshing ? "2026-12-11T00:00:00" : "2026-12-10T12:00:00")],
        hasMore: false,
      }),
    },
    "../../constants/theme/color": { SEMANTIC: {} },
    "../../constants/theme/boardLayout": { boardLayout: {} },
    "../../components/errand/ErrandGridCard": {},
    "../../components/BackIcon": {},
    "expo-linear-gradient": {},
    "@expo/vector-icons": {},
    "../../routes/routes": {},
  });
  const Screen = load("src/screens/lostFound/LostFoundScreen.js").default;
  const render = () => {
    cursor = 0;
    Screen();
  };
  const settle = async () => {
    await new Promise(resolve => setImmediate(resolve));
    render();
  };
  const ids = () => Array.from(list.data, item => item.id);
  try {
    process.env.TZ = "UTC";
    render();
    focus();
    await settle();
    assert.deepEqual(ids(), ["local", "first"]);
    process.env.TZ = "Asia/Seoul";
    render();
    assert.deepEqual(ids(), ["first"], "older lost item stays behind the current page boundary");
    list.onEndReached();
    await settle();
    assert.deepEqual(ids(), ["first", "second", "local"]);
    refreshing = true;
    list.refreshControl.props.onRefresh();
    await settle();
    assert.deepEqual(ids(), ["local", "first"]);
    assert.deepEqual(pages, [0, 1, 0]);
  } finally {
    if (previousZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousZone;
  }
});
