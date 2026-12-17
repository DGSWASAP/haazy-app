import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import useForegroundEffect from "../../hooks/useForegroundEffect";
import { ROUTES } from "../../routes/routes";
import { listNotifications } from "../../services/api/settings/notificationInboxApi";

export default function NotificationInboxButton() {
  const router = useRouter();
  const [newUntil, setNewUntil] = useState(null);

  useForegroundEffect(
    useCallback(() => {
      const controller = new AbortController();
      let refreshTimer, expiryTimer;
      setNewUntil(null);
      const load = async () => {
        try {
          const data = await listNotifications({ size: 1 }, undefined, controller.signal);
          if (controller.signal.aborted) return;
          clearTimeout(expiryTimer);
          const remaining = Date.parse(data.newUntil) - Date.now();
          setNewUntil(remaining > 0 ? data.newUntil : null);
          if (remaining > 0) expiryTimer = setTimeout(() => setNewUntil(null), remaining);
        } catch {
          // A transient failure does not clear the previous badge before its expiry.
        } finally {
          if (!controller.signal.aborted) refreshTimer = setTimeout(load, 10000);
        }
      };
      void load();
      return () => {
        controller.abort();
        clearTimeout(refreshTimer);
        clearTimeout(expiryTimer);
      };
    }, [])
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="알림"
      accessibilityHint={newUntil ? "새 알림이 있습니다" : undefined}
      onPress={() => router.push(ROUTES.NOTIFICATION_INBOX)}
      style={styles.button}
    >
      <Ionicons name="notifications" size={24} color="#484848" accessible={false} />
      {newUntil ? <View accessible={false} style={styles.badge} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  badge: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#DC2626",
    position: "absolute",
    top: 9,
    right: 9,
  },
});
