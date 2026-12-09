import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { PrimaryButton } from "../../components/PrimaryButton";
import ProfileAvatar from "../../components/mypage/ProfileAvatar";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import { getSession, subscribeSession } from "../../services/session";
import {
  createChatRoomByIds,
  inviteChatParticipant,
  searchChatCandidates,
} from "../../services/api/chat/chatApi";

export default function ChatManagementForm({
  room,
  pendingInvites,
  onInvited,
  onSuccess,
  onPendingChange,
  onUncertainResult,
  requiresListReview = false,
  onReviewRooms,
}) {
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState([]);
  const [results, setResults] = useState(null);
  const [searchError, setSearchError] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const active = useRef(false),
    pending = useRef(null),
    owner = useRef(null),
    reviewRequired = useRef(requiresListReview),
    creationRequested = useRef(false);
  const unavailableInviteIds = new Set(
    [...(room?.members ?? []), ...(pendingInvites ?? [])].map(person => person.id)
  );

  useForegroundEffect(
    useCallback(() => {
      active.current = true;
      setSubmitting(false);
      onPendingChange?.(false);
      const unsubscribe = subscribeSession((_, metadata) => {
        if (metadata.reason !== "refresh" && metadata.identityRevision !== owner.current) {
          reviewRequired.current = false;
          creationRequested.current = false;
          pending.current?.abort();
          pending.current = null;
          setSubmitting(false);
          onPendingChange?.(false);
          setName("");
          setQuery("");
          setSelected([]);
          setResults(null);
          setSearchError("");
          setError("");
          setNotice("");
        }
      });
      return () => {
        active.current = false;
        if (pending.current && creationRequested.current) {
          reviewRequired.current = true;
          onUncertainResult?.();
        }
        creationRequested.current = false;
        pending.current?.abort();
        pending.current = null;
        onPendingChange?.(false);
        unsubscribe();
      };
    }, [onPendingChange, onUncertainResult])
  );

  useForegroundEffect(
    useCallback(() => {
      if (!query.trim() || requiresListReview) return;
      const controller = new AbortController();
      setResults(null);
      setSearchError("");
      const timer = setTimeout(async () => {
        try {
          const people = await searchChatCandidates(query, undefined, controller.signal);
          if (!controller.signal.aborted) setResults(people);
        } catch (failure) {
          if (!controller.signal.aborted)
            setSearchError(failure.message || "이름 검색에 실패했습니다.");
        }
      }, 250);
      return () => {
        clearTimeout(timer);
        controller.abort();
      };
    }, [query, requiresListReview])
  );

  const submit = async () => {
    if (!active.current || pending.current) return;
    const mustReview = requiresListReview || reviewRequired.current;
    const participantIds = selected.map(person => person.id);
    if (
      !mustReview &&
      ((!room && (!name.trim() || name.trim().length > 100)) ||
        !participantIds.length ||
        (room && participantIds.length !== 1))
    ) {
      setError(
        room
          ? "이름을 검색하고 초대할 회원을 선택해주세요."
          : "채팅방 이름을 입력하고 참여자를 선택해주세요."
      );
      return;
    }
    if (room && unavailableInviteIds.has(participantIds[0])) {
      setError("이미 참여 중이거나 초대가 대기 중인 회원입니다.");
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setSubmitting(true);
    onPendingChange?.(true);
    setError("");
    setNotice("");
    try {
      if (mustReview) {
        const reviewed = await onReviewRooms?.();
        if (!controller.signal.aborted && !reviewed)
          setError(
            "방 목록을 갱신하지 못했습니다. 생성 요청을 다시 보내기 전에 방 목록을 확인해주세요."
          );
        return;
      }
      const session = await getSession();
      if (controller.signal.aborted) return;
      if (!session) throw new Error("다시 로그인해주세요.");
      owner.current = session.identityRevision;
      creationRequested.current = !room;
      const updated = room
        ? await inviteChatParticipant(
            room.id,
            participantIds[0],
            session.accessToken,
            controller.signal
          )
        : await createChatRoomByIds(
            { name: name.trim(), participantIds },
            session.accessToken,
            controller.signal
          );
      const current = await getSession();
      if (controller.signal.aborted || current?.identityRevision !== owner.current) return;
      creationRequested.current = false;
      if (room) {
        onInvited?.(selected[0]);
        setQuery("");
        setSelected([]);
        setNotice("초대를 보냈습니다. 상대가 수락하면 참여자로 추가됩니다.");
      }
      onSuccess?.(updated);
    } catch (failure) {
      if (!controller.signal.aborted && failure.code !== "SESSION_CHANGED") {
        const uncertain =
          creationRequested.current &&
          !(failure.status >= 400 && failure.status < 500 && failure.status !== 408);
        creationRequested.current = false;
        if (uncertain) {
          reviewRequired.current = true;
          onUncertainResult?.();
        }
        setError(
          uncertain
            ? `${failure.message || "생성 결과를 확인하지 못했습니다."} 방이 이미 생성되었을 수 있으니 방 목록을 먼저 확인해주세요.`
            : room && failure.status === 403
              ? failure.data?.code === "INTERACTION_BLOCKED"
                ? "현재 이 회원을 초대할 수 없습니다."
                : "이 채팅방에서 참여자를 초대할 수 없습니다."
              : failure.message || "요청을 처리하지 못했습니다. 다시 시도해주세요."
        );
      }
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setSubmitting(false);
        onPendingChange?.(false);
      }
    }
  };

  const availableResults = results?.filter(
    person => !selected.some(item => item.id === person.id) && !unavailableInviteIds.has(person.id)
  );
  return (
    <View style={styles.form}>
      <Text accessibilityRole="header" style={styles.title}>
        {room ? "참여자 초대" : "새 채팅방"}
      </Text>
      <Text style={styles.note}>
        {requiresListReview
          ? "이전 생성 요청의 결과를 확인하지 못했습니다. 방 목록에서 이미 생성된 방을 먼저 확인해주세요."
          : room
            ? "이름을 검색해 초대할 회원을 선택하세요."
            : "이름을 검색해 대화할 회원을 선택하세요."}
      </Text>
      {!room && (
        <TextInput
          accessibilityLabel="채팅방 이름"
          placeholder="채팅방 이름 (최대 100자)"
          value={name}
          onChangeText={setName}
          editable={!submitting}
          maxLength={100}
          style={styles.input}
        />
      )}
      {!requiresListReview && (
        <>
          <TextInput
            accessibilityLabel="이름 검색"
            placeholder="이름 검색"
            value={query}
            onChangeText={value => {
              if (query === value) return;
              setResults(null);
              setSearchError("");
              setQuery(value);
            }}
            editable={!submitting}
            maxLength={100}
            autoCorrect={false}
            style={styles.input}
          />
          {selected.map(person => (
            <Pressable
              key={person.id}
              accessibilityRole="button"
              accessibilityLabel={`${person.nickname} 선택 해제`}
              disabled={submitting}
              style={styles.person}
              onPress={() => setSelected(current => current.filter(item => item.id !== person.id))}
            >
              <ProfileAvatar avatarId={person.avatarId} size={30} />
              <Text>{person.nickname} · 선택 해제</Text>
            </Pressable>
          ))}
          {searchError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {searchError}
            </Text>
          ) : null}
          {query.trim() && !results && !searchError ? (
            <ActivityIndicator accessibilityLabel="이름 검색 중" />
          ) : null}
          {availableResults?.length === 0 ? (
            <Text style={styles.note}>검색 결과가 없습니다.</Text>
          ) : null}
          {availableResults?.map(person => (
            <Pressable
              key={person.id}
              accessibilityRole="button"
              accessibilityLabel={`${person.nickname} 선택`}
              disabled={submitting || (!room && selected.length >= 19)}
              style={styles.person}
              onPress={() => {
                setSelected(current => {
                  if (room) return [person];
                  if (current.length >= 19 || current.some(item => item.id === person.id))
                    return current;
                  return [...current, person];
                });
                setResults(null);
                setQuery("");
              }}
            >
              <ProfileAvatar avatarId={person.avatarId} size={36} />
              <Text style={styles.name}>{person.nickname}</Text>
            </Pressable>
          ))}
        </>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={styles.note}>
          {notice}
        </Text>
      )}
      <PrimaryButton
        title={requiresListReview ? "방 목록 확인" : room ? "초대하기" : "채팅방 만들기"}
        loading={submitting}
        onPress={submit}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  form: { gap: 12, paddingVertical: 16 },
  title: { fontSize: 18, fontWeight: "700", color: "#222222" },
  note: { color: "#555555", fontSize: 14, lineHeight: 21 },
  input: {
    borderWidth: 1,
    borderColor: "#BBBBBB",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: "#222222",
    backgroundColor: "#FFFFFF",
  },
  error: { color: "#B42318", fontSize: 14 },
  person: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 },
  name: { color: "#222222", fontSize: 16, flexShrink: 1 },
});
