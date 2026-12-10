import { ArchivoBlack_400Regular, useFonts } from "@expo-google-fonts/archivo-black";
import { Oxygen_400Regular, Oxygen_700Bold } from "@expo-google-fonts/oxygen";
import { DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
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
      {/* Route screens start below the status bar and notch. */}
      <SafeAreaView style={{ flex: 1, backgroundColor: SEMANTIC.background }}>
        <StatusBar style="dark" />
        <CurrentUserProvider>
          <PushNotifications />
          <ThemeProvider value={navigationTheme}>
            <Stack initialRouteName="index" screenOptions={{ headerShown: false }}>
              <Stack.Screen name="features" />
            </Stack>
          </ThemeProvider>
        </CurrentUserProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
