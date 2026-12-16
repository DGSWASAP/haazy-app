import { useCallback, useState } from "react";

export const POST_VISIBILITY = { itemVisiblePercentThreshold: 0 };

// FlatList can mount many offscreen rows. Start with two cards while it measures.
export function usePostWindow() {
  const [range, setRange] = useState({ first: 0, last: 1 });
  const onViewableItemsChanged = useCallback(({ viewableItems }) => {
    const indices = viewableItems.map(entry => entry.index).filter(Number.isInteger);
    if (!indices.length) return;
    const first = Math.min(...indices) - 1;
    const last = Math.max(...indices) + 1;
    setRange(current =>
      current.first === first && current.last === last ? current : { first, last }
    );
  }, []);
  return {
    onViewableItemsChanged,
    isNear: index => index >= range.first && index <= range.last,
  };
}

// Moving past a mounted card must not cancel a like or discard its result.
export function useStartedPost(near) {
  const [started, setStarted] = useState(near);
  if (near && !started) setStarted(true);
  return started || near;
}
