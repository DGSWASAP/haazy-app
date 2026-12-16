import Ionicons from "@expo/vector-icons/Ionicons";
import { requireOptionalNativeModule } from "expo-modules-core";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SEMANTIC } from "../../constants/theme/color";

const EDGE = 12;
const GAP = 6;

export default function ChatMessageMenu({
  anchor,
  alignRight,
  text,
  onReport,
  onDelete,
  deleteUntil,
  onSave,
  onClose,
}) {
  const [height, setHeight] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [expired, setExpired] = useState(false);
  const [busyAction, setBusyAction] = useState(null);
  const busy = busyAction !== null;
  const [error, setError] = useState("");
  const pending = useRef(false);
  const saveRequest = useRef(null);
  useEffect(() => () => saveRequest.current?.abort(), []);
  useEffect(() => {
    if (!deleteUntil) return;
    let timer;
    const refresh = () => {
      clearTimeout(timer);
      const remaining = deleteUntil - Date.now();
      if (remaining <= 0) setExpired(true);
      else timer = setTimeout(refresh, remaining);
    };
    refresh();
    const subscription = AppState?.addEventListener("change", state => {
      if (state === "active") refresh();
    });
    return () => {
      clearTimeout(timer);
      subscription?.remove();
    };
  }, [deleteUntil]);
  const canDelete = Boolean(onDelete && deleteUntil && !expired);
  const width = Math.min(220, anchor.frameWidth - EDGE * 2);
  const maxHeight = anchor.frameHeight - EDGE * 2;
  const maxTop = anchor.frameHeight - EDGE - height;
  const below = anchor.bottom + GAP;
  const top = Math.max(EDGE, below <= maxTop ? below : Math.min(anchor.top - GAP - height, maxTop));
  const left = Math.max(
    EDGE,
    Math.min(alignRight ? anchor.right - width : anchor.left, anchor.frameWidth - EDGE - width)
  );

  const close = () => {
    if (!pending.current) onClose();
  };

  const copy = async () => {
    try {
      if (Platform.OS === "web") await navigator.clipboard.writeText(text);
      else {
        if (!requireOptionalNativeModule("ExpoClipboard")) {
          setError("현재 앱 버전에서는 복사를 사용할 수 없습니다. 앱을 업데이트해주세요.");
          return;
        }
        const { setStringAsync } = require("expo-clipboard");
        if (!(await setStringAsync(text))) throw new Error("Clipboard write failed");
      }
      AccessibilityInfo?.announceForAccessibility?.("메시지를 복사했습니다.");
      onClose();
    } catch {
      setError("메시지를 복사하지 못했습니다. 다시 시도해주세요.");
    }
  };

  const save = async () => {
    if (pending.current) return;
    pending.current = true;
    const controller = new AbortController();
    saveRequest.current = controller;
    setBusyAction("save");
    setError("");
    try {
      await onSave(controller.signal);
      if (!controller.signal.aborted) {
        AccessibilityInfo?.announceForAccessibility?.("사진을 저장했습니다.");
        onClose();
      }
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message || "사진을 저장하지 못했습니다.");
    } finally {
      saveRequest.current = null;
      pending.current = false;
      if (!controller.signal.aborted) setBusyAction(null);
    }
  };

  const remove = async () => {
    if (pending.current || !canDelete) return;
    if (Date.now() >= deleteUntil) {
      setExpired(true);
      return;
    }
    pending.current = true;
    setBusyAction("delete");
    setError("");
    try {
      if ((await onDelete()) !== true)
        throw new Error("사진 삭제 결과를 확인하지 못했습니다. 다시 시도해주세요.");
      onClose();
    } catch (error) {
      setError(error.message || "사진 삭제에 실패했습니다.");
    } finally {
      pending.current = false;
      setBusyAction(null);
    }
  };

  return (
    <View style={styles.layer}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="메시지 메뉴 닫기"
        onPress={close}
        disabled={busy}
        style={StyleSheet.absoluteFill}
      />
      <View
        accessibilityRole="menu"
        accessibilityLabel="메시지 메뉴"
        onAccessibilityEscape={close}
        onLayout={event => setHeight(event.nativeEvent.layout.height)}
        style={[styles.menu, { width, top, left, opacity: height ? 1 : 0 }]}
      >
        <ScrollView style={{ maxHeight }} keyboardShouldPersistTaps="handled">
          {busyAction === "delete" ? (
            <Text style={styles.note}>사진을 삭제하고 있어요.</Text>
          ) : confirmDelete && canDelete ? (
            <>
              <Text style={styles.note}>
                이 사진을 삭제할까요? 대화에 삭제된 사진으로 표시됩니다.
              </Text>
              <MenuItem
                title="사진 삭제 확인"
                icon="trash-outline"
                danger
                disabled={busy}
                onPress={remove}
              />
              <MenuItem
                title="삭제 취소"
                icon="close-outline"
                disabled={busy}
                onPress={() => {
                  setError("");
                  setConfirmDelete(false);
                }}
              />
            </>
          ) : (
            <>
              {text ? <MenuItem title="복사" icon="copy-outline" onPress={copy} /> : null}
              {onSave ? (
                <MenuItem
                  title={busy ? "사진 저장 중…" : "사진 저장하기"}
                  icon="download-outline"
                  disabled={busy}
                  onPress={save}
                />
              ) : null}
              {onReport ? (
                <MenuItem
                  title="메시지 신고"
                  icon="flag-outline"
                  disabled={busy}
                  onPress={onReport}
                />
              ) : null}
              {canDelete ? (
                <MenuItem
                  title="사진 삭제"
                  icon="trash-outline"
                  danger
                  disabled={busy}
                  onPress={() => setConfirmDelete(true)}
                />
              ) : null}
            </>
          )}
          {confirmDelete && expired && !busy && !error ? (
            <Text accessibilityRole="alert" style={styles.note}>
              전송 후 5분이 지나 사진을 삭제할 수 없습니다.
            </Text>
          ) : error ? (
            <Text accessibilityRole="alert" style={styles.note}>
              {error}
            </Text>
          ) : null}
        </ScrollView>
      </View>
    </View>
  );
}

function MenuItem({ title, icon, danger, disabled, onPress }) {
  const color = danger ? "#B42318" : SEMANTIC.textPrimary;
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Ionicons name={icon} size={19} color={color} accessible={false} />
      <Text style={[styles.title, { color }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 40 },
  menu: {
    position: "absolute",
    backgroundColor: SEMANTIC.surfaceElevated,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(0, 0, 0, 0.1)",
    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.16)",
  },
  item: {
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
  },
  title: { flexShrink: 1, fontSize: 15, fontWeight: "500" },
  pressed: { backgroundColor: SEMANTIC.surface },
  disabled: { opacity: 0.5 },
  note: { padding: 12, color: SEMANTIC.textSecondary, lineHeight: 20 },
});
