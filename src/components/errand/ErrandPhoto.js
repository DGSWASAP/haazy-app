import { Ionicons } from "@expo/vector-icons";
import { launchImageLibraryAsync } from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  MAX_ERRAND_PHOTOS,
  deleteErrandPhoto,
  getErrandPhotoSource,
  uploadErrandPhoto,
  validateErrandPhoto,
} from "@services/api/errand/errandApi";
import { createRequestId } from "@services/requestId";
import { getAccessToken } from "@services/session";

function releaseWebPhoto(uri) {
  if (Platform.OS === "web" && uri?.startsWith("blob:")) URL.revokeObjectURL(uri);
}

export function ErrandPhoto({
  photo,
  style,
  fallbackSource,
  accessibilityLabel = "심부름 사진",
  children,
}) {
  return (
    <PhotoSource
      key={photo.url}
      url={photo.url}
      style={style}
      label={accessibilityLabel}
      fallbackSource={fallbackSource}
    >
      {children}
    </PhotoSource>
  );
}

function PhotoSource({ url, style, label, fallbackSource, children }) {
  const [source, setSource] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    let displayedUri;
    getErrandPhotoSource(url, controller.signal)
      .then(next => {
        if (controller.signal.aborted) {
          releaseWebPhoto(next.uri);
          return;
        }
        displayedUri = next.uri;
        setSource(next);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSource(null);
      });
    return () => {
      controller.abort();
      releaseWebPhoto(displayedUri);
    };
  }, [url]);
  const image =
    source || fallbackSource ? (
      <Image
        accessible={label ? undefined : false}
        accessibilityLabel={label}
        source={source ?? fallbackSource}
        resizeMode="cover"
        onError={source && fallbackSource ? () => setSource(null) : undefined}
        style={style}
      />
    ) : (
      <View style={[style, styles.placeholder]} />
    );
  return children ? children(image) : image;
}

/** 모집 중인 내 심부름의 사진 추가·삭제. 성공하면 onChanged로 상세를 다시 불러온다. */
export function ErrandPhotoManager({ errandId, photos, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(null); // 실패한 업로드 { image, requestId }
  const [confirmId, setConfirmId] = useState(null);
  const running = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function guard(task) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (operationError) {
      if (alive.current) setError(operationError?.message || "사진 작업을 완료하지 못했어요.");
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  }

  // 같은 사진의 재시도는 처음 requestId를 그대로 보내 서버가 중복 사진을 만들지 않게 한다.
  async function upload(image, requestId) {
    try {
      await uploadErrandPhoto(errandId, image, { requestId }, await getAccessToken());
      if (!alive.current) return;
      setFailed(null);
      await onChanged?.();
    } catch (uploadError) {
      if (!alive.current) return;
      setFailed({ image, requestId });
      setError(uploadError?.message || "사진을 올리지 못했어요.");
    }
  }

  const pick = () =>
    guard(async () => {
      // Web에서 파일 선택 창은 사용자 클릭 안에서 직접 열어야 한다.
      const result = await launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: false,
      });
      const image = result.assets?.[0];
      releaseWebPhoto(image?.uri);
      if (!alive.current || result.canceled || !image) return;
      validateErrandPhoto(image);
      await upload(image, createRequestId());
    });

  const remove = photo =>
    guard(async () => {
      try {
        await deleteErrandPhoto(errandId, photo.id, await getAccessToken());
        if (!alive.current) return;
        setConfirmId(null);
        await onChanged?.();
      } catch (deleteError) {
        if (alive.current) setError(deleteError?.message || "사진을 삭제하지 못했어요.");
      }
    });

  const full = photos.length >= MAX_ERRAND_PHOTOS;
  return (
    <View style={styles.section}>
      <Text style={styles.title}>
        사진 {photos.length}/{MAX_ERRAND_PHOTOS}
      </Text>
      <View style={styles.grid}>
        {photos.map(photo => (
          <View key={photo.id} style={styles.cell}>
            <ErrandPhoto photo={photo} style={styles.thumb} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={confirmId === photo.id ? "사진 삭제 확인" : "사진 삭제"}
              disabled={busy}
              onPress={() => (confirmId === photo.id ? remove(photo) : setConfirmId(photo.id))}
              style={[styles.remove, confirmId === photo.id && styles.removeConfirm]}
            >
              {confirmId === photo.id ? (
                <Text style={styles.removeText}>삭제</Text>
              ) : (
                <Ionicons name="close" size={14} color="#FFFFFF" />
              )}
            </Pressable>
          </View>
        ))}
        {!full && !failed ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="사진 추가"
            disabled={busy}
            onPress={pick}
            style={[styles.thumb, styles.add]}
          >
            {busy ? (
              <ActivityIndicator color="#6395F8" />
            ) : (
              <Ionicons name="add" size={26} color="#6395F8" />
            )}
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.hint}>JPEG·PNG, 5MiB 이하. 수행자를 선정한 뒤에는 바꿀 수 없어요.</Text>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {failed ? (
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="사진 다시 올리기"
            disabled={busy}
            onPress={() => guard(() => upload(failed.image, failed.requestId))}
          >
            <Text style={styles.link}>{busy ? "올리는 중…" : "다시 올리기"}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="실패한 사진 취소"
            disabled={busy}
            onPress={() => {
              setFailed(null);
              setError("");
            }}
          >
            <Text style={styles.muted}>취소</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: { backgroundColor: "#E8E9E8" },
  section: { marginTop: 28, gap: 10 },
  title: { color: "#25272A", fontSize: 14, fontWeight: "700" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cell: { position: "relative" },
  thumb: { width: 72, height: 72, borderRadius: 14, overflow: "hidden" },
  add: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#9DB7EA",
    backgroundColor: "#FFFFFF",
  },
  remove: {
    position: "absolute",
    top: 4,
    right: 4,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  removeConfirm: { backgroundColor: "#B43C3C" },
  removeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  hint: { color: "#93979E", fontSize: 12 },
  error: { color: "#B43C3C", fontSize: 13 },
  row: { flexDirection: "row", gap: 16 },
  link: { color: "#4D79C8", fontWeight: "700" },
  muted: { color: "#858B94" },
});
