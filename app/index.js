import { Image } from "expo-image";
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import background from "../assets/images/figma/main-background.json";
import Mascot from "../assets/images/figma/splash-mascot.svg";
import Wordmark from "../assets/images/wordmark-deco.svg";
import SessionGate from "../src/components/SessionGate";
import { SEMANTIC } from "../src/constants/theme/color";
import { useCurrentUser } from "../src/providers/CurrentUserProvider";
import { ROUTES } from "../src/routes/routes";
import { scheduleHomePages } from "../src/services/prepareHomePages";

function HomeEntry() {
  const { identityRevision } = useCurrentUser();
  useEffect(() => {
    scheduleHomePages(identityRevision);
  }, [identityRevision]);
  return <Redirect href={ROUTES.HOME} />;
}

export default function MainPage() {
  const [started, setStarted] = useState(false);
  const { width, height } = useWindowDimensions();
  const canvas = Math.min(width, height * 0.62, 430);
  const logoWidth = canvas * 0.63;
  const mascotWidth = canvas * 0.69;
  const heartSize = canvas * 0.56;
  const flowerSize = canvas * 0.48;

  if (started) {
    return (
      <SessionGate>
        <HomeEntry />
      </SessionGate>
    );
  }

  return (
    <View style={[styles.container, { gap: canvas * 0.085, paddingBottom: canvas * 0.12 }]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image
          source={background.heart}
          contentFit="contain"
          style={[styles.heart, { width: heartSize, height: heartSize, right: -canvas * 0.14 }]}
        />
        <Image
          source={background.flower}
          contentFit="contain"
          style={[styles.flower, { width: flowerSize, height: flowerSize, left: canvas * 0.045 }]}
        />
      </View>
      <View style={{ marginLeft: canvas * 0.07 }}>
        <Wordmark width={logoWidth} height={(logoWidth * 75) / 196} />
      </View>
      <Mascot width={mascotWidth} height={(mascotWidth * 251.1) / 279} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="시작하기"
        onPress={() => setStarted(true)}
        style={({ pressed }) => [styles.startButton, pressed && styles.pressed]}
      >
        <Text style={styles.startLabel}>시작하기</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SEMANTIC.background,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  startButton: {
    position: "absolute",
    bottom: "5%",
    minHeight: 48,
    minWidth: 132,
    paddingHorizontal: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 24,
    backgroundColor: SEMANTIC.secondary,
  },
  startLabel: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  pressed: { opacity: 0.75 },
  heart: { position: "absolute", top: "16%" },
  flower: { position: "absolute", bottom: "9%" },
});
