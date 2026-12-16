import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { getPendingResultAsync, launchImageLibraryAsync } from "expo-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { uuid } from "expo-modules-core";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Image, Platform, Pressable, Text, View } from "react-native";
import { PrimaryButton } from "../../components/PrimaryButton";
import { AddPhotoTile, photoTileStyles } from "../../components/PhotoTiles";
import LostPhoto from "../../components/lostFound/LostPhoto";
import { useLostTheme } from "./styles";
const PICKER_CONTEXT = "haazy.lostPhotoPicker";
const MAX_PHOTOS = 5;

export default function LostItemPhotos({ item, editable, busy, onUpload, onDelete }) {
  const { styles } = useLostTheme();
  const photos = item.photos ?? [];
  const full = photos.length >= MAX_PHOTOS;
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
    if (pending.current || busy || !editable || (!selection && full)) return;
    const revision = generation.current;
    pending.current = true;
    setWorking(true);
    setDeleting(null);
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
    <View style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={styles.photoHeading}>
        {editable ? `사진 ${photos.length}/${MAX_PHOTOS}` : "첨부 사진"}
      </Text>
      <View style={photoTileStyles.grid}>
        {photos.map((photo, index) => (
          <View key={photo.id} style={photoTileStyles.cell}>
            <LostPhoto itemId={item.id} photo={photo} index={index} />
            {editable ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`사진 ${index + 1} 삭제`}
                accessibilityState={{ disabled: busy || working }}
                disabled={busy || working}
                hitSlop={9}
                onPress={() => setDeleting(photo.id)}
                style={photoTileStyles.remove}
              >
                <Ionicons name="close" size={14} color="#FFFFFF" accessible={false} />
              </Pressable>
            ) : null}
          </View>
        ))}
        {editable && !full && !selection ? (
          <AddPhotoTile busy={busy || working} onPress={upload} style={styles.photoAdd} />
        ) : null}
      </View>
      {editable ? (
        <Text style={styles.note}>
          JPEG·PNG, 5MiB·2천만 화소 이하. 사진의 위치 정보는 서버에서 제거합니다.
        </Text>
      ) : null}
      {deleting && photos.some(photo => photo.id === deleting) ? (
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
      {editable && selection ? (
        <>
          {selection.restored ? (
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
          <PrimaryButton
            title="같은 사진 첨부 재시도"
            loading={working}
            disabled={busy}
            onPress={upload}
          />
          {!working ? (
            <PrimaryButton
              title="사진 선택 취소"
              disabled={busy}
              onPress={() => {
                setSelection(null);
                setError("");
              }}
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
