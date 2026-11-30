import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { getPendingResultAsync, launchImageLibraryAsync } from "expo-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { uuid } from "expo-modules-core";
import { Image, Platform, Text, View } from "react-native";
import { PrimaryButton } from "../../components/PrimaryButton";
import { getLostPhoto } from "../../services/api/lostFound/lostFoundApi";
import { useLostTheme } from "./styles";
const PICKER_CONTEXT = "haazy.lostPhotoPicker";

function LostPhoto({ itemId, photo, index }) {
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
      .then(blob => {
        if (controller.signal.aborted) return;
        reader = new FileReader();
        reader.onload = () => {
          if (!controller.signal.aborted) setUri(reader.result);
        };
        reader.onerror = () => {
          if (!controller.signal.aborted) setError("사진을 표시하지 못했습니다.");
        };
        reader.readAsDataURL(blob);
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
  return uri ? (
    <Image
      accessibilityLabel={`첨부 사진 ${index + 1}`}
      source={{ uri }}
      style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 12 }}
      resizeMode="contain"
      onError={() => {
        setUri(null);
        setError("사진을 표시하지 못했습니다.");
      }}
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

export default function LostItemPhotos({ item, editable, busy, onUpload, onDelete }) {
  const { styles } = useLostTheme();
  const [selection, setSelection] = useState(null),
    [working, setWorking] = useState(false),
    [deleting, setDeleting] = useState(null),
    [error, setError] = useState("");
  const pending = useRef(false),
    generation = useRef(0);
  useFocusEffect(
    useCallback(
      () => () => {
        generation.current += 1;
        pending.current = false;
        setWorking(false);
        setDeleting(null);
      },
      []
    )
  );
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android" || !editable) return;
      if (pending.current) return;
      pending.current = true;
      setWorking(true);
      let active = true;
      (async () => {
        const stored = await AsyncStorage.getItem(PICKER_CONTEXT);
        if (!stored) return;
        const context = JSON.parse(stored);
        if (!active || context.itemId !== item.id || context.userId !== item.authorId) return;
        const result = await getPendingResultAsync();
        if (!result) return;
        await AsyncStorage.removeItem(PICKER_CONTEXT);
        if (!active) return;
        if (result.code) throw new Error(result.message || "사진 선택 결과를 복구하지 못했습니다.");
        if (result.assets?.[0])
          setSelection({ asset: result.assets[0], requestId: context.requestId, restored: true });
      })()
        .catch(error => {
          if (active) setError(error.message || "사진 선택 결과를 복구하지 못했습니다.");
        })
        .finally(() => {
          if (active) {
            pending.current = false;
            setWorking(false);
          }
        });
      return () => {
        active = false;
      };
    }, [editable, item.id, item.authorId])
  );
  const upload = async () => {
    if (pending.current || busy || !editable || (!selection && (item.photos?.length ?? 0) >= 5))
      return;
    const revision = generation.current;
    pending.current = true;
    setWorking(true);
    setError("");
    try {
      let next = selection;
      if (!next) {
        const requestId = uuid.v4();
        if (Platform.OS === "android") {
          await AsyncStorage.setItem(
            PICKER_CONTEXT,
            JSON.stringify({ itemId: item.id, userId: item.authorId, requestId })
          );
          if (revision !== generation.current) return;
        }
        // Web 파일 선택 창은 사용자 클릭 안에서 직접 연다.
        const result = await launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsEditing: false,
          allowsMultipleSelection: false,
          quality: 1,
        });
        if (Platform.OS === "web" && result.assets?.[0]?.uri?.startsWith("blob:"))
          URL.revokeObjectURL(result.assets[0].uri);
        if (Platform.OS === "android") await AsyncStorage.removeItem(PICKER_CONTEXT);
        if (result.canceled || revision !== generation.current) return;
        next = { asset: result.assets[0], requestId };
        setSelection(next);
      }
      if ((await onUpload(next.asset, next.requestId)) && revision === generation.current)
        setSelection(null);
    } catch (error) {
      if (revision === generation.current) setError(error.message || "사진 선택에 실패했습니다.");
    } finally {
      if (revision === generation.current) {
        pending.current = false;
        setWorking(false);
      }
    }
  };
  return (
    <View style={{ gap: 12 }}>
      <Text style={styles.label}>사진 {item.photos?.length ?? 0}/5</Text>
      {(item.photos ?? []).map((photo, index) => (
        <View key={photo.id} style={{ gap: 8 }}>
          <LostPhoto itemId={item.id} photo={photo} index={index} />
          {editable ? (
            <PrimaryButton
              title={`사진 ${index + 1} 삭제`}
              disabled={busy || working}
              onPress={() => setDeleting(photo.id)}
            />
          ) : null}
        </View>
      ))}
      {deleting ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.text}>첨부 사진을 삭제할까요?</Text>
          <PrimaryButton
            title="사진 삭제 확인"
            disabled={busy || working}
            onPress={async () => {
              if (await onDelete(deleting)) setDeleting(null);
            }}
          />
          <PrimaryButton
            title="사진 삭제 취소"
            disabled={busy || working}
            onPress={() => setDeleting(null)}
          />
        </View>
      ) : null}
      {editable ? (
        <>
          <Text style={styles.note}>
            JPEG·PNG, 최대 5MiB·2천만 화소. 사진의 위치 정보는 서버에서 제거합니다.
          </Text>
          <PrimaryButton
            title={selection ? "같은 사진 첨부 재시도" : "사진 선택 및 첨부"}
            loading={working}
            disabled={busy || (!selection && (item.photos?.length ?? 0) >= 5)}
            onPress={upload}
          />
          {selection?.restored ? (
            <View>
              <Text style={styles.note}>
                Android에서 복구한 사진입니다. 확인 후 첨부하거나 선택을 취소해주세요.
              </Text>
              <Image
                source={{ uri: selection.asset.uri }}
                accessibilityLabel="복구된 첨부 사진"
                style={{ width: 96, height: 96 }}
              />
            </View>
          ) : null}
          {selection && !working ? (
            <PrimaryButton
              title="사진 선택 취소"
              disabled={busy}
              onPress={() => setSelection(null)}
            />
          ) : null}
        </>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
