import { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";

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

  return (
    <View style={styles.container}>
      <View style={styles.bar}>
        {state.routes
          .filter(route =>
            !["errands-write", "errand-detail"].includes(route.name) &&
            descriptors[route.key].options.href !== null
          )
          .map(route => {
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
    backgroundColor: "#F8F8F8",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  bar: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    flexDirection: "row",
    padding: 5,
    borderRadius: 32,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F0F0F0",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 5,
    elevation: 5,
  },
  item: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 2,
    paddingVertical: 12,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedItem: { backgroundColor: "#303030" },
  label: { color: "#858585", fontSize: 11, fontWeight: "700", textAlign: "center" },
  selectedLabel: { color: "#FFFFFF" },
  pressed: { opacity: 0.65 },
});
