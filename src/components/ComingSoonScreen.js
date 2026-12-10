import { Ionicons } from "@expo/vector-icons";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function ComingSoonScreen({ title, icon, heading, description }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={[styles.container, { paddingTop: insets.top + 12 }]}>
      <Text style={styles.eyebrow}>HAAZY · OUR SCHOOL</Text>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <View style={styles.content}>
        <View style={styles.icon}>
          <Ionicons name={icon} size={36} color="#608EFF" />
        </View>
        <Text style={styles.badge}>준비 중</Text>
        <Text style={styles.heading}>{heading}</Text>
        <Text style={styles.description}>{description}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, backgroundColor: "#F7F8FA" },
  eyebrow: { color: "#8A91A0", fontSize: 10, fontWeight: "700", letterSpacing: 1.5 },
  title: { color: "#20242D", fontSize: 30, fontWeight: "800", marginTop: 8 },
  content: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 40 },
  icon: {
    width: 88,
    height: 88,
    borderRadius: 30,
    backgroundColor: "#EAF0FF",
    alignItems: "center",
    justifyContent: "center",
  },
  badge: { color: "#608EFF", fontSize: 12, fontWeight: "700", marginTop: 24, marginBottom: 12 },
  heading: { color: "#20242D", fontSize: 20, fontWeight: "700", textAlign: "center" },
  description: {
    color: "#858B98",
    fontSize: 14,
    lineHeight: 23,
    textAlign: "center",
    marginTop: 12,
  },
});
