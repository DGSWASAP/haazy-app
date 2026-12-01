import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from "react-native";

function moveSelectionValue(value, toValue) {
  return Animated.timing(value, {
    toValue,
    duration: 300,
    easing: Easing.bezier(0.42, 0, 0.58, 1),
    useNativeDriver: Platform.OS !== "web",
    isInteraction: false,
  });
}

export function useReducedMotion(enabled) {
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const update = reduced => {
      if (active) setReduceMotion(reduced);
    };
    AccessibilityInfo.isReduceMotionEnabled()
      .then(update)
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", update);
    return () => {
      active = false;
      subscription.remove();
    };
  }, [enabled]);

  return reduceMotion;
}

export function GlassSelectionIndicator({
  index,
  itemWidth,
  width = itemWidth,
  reduceMotion,
  style,
}) {
  const target = itemWidth * index;
  const [offset] = useState(() => new Animated.Value(target));
  const previousWidth = useRef(itemWidth);
  const previousTarget = useRef(target);

  useLayoutEffect(() => {
    const resized = previousWidth.current !== itemWidth;
    const moved = previousTarget.current !== target;
    previousWidth.current = itemWidth;
    previousTarget.current = target;
    if (reduceMotion || resized) {
      offset.setValue(target);
      return;
    }
    if (!moved) return;

    const transition = moveSelectionValue(offset, target);
    transition.start();
    return () => transition.stop();
  }, [itemWidth, offset, reduceMotion, target]);

  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      style={[style, { width, left: (itemWidth - width) / 2, transform: [{ translateX: offset }] }]}
    />
  );
}

function GlyphWipeLayer({ offset, shift, children }) {
  // Move the clipping window while keeping the glyph itself stationary.
  const [mask, glyph] = useMemo(() => {
    const translateX = shift === 0 ? offset : Animated.add(offset, shift);
    return [translateX, Animated.multiply(translateX, -1)];
  }, [offset, shift]);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.wipeLayer, { transform: [{ translateX: mask }] }]}
    >
      <Animated.View style={{ transform: [{ translateX: glyph }] }}>{children}</Animated.View>
    </Animated.View>
  );
}

export function GlassSelectionGlyph({
  width,
  index,
  selectedIndex,
  reduceMotion,
  style,
  renderGlyph,
}) {
  const selected = index === selectedIndex;
  const [offset] = useState(() => new Animated.Value(selected ? 0 : width));
  const previousIndex = useRef(selectedIndex);
  const isEmpty = useRef(!selected);
  const animation = useRef(null);

  useLayoutEffect(() => () => animation.current?.stop(), []);

  useLayoutEffect(() => {
    const previous = previousIndex.current;
    previousIndex.current = selectedIndex;

    if (reduceMotion) {
      animation.current?.stop();
      animation.current = null;
      offset.setValue(selected ? 0 : width);
      isEmpty.current = !selected;
      return;
    }
    if (selected === (index === previous)) return;

    const direction = Math.sign(selectedIndex - previous);
    animation.current?.stop();
    if (selected && isEmpty.current) offset.setValue(-direction * width);
    isEmpty.current = false;
    const transition = moveSelectionValue(offset, selected ? 0 : direction * width);
    animation.current = transition;
    transition.start(({ finished }) => {
      if (finished && animation.current === transition) {
        isEmpty.current = !selected;
        animation.current = null;
      }
    });
  }, [index, offset, reduceMotion, selected, selectedIndex, width]);

  return (
    <View pointerEvents="none" aria-hidden style={[styles.glyph, style, { width }]}>
      <GlyphWipeLayer offset={offset} shift={-width}>
        {renderGlyph(false)}
      </GlyphWipeLayer>
      <GlyphWipeLayer offset={offset} shift={0}>
        {renderGlyph(true)}
      </GlyphWipeLayer>
      <GlyphWipeLayer offset={offset} shift={width}>
        {renderGlyph(false)}
      </GlyphWipeLayer>
    </View>
  );
}

const styles = StyleSheet.create({
  glyph: { overflow: "hidden" },
  wipeLayer: { justifyContent: "center", overflow: "hidden" },
});
