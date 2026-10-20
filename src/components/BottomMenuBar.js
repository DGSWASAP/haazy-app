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

  if (keyboardVisible) return null;

  return (
    <View style={styles.container}>
      <View style={styles.bar}>
        {state.routes.map((route, index) => {
          const selected = state.index === index;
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
  // The root SafeAreaView reserves the system gesture / navigation area.
  // Keeping the bar in normal layout also reserves space for each screen's content.
  container: {
    backgroundColor: "#F7F8FA",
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
    elevation: 1,
  },
  item: {
    flex: 1,
    minHeight: 58,
    paddingHorizontal: 2,
    paddingVertical: 8,
    borderRadius: 18,
    gap: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedItem: { backgroundColor: "#EAF0FF" },
  label: { color: "#8A91A0", fontSize: 10, fontWeight: "600", textAlign: "center" },
  selectedLabel: { color: BLUE, fontWeight: "700" },
  pressed: { opacity: 0.65 },
});
