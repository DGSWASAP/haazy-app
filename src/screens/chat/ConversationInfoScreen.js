import { Ionicons } from "@expo/vector-icons";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

// 상세 프로필 기능 전까지 보여 주는 임시 상대 정보 화면입니다.
export default function ConversationInfoScreen({ partnerName = "상대방", partnerAvatar = "" }) {
  const router = useRouter();
  const initial = partnerName?.[0]?.toUpperCase() || "?";

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
          hitSlop={12}
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="chevron-back" size={28} color="#222222" />
        </Pressable>
        <Text style={styles.headerTitle}>상대 정보</Text>
        <View style={styles.backButton} />
      </View>
      <View style={styles.profile}>
        {partnerAvatar ? (
          <Image source={{ uri: partnerAvatar }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.initial}>{initial}</Text>
          </View>
        )}
        <Text style={styles.name}>{partnerName}</Text>
        <Text style={styles.note}>상대 프로필과 대화 관리 기능은 준비 중입니다.</Text>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>대화</Text>
        <Text style={styles.item}>알림 설정</Text>
        <Text style={styles.item}>대화 검색</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#FFFFFF" },
  header: {
    height: 56,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: { width: 36, height: 40, alignItems: "center", justifyContent: "center" },
  headerTitle: { color: "#111111", fontSize: 17, fontWeight: "700" },
  profile: { alignItems: "center", paddingTop: 42, paddingBottom: 38 },
  avatar: { width: 96, height: 96, borderRadius: 48, marginBottom: 16, backgroundColor: "#D1D1D6" },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  initial: { color: "#FFFFFF", fontSize: 36, fontWeight: "700" },
  name: { color: "#111111", fontSize: 24, fontWeight: "700" },
  note: { marginTop: 8, color: "#777777", fontSize: 14, textAlign: "center" },
  section: {
    marginHorizontal: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#D8D8D8",
    paddingTop: 18,
  },
  sectionTitle: { color: "#777777", fontSize: 13, fontWeight: "600", marginBottom: 8 },
  item: { color: "#222222", fontSize: 17, paddingVertical: 15 },
});
