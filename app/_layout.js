import { ArchivoBlack_400Regular, useFonts } from "@expo-google-fonts/archivo-black";
import { Oxygen_400Regular, Oxygen_700Bold } from "@expo-google-fonts/oxygen";
import {
  DefaultTheme,
  ErrorBoundary as RouterErrorBoundary,
  Stack,
  ThemeProvider,
} from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import PushNotifications from "../src/components/PushNotifications";
import AppLoading from "../src/components/AppLoading";
import { SEMANTIC } from "../src/constants/theme/color";
import { CurrentUserProvider } from "../src/providers/CurrentUserProvider";

SplashScreen.preventAutoHideAsync();

const navigationTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: SEMANTIC.background },
};

export function ErrorBoundary({ error, retry }) {
  if (__DEV__) return <RouterErrorBoundary error={error} retry={retry} />;

  return (
    <SafeAreaView style={errorStyles.screen}>
      <View style={errorStyles.content}>
        <Text accessibilityRole="header" style={errorStyles.title}>
          화면을 열지 못했어요.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={retry}
          style={({ pressed }) => [errorStyles.retry, pressed && errorStyles.retryPressed]}
        >
          <Text style={errorStyles.retryLabel}>다시 시도</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

export default function RootLayout() {
  return (
    <CurrentUserProvider>
      <AppNavigation />
    </CurrentUserProvider>
  );
}

function AppNavigation() {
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
      {/* Route screens start below the status bar and notch. */}
      <SafeAreaView style={{ flex: 1, backgroundColor: SEMANTIC.background }}>
        <StatusBar style="dark" />
        <PushNotifications />
        <ThemeProvider value={navigationTheme}>
          <Stack initialRouteName="index" screenOptions={{ headerShown: false }}>
            <Stack.Screen name="features" />
          </Stack>
        </ThemeProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const errorStyles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: SEMANTIC.background,
    padding: 24,
  },
  content: { width: "100%", maxWidth: 360, gap: 16 },
  title: {
    color: SEMANTIC.textPrimary,
    fontSize: 20,
    fontWeight: "600",
    textAlign: "center",
  },
  retry: {
    minHeight: 48,
    backgroundColor: SEMANTIC.primary,
    borderRadius: 8,
    padding: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  retryPressed: { backgroundColor: SEMANTIC.primaryLight },
  retryLabel: { color: SEMANTIC.textPrimary, fontSize: 16, fontWeight: "600", textAlign: "center" },
});
