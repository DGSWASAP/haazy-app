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
import { IMAGES } from "../../constants/images";
import { useLostTheme } from "../../screens/lostFound/styles";
import { getLostPhoto } from "../../services/api/lostFound/lostFoundApi";
import { photoDataUri } from "../../services/api/photoResponse";
import { PrimaryButton } from "../PrimaryButton";
import { photoTileStyles } from "../PhotoTiles";

export default function LostPhoto({ itemId, photo, index, thumbnailStyle }) {
  const { palette, styles } = useLostTheme();
  const [uri, setUri] = useState(null),
    [error, setError] = useState("");
  const [preview, setPreview] = useState(false);
  const pending = useRef(null);
  const load = useCallback(() => {
    pending.current?.();
    const controller = new AbortController();
    let reader;
    pending.current = () => {
      controller.abort();
      if (reader?.readyState === 1) reader.abort();
    };
    setPreview(false);
    setUri(null);
    setError("");
    getLostPhoto(itemId, photo.id, undefined, controller.signal)
      .then(image => {
        if (controller.signal.aborted) return;
        if (Platform.OS !== "web") {
          setUri(photoDataUri(image));
          return;
        }
        reader = new FileReader();
        reader.onload = () => {
          if (!controller.signal.aborted) setUri(reader.result);
        };
        reader.onerror = () => {
          if (!controller.signal.aborted) setError("사진을 표시하지 못했습니다.");
        };
        reader.readAsDataURL(image);
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(error.message || "사진을 불러오지 못했습니다.");
      });
  }, [itemId, photo.id]);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        pending.current?.();
        setPreview(false);
      };
    }, [load])
  );
  function displayError() {
    setPreview(false);
    setUri(null);
    setError("사진을 표시하지 못했습니다.");
  }

  if (thumbnailStyle) {
    return (
      <Image
        accessible={false}
        source={uri ? { uri } : IMAGES.LOGO}
        style={thumbnailStyle}
        resizeMode={uri ? "cover" : "contain"}
        onError={uri ? displayError : undefined}
      />
    );
  }
  const label = `첨부 사진 ${index + 1}`;
  const statusStyle = [
    photoTileStyles.tile,
    previewStyles.status,
    { backgroundColor: palette.surface },
  ];
  return uri ? (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} 크게 보기`}
        onPress={() => setPreview(true)}
        style={photoTileStyles.tile}
      >
        <Image
          accessible={false}
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          onError={displayError}
        />
      </Pressable>
      {preview ? (
        <Modal visible transparent onRequestClose={() => setPreview(false)}>
          <View accessibilityViewIsModal style={previewStyles.overlay}>
            <View style={previewStyles.content}>
              <Image
                accessibilityLabel={label}
                source={{ uri }}
                style={previewStyles.image}
                resizeMode="contain"
                onError={displayError}
              />
              <PrimaryButton title="사진 닫기" onPress={() => setPreview(false)} />
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  ) : error ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`사진 ${index + 1} 다시 불러오기`}
      accessibilityHint={error}
      onPress={load}
      style={statusStyle}
    >
      <Text style={styles.error}>재시도</Text>
    </Pressable>
  ) : (
    <View style={statusStyle}>
      <ActivityIndicator accessibilityLabel={`${label} 불러오는 중`} />
    </View>
  );
}

const previewStyles = StyleSheet.create({
  status: { alignItems: "center", justifyContent: "center" },
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    backgroundColor: "rgba(0,0,0,0.8)",
  },
  content: { width: "100%", maxWidth: 580, height: "80%", gap: 12 },
  image: { flex: 1, width: "100%" },
});
