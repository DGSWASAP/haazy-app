import OfflineChat from "../screens/chat/OfflineChat";
import { Redirect, useSegments } from "expo-router";
import { useLayoutEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useCurrentUser } from "../providers/CurrentUserProvider";
import { ROUTES } from "../routes/routes";

const restoreErrorMessages = {
  NETWORK_ERROR: "서버에 연결할 수 없습니다. 네트워크를 확인해주세요.",
  REQUEST_TIMEOUT: "서버 응답 시간이 초과되었습니다.",
};

export default function SessionGate({ children }) {
  const segments = useSegments();
  const { status, profile, error, refreshProfile, identityRevision, chatStorageFailed } =
    useCurrentUser();
  if (status === "offline")
    return (
      <OfflineChat
        key={identityRevision}
        identity={identityRevision}
        retry={() => refreshProfile(true)}
      />
    );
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
  if (chatStorageFailed)
    return (
      <>
        <Text accessibilityRole="alert">기기에 채팅을 저장하지 못했습니다.</Text>
        {children}
      </>
    );
  return children;
}

const tabMenus = ["home/Home", "lost-found", "register", "chat", "mypage"];
const accountMenus = ["myconfig", "mypost", "myerrand", "mypoint", "notices"];

// 네비게이터까지 내리면 Expo Router가 복원 후 첫 경로(채팅 또는 관리자)를 선택한다.
// 화면은 인증 전까지 내리고, 계정이 바뀔 때는 메뉴 이름만 남겨 새 경로로 연다.
function SessionNavigator({ navigation, state, children }) {
  const { status, identityRevision } = useCurrentUser();
  const active = state.routes[state.index];
  const [session, setSession] = useState({ identityRevision });
  if (status === "authenticated" && session.identityRevision !== identityRevision) {
    setSession({
      identityRevision,
      discard: Number.isSafeInteger(session.identityRevision) ? active.key : null,
    });
  }

  const switching = status === "authenticated" && session.discard === active.key;
  useLayoutEffect(() => {
    if (!switching) return;
    const menus = state.type === "tab" ? tabMenus : accountMenus;
    const name = menus.includes(active.name) ? active.name : menus[0];
    // SDK 58의 reset은 완전한 상태를 받는다. 이전 경로 키, 파라미터, 방문 기록은 넘기지 않는다.
    navigation.reset({ ...state, history: undefined, index: 0, routes: [{ name }] });
  }, [switching, state, navigation, active.name]);

  if (switching) return <ActivityIndicator accessibilityLabel="로그인 확인 중" />;
  return <SessionGate key={identityRevision}>{children}</SessionGate>;
}

export function renderSessionLayout({ navigation, state, children }) {
  return (
    <SessionNavigator navigation={navigation} state={state}>
      {children}
    </SessionNavigator>
  );
}
