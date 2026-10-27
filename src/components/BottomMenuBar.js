import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";

const BLUE = "#608EFF";
const TAB_ICONS = {
  errands: ["home-outline", "home"],
  "home/Home": ["chatbubbles-outline", "chatbubbles"],
  chat: ["chatbubble-ellipses-outline", "chatbubble-ellipses"],
  "lost-found": ["search-outline", "search"],
  "my-page": ["person-outline", "person"],
};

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
  if (keyboardVisible && currentRoute !== "errands-write") return null;
  if (currentRoute === "errand-detail") return null;

  const visibleRoutes = state.routes.filter(
    route =>
      !["errands-write", "errand-detail"].includes(route.name) &&
      descriptors[route.key].options.href !== null
  );

  return (
    <View style={styles.container}>
      <View style={styles.bar}>
        {visibleRoutes.map(route => {
          const selected = state.routes[state.index]?.key === route.key;
          const { options } = descriptors[route.key];
          const label = options.title || route.name;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={options.tabBarAccessibilityLabel || label}
              accessibilityState={{ selected }}
              onPress={() => {
                const event = navigation.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!selected && !event.defaultPrevented) {
                  navigation.navigate(route.name, route.params);
                }
              }}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
              style={({ pressed }) => [
                styles.item,
                selected && styles.selectedItem,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={TAB_ICONS[route.name]?.[selected ? 1 : 0] || "ellipse-outline"}
                size={22}
                color={selected ? BLUE : "#8A91A0"}
                accessible={false}
              />
              <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#F8F8F8",
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 12,
  },
  bar: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    flexDirection: "row",
    padding: 6,
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#ECEEF2",
    shadowColor: "#273D76",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 3,
  },
  item: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: 2,
    paddingVertical: 7,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  selectedItem: { backgroundColor: "#EEF3FF" },
  label: { color: "#858B98", fontSize: 10, fontWeight: "600", textAlign: "center" },
  selectedLabel: { color: BLUE, fontWeight: "700" },
  pressed: { opacity: 0.65 },
});
