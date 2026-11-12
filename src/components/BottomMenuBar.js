import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Image, Keyboard, Platform, Pressable, StyleSheet, View } from "react-native";
import { IMAGES } from "../constants/images";
import LiquidGlass from "./LiquidGlass";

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
const TAB_ORDER = Object.keys(TAB_CONFIG);

export default function BottomMenuBar({ state, descriptors, navigation }) {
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
  const isChat = currentRoute === "chat";
  if (keyboardVisible || currentRoute === "errand-detail" || currentRoute === "errands-write")
    return null;

  const visibleRoutes = state.routes
    .filter(
      route =>
        !["errands-write", "errand-detail"].includes(route.name) &&
        descriptors[route.key].options.href !== null
    )
    .sort((first, second) => TAB_ORDER.indexOf(first.name) - TAB_ORDER.indexOf(second.name));

  return (
    <View style={[styles.container, isChat && styles.chatContainer]}>
      <View style={[styles.bar, isChat && styles.chatBar]}>
        {isChat && <LiquidGlass style={StyleSheet.absoluteFill} intensity={60} />}
        {visibleRoutes
          .filter(route => descriptors[route.key]?.options?.href !== null)
          .map(route => {
            const currentRouteName = state.routes[state.index]?.name;
            const isSelected = currentRouteName === route.name;
            const isExactRoute = isSelected;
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
                  const event = navigation.emit({
                    type: "tabPress",
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!isExactRoute && !event.defaultPrevented) {
                    navigation.navigate(route.name, route.params);
                  }
                }}
                onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
                style={({ pressed }) => [styles.item, pressed && styles.pressed]}
              >
                <View
                  style={[
                    styles.indicator,
                    isSelected && (isChat ? styles.chatActiveIndicator : styles.activeIndicator),
                  ]}
                >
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
                      name={config.icons[isSelected && !isChat ? 1 : 0]}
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
    backgroundColor: "#F7F8FA",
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    backgroundColor: "rgba(110, 115, 125, 0.48)",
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
  chatContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 10,
    backgroundColor: "transparent",
  },
  chatBar: {
    backgroundColor: "rgba(255,255,255,0.72)",
    borderColor: "#FFFFFF",
    borderWidth: 1,
    shadowOpacity: 0,
    elevation: 0,
    overflow: "hidden",
  },
  chatActiveIndicator: { backgroundColor: "#EAEAEA", width: "100%", height: 60, borderRadius: 30 },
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
    backgroundColor: "rgba(255, 255, 255, 0.28)",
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
