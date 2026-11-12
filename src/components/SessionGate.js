import { Redirect, useSegments } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useCurrentUser } from "../providers/CurrentUserProvider";
import { ROUTES } from "../routes/routes";

export default function SessionGate({ children }) {
  const segments = useSegments();
  const { status, profile, error, refreshProfile } = useCurrentUser();
  if (status === "anonymous") return <Redirect href={ROUTES.LOGIN} />;
  if (status === "restoring") {
    return error ? (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", gap: 16 }}>
        <Text accessibilityRole="alert">사용자 정보를 확인하지 못했습니다.</Text>
        <Pressable accessibilityRole="button" onPress={() => refreshProfile()}>
          <Text>다시 시도</Text>
        </Pressable>
      </View>
    ) : (
      <ActivityIndicator accessibilityLabel="로그인 확인 중" />
    );
  }
  if (segments.includes("admin") && (status !== "authenticated" || profile?.grade !== "ADMIN"))
    return <Text accessibilityRole="alert">관리자 권한이 필요합니다.</Text>;
  return children;
}
