import { Stack } from "expo-router";

export default function FeaturesLayout() {
  return <Stack initialRouteName="(tabs)" screenOptions={{ headerShown: false }} />;
}
