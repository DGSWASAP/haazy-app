import { Ionicons } from "@expo/vector-icons";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { IMAGES } from "../constants/images";
import LiquidGlassBackdrop, { hasNativeLiquidGlass } from "./LiquidGlassBackdrop";

const TAB_CONFIG = {
  "lost-found": {
    icons: ["compass-outline", "compass"],
    size: 28,
  },
  errands: {
    icons: ["add-circle-outline", "add-circle"],
    size: 30,
  },
  chat: {
    icons: ["paper-plane-outline", "paper-plane"],
    size: 25,
  },
  "home/Home": {
    icons: ["home-outline", "home"],
    size: 26,
  },
  mypage: {
    isAvatar: true,
  },
};

const INDICATOR_HEIGHT = 62;
const INDICATOR_HORIZONTAL_PADDING = 12;
const ICON_CONTAINER_HEIGHT = 54;

function moveTabValue(value, toValue) {
  return Animated.timing(value, {
    toValue,
    duration: 300,
    easing: Easing.bezier(0.42, 0, 0.58, 1),
    useNativeDriver: Platform.OS !== "web",
    isInteraction: false,
  });
}

function useReducedMotion(measured) {
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    if (!measured) return;
    let active = true;
    const update = enabled => {
      if (active) setReduceMotion(enabled);
    };
    AccessibilityInfo.isReduceMotionEnabled()
      .then(update)
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", update);
    return () => {
      active = false;
      subscription.remove();
    };
  }, [measured]);

  return reduceMotion;
}

function TabIndicator({ index, itemWidth, reduceMotion }) {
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

    const transition = moveTabValue(offset, target);
    transition.start();
    return () => transition.stop();
  }, [itemWidth, offset, reduceMotion, target]);

  const width = Math.min(INDICATOR_HEIGHT + INDICATOR_HORIZONTAL_PADDING * 2, itemWidth);
  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      style={[
        styles.activeIndicator,
        { width, left: (itemWidth - width) / 2, transform: [{ translateX: offset }] },
      ]}
    />
  );
}

function IconWipeLayer({ name, size, offset, shift }) {
  // Move the clipping window while keeping the glyph itself stationary.
  const [mask, glyph] = useMemo(() => {
    const translateX = shift === 0 ? offset : Animated.add(offset, shift);
    return [translateX, Animated.multiply(translateX, -1)];
  }, [offset, shift]);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.wipeLayer, { transform: [{ translateX: mask }] }]}
    >
      <Animated.View style={{ transform: [{ translateX: glyph }] }}>
        <Ionicons name={name} size={size} color="#000000" accessible={false} />
      </Animated.View>
    </Animated.View>
  );
}

function TabGlyph({ icons, size, index, selectedIndex, reduceMotion }) {
  const selected = index === selectedIndex;
  const [offset] = useState(() => new Animated.Value(selected ? 0 : size));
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
      offset.setValue(selected ? 0 : size);
      isEmpty.current = !selected;
      return;
    }
    if (selected === (index === previous)) return;

    const direction = Math.sign(selectedIndex - previous);
    animation.current?.stop();
    if (selected && isEmpty.current) offset.setValue(-direction * size);
    isEmpty.current = false;
    const transition = moveTabValue(offset, selected ? 0 : direction * size);
    animation.current = transition;
    transition.start(({ finished }) => {
      if (finished && animation.current === transition) {
        isEmpty.current = !selected;
        animation.current = null;
      }
    });
  }, [index, offset, reduceMotion, selected, selectedIndex, size]);

  return (
    <View pointerEvents="none" aria-hidden style={[styles.glyph, { width: size }]}>
      <IconWipeLayer name={icons[0]} size={size} offset={offset} shift={-size} />
      <IconWipeLayer name={icons[1]} size={size} offset={offset} shift={0} />
      <IconWipeLayer name={icons[0]} size={size} offset={offset} shift={size} />
    </View>
  );
}

export default function BottomMenuBar({ state, descriptors, emitter, navigateToTab }) {
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [rowWidth, setRowWidth] = useState(0);
  const reduceMotion = useReducedMotion(rowWidth > 0);

  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setKeyboardVisible(true)
    );
    const hide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardVisible(false)
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const selectedRoute = state.routes[state.index];
  const currentRoute = selectedRoute?.name;
  const tabBarStyle = StyleSheet.flatten(descriptors[selectedRoute?.key]?.options?.tabBarStyle);
  if (
    keyboardVisible ||
    tabBarStyle?.display === "none" ||
    currentRoute === "errand-detail" ||
    currentRoute === "errands-write"
  )
    return null;

  const visibleRoutes = state.routes.filter(
    route =>
      !["errands-write", "errand-detail"].includes(route.name) &&
      descriptors[route.key].options.href !== null
  );
  const selectedIndex = visibleRoutes.findIndex(route => route.key === selectedRoute?.key);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.container, currentRoute === "home/Home" && styles.overlay]}
    >
      <View style={[styles.bar, !hasNativeLiquidGlass && styles.fallbackGlass]}>
        <LiquidGlassBackdrop style={styles.glass} />
        <View style={styles.items} onLayout={event => setRowWidth(event.nativeEvent.layout.width)}>
          {rowWidth > 0 && selectedIndex >= 0 && (
            <TabIndicator
              index={selectedIndex}
              itemWidth={rowWidth / visibleRoutes.length}
              reduceMotion={reduceMotion}
            />
          )}
          {visibleRoutes.map((route, index) => {
            const isSelected = index === selectedIndex;
            const { options } = descriptors[route.key];
            const label = options.title || route.name;
            const config = TAB_CONFIG[route.name] || {
              icons: ["ellipse-outline", "ellipse"],
              size: 24,
            };

            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityLabel={options.tabBarAccessibilityLabel || label}
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  const event = emitter.emit({
                    type: "tabPress",
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!isSelected && !event.defaultPrevented) {
                    navigateToTab(route.key);
                  }
                }}
                onLongPress={() => emitter.emit({ type: "tabLongPress", target: route.key })}
                style={({ pressed }) => [styles.item, pressed && styles.pressed]}
              >
                <View style={styles.icon}>
                  {config.isAvatar ? (
                    <View style={[styles.avatarCircle, isSelected && styles.activeAvatarCircle]}>
                      <Image
                        source={IMAGES.LOGO}
                        style={styles.avatarImage}
                        resizeMode="contain"
                        accessible={false}
                      />
                    </View>
                  ) : rowWidth > 0 && selectedIndex >= 0 ? (
                    <TabGlyph
                      icons={config.icons}
                      size={config.size}
                      index={index}
                      selectedIndex={selectedIndex}
                      reduceMotion={reduceMotion}
                    />
                  ) : (
                    <Ionicons
                      name={config.icons[isSelected ? 1 : 0]}
                      size={config.size}
                      color="#000000"
                      accessible={false}
                    />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "transparent",
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: Platform.OS === "ios" ? 14 : 12,
    alignItems: "center",
  },
  overlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
  bar: {
    width: "100%",
    maxWidth: 420,
    height: 68,
    borderRadius: 34,
    paddingHorizontal: 8,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  glass: { borderRadius: 34 },
  fallbackGlass: {
    backgroundColor: "rgba(255, 255, 255, 0.72)",
    borderColor: "rgba(255, 255, 255, 0.65)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 8,
    ...(Platform.OS === "web"
      ? {
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
        }
      : {}),
  },
  items: { flex: 1, flexDirection: "row" },
  item: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  icon: {
    height: ICON_CONTAINER_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
  },
  glyph: { height: ICON_CONTAINER_HEIGHT, overflow: "hidden" },
  wipeLayer: { justifyContent: "center", overflow: "hidden" },
  activeIndicator: {
    position: "absolute",
    top: "50%",
    marginTop: -INDICATOR_HEIGHT / 2,
    height: INDICATOR_HEIGHT,
    backgroundColor: "rgba(110, 115, 125, 0.12)",
    borderRadius: INDICATOR_HEIGHT / 2,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    opacity: 0.75,
  },
  activeAvatarCircle: {
    opacity: 1,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 3,
  },
  avatarImage: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  pressed: {
    opacity: 0.7,
  },
});
