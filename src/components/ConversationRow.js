import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

// 읽지 않은 대화는 파란 점과 굵은 텍스트로 구분합니다.
export default function ConversationRow({ conversation, onPress }) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${conversation.name} 대화 열기`}
            onPress={onPress}
            android_ripple={{ color: 'rgba(0,0,0,0.06)' }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
            {conversation.avatar ? (
                <Image source={{ uri: conversation.avatar }} resizeMode="cover" style={styles.avatar} />
            ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                    <Text style={styles.avatarInitial}>{conversation.name?.[0]?.toUpperCase() || '?'}</Text>
                </View>
            )}
            <View style={styles.copy}>
                <Text numberOfLines={1} style={[styles.name, conversation.unread && styles.unreadName]}>{conversation.name}</Text>
                <Text numberOfLines={1} style={[styles.preview, conversation.unread && styles.unreadPreview]}>{conversation.lastMessage || '새로운 대화를 시작하세요'}</Text>
            </View>
            {conversation.unread && <View accessibilityLabel="읽지 않은 메시지" style={styles.unreadDot} />}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
    pressed: { opacity: 0.65 },
    avatar: { width: 52, height: 52, borderRadius: 26, marginRight: 16, backgroundColor: '#D1D1D6' },
    avatarFallback: { alignItems: 'center', justifyContent: 'center' },
    avatarInitial: { color: '#FFFFFF', fontSize: 20, fontWeight: '600' },
    copy: { flex: 1, minWidth: 0 },
    name: { color: '#111111', fontSize: 21, fontWeight: '400', marginBottom: 4 },
    unreadName: { fontWeight: '700' },
    preview: { color: '#222222', fontSize: 14 },
    unreadPreview: { fontWeight: '700' },
    unreadDot: { width: 10, height: 10, borderRadius: 5, marginLeft: 12, backgroundColor: '#0AAEFF' },
});
