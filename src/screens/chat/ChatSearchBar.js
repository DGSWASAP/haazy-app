import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { readSharedPost } from "../../routes/sharedPost";

function searchText(message) {
  if (
    message.kind === "PHOTO" ||
    message.imageUrl ||
    message.attachment?.uri ||
    typeof message.text !== "string"
  )
    return "";
  // 공유 링크의 내부 경로나 사용자가 볼 수 없는 원문은 검색 결과에 포함하지 않는다.
  const text = readSharedPost(message.text)?.title ?? message.text;
  return text.normalize("NFC").toLowerCase();
}

function Control({ label, icon, disabled, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.control, (disabled || pressed) && styles.muted]}
      onPress={onPress}
    >
      <Ionicons name={icon} size={22} color="#245EAD" />
    </Pressable>
  );
}

export default function ChatSearchBar({ messages, match, onSelect, onClose, failed, moving }) {
  const [query, setQuery] = useState("");
  const input = useRef(null);
  const term = query.trim().normalize("NFC").toLowerCase();
  const entries = useMemo(
    () => messages.map(message => ({ id: message.id, text: searchText(message) })),
    [messages]
  );
  const results = useMemo(
    () => (term ? entries.filter(entry => entry.text.includes(term)) : []),
    [entries, term]
  );
  const index = results.findIndex(entry => entry.id === match);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [onClose]);

  function change(value) {
    setQuery(value);
    if (match != null) onSelect(null);
  }

  function select(position) {
    if (!results[position]) return;
    Keyboard?.dismiss?.();
    onSelect(results[position].id);
  }

  const status = !term
    ? "불러온 메시지에서 검색합니다"
    : !results.length
      ? "불러온 메시지에서 찾지 못했어요"
      : moving
        ? "검색 결과로 이동 중…"
        : failed
          ? "이동하지 못했어요. 위 화살표로 다시 시도해요."
          : index < 0
            ? `검색 결과 ${results.length}개 · 위쪽 화살표로 이동`
            : `최신순 ${index + 1} / ${results.length}개`;

  return (
    <View style={styles.bar}>
      <View style={styles.line}>
        <Control label="대화 검색 닫기" icon="arrow-back" onPress={onClose} />
        <View style={styles.field}>
          <TextInput
            ref={input}
            autoFocus
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="대화 내용 검색"
            placeholder="대화 검색"
            placeholderTextColor="#626B76"
            returnKeyType="search"
            style={styles.input}
            value={query}
            onChangeText={change}
            onSubmitEditing={() => {
              if (results.length) select(failed ? index : (index + 1) % results.length);
            }}
            onKeyPress={
              Platform.OS === "web"
                ? ({ nativeEvent }) => {
                    if (nativeEvent.key === "Escape" && !nativeEvent.isComposing) onClose();
                  }
                : undefined
            }
          />
          {!!query && (
            <Control
              label="대화 검색어 지우기"
              icon="close-circle-outline"
              onPress={() => {
                change("");
                input.current?.focus();
              }}
            />
          )}
        </View>
        <Control
          label="이전 검색 결과"
          icon="chevron-up"
          disabled={!results.length || (!failed && index + 1 >= results.length)}
          onPress={() => select(failed ? index : index + 1)}
        />
        <Control
          label="다음 검색 결과"
          icon="chevron-down"
          disabled={index <= 0}
          onPress={() => select(index - 1)}
        />
      </View>
      <Text accessibilityLiveRegion="polite" numberOfLines={1} style={styles.status}>
        {status}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 6,
    paddingTop: 3,
    minHeight: 72,
  },
  line: { flexDirection: "row", alignItems: "center" },
  field: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minWidth: 0,
    backgroundColor: "#F1F4F9",
    borderRadius: 18,
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingLeft: 12,
    paddingVertical: 6,
    fontSize: 16,
    minHeight: 44,
    color: "#182433",
  },
  control: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  muted: { opacity: 0.35 },
  status: { textAlign: "center", fontSize: 12, lineHeight: 22, color: "#364D69" },
});
