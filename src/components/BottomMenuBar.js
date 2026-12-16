import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { Image, Keyboard, Platform, Pressable, StyleSheet, View } from "react-native";
import { IMAGES } from "../constants/images";
import { cancelChatNavigation, prepareChatNavigation } from "../services/api/chat/chatApi";
import { GlassSelectionGlyph, GlassSelectionIndicator, useReducedMotion } from "./GlassSelection";
import LiquidGlassBackdrop, { hasNativeLiquidGlass } from "./LiquidGlassBackdrop";

const TAB_CONFIG = {
  "lost-found": {
    icons: ["compass-outline", "compass"],
    size: 28,
  },
  register: {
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
const FULL_SCREEN_ROUTES = [
  "errands-write",
  "errand-detail",
  "lost-found/write",
  "lost-found/detail",
];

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
    FULL_SCREEN_ROUTES.includes(currentRoute)
  )
    return null;

  const visibleRoutes = state.routes.filter(
    route =>
      !FULL_SCREEN_ROUTES.includes(route.name) && descriptors[route.key].options.href !== null
  );
  const selectedIndex = visibleRoutes.findIndex(route => route.key === selectedRoute?.key);
  const itemWidth = visibleRoutes.length ? rowWidth / visibleRoutes.length : 0;

  return (
    <View pointerEvents="box-none" style={styles.container}>
      <View style={[styles.bar, !hasNativeLiquidGlass && styles.fallbackGlass]}>
        <LiquidGlassBackdrop style={styles.glass} />
        <View style={styles.items} onLayout={event => setRowWidth(event.nativeEvent.layout.width)}>
          {rowWidth > 0 && selectedIndex >= 0 && (
            <GlassSelectionIndicator
              index={selectedIndex}
              itemWidth={itemWidth}
              width={Math.min(INDICATOR_HEIGHT + INDICATOR_HORIZONTAL_PADDING * 2, itemWidth)}
              reduceMotion={reduceMotion}
              style={styles.activeIndicator}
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
                    if (route.name === "chat") prepareChatNavigation();
                    else cancelChatNavigation();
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
                    <GlassSelectionGlyph
                      width={config.size}
                      index={index}
                      selectedIndex={selectedIndex}
                      reduceMotion={reduceMotion}
                      style={styles.glyph}
                      renderGlyph={filled => (
                        <Ionicons
                          name={config.icons[filled ? 1 : 0]}
                          size={config.size}
                          color="#000000"
                          accessible={false}
                        />
                      )}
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
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "transparent",
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: Platform.OS === "ios" ? 14 : 12,
    alignItems: "center",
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
    ...(Platform.OS === "ios"
      ? { boxShadow: "0 6px 32px rgba(0, 0, 0, 0.16)" }
      : {
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.16,
          shadowRadius: 16,
        }),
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
  glyph: { height: ICON_CONTAINER_HEIGHT },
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
