import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import RandomMatchIcon from "../../../assets/images/figma/rmicon.svg";
import { getErrandStatusLabel } from "../../constants/errands";
import { SEMANTIC } from "../../constants/theme/color";
import { recommendErrand } from "../../services/api/errand/errandApi";
import { PrimaryButton } from "../PrimaryButton";
import { PreviewCard } from "./HomeUI";
import styles from "./styles";

const initial = { phase: "idle" };

export default function HomeErrandRecommendation({
  topInset,
  token,
  userId,
  authenticated,
  onLogin,
  onOpen,
}) {
  const pending = useRef(null);
  const [state, setState] = useState(initial);
  useFocusEffect(
    useCallback(() => {
      setState(initial);
      return () => {
        pending.current?.abort();
        pending.current = null;
      };
    }, [])
  );

  async function draw() {
    if (!authenticated || !userId || !token || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setState({ phase: "loading" });
    try {
      const item = await recommendErrand(userId, token, controller.signal);
      if (!controller.signal.aborted)
        setState(item ? { phase: "result", item } : { phase: "empty" });
    } catch {
      if (!controller.signal.aborted) setState({ phase: "error" });
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }

  const { phase, item } = state;
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: topInset }]}>
      <View style={[styles.section, localStyles.panel]}>
        <RandomMatchIcon width={27} height={36} color={SEMANTIC.textSecondary} accessible={false} />
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          랜덤 매칭
        </Text>
        <Text style={styles.body}>모집 중인 심부름을 하나 뽑아 보여드려요.</Text>
        {phase === "empty" && (
          <Text accessibilityLiveRegion="polite" style={styles.body}>
            지금 신청할 수 있는 심부름이 없어요.
          </Text>
        )}
        {phase === "error" && (
          <Text accessibilityRole="alert" style={styles.error}>
            심부름을 불러오지 못했어요. 다시 시도해주세요.
          </Text>
        )}
        {item && (
          <>
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              추천 심부름이에요. 카드를 눌러 확인하고 신청할 수 있어요.
            </Text>
            <PreviewCard
              title={item.title}
              subtitle={`${item.price.toLocaleString("ko-KR")}P`}
              status={getErrandStatusLabel(item.status)}
              onPress={() => onOpen(item.id)}
            />
          </>
        )}
        {authenticated ? (
          <PrimaryButton
            title={
              phase === "loading"
                ? "심부름 뽑는 중"
                : phase === "idle"
                  ? "심부름 뽑기"
                  : "다시 뽑기"
            }
            loading={phase === "loading"}
            disabled={!userId || !token}
            onPress={draw}
          />
        ) : (
          <PrimaryButton title="로그인하고 심부름 뽑기" onPress={onLogin} />
        )}
      </View>
    </ScrollView>
  );
}

const localStyles = StyleSheet.create({
  panel: { gap: 14, paddingTop: 16 },
});
