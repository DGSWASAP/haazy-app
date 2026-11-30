const React = require("react");
const { act, create } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

async function previews(check, overrides = {}) {
  let current;
  const listErrands = jest.fn(async () => ({ content: [{ id: "1", status: "MATCHING" }] }));
  const listLostItems = jest.fn(async () => [{ id: "2", status: "SEARCHING" }]);
  const load = createLoader({
    "expo-router": { useFocusEffect: callback => React.useEffect(callback, [callback]) },
    "../services/session": { getAccessToken: async () => "token" },
    "../services/api/errand/errandApi": { listErrands: overrides.listErrands || listErrands },
    "../services/api/lostFound/lostFoundApi": {
      listLostItems: overrides.listLostItems || listLostItems,
    },
  });
  const useHomePreviews = load("src/hooks/useHomePreviews.js").default;
  function Probe() {
    current = useHomePreviews();
    return null;
  }
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(Probe));
    });
    await check({ read: () => current, listErrands, listLostItems });
  } finally {
    if (tree) await act(async () => tree.unmount());
  }
}

test("home loads existing APIs and refresh cancels the previous request", () =>
  previews(async ({ read, listErrands, listLostItems }) => {
    expect(read().errands.items).toEqual([{ id: "1", status: "MATCHING" }]);
    expect(read().lost.items).toEqual([{ id: "2", status: "SEARCHING" }]);
    const signal = listErrands.mock.calls[0][2];
    expect(listLostItems.mock.calls[0][1]).toBe(signal);
    await act(async () => read().refresh());
    expect(signal.aborted).toBe(true);
    expect(listErrands).toHaveBeenCalledTimes(2);
  }));

test("a failed errand request does not hide successfully loaded lost items", () =>
  previews(
    ({ read }) => {
      expect(read().errands.error).toBe("심부름 연결 실패");
      expect(read().errands.loading).toBe(false);
      expect(read().lost.items).toHaveLength(1);
      expect(read().lost.error).toBe("");
    },
    {
      listErrands: async () => {
        throw new Error("심부름 연결 실패");
      },
    }
  ));

test("superseded responses cannot overwrite the latest home previews", () => {
  const requests = [];
  return previews(
    async ({ read }) => {
      let refreshing;
      await act(async () => {
        refreshing = read().refresh();
      });
      await act(async () => requests[1]({ content: [{ id: "fresh" }] }));
      await act(async () => refreshing);
      await act(async () => requests[0]({ content: [{ id: "stale" }] }));
      expect(read().errands.items.map(item => item.id)).toEqual(["fresh"]);
    },
    { listErrands: () => new Promise(resolve => requests.push(resolve)) }
  );
});
