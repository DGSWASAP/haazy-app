import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Image, Platform, Text, View } from "react-native";
import { IMAGES } from "../../constants/images";
import { useLostTheme } from "../../screens/lostFound/styles";
import { getLostPhoto } from "../../services/api/lostFound/lostFoundApi";
import { photoDataUri } from "../../services/api/photoResponse";
import { PrimaryButton } from "../PrimaryButton";

export default function LostPhoto({ itemId, photo, index, thumbnailStyle }) {
  const { styles } = useLostTheme();
  const [uri, setUri] = useState(null),
    [error, setError] = useState("");
  const pending = useRef(null);
  const load = useCallback(() => {
    pending.current?.();
    const controller = new AbortController();
    let reader;
    pending.current = () => {
      controller.abort();
      if (reader?.readyState === 1) reader.abort();
    };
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
      return () => pending.current?.();
    }, [load])
  );
  function displayError() {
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
  return uri ? (
    <Image
      accessibilityLabel={`첨부 사진 ${index + 1}`}
      source={{ uri }}
      style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 12 }}
      resizeMode="contain"
      onError={displayError}
    />
  ) : (
    <View>
      <Text
        accessibilityRole={error ? "alert" : undefined}
        style={error ? styles.error : styles.note}
      >
        {error || "사진 불러오는 중…"}
      </Text>
      {error ? <PrimaryButton title={`사진 ${index + 1} 다시 불러오기`} onPress={load} /> : null}
    </View>
  );
}
