import { ArchivoBlack_400Regular, useFonts } from "@expo-google-fonts/archivo-black";
import { Oxygen_400Regular, Oxygen_700Bold } from "@expo-google-fonts/oxygen";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import PushNotifications from "../src/components/PushNotifications";
import AppLoading from "../src/components/AppLoading";
import { CurrentUserProvider } from "../src/providers/CurrentUserProvider";

SplashScreen.preventAutoHideAsync();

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
          <PushNotifications />
          <Stack initialRouteName="index" screenOptions={{ headerShown: false }}>
            <Stack.Screen name="features" />
          </Stack>
        </CurrentUserProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
