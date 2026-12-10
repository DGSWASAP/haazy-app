import { Ionicons } from "@expo/vector-icons";

export default function BackIcon({ color = "#111111" }) {
  return <Ionicons name="chevron-back" size={28} color={color} accessible={false} />;
}
