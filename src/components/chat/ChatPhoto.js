import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getChatPhoto } from "../../services/api/chat/chatPhotoApi";
import { photoDataUri } from "../../services/api/photoResponse";
import { SafeAreaView } from "react-native-safe-area-context";

export default function ChatPhoto({ message, imageUrl, style, preview, onClose }) {
  const [uri, setUri] = useState(null),
    [error, setError] = useState("");
  const pending = useRef(null);
  const load = useCallback(() => {
    pending.current?.();
    const controller = new AbortController();
    let blob, objectUrl;
    const close = () => {
      blob?.close?.();
      blob = null;
    };
    pending.current = () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      close();
    };
    setUri(null);
    setError("");
    getChatPhoto(message.chatRoomId, message.id, controller.signal)
      .then(value => {
        if (Platform.OS !== "web") {
          if (!controller.signal.aborted) setUri(photoDataUri(value));
          return;
        }
        blob = value;
        if (controller.signal.aborted) {
          close();
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setUri(objectUrl);
      })
      .catch(error => {
        close();
        if (!controller.signal.aborted) setError(error.message || "사진을 불러오지 못했습니다.");
      });
  }, [message.chatRoomId, message.id]);
  useFocusEffect(
    useCallback(() => {
      if (imageUrl) return;
      load();
      return () => pending.current?.();
    }, [imageUrl, load])
  );
  const source = uri || imageUrl;
  return (
    <View>
      {source && !error ? (
        <Image
          source={{ uri: source }}
          style={style}
          accessibilityLabel="채팅 사진"
          onError={() => setError("사진을 표시하지 못했습니다.")}
        />
      ) : error ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="채팅 사진 다시 불러오기"
          onPress={imageUrl ? () => setError("") : load}
        >
          <Text>{error} 다시 시도</Text>
        </Pressable>
      ) : (
        <ActivityIndicator accessibilityLabel="채팅 사진 불러오는 중" />
      )}
      {preview && source && !error ? (
        <Modal visible onRequestClose={onClose}>
          <SafeAreaView
            accessibilityViewIsModal
            style={styles.viewer}
            onKeyDown={
              Platform.OS === "web"
                ? event => {
                    if (event.key === "Escape") onClose();
                  }
                : undefined
            }
          >
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.close}>
              <Text style={styles.closeText}>사진 닫기</Text>
            </Pressable>
            <Image
              accessibilityLabel="채팅 사진 전체"
              source={{ uri: source }}
              resizeMode="contain"
              style={styles.fullImage}
              onError={onClose}
            />
          </SafeAreaView>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: "#111111" },
  fullImage: { flex: 1, width: "100%" },
  close: { alignSelf: "flex-end", minHeight: 44, paddingHorizontal: 18, justifyContent: "center" },
  closeText: { color: "#FFFFFF", fontSize: 16 },
});
