import { Image, StyleSheet, Text, View } from "react-native";
import { IMAGES } from "../../constants/images";
import { SEMANTIC } from "../../constants/theme/color";
import PosterEvent from "./PosterEvent";
import shared from "./styles";

export default function HomeHighlights() {
  return (
    <View>
      <View style={styles.noticeSection}>
        <Text accessibilityRole="header" style={shared.body}>
          공지사항
        </Text>
        <View style={styles.noticeCard}>
          <Text style={shared.muted}>공지사항 연결을 준비하고 있어요.</Text>
          <Image source={IMAGES.LOGO} resizeMode="contain" style={styles.noticeLogo} />
        </View>
      </View>
      <PosterEvent />
    </View>
  );
}

const styles = StyleSheet.create({
  noticeSection: { marginHorizontal: 24, gap: 12 },
  noticeCard: {
    borderRadius: 28,
    backgroundColor: SEMANTIC.surfaceElevated,
    minHeight: 104,
    padding: 20,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "1px 4px 6px rgba(0,0,0,0.14)",
  },
  noticeLogo: { width: 64, height: 28, marginTop: 8 },
});
