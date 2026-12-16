import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { chatLabels } from "../../services/chatLabels";

// 읽지 않은 대화는 서버에서 확인된 상태에만 파란 점을 표시합니다.
export default function ConversationRow({ conversation, onPress, onOpenSettings }) {
  const date = chatLabels(conversation.updatedAt)?.shortDate;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${conversation.name} 대화 열기`}
        onPress={onPress}
        android_ripple={{ color: "rgba(0,0,0,0.06)" }}
        style={({ pressed }) => [styles.conversation, pressed && styles.pressed]}
      >
        {conversation.avatar ? (
          <Image source={{ uri: conversation.avatar }} resizeMode="cover" style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarInitial}>{conversation.name?.[0]?.toUpperCase() || "?"}</Text>
          </View>
        )}
        <View style={styles.copy}>
          <View style={styles.title}>
            <Text numberOfLines={1} style={styles.name}>
              {conversation.name}
            </Text>
            {date && <Text style={styles.date}>{date}</Text>}
          </View>
          <Text numberOfLines={1} style={styles.preview}>
            {conversation.lastMessage || "대화 내용을 확인하세요"}
          </Text>
        </View>
        {!!conversation.unread && (
          <View accessibilityLabel="읽지 않은 메시지" style={styles.unreadDot} />
        )}
      </Pressable>
      {onOpenSettings && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${conversation.name} 설정`}
          onPress={onOpenSettings}
          style={({ pressed }) => [styles.settingsButton, pressed && styles.pressed]}
        >
          <Ionicons name="settings-sharp" size={23} color="#484848" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 78, flexDirection: "row", alignItems: "center", paddingVertical: 10 },
  conversation: { flex: 1, minWidth: 0, minHeight: 58, flexDirection: "row", alignItems: "center" },
  settingsButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.65 },
  avatar: { width: 52, height: 52, borderRadius: 26, marginRight: 26, backgroundColor: "#D1D1D6" },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  avatarInitial: { color: "#FFFFFF", fontSize: 20, fontWeight: "600" },
  copy: { flex: 1, minWidth: 0 },
  title: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 },
  name: { flex: 1, color: "#111111", fontSize: 24, fontWeight: "400" },
  date: { color: "#636B75", fontSize: 12 },
  preview: { color: "#111111", fontSize: 14, fontWeight: "600" },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginLeft: 12,
    marginRight: 16,
    backgroundColor: "#00AEF0",
  },
});
