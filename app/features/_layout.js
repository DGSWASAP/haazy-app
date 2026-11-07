import { Slot } from "expo-router";
import SessionGate from "../../src/components/SessionGate";

export default function FeaturesLayout() {
  return (
    <SessionGate>
      <Slot />
    </SessionGate>
  );
}
