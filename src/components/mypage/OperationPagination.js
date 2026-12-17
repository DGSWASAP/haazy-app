import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SEMANTIC } from "../../constants/theme/color";

export default function OperationPagination({ page, hasNext, onPage, disabled = false }) {
  const previousDisabled = disabled || page === 0;
  const nextDisabled = disabled || !hasNext;
  return (
    <View style={styles.pagination}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="이전 페이지"
        disabled={previousDisabled}
        onPress={() => onPage(page - 1)}
        style={styles.iconButton}
      >
        <Ionicons
          name="chevron-back-outline"
          size={21}
          color={previousDisabled ? SEMANTIC.secondaryMuted : SEMANTIC.textSecondary}
          accessible={false}
        />
      </Pressable>
      <Text style={styles.pageNumber}>페이지 {page + 1}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="다음 페이지"
        disabled={nextDisabled}
        onPress={() => onPage(page + 1)}
        style={styles.iconButton}
      >
        <Ionicons
          name="chevron-forward-outline"
          size={21}
          color={nextDisabled ? SEMANTIC.secondaryMuted : SEMANTIC.textSecondary}
          accessible={false}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  pagination: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 },
  pageNumber: { fontSize: 16, color: SEMANTIC.textPrimary },
});
