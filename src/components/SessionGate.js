import { Redirect, useSegments } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useCurrentUser } from "../providers/CurrentUserProvider";
import { ROUTES } from "../routes/routes";

export default function SessionGate({ children }) {
  const segments = useSegments();
  const { status, error, refreshProfile } = useCurrentUser();
  if (segments[0] === "features" && segments[1] === "auth") return children;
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
  // shortcut: /me 권한 필드 확정 전에는 운영자 화면을 열지 않는다.
  if (segments.includes("admin")) return <Text>운영자 권한을 확인할 수 없습니다.</Text>;
  return children;
}
