import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { PrimaryButton } from "../../../src/components/PrimaryButton";
import {
  OperationsPage,
  operationStyles as styles,
} from "../../../src/components/mypage/OperationsUI";
import useAccountScope from "../../../src/hooks/useAccountScope";
import { useCurrentUser } from "../../../src/providers/CurrentUserProvider";
import {
  getMyReport,
  listMyReports,
  REPORT_LABELS,
  REPORT_TARGETS,
} from "../../../src/services/api/settings/safetyApi";

export default function Reports() {
  const { identityRevision } = useCurrentUser();
  return <ReportHistory key={identityRevision} />;
}

function ReportHistory() {
  const capture = useAccountScope();
  const [page, setPage] = useState(0),
    [selected, setSelected] = useState(null);
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  const pending = useRef(null);
  const load = useCallback(() => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setData(null);
    setError("");
    (async () => {
      try {
        const { token, signal } = await capture();
        if (signal.aborted || controller.signal.aborted) return;
        const value =
          selected == null
            ? await listMyReports({ page }, token, controller.signal)
            : await getMyReport(selected, token, controller.signal);
        if (!signal.aborted && !controller.signal.aborted) setData(value);
      } catch (error) {
        if (!controller.signal.aborted) setError(error.message || "신고를 불러오지 못했습니다.");
      }
    })();
  }, [capture, page, selected]);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => pending.current?.abort();
    }, [load])
  );
  return (
    <OperationsPage title="내 신고">
      {selected != null ? (
        <PrimaryButton
          title="신고 목록"
          onPress={() => {
            setData(null);
            setSelected(null);
          }}
        />
      ) : null}
      {!data && !error ? <ActivityIndicator accessibilityLabel="신고 불러오는 중" /> : null}
      {data && selected != null ? (
        <View style={styles.card}>
          <Text style={styles.label}>
            {REPORT_TARGETS[data.targetType]} 신고 · {REPORT_LABELS[data.status]}
          </Text>
          <Text style={styles.muted}>접수 번호 {data.id}</Text>
          <Text style={styles.text}>{data.reason}</Text>
          {data.processedAt ? (
            <Text>처리 일시 {new Date(data.processedAt).toLocaleString("ko-KR")}</Text>
          ) : null}
        </View>
      ) : data ? (
        <>
          {!data.content.length ? <Text>접수한 신고가 없습니다.</Text> : null}
          {data.content.map(item => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`신고 ${item.id} 상세`}
              onPress={() => {
                setData(null);
                setSelected(item.id);
              }}
              style={styles.card}
            >
              <Text style={styles.label}>
                {REPORT_TARGETS[item.targetType]} · {REPORT_LABELS[item.status]}
              </Text>
              <Text numberOfLines={2}>{item.reason}</Text>
            </Pressable>
          ))}
          <View style={styles.row}>
            <PrimaryButton
              title="이전 페이지"
              disabled={page === 0}
              onPress={() => setPage(page - 1)}
            />
            <Text>{page + 1} 페이지</Text>
            <PrimaryButton
              title="다음 페이지"
              disabled={!data.hasNext}
              onPress={() => setPage(page + 1)}
            />
          </View>
        </>
      ) : null}
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
      <PrimaryButton title="새로고침" onPress={load} />
    </OperationsPage>
  );
}
