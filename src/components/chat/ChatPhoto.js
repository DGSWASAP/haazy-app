import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { getChatPhoto, getReportChatPhoto } from "../../services/api/chat/chatPhotoApi";
import { photoDataUri } from "../../services/api/photoResponse";
import { SafeAreaView } from "react-native-safe-area-context";

const PHOTO_RADIUS = 14;

export default function ChatPhoto({
  message,
  reportId,
  imageUrl,
  style,
  preview,
  onClose,
  reduceMotion,
}) {
  const [uri, setUri] = useState(null),
    [error, setError] = useState("");
  const pending = useRef(null);
  const thumbnail = useRef(null);
  const [size, setSize] = useState(null);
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
    const photo =
      reportId == null
        ? getChatPhoto(message.chatRoomId, message.id, controller.signal)
        : getReportChatPhoto(reportId, message.id, controller.signal);
    photo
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
  }, [message.chatRoomId, message.id, reportId]);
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
        <View ref={thumbnail} collapsable={false} style={[style, styles.thumbnail]}>
          <Image
            source={{ uri: source }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            accessibilityLabel="채팅 사진"
            onLoad={event => setSize(event.nativeEvent.source)}
            onError={() => setError("사진을 표시하지 못했습니다.")}
          />
        </View>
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
        <PhotoViewer
          source={source}
          size={size ?? message.photo}
          thumbnail={thumbnail}
          reduceMotion={reduceMotion}
          onClose={onClose}
        />
      ) : null}
    </View>
  );
}

function PhotoViewer({ source, size, thumbnail, reduceMotion, onClose }) {
  const content = useRef(null);
  const [origin, setOrigin] = useState(undefined);
  const [frame, setFrame] = useState(null);
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion) return;
    if (!thumbnail.current?.measureInWindow) {
      setOrigin(null);
      return;
    }
    let active = true;
    thumbnail.current.measureInWindow((x, y, width, height) => {
      if (active) setOrigin(width > 0 && height > 0 ? { x, y, width, height } : null);
    });
    return () => {
      active = false;
    };
  }, [thumbnail, reduceMotion]);

  const hasAnchor = Boolean(origin && frame);
  useEffect(() => {
    if (reduceMotion || !hasAnchor) return;
    const opening = Animated.timing(progress, {
      toValue: 1,
      duration: 280,
      easing: Easing.in(Easing.quad),
      useNativeDriver: false,
      isInteraction: false,
    });
    opening.start();
    return () => opening.stop();
  }, [hasAnchor, progress, reduceMotion]);

  function layout({ nativeEvent: { layout } }) {
    const { width, height } = layout;
    const view = content.current;
    if (!view?.measureInWindow) {
      setFrame({ x: 0, y: 0, width, height });
      return;
    }
    view.measureInWindow((x, y) => setFrame({ x, y, width, height }));
  }

  const animate = !reduceMotion && hasAnchor;
  const ready = reduceMotion || origin === null || hasAnchor;
  const knownSize = size?.width > 0 && size?.height > 0;
  let photoStyle = StyleSheet.absoluteFill;
  if (animate) {
    const ratio = knownSize ? Math.min(frame.width / size.width, frame.height / size.height) : 0;
    const width = ratio ? size.width * ratio : frame.width;
    const height = ratio ? size.height * ratio : frame.height;
    const move = (from, to) =>
      progress.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
    photoStyle = {
      position: "absolute",
      left: move(origin.x - frame.x, (frame.width - width) / 2),
      top: move(origin.y - frame.y, (frame.height - height) / 2),
      width: move(origin.width, width),
      height: move(origin.height, height),
      borderRadius: move(PHOTO_RADIUS, 0),
    };
  }

  return (
    <Modal visible transparent onRequestClose={onClose}>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.backdrop,
          { opacity: animate ? progress : Number(ready) },
        ]}
      />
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
        <View ref={content} collapsable={false} onLayout={layout} style={styles.content}>
          <Animated.View style={[styles.photoFrame, photoStyle, !ready && styles.hidden]}>
            <Image
              accessibilityLabel="채팅 사진 전체"
              source={{ uri: source }}
              resizeMode={animate && knownSize ? "cover" : "contain"}
              style={StyleSheet.absoluteFill}
              onError={onClose}
            />
          </Animated.View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  thumbnail: { overflow: "hidden", borderRadius: PHOTO_RADIUS },
  backdrop: { backgroundColor: "#111111" },
  viewer: { flex: 1 },
  content: { flex: 1 },
  photoFrame: { overflow: "hidden" },
  hidden: { opacity: 0 },
  close: { alignSelf: "flex-end", minHeight: 44, paddingHorizontal: 18, justifyContent: "center" },
  closeText: { color: "#FFFFFF", fontSize: 16 },
});
