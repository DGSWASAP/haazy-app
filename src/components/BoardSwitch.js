import Ionicons from "@expo/vector-icons/Ionicons";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";
import SearchIcon from "../../assets/images/figma/board-search.svg";
import { SEMANTIC } from "../constants/theme/color";

export default function BoardSwitch({ community = false, onChange }) {
  function switchBoard() {
    Keyboard.dismiss();
    onChange();
  }

  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {[
        { label: "대신해요", icon: "home-outline", selected: !community },
        { label: "커뮤니티", icon: "chatbubble-outline", selected: community },
      ].map(({ label, icon, selected }) => (
        <Pressable
          key={label}
          accessibilityLabel={label}
          accessibilityRole="tab"
          accessibilityState={{ selected }}
          onPress={selected || !onChange ? undefined : switchBoard}
          style={[styles.tab, selected && styles.selected]}
        >
          <Ionicons name={icon} size={23} color={selected ? SEMANTIC.secondary : "#777777"} />
        </Pressable>
      ))}
    </View>
  );
}

export function BoardSearchButton({ label, active, onPress }) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ expanded: active }}
      onPress={onPress}
      style={styles.searchButton}
    >
      {active ? <Ionicons name="close" size={20} color={SEMANTIC.secondary} /> : <SearchIcon />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    gap: 8,
  },
  tab: {
    width: 56,
    height: 45,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E8E8E8",
    borderRadius: 24,
  },
  selected: { backgroundColor: "#FFFFFF", elevation: 1 },
  searchButton: {
    width: 45,
    height: 45,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 23,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#FFFFFF",
  },
});
