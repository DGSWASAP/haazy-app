import { useCallback, useRef, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { PrimaryButton } from "../../components/PrimaryButton";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import { getSession, subscribeSession } from "../../services/session";
import { addChatParticipant, createChatRoom } from "../../services/api/chat/chatApi";

export default function ChatManagementForm({ room, onSuccess }) {
  const [name, setName] = useState("");
  const [emails, setEmails] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const active = useRef(false),
    pending = useRef(null),
    owner = useRef(null);

  useForegroundEffect(
    useCallback(() => {
      active.current = true;
      setSubmitting(false);
      const unsubscribe = subscribeSession((_, metadata) => {
        if (metadata.reason !== "refresh" && metadata.identityRevision !== owner.current) {
          pending.current?.abort();
          pending.current = null;
          setSubmitting(false);
          setName("");
          setEmails("");
          setError("");
          setNotice("");
        }
      });
      return () => {
        active.current = false;
        pending.current?.abort();
        pending.current = null;
        unsubscribe();
      };
    }, [])
  );

  const submit = async () => {
    if (!active.current || pending.current) return;
    const participants = emails.split(/[,\n]/).map(value => value.trim());
    if (
      (!room && (!name.trim() || name.trim().length > 100)) ||
      participants.some(email => email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      (room && participants.length !== 1) ||
      new Set(participants.map(email => email.toLowerCase())).size !== participants.length
    ) {
      setError(
        room
          ? "초대할 이메일 하나를 입력해주세요."
          : "채팅방 이름(1~100자)과 중복 없는 이메일을 입력해주세요."
      );
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      const session = await getSession();
      if (controller.signal.aborted) return;
      if (!session) throw new Error("다시 로그인해주세요.");
      owner.current = session.identityRevision;
      const updated = room
        ? await addChatParticipant(
            room.id,
            { username: participants[0] },
            session.accessToken,
            controller.signal
          )
        : await createChatRoom(
            { name: name.trim(), participants },
            session.accessToken,
            controller.signal
          );
      const current = await getSession();
      if (controller.signal.aborted || current?.identityRevision !== owner.current) return;
      if (room) {
        setEmails("");
        setNotice("참여자 정보를 업데이트했습니다.");
      }
      onSuccess(updated);
    } catch (failure) {
      if (!controller.signal.aborted && failure.code !== "SESSION_CHANGED")
        setError(
          room && failure.status === 403
            ? "채팅방을 만든 사용자만 참여자를 초대할 수 있습니다."
            : failure.message || "요청을 처리하지 못했습니다. 다시 시도해주세요."
        );
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setSubmitting(false);
      }
    }
  };

  return (
    <View style={styles.form}>
      <Text accessibilityRole="header" style={styles.title}>
        {room ? "참여자 초대" : "새 채팅방"}
      </Text>
      <Text style={styles.note}>
        {room
          ? "채팅방을 만든 사용자만 등록된 이메일로 초대할 수 있습니다."
          : "등록된 참여자 이메일을 쉼표 또는 줄바꿈으로 구분하세요. 내 계정은 자동으로 포함됩니다."}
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
      <TextInput
        accessibilityLabel={room ? "초대할 이메일" : "참여자 이메일"}
        placeholder="user@dgsw.hs.kr"
        value={emails}
        onChangeText={setEmails}
        editable={!submitting}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        multiline={!room}
        style={styles.input}
      />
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
        title={room ? "초대하기" : "채팅방 만들기"}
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
});
