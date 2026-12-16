import { useFocusEffect } from "expo-router";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";

function countIncoming(messages, anchor) {
  if (anchor == null) return 0;
  let count = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].id === anchor) return count;
    if (messages[i].from === "other") count++;
  }
  return 0;
}

// FlatList는 최신순이고 서버에서 합친 messages는 시간순이다. 도착하거나
// 뒤늦게 불러온 메시지 때문에 배열 위치가 바뀌어도 같은 ID를 찾는다.
export default function useChatSearch(messages, listRef, isOnScreen) {
  const [searching, setSearching] = useState(false);
  const [match, setMatch] = useState(null);
  const [failed, setFailed] = useState(false);
  const [moving, setMoving] = useState(false);
  const [anchor, setAnchor] = useState(null);
  // 반전 목록의 앞에 행을 삽입하면 웹에서 높이가 다른 셀의 추정 위치가
  // 바뀐다. 과거 결과를 보는 동안 뒤에 도착한 행만 잠시 목록에서 제외한다.
  // 검색 대상과 새 메시지 수, 기존 행의 변경·삭제는 항상 최신 데이터를 쓴다.
  const listMessages = useMemo(() => {
    if (Platform.OS !== "web" || anchor == null || match == null) return messages;
    if (messages.at(-1)?.id === anchor) return messages;
    const end = messages.findLastIndex(item => item.id === anchor);
    if (end < 0) return messages;
    // 직접 보낸 글과 전송 실패 표시가 가려지지 않아야 한다.
    for (let i = end + 1; i < messages.length; i++) {
      if (messages[i].from !== "other") return messages;
    }
    const position = messages.findIndex(item => item.id === match);
    return position < 0 || position > end ? messages : messages.slice(0, end + 1);
  }, [messages, anchor, match]);
  const items = useRef(listMessages);
  const pending = useRef(null);
  const marker = useRef(null);
  const away = anchor != null;
  const incoming = countIncoming(messages, anchor);

  if (!messages.length && (searching || away)) {
    setAnchor(null);
    setSearching(false);
    setMatch(null);
    setFailed(false);
    setMoving(false);
  }

  const stop = useCallback(() => {
    clearTimeout(pending.current?.timer);
    pending.current = null;
  }, []);
  const cancel = useCallback(() => {
    if (!pending.current) return;
    stop();
    setMoving(false);
  }, [stop]);
  const close = useCallback(() => {
    cancel();
    setMatch(null);
    setFailed(false);
    setSearching(false);
  }, [cancel]);
  useFocusEffect(useCallback(() => close, [close]));

  function onOffset(offset) {
    if (offset > 36) {
      if (!away) setAnchor(messages.at(-1)?.id ?? null);
    } else if (away) setAnchor(null);
  }

  // 아직 측정되지 않은 행으로 바로 이동할 수 없으면 그 부근을 먼저 렌더한다.
  // 중간 위치를 읽음으로 처리하지 않고 실제 대상이 보인 뒤에만 다시 보고한다.
  const acceptVisible = useCallback(
    viewable => {
      if (!pending.current) return true;
      const id = pending.current.id;
      if (!viewable.some(({ item }) => item.id === id) || !isOnScreen(id)) return false;
      if (!pending.current.restore) cancel();
      return true;
    },
    [cancel, isOnScreen]
  );
  function onScrollToIndexFailed({ index, averageItemLength, highestMeasuredFrameIndex }) {
    const task = pending.current;
    if (!task || !Number.isFinite(averageItemLength)) return;
    if (highestMeasuredFrameIndex > task.measured) {
      task.measured = highestMeasuredFrameIndex;
      task.stalled = 0;
    }
    listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
  }

  const select = useCallback(
    id => {
      cancel();
      setMatch(id);
      setFailed(false);
      if (id == null) return;
      const task = { id, attempts: 0, measured: -1, stalled: 0 };
      pending.current = task;
      function move() {
        if (pending.current !== task) return;
        // 이미 표시 중인 항목은 스크롤 이벤트가 생기지 않을 수 있다.
        if (task.attempts && isOnScreen(id)) {
          cancel();
          return;
        }
        const position = items.current.findIndex(message => message.id === id);
        // 더 측정할 수 없거나 지나치게 오래 걸리는 경우 자동 이동은 멈춘다.
        if (position < 0 || task.stalled >= 12 || task.attempts >= 75) {
          cancel();
          setFailed(true);
          return;
        }
        if (task.attempts === 2) setMoving(true);
        task.attempts++;
        task.stalled++;
        task.timer = setTimeout(move, 80);
        listRef.current?.scrollToIndex({
          index: items.current.length - position - 1,
          viewPosition: 0.5,
          animated: false,
        });
      }
      // 방금 받은 검색 결과는 목록에 반영된 뒤 실제 인덱스로 이동한다.
      if (!items.current.some(item => item.id === id)) {
        task.afterLayout = move;
        setAnchor(null);
      } else move();
    },
    [cancel, isOnScreen, listRef]
  );

  useLayoutEffect(() => {
    const changed = items.current.at(-1)?.id !== listMessages.at(-1)?.id;
    items.current = listMessages;
    if (!messages.length) {
      stop();
      return;
    }
    if (pending.current?.afterLayout) {
      const move = pending.current.afterLayout;
      delete pending.current.afterLayout;
      move();
      return;
    }
    // 긴 대화에서 새 행이 추가되면 가상 목록의 추정 높이가 달라질 수 있다.
    // 수신 직전까지 보던 검색 결과가 화면 밖으로 밀린 경우에만 복원한다.
    if (!changed || pending.current || match == null || !isOnScreen(match)) return;
    if (Platform.OS === "web" && !away) return;
    pending.current = {
      id: match,
      restore: true,
      timer: setTimeout(() => {
        stop();
        // RN Web은 위치만 변하는 셀에 onLayout을 다시 보내지 않는다.
        const node = Platform.OS === "web" && marker.current;
        const viewport = node && listRef.current?.getScrollableNode?.()?.getBoundingClientRect?.();
        if (viewport) {
          const row = node.getBoundingClientRect();
          if (row.bottom < viewport.top || row.top > viewport.bottom) {
            node.scrollIntoView({ block: "center", inline: "nearest" });
          }
          return;
        }
        if (!isOnScreen(match)) select(match);
      }, 160),
    };
  }, [listMessages, messages, match, away, isOnScreen, listRef, select, stop]);

  function latest() {
    close();
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }

  return {
    deferredCount: messages.length - listMessages.length,
    searching,
    open: () => setSearching(true),
    close,
    match,
    marker,
    failed,
    moving,
    select,
    away,
    incoming,
    latest,
    onOffset,
    acceptVisible,
    onScrollToIndexFailed,
    cancel,
  };
}
