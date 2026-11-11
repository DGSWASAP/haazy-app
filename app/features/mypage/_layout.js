import { Stack } from "expo-router";
import SessionGate from "../../../src/components/SessionGate";

export default function MyPageLayout() {
  return (
    <SessionGate>
      <Stack screenOptions={{ headerShown: false }} />
    </SessionGate>
  );
}
