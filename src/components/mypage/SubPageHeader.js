import BackIcon from "../BackIcon";
import Wordmark from "../../../assets/images/wordmark-deco.svg";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SEMANTIC } from "../../constants/theme/color";
import { ROUTES } from "../../routes/routes";

export default function SubPageHeader({
  title,
  onBack,
  backDisabled,
  rightAction,
  large = false,
  branded = false,
  palette,
}) {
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
    <View
      style={[
        styles.header,
        large && styles.largeHeader,
        branded && styles.brandHeader,
        palette && { backgroundColor: palette.background },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="뒤로 가기"
        disabled={backDisabled}
        onPress={handleBack}
        hitSlop={branded ? undefined : { top: 12, bottom: 12, left: 12, right: 12 }}
        style={({ pressed }) => [
          styles.backButton,
          large && styles.largeBack,
          branded && styles.brandBack,
          pressed && styles.pressed,
        ]}
      >
        {branded ? (
          <View style={styles.brandBackCircle}>
            <Ionicons
              name="chevron-back-outline"
              size={19}
              color={SEMANTIC.textSecondary}
              accessible={false}
            />
          </View>
        ) : (
          <BackIcon color={palette?.textPrimary} />
        )}
      </Pressable>
      {branded ? (
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={title}
          style={styles.brandTitle}
        >
          <Wordmark width={112} height={43} aria-hidden />
        </View>
      ) : (
        <Text
          accessibilityRole="header"
          style={[
            styles.title,
            large && styles.largeTitle,
            palette && { color: palette.textPrimary },
          ]}
          numberOfLines={1}
        >
          {title}
        </Text>
      )}
      <View style={[styles.rightPlaceholder, branded && styles.brandBack]}>
        {rightAction || null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  largeHeader: {
    height: 100,
    paddingHorizontal: 10,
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
    backgroundColor: SEMANTIC.background,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0, 0, 0, 0.05)",
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "flex-start",
  },
  brandHeader: {
    height: 68,
    paddingHorizontal: 24,
    borderBottomWidth: 0,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  brandBack: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  brandBackCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#FFFFFF",
    backgroundColor: "rgba(255, 255, 255, 0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  brandTitle: { flex: 1, alignItems: "center" },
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
