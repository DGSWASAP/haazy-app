import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Platform, Text } from "react-native";
import { IMAGES } from "../../constants/images";
import { getCommunityPhoto, getModerationPhoto } from "../../services/api/community/communityApi";
import { photoDataUri } from "../../services/api/photoResponse";
import { subscribeSession } from "../../services/session";
import { Action } from "./CommunityUI";

export default function CommunityPhoto({
  path,
  moderationPhotoId,
  postId,
  label,
  style,
  fitHeight = false,
  retry = false,
  thumbnail = false,
}) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [ratio, setRatio] = useState(1);
  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      let objectUrl;
      const clear = () => {
        controller.abort();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = null;
        setResult(null);
      };
      const unsubscribe = subscribeSession((_token, event) => {
        if (event.reason !== "refresh") clear();
      });
      setResult(null);
      setRatio(1);
      const request =
        moderationPhotoId == null
          ? getCommunityPhoto(postId, path, controller.signal)
          : getModerationPhoto(postId, moderationPhotoId, controller.signal);
      request
        .then(photo => {
          try {
            if (controller.signal.aborted) return;
            const uri =
              Platform.OS === "web"
                ? (objectUrl = URL.createObjectURL(photo))
                : photoDataUri(photo);
            setResult({ path, attempt, uri });
          } finally {
            photo.close?.();
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setResult({ path, attempt, failed: true });
        });
      return () => {
        unsubscribe();
        clear();
      };
    }, [attempt, path, postId, moderationPhotoId])
  );

  const waiting = result?.path !== path || result.attempt !== attempt;
  if (thumbnail && (waiting || result.failed))
    return <Image source={IMAGES.LOGO} accessible={false} contentFit="contain" style={style} />;
  if (waiting) return <ActivityIndicator accessibilityLabel={`${label} 불러오는 중`} />;
  if (result.failed) {
    const message = <Text accessibilityRole="alert">사진을 불러오지 못했습니다.</Text>;
    return retry ? (
      <Action label={`${label} 다시 불러오기`} onPress={() => setAttempt(value => value + 1)}>
        {message}
        <Text>다시 불러오기</Text>
      </Action>
    ) : (
      message
    );
  }
  return (
    <Image
      source={{ uri: result.uri }}
      cachePolicy="none"
      accessibilityLabel={label}
      accessible={!thumbnail}
      contentFit={thumbnail ? "cover" : "contain"}
      style={fitHeight ? [style, { aspectRatio: ratio }] : style}
      onLoad={({ source }) => {
        if (fitHeight && source.width > 0 && source.height > 0)
          setRatio(source.width / source.height);
      }}
      onError={() => setResult({ path, attempt, failed: true })}
    />
  );
}
