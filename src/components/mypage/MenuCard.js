import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, Text, View } from "react-native";
import { styles } from "./style";

/**
 * 마이페이지 개별 메뉴 카드
 */
export default function MenuCard({ icon, title, description, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${description}`}
      onPress={onPress}
      style={({ pressed }) => [styles.menuCard, pressed && styles.menuCardPressed]}
    >
      <View style={styles.menuIconCircle}>{icon}</View>
      <View style={styles.menuTextWrap}>
        <Text style={styles.menuTitle}>{title}</Text>
        <Text style={styles.menuDescription}>{description}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color="#8E8E93" />
    </Pressable>
  );
}
