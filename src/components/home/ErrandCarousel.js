import Ionicons from "@expo/vector-icons/Ionicons";
import { getErrandPhotos } from "@services/api/errand/errandApi";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { IMAGES } from "../../constants/images";
import { SEMANTIC } from "../../constants/theme/color";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import { ErrandPhoto } from "../errand/ErrandPhoto";

const CARD_SIZE = 164;
const CARD_GAP = 16;
const CARD_STEP = CARD_SIZE + CARD_GAP;
const CENTER_SCALE = 1.08;
const CARD_GROWTH = Math.ceil((CARD_SIZE * (CENTER_SCALE - 1)) / 2);
const FEATURED_LIMIT = 6;
const CENTER_HOLD_MS = 2400;
const SCROLL_EVENT_GRACE_MS = 1000;

function originalCardOffset(x, firstOffset, cycle) {
  const relative = Math.round((x - firstOffset) / CARD_STEP) * CARD_STEP;
  return firstOffset + (((relative % cycle) + cycle) % cycle);
}

function ErrandCarouselCard({ item, index, itemCount, trackCount, inset, scrollX, onOpen }) {
  const [photo] = getErrandPhotos(item);
  const points = `${item.price.toLocaleString("ko-KR")}P`;
  const photoStyle = [StyleSheet.absoluteFill, styles.photo];

  function renderCards(image) {
    const cards = [];
    for (let slot = index % itemCount; slot < trackCount; slot += itemCount) {
      const repeated = slot !== index;
      const center = slot * CARD_STEP;
      const scale =
        scrollX?.interpolate({
          inputRange: [center - CARD_STEP, center, center + CARD_STEP],
          outputRange: [1, CENTER_SCALE, 1],
          extrapolate: "clamp",
        }) ?? 1;
      cards.push(
        <Animated.View
          key={slot}
          style={[styles.cardSlot, { left: inset + center, transform: [{ scale }] }]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={repeated ? undefined : `${item.title}, ${points}, 심부름 보기`}
            aria-hidden={repeated || undefined}
            tabIndex={repeated ? -1 : undefined}
            onPress={() => onOpen(item.id)}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            {image}
            <View style={styles.cardContent}>
              <View style={styles.badge}>
                <Text numberOfLines={1} style={styles.cardTitle}>
                  {item.title}
                </Text>
                <Text numberOfLines={1} style={styles.points}>
                  {points}
                </Text>
              </View>
            </View>
          </Pressable>
        </Animated.View>
      );
    }
    return cards;
  }

  return photo ? (
    <ErrandPhoto
      photo={photo}
      style={photoStyle}
      fallbackSource={IMAGES.LOGO}
      accessibilityLabel={null}
    >
      {renderCards}
    </ErrandPhoto>
  ) : (
    renderCards(
      <Image source={IMAGES.LOGO} resizeMode="cover" style={photoStyle} accessible={false} />
    )
  );
}

export default function ErrandCarousel({ items, onOpen }) {
  const scroll = useRef(null);
  const [scrollX] = useState(() => new Animated.Value(0));
  const offset = useRef(0);
  const alignedTrack = useRef(null);
  const onArrival = useRef(null);
  const userDrag = useRef(false);
  const [paused, setPaused] = useState(false);
  const [touching, setTouching] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [width, setWidth] = useState(0);
  const featured = useMemo(
    () => [...items].sort((first, second) => second.price - first.price).slice(0, FEATURED_LIMIT),
    [items]
  );
  const looping = featured.length > 1 && !reduceMotion;
  const cycle = featured.length * CARD_STEP;
  const inset = Math.max(0, (width - CARD_SIZE) / 2);
  const leadingCount = looping && width > 0 ? Math.max(1, Math.ceil(inset / CARD_STEP)) : 0;
  const firstOffset = leadingCount * CARD_STEP;
  const trackCount = featured.length + (leadingCount ? leadingCount * 2 + 1 : 0);
  const trackWidth = 2 * inset + Math.max(0, trackCount * CARD_STEP - CARD_GAP);
  const jumpTo = useCallback(
    x => {
      offset.current = x;
      scrollX.setValue(x);
      scroll.current?.scrollTo({ x, animated: false });
    },
    [scrollX]
  );
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
        useNativeDriver: Platform.OS !== "web",
      }),
    [scrollX]
  );

  useEffect(() => {
    const listener = scrollX.addListener(({ value }) => {
      offset.current = value;
      onArrival.current?.(value);
    });
    return () => scrollX.removeListener(listener);
  }, [scrollX]);

  useEffect(() => {
    let active = true;
    const update = value => active && setReduceMotion(value);
    AccessibilityInfo.isReduceMotionEnabled()
      .then(update)
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", update);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useForegroundEffect(
    useCallback(() => {
      if (paused || touching || dragging || !looping || !firstOffset) return;
      let timer;
      let target = null;

      function hold() {
        clearTimeout(timer);
        target = null;
        timer = setTimeout(advance, CENTER_HOLD_MS);
      }

      function advance() {
        userDrag.current = false;
        const centered = originalCardOffset(offset.current, firstOffset, cycle);
        if (Math.abs(offset.current - centered) > 1) jumpTo(centered);
        target = centered + CARD_STEP;
        timer = setTimeout(settle, SCROLL_EVENT_GRACE_MS);
        scroll.current?.scrollTo({ x: target, animated: true });
      }

      function settle() {
        const wrapped = target === firstOffset + cycle;
        offset.current = target;
        hold();
        if (wrapped) {
          // Matching cards on both sides keep the centered frame identical at the seam.
          jumpTo(firstOffset);
        }
      }

      onArrival.current = x => {
        if (target === null || Math.abs(target - x) > 1) return false;
        settle();
        return true;
      };
      hold();
      return () => {
        clearTimeout(timer);
        onArrival.current = null;
      };
    }, [cycle, dragging, firstOffset, jumpTo, looping, paused, touching])
  );

  const finishScroll = useCallback(
    x => {
      if (onArrival.current?.(x) || !firstOffset) return;
      const snapped = Math.round(x / CARD_STEP) * CARD_STEP;
      if (Math.abs(snapped - x) > 1) return;
      const original = originalCardOffset(snapped, firstOffset, cycle);
      if (original !== snapped && Math.abs(offset.current - original) > 1) jumpTo(original);
    },
    [cycle, firstOffset, jumpTo]
  );

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const viewport = scroll.current?.getScrollableNode?.();
    if (!viewport) return;
    const handleEnd = () => finishScroll(viewport.scrollLeft);
    viewport.addEventListener("scrollend", handleEnd);
    return () => viewport.removeEventListener("scrollend", handleEnd);
  }, [finishScroll]);

  return (
    <View>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>
          지금 핫한 심부름 🔥
        </Text>
        {looping && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`심부름 자동 슬라이드 ${paused ? "재생" : "일시정지"}`}
            onPress={() => setPaused(current => !current)}
            style={styles.play}
          >
            <Ionicons name={paused ? "play-outline" : "pause-outline"} size={16} />
          </Pressable>
        )}
      </View>
      <Animated.ScrollView
        ref={scroll}
        horizontal
        style={Platform.OS === "web" ? styles.webScroll : undefined}
        showsHorizontalScrollIndicator={false}
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        onContentSizeChange={() => {
          const track = `${firstOffset}:${cycle}`;
          if (!width || !cycle || alignedTrack.current === track) return;
          alignedTrack.current = track;
          if (offset.current !== firstOffset) jumpTo(firstOffset);
        }}
        snapToInterval={CARD_STEP}
        decelerationRate="fast"
        onTouchStart={() => setTouching(true)}
        onTouchEnd={() => setTouching(false)}
        onTouchCancel={() => setTouching(false)}
        onScrollBeginDrag={() => {
          userDrag.current = true;
          setDragging(true);
        }}
        onScrollEndDrag={({ nativeEvent }) => {
          setDragging(false);
          if (!nativeEvent.velocity?.x) finishScroll(nativeEvent.contentOffset.x);
        }}
        onMomentumScrollBegin={() => {
          if (userDrag.current) setDragging(true);
        }}
        onMomentumScrollEnd={({ nativeEvent }) => {
          userDrag.current = false;
          setDragging(false);
          finishScroll(nativeEvent.contentOffset.x);
        }}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        <View style={[styles.track, { width: trackWidth }]}>
          {featured.map((item, index) => (
            <ErrandCarouselCard
              key={item.id}
              item={item}
              index={leadingCount + index}
              itemCount={featured.length}
              trackCount={trackCount}
              inset={inset}
              scrollX={reduceMotion ? null : scrollX}
              onOpen={onOpen}
            />
          ))}
        </View>
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    paddingHorizontal: 24,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { color: SEMANTIC.secondary, fontSize: 17, fontWeight: "500" },
  play: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  track: { height: CARD_SIZE + 20 + CARD_GROWTH * 2 },
  webScroll: { scrollSnapType: "x mandatory" },
  cardSlot: {
    position: "absolute",
    top: 8 + CARD_GROWTH,
    ...(Platform.OS === "web" ? { scrollSnapAlign: "center" } : {}),
  },
  card: {
    width: CARD_SIZE,
    height: CARD_SIZE,
    overflow: "hidden",
    backgroundColor: SEMANTIC.surfaceElevated,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E8E8E8",
    boxShadow: "0 2px 7px rgba(0,0,0,0.08)",
  },
  cardContent: { padding: 12 },
  badge: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 24,
    backgroundColor: SEMANTIC.surfaceElevated,
    boxShadow: "0 2px 8px rgba(0,0,0,0.18)",
  },
  photo: { width: "100%", height: "100%" },
  cardTitle: { flexShrink: 1, fontSize: 11, color: SEMANTIC.secondary },
  points: { flexShrink: 1, fontSize: 11, fontWeight: "600", color: "#C62828" },
  pressed: { opacity: 0.7 },
});
