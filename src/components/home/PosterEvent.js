import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SEMANTIC } from "../../constants/theme/color";

const POSTERS = [
  require("../../../assets/images/home-posters/1.webp"),
  require("../../../assets/images/home-posters/2.webp"),
  require("../../../assets/images/home-posters/3.webp"),
  require("../../../assets/images/home-posters/4.webp"),
  require("../../../assets/images/home-posters/5.webp"),
  require("../../../assets/images/home-posters/6.webp"),
  require("../../../assets/images/home-posters/7.webp"),
  require("../../../assets/images/home-posters/8.webp"),
  require("../../../assets/images/home-posters/9.webp"),
];

export default function PosterEvent() {
  const [current, setCurrent] = useState(2);
  const [selected, setSelected] = useState(null);
  return (
    <View style={styles.event}>
      <Text accessibilityRole="header" style={styles.heading}>
        사용자와 만드는 <Text style={styles.brand}>haazy✦</Text>
      </Text>
      <View style={styles.stack}>
        <View
          pointerEvents="none"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.back, styles.backRight]}
        >
          <Image
            source={POSTERS[(current + 1) % POSTERS.length]}
            contentFit="contain"
            style={styles.image}
          />
        </View>
        <View
          pointerEvents="none"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.back, styles.backLeft]}
        >
          <Image
            source={POSTERS[(current + POSTERS.length - 1) % POSTERS.length]}
            contentFit="contain"
            style={styles.image}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="다음 홍보 포스터 보기"
          accessibilityHint={`현재 ${current + 1}번 포스터, 총 ${POSTERS.length}장`}
          onPress={() => setCurrent((current + 1) % POSTERS.length)}
          style={({ pressed }) => [
            styles.front,
            selected === current && styles.selected,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Image
            accessibilityLabel={`홍보 포스터 ${current + 1}`}
            source={POSTERS[current]}
            contentFit="contain"
            style={styles.image}
          />
        </Pressable>
      </View>
      <View aria-hidden style={styles.dots}>
        {POSTERS.map((poster, index) => (
          <View key={poster} style={[styles.dot, index === current && styles.activeDot]} />
        ))}
      </View>
      <Text style={styles.question}>가장 마음에 드는 haazy 홍보 포스터는?</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="현재 포스터 선택"
        accessibilityState={{ selected: selected === current }}
        onPress={() => setSelected(current)}
        style={[styles.hype, selected === current && styles.selectedHype]}
      >
        <Text style={styles.hypeText}>HYPE ▲</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  event: { paddingTop: 72, paddingBottom: 24, alignItems: "center", overflow: "hidden" },
  heading: { fontSize: 16, color: SEMANTIC.secondary, marginBottom: 24 },
  brand: { fontWeight: "900" },
  stack: {
    width: "100%",
    maxWidth: 460,
    aspectRatio: 1.05,
    alignItems: "center",
    justifyContent: "center",
  },
  front: {
    width: "66%",
    aspectRatio: 1122 / 1402,
    borderRadius: 26,
    overflow: "hidden",
    backgroundColor: SEMANTIC.surfaceElevated,
    boxShadow: "2px 5px 10px rgba(0,0,0,0.20)",
    borderWidth: 3,
    borderColor: "transparent",
  },
  back: {
    position: "absolute",
    width: "66%",
    aspectRatio: 1122 / 1402,
    borderRadius: 26,
    overflow: "hidden",
    backgroundColor: SEMANTIC.surfaceElevated,
    boxShadow: "2px 4px 8px rgba(0,0,0,0.12)",
  },
  backRight: { transform: [{ translateX: 38 }, { rotate: "7deg" }, { scale: 0.91 }] },
  backLeft: { transform: [{ translateX: -38 }, { rotate: "-9deg" }, { scale: 0.94 }] },
  image: { width: "100%", height: "100%" },
  selected: { borderColor: SEMANTIC.primary },
  dots: { marginTop: 16, flexDirection: "row", gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#D5D5D5" },
  activeDot: { backgroundColor: "#828282" },
  question: {
    marginTop: 32,
    marginBottom: 20,
    paddingHorizontal: 24,
    fontSize: 14,
    color: SEMANTIC.secondary,
    textAlign: "center",
  },
  hype: {
    minHeight: 44,
    minWidth: 164,
    backgroundColor: SEMANTIC.secondary,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 24,
  },
  selectedHype: { backgroundColor: SEMANTIC.primaryDark },
  hypeText: {
    color: SEMANTIC.textInverse,
    fontFamily: "ArchivoBlack_400Regular",
    fontSize: 18,
    letterSpacing: 2,
  },
  selection: { color: SEMANTIC.secondary, fontSize: 12, marginTop: 16 },
  hint: {
    color: SEMANTIC.textSecondary,
    fontSize: 11,
    marginTop: 8,
    paddingHorizontal: 24,
    textAlign: "center",
    lineHeight: 18,
  },
});
