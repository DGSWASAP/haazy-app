import Ionicons from "@expo/vector-icons/Ionicons";
import { useRef, useState } from "react";
import { useRouter } from "expo-router";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { PrimaryButton } from "../PrimaryButton";
import { useCurrentUser } from "../../providers/CurrentUserProvider";
import useAccountScope from "../../hooks/useAccountScope";
import { ROUTES } from "../../routes/routes";
import { blockUser } from "../../services/api/settings/safetyApi";
import { SEMANTIC } from "../../constants/theme/color";

export default function MemberActions({ userId }) {
  const { profile } = useCurrentUser();
  if (userId == null || String(userId) === String(profile?.id)) return null;
  return <Actions key={`${profile?.id}:${userId}`} userId={userId} />;
}

function Actions({ userId }) {
  const router = useRouter(),
    capture = useAccountScope();
  const [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false),
    [error, setError] = useState("");
  const pending = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const close = () => {
    if (pending.current) return;
    setMenuOpen(false);
    setConfirm(false);
    setError("");
  };
  const block = async () => {
    if (pending.current || !confirm) return;
    pending.current = true;
    setBusy(true);
    setError("");
    let scope;
    try {
      scope = await capture();
      await blockUser(userId, scope.token, scope.signal);
      if (!scope.signal.aborted) {
        setDone(true);
        setConfirm(false);
      }
    } catch (error) {
      if (!scope?.signal.aborted) setError(error.message || "차단에 실패했습니다.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const content = (
    <View style={{ gap: 12 }}>
      <MenuItem
        title="사용자 신고"
        disabled={busy}
        onPress={() => {
          close();
          router.push({
            pathname: ROUTES.REPORT,
            params: { targetType: "USER", targetId: String(userId) },
          });
        }}
      />
      {done ? (
        <Text>차단했습니다. 차단한 사용자 목록에서 해제할 수 있습니다.</Text>
      ) : confirm ? (
        <>
          <Text>
            개인 메시지와 새 매칭이 제한됩니다. 진행 중인 심부름의 완료·취소·정산 절차는 계속 이용할
            수 있습니다.
          </Text>
          <PrimaryButton title="사용자 차단 확인" loading={busy} onPress={block} />
          <PrimaryButton title="차단 취소" disabled={busy} onPress={() => setConfirm(false)} />
        </>
      ) : (
        <MenuItem title="사용자 차단" onPress={() => setConfirm(true)} />
      )}
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
  return (
    <View style={styles.trigger}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="사용자 메뉴"
        accessibilityState={{ expanded: menuOpen }}
        onPress={() => setMenuOpen(true)}
        style={styles.iconButton}
      >
        <Ionicons
          name="ellipsis-vertical"
          size={22}
          color={SEMANTIC.textPrimary}
          accessible={false}
        />
      </Pressable>
      {menuOpen ? (
        <Modal transparent animationType="fade" onRequestClose={close}>
          <View style={styles.overlay}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="사용자 메뉴 닫기"
              disabled={busy}
              onPress={close}
              style={StyleSheet.absoluteFill}
            />
            <View accessibilityViewIsModal onAccessibilityEscape={close} style={styles.menu}>
              {content}
              <MenuItem title="닫기" disabled={busy} onPress={close} />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

function MenuItem({ title, onPress, disabled }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}
    >
      <Text style={styles.itemText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  trigger: { alignSelf: "flex-start" },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  overlay: {
    flex: 1,
    padding: 24,
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.25)",
  },
  menu: {
    width: "100%",
    maxWidth: 340,
    alignSelf: "center",
    padding: 20,
    borderRadius: 20,
    backgroundColor: SEMANTIC.surfaceElevated,
  },
  item: { minHeight: 48, justifyContent: "center", paddingHorizontal: 12 },
  itemText: { fontSize: 16, color: SEMANTIC.textPrimary },
});
