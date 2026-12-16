import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import MenuCard from "../../../src/components/mypage/MenuCard";
import { SEMANTIC } from "../../../src/constants/theme/color";
import { ROUTES } from "../../../src/routes/routes";

export default function Register() {
  const router = useRouter();

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>
        등록하기
      </Text>
      <View style={styles.options}>
        <MenuCard
          icon={<Ionicons name="bag-handle-outline" size={26} color={SEMANTIC.secondary} />}
          title="심부름 등록"
          description="도움이 필요한 일을 올려보세요."
          onPress={() => router.push(ROUTES.ERRAND_WRITE)}
        />
        <MenuCard
          icon={<Ionicons name="search-outline" size={26} color={SEMANTIC.secondary} />}
          title="분실물·습득물 등록"
          description="잃어버리거나 주운 물건을 알려주세요."
          onPress={() => router.push(ROUTES.LOST_FOUND_WRITE)}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 120,
    gap: 24,
  },
  title: { fontSize: 28, fontWeight: "700", color: SEMANTIC.textPrimary },
  options: { gap: 16 },
});
