import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ActivityIndicator, Image, Platform, Pressable, Text, View } from "react-native";
import { getChatPhoto } from "../../services/api/chat/chatPhotoApi";

export default function ChatPhoto({ message, style }) {
  const [uri, setUri] = useState(null),
    [error, setError] = useState("");
  const pending = useRef(null);
  const load = useCallback(() => {
    pending.current?.();
    const controller = new AbortController();
    let blob, reader, objectUrl;
    const close = () => {
      blob?.close?.();
      blob = null;
    };
    pending.current = () => {
      controller.abort();
      if (reader?.readyState === 1) reader.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      close();
    };
    setUri(null);
    setError("");
    getChatPhoto(message.chatRoomId, message.id, controller.signal)
      .then(value => {
        blob = value;
        if (controller.signal.aborted) {
          close();
          return;
        }
        if (Platform.OS === "web") {
          objectUrl = URL.createObjectURL(blob);
          setUri(objectUrl);
        } else {
          reader = new FileReader();
          reader.onload = () => {
            if (!controller.signal.aborted) setUri(reader.result);
            close();
          };
          reader.onerror = () => {
            if (!controller.signal.aborted) setError("사진을 표시하지 못했습니다.");
            close();
          };
          reader.readAsDataURL(blob);
        }
      })
      .catch(error => {
        close();
        if (!controller.signal.aborted) setError(error.message || "사진을 불러오지 못했습니다.");
      });
  }, [message.chatRoomId, message.id]);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => pending.current?.();
    }, [load])
  );
  return (
    <View>
      {uri && !error ? (
        <Image
          source={{ uri }}
          style={style}
          accessibilityLabel="채팅 사진"
          onError={() => setError("사진을 표시하지 못했습니다.")}
        />
      ) : error ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="채팅 사진 다시 불러오기"
          onPress={load}
        >
          <Text>{error} 다시 시도</Text>
        </Pressable>
      ) : (
        <ActivityIndicator accessibilityLabel="채팅 사진 불러오는 중" />
      )}
    </View>
  );
}
