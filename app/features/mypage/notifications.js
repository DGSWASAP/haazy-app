import { useCurrentUser } from "@/providers/CurrentUserProvider";
import SubPageHeader from "@components/mypage/SubPageHeader";
import { PALETTE, SEMANTIC } from "@constants/theme/color";
import {
  deletePushDevice,
  getNotificationPreferences,
  listPushDevices,
  updateNotificationPreferences,
  updatePushDevice,
} from "@services/api/settings/settingsApi";
import { openNotificationSettings } from "@services/notificationSettings";
import {
  deregisterThisDevice,
  getInstallationId,
  registerThisDevice,
} from "@services/pushRegistration";
import { getSession } from "@services/session";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";

const GLOBAL_PREF_LABELS = [
  ["pushEnabled", "전체 푸시 알림"],
  ["chatEnabled", "채팅 알림"],
  ["errandEnabled", "심부름 알림"],
  ["noticeEnabled", "공지사항 알림"],
];

const DEVICE_PREF_LABELS = [
  ["enabled", "기기 수신"],
  ["chatEnabled", "기기 채팅"],
  ["errandEnabled", "기기 심부름"],
];

export default function NotificationsScreen() {
  const { identityRevision, profile } = useCurrentUser();
  const [prefs, setPrefs] = useState(null);
  const [devices, setDevices] = useState([]);
  const [currentInstallationId, setCurrentInstallationId] = useState(null);
  const [confirmDevice, setConfirmDevice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const active = useRef(false);
  const pendingController = useRef(null);

  const runOperation = useCallback(
    async (work, successMessage = "") => {
      if (!active.current) return;
      if (pendingController.current && !pendingController.current.signal.aborted) return;
      const controller = new AbortController();
      pendingController.current = controller;
      setBusy(true);
      setErrorMessage("");
      setStatusMessage("");

      try {
        const snapshot = await getSession();
        if (!snapshot || snapshot.identityRevision !== identityRevision) {
          throw new Error("로그인이 필요합니다. 다시 로그인해주세요.");
        }
        if (controller.signal.aborted) return;
        await work(snapshot.accessToken, controller.signal);
        if (active.current && !controller.signal.aborted && successMessage) {
          setStatusMessage(successMessage);
        }
      } catch (error) {
        if (active.current && !controller.signal.aborted && error?.name !== "AbortError") {
          setErrorMessage(error?.message || "요청을 처리하지 못했습니다. 다시 시도해주세요.");
        }
      } finally {
        if (pendingController.current === controller) {
          pendingController.current = null;
          if (active.current) setBusy(false);
        }
      }
    },
    [identityRevision]
  );

  const reloadAll = useCallback(async (token, signal) => {
    const [nextPrefs, nextDevices, installationId] = await Promise.all([
      getNotificationPreferences(token, signal),
      listPushDevices(token, signal),
      Platform.OS === "web" ? Promise.resolve(null) : getInstallationId().catch(() => null),
    ]);
    if (!active.current || signal?.aborted) return;
    setPrefs(nextPrefs);
    setDevices(nextDevices);
    setCurrentInstallationId(installationId);
  }, []);

  const load = useCallback(() => {
    runOperation((token, signal) => {
      setConfirmDevice(null);
      return reloadAll(token, signal);
    });
  }, [reloadAll, runOperation]);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      pendingController.current?.abort();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        pendingController.current?.abort();
      };
    }, [load])
  );

  const handleTogglePreference = (body, targetDevice) => {
    runOperation(async (token, signal) => {
      if (!targetDevice) {
        const saved = await updateNotificationPreferences(body, token, signal);
        if (!signal.aborted) setPrefs(saved);
        return;
      }
      const { installationId } = targetDevice;
      try {
        const saved = await updatePushDevice(installationId, body, token, signal);
        if (!signal.aborted)
          setDevices(current =>
            current.map(device => (device.installationId === installationId ? saved : device))
          );
      } catch (error) {
        if (
          !signal.aborted &&
          error.status === 404 &&
          error.data?.code === "PUSH_DEVICE_NOT_FOUND"
        ) {
          setDevices(current => current.filter(device => device.installationId !== installationId));
          setConfirmDevice(current =>
            current?.installationId === installationId ? null : current
          );
          throw new Error("기기를 찾을 수 없어 목록에서 제외했습니다. 목록을 다시 확인해주세요.");
        }
        throw error;
      }
    }, "알림 설정을 저장했습니다.");
  };

  const handleRegisterCurrentDevice = () => {
    runOperation(async (token, signal) => {
      await registerThisDevice(profile.id, token, signal);
      if (!signal.aborted) {
        await reloadAll(token, signal);
      }
    }, "이 기기의 알림을 등록했습니다.");
  };

  const handleDeleteDevice = device => {
    runOperation(async (token, signal) => {
      if (currentInstallationId && device.installationId === currentInstallationId) {
        await deregisterThisDevice(profile.id, token, signal);
      } else {
        await deletePushDevice(device.installationId, token, signal);
      }
      if (!signal.aborted) {
        setConfirmDevice(null);
        await reloadAll(token, signal);
      }
    }, "기기 푸시 등록을 해제했습니다.");
  };

  return (
    <View style={styles.safeArea}>
      <SubPageHeader
        title="알림 설정"
        rightAction={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="알림 설정 새로고침"
            disabled={busy}
            onPress={load}
            style={[styles.refresh, busy && styles.disabledBtn]}
          >
            <Ionicons name="refresh-outline" size={23} color={SEMANTIC.textPrimary} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {errorMessage ? (
          <View style={styles.errorBanner}>
            <Text accessibilityRole="alert" style={styles.errorText}>
              {errorMessage}
            </Text>
            {!prefs ? (
              <Pressable accessibilityRole="button" onPress={load} style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>다시 불러오기</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {statusMessage ? (
          <View style={styles.statusBanner}>
            <Text style={styles.statusText}>{statusMessage}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionHeading}>계정 알림 수신 설정</Text>

          {busy && !prefs ? (
            <ActivityIndicator color={PALETTE.green} style={styles.loader} />
          ) : null}

          {prefs &&
            GLOBAL_PREF_LABELS.filter(([key]) => key in prefs).map(([key, label]) => (
              <View key={key} style={styles.switchRow}>
                <Text style={styles.switchLabel}>{label}</Text>
                <Switch
                  accessibilityLabel={label}
                  value={Boolean(prefs[key])}
                  disabled={busy}
                  onValueChange={value => handleTogglePreference({ [key]: value })}
                  trackColor={{ false: PALETTE.gray300, true: PALETTE.green }}
                  thumbColor={PALETTE.white}
                />
              </View>
            ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionHeading}>이 기기 알림</Text>
          {Platform.OS === "web" ? (
            <Text style={styles.hintText}>모바일 앱에서 이 기기를 등록할 수 있습니다.</Text>
          ) : (
            <View style={styles.buttonGroup}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="이 기기 알림 등록"
                disabled={busy}
                onPress={handleRegisterCurrentDevice}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  (pressed || busy) && styles.disabledBtn,
                ]}
              >
                <Text style={styles.primaryBtnText}>이 기기 알림 등록</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="기기 알림 설정 열기"
                onPress={openNotificationSettings}
                style={({ pressed }) => [styles.secondaryBtn, pressed && styles.disabledBtn]}
              >
                <Text style={styles.secondaryBtnText}>기기 알림 설정 열기</Text>
              </Pressable>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionHeading}>등록된 푸시 기기 목록</Text>
          {prefs && devices.length === 0 ? (
            <Text style={styles.emptyText}>등록된 기기가 없습니다.</Text>
          ) : null}
          {devices.map(device => (
            <View key={device.installationId} style={styles.deviceCard}>
              <Text style={styles.deviceTitle}>
                {currentInstallationId === device.installationId ? "이 기기 · " : ""}
                {device.platform} · {device.installationId}
              </Text>
              <Text style={styles.metaText}>
                {device.registered ? "등록됨" : "미등록"} · 서버 발송{" "}
                {device.dispatchEnabled ? "활성" : "비활성"}
              </Text>
              {device.updatedAt ? <Text style={styles.metaText}>{device.updatedAt}</Text> : null}

              {DEVICE_PREF_LABELS.map(([key, label]) => (
                <View key={key} style={styles.switchRow}>
                  <Text style={styles.switchLabel}>{label}</Text>
                  <Switch
                    accessibilityLabel={`${device.installationId} ${label}`}
                    value={Boolean(device[key])}
                    disabled={busy}
                    onValueChange={value => handleTogglePreference({ [key]: value }, device)}
                    trackColor={{ false: PALETTE.gray300, true: PALETTE.green }}
                    thumbColor={PALETTE.white}
                  />
                </View>
              ))}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="기기 등록 제거"
                disabled={busy}
                onPress={() => setConfirmDevice(device)}
                style={({ pressed }) => [
                  styles.dangerOutlineBtn,
                  (pressed || busy) && styles.disabledBtn,
                ]}
              >
                <Text style={styles.dangerOutlineBtnText}>기기 등록 제거</Text>
              </Pressable>
            </View>
          ))}

          {confirmDevice ? (
            <View style={styles.confirmBox}>
              <Text style={styles.confirmTitle}>
                {confirmDevice.installationId} 기기 등록을 제거할까요?
              </Text>
              <View style={styles.confirmButtons}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="기기 제거 확인"
                  disabled={busy}
                  onPress={() => handleDeleteDevice(confirmDevice)}
                  style={({ pressed }) => [
                    styles.dangerBtn,
                    (pressed || busy) && styles.disabledBtn,
                  ]}
                >
                  <Text style={styles.dangerBtnText}>기기 제거 확인</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="취소"
                  disabled={busy}
                  onPress={() => setConfirmDevice(null)}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    styles.flexBtn,
                    (pressed || busy) && styles.disabledBtn,
                  ]}
                >
                  <Text style={styles.secondaryBtnText}>취소</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  refresh: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  safeArea: { flex: 1, backgroundColor: SEMANTIC.background },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 40,
    gap: 18,
    width: "100%",
    maxWidth: 580,
    alignSelf: "center",
  },
  card: {
    backgroundColor: PALETTE.white,
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 18,
    gap: 12,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111111",
  },
  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    minHeight: 40,
  },
  switchLabel: {
    fontSize: 15,
    color: "#1E293B",
  },
  metaText: {
    fontSize: 13,
    color: "#64748B",
  },
  hintText: {
    fontSize: 13,
    color: "#475569",
    lineHeight: 19,
  },
  emptyText: {
    fontSize: 14,
    color: "#64748B",
    paddingVertical: 8,
  },
  buttonGroup: {
    gap: 10,
    marginTop: 4,
  },
  primaryBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: PALETTE.green,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  secondaryBtn: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
  },
  deviceCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  deviceTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  dangerOutlineBtn: {
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  dangerOutlineBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#EF4444",
  },
  confirmBox: {
    backgroundColor: "#FEF2F2",
    borderRadius: 14,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  confirmTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#991B1B",
  },
  confirmButtons: {
    flexDirection: "row",
    gap: 10,
  },
  dangerBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
  },
  dangerBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  flexBtn: {
    flex: 1,
  },
  disabledBtn: {
    opacity: 0.6,
  },
  errorBanner: {
    backgroundColor: "#FEF2F2",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  errorText: {
    fontSize: 13,
    color: "#B91C1C",
  },
  statusBanner: {
    backgroundColor: "#F0FDF4",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  statusText: {
    fontSize: 13,
    color: "#15803D",
  },
  loader: {
    marginVertical: 12,
  },
});
