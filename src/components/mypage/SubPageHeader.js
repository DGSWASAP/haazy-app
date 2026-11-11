import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ROUTES } from "../../routes/routes";

export default function SubPageHeader({ title, onBack, rightAction, large = false }) {
  const router = useRouter();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.navigate(ROUTES.MY_PAGE);
    }
  };

  return (
    <View style={[styles.header, large && styles.largeHeader]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="뒤로 가기"
        onPress={handleBack}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        style={({ pressed }) => [
          styles.backButton,
          large && styles.largeBack,
          pressed && styles.pressed,
        ]}
      >
        <Ionicons name="chevron-back" size={24} color="#111111" />
      </Pressable>
      <Text
        accessibilityRole="header"
        style={[styles.title, large && styles.largeTitle]}
        numberOfLines={1}
      >
        {title}
      </Text>
      <View style={styles.rightPlaceholder}>{rightAction || null}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  largeHeader: {
    height: 100,
    paddingHorizontal: 10,
    backgroundColor: "#F2F2F2",
    borderBottomWidth: 0,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
    gap: 20,
  },
  largeBack: {
    alignItems: "center",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#FFFFFF",
  },
  largeTitle: {
    fontSize: 40,
    textAlign: "left",
  },
  header: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    backgroundColor: "#F7F8FA",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0, 0, 0, 0.05)",
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "flex-start",
  },
  pressed: {
    opacity: 0.6,
  },
  title: {
    flex: 1,
    fontSize: 18,
    fontWeight: "700",
    color: "#111111",
    textAlign: "center",
    letterSpacing: -0.3,
  },
  rightPlaceholder: {
    width: 40,
    alignItems: "flex-end",
    justifyContent: "center",
  },
});
