import { Stack } from "expo-router";
import SessionGate from "../../src/components/SessionGate";

export default function FeaturesLayout() {
  return (
    <SessionGate>
      <Stack screenOptions={{ headerShown: false }} />
    </SessionGate>
  );
}
