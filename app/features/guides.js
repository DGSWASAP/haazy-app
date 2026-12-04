import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import SessionGate from "../../src/components/SessionGate";
import SubPageHeader from "../../src/components/mypage/SubPageHeader";
import { PrimaryButton } from "../../src/components/PrimaryButton";
import { SEMANTIC } from "../../src/constants/theme/color";
import { getMemberGuides, getPublicGuides } from "../../src/services/api/settings/guidesApi";

const titles = { terms: "서비스 이용약관", privacy: "개인정보 처리방침", notices: "공지사항" };

export default function Guides() {
  const { kind } = useLocalSearchParams();
  const selected = Object.hasOwn(titles, kind) ? kind : "terms";
  const content = <GuideContent key={selected} kind={selected} />;
  return selected === "notices" ? <SessionGate>{content}</SessionGate> : content;
}

function GuideContent({ kind }) {
  const [guide, setGuide] = useState(null);
  const [error, setError] = useState("");
  const pending = useRef(null);
  const load = useCallback(() => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setGuide(null);
    setError("");
    const read =
      kind === "notices"
        ? getMemberGuides(undefined, controller.signal)
        : getPublicGuides(controller.signal);
    read
      .then(value => {
        if (!controller.signal.aborted) setGuide(value[kind]);
      })
      .catch(error => {
        if (!controller.signal.aborted)
          setError(error.message || "안내 문서를 불러오지 못했습니다.");
      });
  }, [kind]);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => pending.current?.abort();
    }, [load])
  );
  const open = async () => {
    try {
      await Linking.openURL(guide.url);
    } catch {
      setError("문서 페이지를 열지 못했습니다. 다시 시도해주세요.");
    }
  };
  return (
    <View style={styles.screen}>
      <SubPageHeader title={titles[kind]} />
      <ScrollView contentContainerStyle={styles.content}>
        {!guide && !error ? <ActivityIndicator accessibilityLabel="안내 문서 불러오는 중" /> : null}
        {guide?.status === "CONFIGURED" ? (
          <PrimaryButton title={`${titles[kind]} 열기`} onPress={open} />
        ) : guide ? (
          <Text>
            {guide.status === "UNCONFIGURED"
              ? "아직 문서가 등록되지 않았습니다."
              : "문서 주소 설정을 확인하고 있습니다."}
          </Text>
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        {error || (guide && guide.status !== "CONFIGURED") ? (
          <PrimaryButton title="다시 조회" onPress={load} />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: SEMANTIC.background },
  content: { padding: 24, gap: 20, width: "100%", maxWidth: 580, alignSelf: "center" },
  error: { color: SEMANTIC.textPrimary },
});
