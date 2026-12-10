import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SvgXml } from "react-native-svg";

const BACK_ICON = "<svg width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\"><path d=\"M15 18L9 12L15 6\" stroke=\"#111111\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>";

export default function ChatTab() {
  const router = useRouter();

  return (
    <View style={styles.root}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="메인으로 돌아가기"
        onPress={() => router.navigate("/features/main")}
        style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
      >
        <SvgXml xml={BACK_ICON} width={24} height={24} />
        <Text style={styles.backLabel}>메인으로 돌아가기</Text>
      </Pressable>
      <Text style={styles.message}>채팅 화면 (준비 중)</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FFFFFF", paddingTop: 12, paddingHorizontal: 20 },
  backButton: {
    alignSelf: "flex-start",
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },
  backLabel: { color: "#111111", fontSize: 15, fontWeight: "400", marginLeft: 4 },
  message: { flex: 1, textAlign: "center", textAlignVertical: "center", color: "#111111", fontSize: 20, fontWeight: "400" },
  pressed: { opacity: 0.7 },
});
