import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { PrimaryButton } from "../../../src/components/PrimaryButton";
import ProfileAvatar from "../../../src/components/mypage/ProfileAvatar";
import {
  OperationsPage,
  operationStyles as styles,
} from "../../../src/components/mypage/OperationsUI";
import useAccountScope from "../../../src/hooks/useAccountScope";
import { useCurrentUser } from "../../../src/providers/CurrentUserProvider";
import { listBlockedUsers, unblockUser } from "../../../src/services/api/settings/safetyApi";

export default function Blocks() {
  const { identityRevision } = useCurrentUser();
  return <BlockedUsers key={identityRevision} />;
}

function BlockedUsers() {
  const capture = useAccountScope();
  const [page, setPage] = useState(0),
    [data, setData] = useState(null);
  const [error, setError] = useState(""),
    [confirm, setConfirm] = useState(null),
    [busy, setBusy] = useState(false);
  const read = useRef(null),
    writing = useRef(false);
  const load = useCallback(() => {
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    setData(null);
    setError("");
    setConfirm(null);
    (async () => {
      try {
        const { token, signal } = await capture();
        if (signal.aborted || controller.signal.aborted) return;
        const value = await listBlockedUsers({ page }, token, controller.signal);
        if (!signal.aborted && !controller.signal.aborted) setData(value);
      } catch (error) {
        if (!controller.signal.aborted)
          setError(error.message || "차단 목록을 불러오지 못했습니다.");
      }
    })();
  }, [capture, page]);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => read.current?.abort();
    }, [load])
  );
  const remove = async () => {
    if (writing.current || !confirm) return;
    writing.current = true;
    setBusy(true);
    setError("");
    let scope;
    try {
      scope = await capture();
      await unblockUser(confirm, scope.token, scope.signal);
      if (!scope.signal.aborted) load();
    } catch (error) {
      if (!scope?.signal.aborted) setError(error.message || "차단 해제에 실패했습니다.");
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  return (
    <OperationsPage title="차단한 사용자">
      <Text>차단을 해제하면 개인 메시지와 새로운 매칭이 다시 허용됩니다.</Text>
      {!data && !error ? <ActivityIndicator accessibilityLabel="차단 목록 불러오는 중" /> : null}
      {data?.content.map(item => (
        <View key={item.userId} style={styles.card}>
          <View style={styles.row}>
            <ProfileAvatar avatarId={item.avatarId} size={36} />
            <Text style={styles.label}>{item.nickname}</Text>
          </View>
          {confirm === item.userId ? (
            <>
              <Text>이 사용자의 차단을 해제할까요?</Text>
              <PrimaryButton title="차단 해제 확인" loading={busy} onPress={remove} />
              <PrimaryButton title="취소" disabled={busy} onPress={() => setConfirm(null)} />
            </>
          ) : (
            <PrimaryButton
              title={`${item.nickname} 차단 해제`}
              disabled={busy}
              onPress={() => setConfirm(item.userId)}
            />
          )}
        </View>
      ))}
      {data && !data.content.length ? <Text>차단한 사용자가 없습니다.</Text> : null}
      {data ? (
        <View style={styles.row}>
          <PrimaryButton
            title="이전 페이지"
            disabled={busy || page === 0}
            onPress={() => setPage(page - 1)}
          />
          <Text>{page + 1} 페이지</Text>
          <PrimaryButton
            title="다음 페이지"
            disabled={busy || !data.hasNext}
            onPress={() => setPage(page + 1)}
          />
        </View>
      ) : null}
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
      <PrimaryButton title="새로고침" disabled={busy} onPress={load} />
    </OperationsPage>
  );
}
