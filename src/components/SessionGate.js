import { Redirect, useSegments } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useCurrentUser } from "../providers/CurrentUserProvider";
import { ROUTES } from "../routes/routes";

const restoreErrorMessages = {
  NETWORK_ERROR: "서버에 연결할 수 없습니다. 네트워크를 확인해주세요.",
  REQUEST_TIMEOUT: "서버 응답 시간이 초과되었습니다.",
};

export default function SessionGate({ children }) {
  const segments = useSegments();
  const { status, profile, error, refreshProfile } = useCurrentUser();
  if (status === "anonymous") return <Redirect href={ROUTES.LOGIN} />;
  if (status === "restoring") {
    return error ? (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          gap: 16,
          paddingHorizontal: 24,
        }}
      >
        <Text accessibilityRole="alert" style={{ textAlign: "center" }}>
          {restoreErrorMessages[error.code] ?? "사용자 정보를 확인하지 못했습니다."}
        </Text>
        <Pressable accessibilityRole="button" onPress={() => refreshProfile(true)}>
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
