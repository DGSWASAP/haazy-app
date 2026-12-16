/* global test, expect, jest, beforeEach, afterEach */
const React = require("react");
const { create, act } = require("react-test-renderer");
const createLoader = require("../tests/helpers/load-module.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

function message(id, text, from = "other") {
  return { id: String(id), kind: "TEXT", text, from };
}

async function mount(messages, platform = "android") {
  const list = { scrollToIndex: jest.fn(), scrollToOffset: jest.fn() };
  const visible = new Set();
  const remove = jest.fn();
  const dismiss = jest.fn();
  let search, tree, back;
  const load = createLoader({
    "react-native": {
      View: "View",
      Text: "Text",
      Pressable: "Pressable",
      TextInput: "TextInput",
      Platform: { OS: platform },
      Keyboard: { dismiss },
      StyleSheet: { create: styles => styles },
      BackHandler: {
        addEventListener: (_, handler) => {
          back = handler;
          return { remove };
        },
      },
    },
    "expo-router": { useFocusEffect: cb => React.useEffect(cb, [cb]) },
    "@expo/vector-icons": { Ionicons: "Ionicons" },
  });
  const useChatSearch = load("src/screens/chat/useChatSearch.js").default;
  const Bar = load("src/screens/chat/ChatSearchBar.js").default;
  function Screen({ rows }) {
    search = useChatSearch(rows, React.useRef(list), id => visible.has(id));
    if (!search.searching) return null;
    return React.createElement(Bar, {
      messages: [...rows].reverse(),
      match: search.match,
      failed: search.failed,
      moving: search.moving,
      onSelect: search.select,
      onClose: search.close,
    });
  }
  const render = (rows, key = "first") => React.createElement(Screen, { key, rows });
  await act(async () => {
    tree = create(render(messages));
  });
  await act(async () => search.open());
  const input = () => tree.root.findByType("TextInput").props;
  const button = label =>
    tree.root.findAllByType("Pressable").find(n => n.props.accessibilityLabel === label).props;
  return {
    list,
    visible,
    remove,
    dismiss,
    input,
    button,
    current: () => search,
    back: () => back(),
    status: () => tree.root.findByType("Text").props.children,
    change: value => act(async () => input().onChangeText(value)),
    tap: label => act(async () => button(label).onPress()),
    update: (rows, key) => act(async () => tree.update(render(rows, key))),
    close: () => act(async () => tree.unmount()),
  };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test("한글 정규화와 영문 대소문자를 처리하고 숨은 공유 주소와 사진은 제외한다", async () => {
  const h = await mount([
    message("9007199254740993", "분실 지갑 ABC".normalize("NFD")),
    message("9007199254740994", "분실 지갑 ABC\nhaazyrn:///features/lost-found/detail?id=1"),
    message("9007199254740995", "숨겨진 제목\nhaazyrn:///features/home/Home?postId=2"),
    {
      id: "9007199254740996",
      kind: "PHOTO",
      text: "사진 지갑",
      photo: { deletedAt: "2026-12-16" },
    },
  ]);
  try {
    expect(h.status()).toContain("불러온 메시지");
    for (const term of ["haazyrn", "숨겨진 제목", "사진 지갑"]) {
      await h.change(term);
      expect(h.status()).toContain("찾지 못했어요");
      expect(h.button("이전 검색 결과").disabled).toBe(true);
      await act(async () => h.input().onSubmitEditing());
    }
    expect(h.list.scrollToIndex).not.toHaveBeenCalled();
    await h.change("  지갑 abc ");
    expect(h.status()).toContain("검색 결과 2개");
    await h.tap("이전 검색 결과");
    expect(h.current().match).toBe("9007199254740994");
    expect(h.list.scrollToIndex).toHaveBeenLastCalledWith({
      index: 2,
      viewPosition: 0.5,
      animated: false,
    });
    await h.tap("이전 검색 결과");
    expect(h.current().match).toBe("9007199254740993");
    expect(h.button("이전 검색 결과").disabled).toBe(true);
    await h.tap("다음 검색 결과");
    expect(h.current().match).toBe("9007199254740994");
    expect(h.dismiss).toHaveBeenCalledTimes(3);
    await h.tap("대화 검색어 지우기");
    expect(h.input().value).toBe("");
    expect(h.current().match).toBeNull();
    await act(async () => expect(h.back()).toBe(true));
    expect(h.current().searching).toBe(false);
    expect(h.remove).toHaveBeenCalled();
  } finally {
    await h.close();
  }
});

test("검색 이동 중에는 중간 행을 읽음 처리하지 않고 수신 후 같은 ID로 다시 이동한다", async () => {
  const rows = [message(1, "대상"), message(2, "높은 글")];
  const h = await mount(rows);
  try {
    await h.change("대상");
    await act(async () => h.input().onSubmitEditing());
    h.current().onScrollToIndexFailed({
      index: 1,
      averageItemLength: 115,
      highestMeasuredFrameIndex: 0,
    });
    expect(h.list.scrollToOffset).toHaveBeenCalledWith({ offset: 115, animated: false });
    expect(h.current().acceptVisible([{ item: rows[1] }])).toBe(false);
    expect(h.current().acceptVisible([{ item: rows[0] }])).toBe(false);
    await h.update([...rows, message(3, "새 메시지")]);
    await act(async () => {
      jest.advanceTimersByTime(240);
    });
    expect(h.list.scrollToIndex).toHaveBeenLastCalledWith(expect.objectContaining({ index: 2 }));
    expect(h.status()).toContain("이동 중");
    h.visible.add("1");
    await act(async () => expect(h.current().acceptVisible([{ item: rows[0] }])).toBe(true));
    h.list.scrollToIndex.mockClear();
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(h.list.scrollToIndex).not.toHaveBeenCalled();
    expect(h.status()).toContain("최신순 1");
  } finally {
    await h.close();
  }
});

test("수신 직전 보이던 검색 결과만 화면에서 사라질 때 복원하고 드래그가 우선한다", async () => {
  const rows = [message(1, "선택"), message(2, "다른 메시지")];
  const h = await mount(rows);
  try {
    await h.change("선택");
    await h.tap("이전 검색 결과");
    h.visible.add("1");
    await act(async () => expect(h.current().acceptVisible([{ item: rows[0] }])).toBe(true));
    h.list.scrollToIndex.mockClear();
    await h.update([...rows, message(3, "도착")]);
    h.visible.clear();
    await act(async () => {
      jest.advanceTimersByTime(180);
    });
    expect(h.list.scrollToIndex).toHaveBeenLastCalledWith(expect.objectContaining({ index: 2 }));
    h.visible.add("1");
    await act(async () => expect(h.current().acceptVisible([{ item: rows[0] }])).toBe(true));
    await h.update([...rows, message(3, "도착"), message(4, "또 도착")]);
    h.visible.clear();
    await act(async () => h.current().cancel());
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(h.list.scrollToIndex).toHaveBeenCalledTimes(1);
  } finally {
    await h.close();
  }
});

test("웹은 과거 결과를 읽을 때 새 행 삽입만 보류하고 새 검색 결과로 바로 이동한다", async () => {
  const rows = [message(1, "오전 약속"), message(2, "인사")];
  const h = await mount(rows, "web");
  try {
    await h.change("약속");
    await h.tap("이전 검색 결과");
    h.visible.add("1");
    await act(async () => {
      h.current().acceptVisible([{ item: rows[0] }]);
      h.current().onOffset(350);
    });
    h.list.scrollToIndex.mockClear();
    const received = [...rows, message(3, "저녁 약속"), message(4, "확인")];
    await h.update(received);
    expect(h.current().deferredCount).toBe(2);
    expect(h.current().incoming).toBe(2);
    expect(h.status()).toContain("최신순 2 / 2개");
    await h.update([message(0, "옛날"), ...received]);
    await act(async () => {
      jest.advanceTimersByTime(1500);
    });
    expect(h.list.scrollToIndex).not.toHaveBeenCalled();
    expect(h.current().deferredCount).toBe(2);
    await h.tap("다음 검색 결과");
    expect(h.current().match).toBe("3");
    expect(h.current().deferredCount).toBe(0);
    expect(h.list.scrollToIndex).toHaveBeenLastCalledWith(expect.objectContaining({ index: 1 }));
  } finally {
    await h.close();
  }
});

test("웹은 결과가 사라지거나 최신 위치까지 스크롤하면 보류한 행을 다시 보여 준다", async () => {
  const rows = [message(1, "대상"), message(2, "인사")];
  const h = await mount(rows, "web");
  try {
    await h.change("대상");
    await h.tap("이전 검색 결과");
    await act(async () => h.current().onOffset(310));
    const received = [...rows, message(3, "도착")];
    await h.update(received);
    expect(h.current().deferredCount).toBe(1);
    await h.update([...received, message(4, "내가 보낸 메시지", "user")]);
    expect(h.current().deferredCount).toBe(0);
    await h.update(received);
    await h.update(received.slice(1));
    expect(h.current().deferredCount).toBe(0);
    await h.update(received);
    expect(h.current().deferredCount).toBe(1);
    await act(async () => h.current().onOffset(0));
    expect(h.current().deferredCount).toBe(0);
    expect(h.current().incoming).toBe(0);
    expect(h.current().away).toBe(false);
  } finally {
    await h.close();
  }
});

test("이동이 막히면 멈추고 재시도·드래그·검색어 변경·화면 이탈은 예약을 취소한다", async () => {
  const h = await mount([message(2, "만나자")], "web");
  try {
    await h.change("만나자");
    await h.tap("이전 검색 결과");
    await act(async () => {
      jest.advanceTimersByTime(10000);
    });
    expect(h.status()).toContain("이동하지 못했어요");
    expect(h.button("이전 검색 결과").disabled).toBe(false);
    await h.tap("이전 검색 결과");
    expect(h.current().failed).toBe(false);
    await act(async () => h.current().cancel());
    h.list.scrollToIndex.mockClear();
    await act(async () => {
      jest.advanceTimersByTime(350);
    });
    expect(h.list.scrollToIndex).not.toHaveBeenCalled();
    await act(async () => h.input().onSubmitEditing());
    await h.change("다른 단어");
    await act(async () => {
      jest.advanceTimersByTime(350);
    });
    expect(h.list.scrollToIndex).toHaveBeenCalledTimes(1);
    await act(async () =>
      h.input().onKeyPress({ nativeEvent: { key: "Escape", isComposing: true } })
    );
    expect(h.current().searching).toBe(true);
    await act(async () => h.input().onKeyPress({ nativeEvent: { key: "Escape" } }));
    expect(h.current().searching).toBe(false);
    expect(h.list.scrollToOffset).not.toHaveBeenCalled();
  } finally {
    await h.close();
  }
});

test("과거 내역과 내 발신은 새 메시지로 세지 않고 최근 위치로 복귀하거나 방이 바뀌면 지운다", async () => {
  const h = await mount([message(2, "읽던 글")]);
  try {
    await act(async () => h.current().onOffset(141));
    const rows = [message(1, "과거"), message(2, "읽던 글"), message(3, "보냄", "user")];
    await h.update(rows);
    expect(h.current().incoming).toBe(0);
    await h.update([...rows, message(4, "받음"), message(5, "한 번 더 받음")]);
    expect(h.current().incoming).toBe(2);
    await act(async () => h.current().latest());
    expect(h.list.scrollToOffset).toHaveBeenLastCalledWith({ offset: 0, animated: false });
    expect(h.current().searching).toBe(false);
    await act(async () => h.current().onOffset(0));
    expect(h.current().incoming).toBe(0);
    await act(async () => h.current().open());
    await h.change("받음");
    await h.tap("이전 검색 결과");
    await h.update([message(4, "다른 대화")], "new-account");
    expect(h.current().searching).toBe(false);
    expect(h.current().match).toBeNull();
    await act(async () => h.current().open());
    expect(h.input().value).toBe("");
    await h.update([]);
    expect(h.current().searching).toBe(false);
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(h.list.scrollToIndex).toHaveBeenCalledTimes(1);
  } finally {
    await h.close();
  }
});
