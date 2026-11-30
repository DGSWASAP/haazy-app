import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { IMAGES } from "../../constants/images";
import { SEMANTIC } from "../../constants/theme/color";
import useForegroundEffect from "../../hooks/useForegroundEffect";

export default function ErrandCarousel({ items, onOpen }) {
  const scroll = useRef(null);
  const index = useRef(0);
  const [paused, setPaused] = useState(false);
  const [touching, setTouching] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [width, setWidth] = useState(0);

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
      if (paused || touching || reduceMotion || items.length < 2 || !width) return;
      const timer = setInterval(() => {
        index.current = (index.current + 1) % items.length;
        scroll.current?.scrollTo({ x: index.current * 180, animated: index.current !== 0 });
      }, 3500);
      return () => clearInterval(timer);
    }, [items.length, paused, reduceMotion, touching, width])
  );

  return (
    <View>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>
          지금 핫한 심부름 🔥
        </Text>
        {items.length > 1 && !reduceMotion && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`심부름 자동 슬라이드 ${paused ? "재생" : "일시정지"}`}
            onPress={() => setPaused(!paused)}
            style={styles.play}
          >
            <Ionicons name={paused ? "play-outline" : "pause-outline"} size={16} />
          </Pressable>
        )}
      </View>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.track, { paddingRight: Math.max(24, width - 164 - 24) }]}
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        snapToInterval={180}
        decelerationRate="fast"
        onTouchStart={() => setTouching(true)}
        onTouchEnd={() => setTouching(false)}
        onTouchCancel={() => setTouching(false)}
        onScrollBeginDrag={() => setTouching(true)}
        onScrollEndDrag={() => setTouching(false)}
        onScroll={event => {
          index.current = Math.min(
            Math.max(0, Math.round(event.nativeEvent.contentOffset.x / 180)),
            Math.max(0, items.length - 1)
          );
        }}
        scrollEventThrottle={100}
      >
        {items.map(item => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`${item.title}, ${item.price.toLocaleString("ko-KR")}P, 심부름 보기`}
            onPress={() => onOpen(item.id)}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <Text numberOfLines={1} style={styles.badge}>
              {item.price.toLocaleString("ko-KR")}P
            </Text>
            <Image source={IMAGES.LOGO} resizeMode="contain" style={styles.logo} />
            <Text numberOfLines={2} style={styles.cardTitle}>
              {item.title}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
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
  track: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 12, gap: 16 },
  card: {
    width: 164,
    minHeight: 180,
    padding: 14,
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: SEMANTIC.surfaceElevated,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E8E8E8",
    boxShadow: "0 2px 7px rgba(0,0,0,0.08)",
  },
  badge: {
    alignSelf: "flex-start",
    color: SEMANTIC.textSecondary,
    fontSize: 10,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: SEMANTIC.background,
  },
  logo: { width: 106, height: 98 },
  cardTitle: { fontSize: 12, lineHeight: 18, color: SEMANTIC.secondary, textAlign: "center" },
  pressed: { opacity: 0.7 },
});
