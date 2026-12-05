import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import SubPageHeader from "./SubPageHeader";
import { SEMANTIC } from "../../constants/theme/color";

export function OperationsPage({ title, rightAction, children }) {
  return (
    <View style={operationStyles.screen}>
      <SubPageHeader title={title} rightAction={rightAction} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={operationStyles.content}
      >
        {children}
      </ScrollView>
    </View>
  );
}

export function OperationAddButton({ label, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={operationStyles.addButton}
    >
      <Ionicons name="add" size={28} color={SEMANTIC.textPrimary} accessible={false} />
    </Pressable>
  );
}

export function OperationField({ label, ...props }) {
  return (
    <View style={operationStyles.card}>
      <Text style={operationStyles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={[operationStyles.input, props.multiline && operationStyles.multiline]}
        textAlignVertical={props.multiline ? "top" : "center"}
        {...props}
      />
    </View>
  );
}

export const operationStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: SEMANTIC.background },
  content: { padding: 24, gap: 16, width: "100%", maxWidth: 580, alignSelf: "center" },
  addButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  card: { padding: 16, gap: 10, borderRadius: 16, backgroundColor: SEMANTIC.surfaceElevated },
  label: { fontSize: 16, fontWeight: "600", color: SEMANTIC.textPrimary },
  text: { color: SEMANTIC.textPrimary, lineHeight: 22 },
  muted: { color: SEMANTIC.textSecondary, lineHeight: 22 },
  input: {
    borderWidth: 1,
    borderColor: SEMANTIC.border,
    borderRadius: 8,
    padding: 12,
    color: SEMANTIC.textPrimary,
  },
  multiline: { minHeight: 120 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" },
});
