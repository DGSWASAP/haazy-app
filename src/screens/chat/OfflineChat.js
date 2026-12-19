import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { logoutCurrentSession } from "../../services/api/auth/auth";
import { clearChatHistory, offlineRooms, subscribeChatState } from "../../services/offlineChat";

function Action({ children, onPress, disabled }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={{ paddingVertical: 14 }}
      onPress={onPress}
    >
      <Text style={{ color: "#215498", fontWeight: "700" }}>{children}</Text>
    </Pressable>
  );
}

// Keep live chat actions and read receipts out of the offline reader.
export default function OfflineChat({ identity, retry }) {
  const [rooms, setRooms] = useState([]);
  const [selected, select] = useState(null);
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const room = rooms.find(item => item.id === selected);
  useEffect(() => {
    let generation = 0;
    function read() {
      const index = ++generation;
      offlineRooms(identity).then(
        data => {
          if (index === generation) setRooms(data);
        },
        () => {
          if (index === generation) {
            setRooms([]);
            setError("저장한 기록을 열 수 없습니다.");
          }
        }
      );
    }
    const unsubscribe = subscribeChatState(event => {
      if (event === "cleared" || event === "failed") {
        generation++;
        setRooms([]);
      }
    });
    read();
    const timer = setInterval(read, 60000);
    return () => {
      generation++;
      clearInterval(timer);
      unsubscribe();
    };
  }, [identity]);

  function confirmLogout() {
    Alert.alert("로그아웃", "이 기기에서 로그아웃하고 저장한 채팅 기록을 지울까요?", [
      { text: "취소", style: "cancel" },
      {
        text: "로그아웃",
        style: "destructive",
        onPress: async () => {
          setLoggingOut(true);
          setError("");
          const localCleared = await logoutCurrentSession(identity).then(
            result => result.localCleared,
            () => false
          );
          if (!localCleared) setError("로그아웃하지 못했습니다. 다시 시도해주세요.");
          setLoggingOut(false);
        },
      },
    ]);
  }

  return (
    <View style={{ flex: 1, padding: 20, backgroundColor: "#fff" }}>
      <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: "700" }}>
        {room?.name ?? "저장한 채팅"}
      </Text>
      <Text style={{ marginTop: 12, color: "#874400" }}>오프라인 · 읽기 전용</Text>
      <Text>
        전송·삭제·신고·읽음 처리는 중단됩니다. 이 기기에만 최대 7일간 저장되며 다른 기기와
        동기화되지 않습니다.
      </Text>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {room && <Action onPress={() => select(null)}>목록으로</Action>}
        <Action onPress={retry}>다시 연결</Action>
      </View>
      <ScrollView key={room?.id ?? "list"} style={{ flex: 1 }}>
        {room
          ? room.messages.map(item => (
              <View
                key={item.id}
                style={{
                  padding: 12,
                  marginVertical: 4,
                  borderRadius: 12,
                  alignSelf: item.mine ? "flex-end" : "flex-start",
                  backgroundColor: item.mine ? "#e1efff" : "#f4f4f6",
                }}
              >
                <Text style={{ fontWeight: "600" }}>
                  {item.mine ? "나" : item.sender || "참여자"}
                </Text>
                <Text selectable>{item.text}</Text>
              </View>
            ))
          : rooms.map(item => (
              <Action key={item.id} onPress={() => select(item.id)}>
                {item.name}
              </Action>
            ))}
        {room && !room.messages.length && <Text>저장한 메시지가 없습니다.</Text>}
        {!rooms.length && !error && <Text>저장한 채팅이 없습니다.</Text>}
      </ScrollView>
      {error && <Text accessibilityRole="alert">{error}</Text>}
      <Action
        onPress={() =>
          clearChatHistory(identity).catch(() =>
            setError("삭제에 실패했습니다. 다시 시도해주세요.")
          )
        }
      >
        이 기기의 채팅 기록 지우기
      </Action>
      <Action disabled={loggingOut} onPress={confirmLogout}>
        {loggingOut ? "로그아웃 중…" : "로그아웃"}
      </Action>
    </View>
  );
}
