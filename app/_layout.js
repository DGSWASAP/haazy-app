import { ArchivoBlack_400Regular, useFonts } from "@expo-google-fonts/archivo-black";
import { Oxygen_400Regular, Oxygen_700Bold } from "@expo-google-fonts/oxygen";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import AppLoading from "../src/components/AppLoading";
import { CurrentUserProvider, useCurrentUser } from "../src/providers/CurrentUserProvider";

SplashScreen.preventAutoHideAsync();

/**
 * 세션 상태에 따라 로그인/홈으로 리다이렉트하는 내부 컴포넌트.
 * CurrentUserProvider 안에서 렌더링되어야 합니다.
 */
function RootNavigator() {
  const { status } = useCurrentUser();

  // 세션 복원 중에는 아무것도 렌더링하지 않음 (스플래시 화면이 대신 표시됨)
  if (status === "restoring") return null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" redirect={status === "authenticated"} />
      <Stack.Screen name="features" />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    ArchivoBlack_400Regular,
    Oxygen_400Regular,
    Oxygen_700Bold,
  });

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  if (!loaded && !error) {
    return <AppLoading />;
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: "#F8F8F8" }}>
        <StatusBar style="dark" />
        <CurrentUserProvider>
          <RootNavigator />
        </CurrentUserProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
