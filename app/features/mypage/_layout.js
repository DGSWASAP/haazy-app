import { Stack } from "expo-router";
import { renderSessionLayout } from "../../../src/components/SessionGate";

export default function MyPageLayout() {
  return <Stack layout={renderSessionLayout} screenOptions={{ headerShown: false }} />;
}
