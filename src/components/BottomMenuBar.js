import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Image, Keyboard, Platform, Pressable, StyleSheet, View } from "react-native";
import { IMAGES } from "../constants/images";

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

export default function BottomMenuBar({ state, descriptors, emitter, navigateToTab }) {
  const [keyboardVisible, setKeyboardVisible] = useState(false);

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

  const currentRoute = state.routes[state.index]?.name;
  const tabBarStyle = StyleSheet.flatten(
    descriptors[state.routes[state.index]?.key]?.options?.tabBarStyle
  );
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

  return (
    <View
      pointerEvents="box-none"
      style={[styles.container, currentRoute === "home/Home" && styles.overlay]}
    >
      <View style={styles.bar}>
        {visibleRoutes
          .filter(route => descriptors[route.key]?.options?.href !== null)
          .map(route => {
            const isSelected = state.routes[state.index]?.key === route.key;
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
                <View style={[styles.indicator, isSelected && styles.activeIndicator]}>
                  {config.isAvatar ? (
                    <View style={[styles.avatarCircle, isSelected && styles.activeAvatarCircle]}>
                      <Image
                        source={IMAGES.LOGO}
                        style={styles.avatarImage}
                        resizeMode="contain"
                        accessible={false}
                      />
                    </View>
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    backgroundColor: "rgba(255, 255, 255, 0.72)",
    borderWidth: 1.5,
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
  item: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  indicator: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  activeIndicator: {
    backgroundColor: "rgba(110, 115, 125, 0.12)",
    borderRadius: 27,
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
