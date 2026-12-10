import { Stack, useSegments } from "expo-router";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

let NavigationBar = null;
try {
  NavigationBar = require("expo-navigation-bar");
} catch {}

export default function RootLayout() {
  const segments = useSegments();
  const isRandomMatching = segments.includes("random-matching");
  useFonts({
    Pretendard: require("../assets/fonts/PretendardVariable.ttf"),
    HannaAir: require("../assets/fonts/BMHANNAAir_ttf.ttf"),
  });

  useEffect(() => {
    if (Platform.OS === "android" && NavigationBar) {
      try {
        NavigationBar.setBackgroundColorAsync(isRandomMatching ? "#000D1E" : "transparent");
        NavigationBar.setPositionAsync("absolute");
        NavigationBar.setButtonStyleAsync(isRandomMatching ? "light" : "dark");
      } catch {}
    }
  }, [isRandomMatching]);

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: isRandomMatching ? "#000D1E" : "#F2F2F2" }}>
        <StatusBar hidden={isRandomMatching} style={isRandomMatching ? "light" : "dark"} translucent backgroundColor="transparent" />
        <Stack initialRouteName="features" screenOptions={{ headerShown: false }}>
          <Stack.Screen name="features" />
          <Stack.Screen name="chat" />
          <Stack.Screen name="info" />
          <Stack.Screen name="profile" />
        </Stack>
      </View>
    </SafeAreaProvider>
  );
}
