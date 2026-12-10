import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

const BRAND_COLOR = '#669EF6';

export default function ConversationRow({ conversation, onPress, isSelected = false }) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${conversation.name} 대화 열기`}
            onPress={onPress}
            android_ripple={{ color: 'rgba(102, 158, 246, 0.08)' }}
            style={({ pressed }) => [
                styles.row,
                isSelected && styles.selectedRow,
                pressed && styles.pressed,
            ]}
        >
            {conversation.avatar ? (
                <Image source={{ uri: conversation.avatar }} resizeMode="cover" style={styles.avatar} />
            ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                    <Text style={styles.avatarInitial}>{conversation.name?.[0]?.toUpperCase() || '?'}</Text>
                </View>
            )}
            <View style={styles.copy}>
                <Text numberOfLines={1} style={[styles.name, conversation.unread && styles.unreadName]}>
                    {conversation.name}
                </Text>
                <Text numberOfLines={1} style={[styles.preview, conversation.unread && styles.unreadPreview]}>
                    {conversation.lastMessage || '새로운 대화를 시작하세요'}
                </Text>
            </View>
            {conversation.unread && <View accessibilityLabel="읽지 않은 메시지" style={styles.unreadDot} />}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    row: {
        minHeight: 74,
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#EEF0F3',
        borderRadius: 14,
        marginVertical: 2,
    },
    selectedRow: {
        backgroundColor: '#EFF6FF',
        borderBottomColor: 'transparent',
    },
    pressed: { opacity: 0.7 },
    avatar: { width: 52, height: 52, borderRadius: 18, marginRight: 13, backgroundColor: '#E4E7EC' },
    avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: BRAND_COLOR },
    avatarInitial: { color: '#FFFFFF', fontSize: 20, fontWeight: '700' },
    copy: { flex: 1, minWidth: 0 },
    name: { color: '#172033', fontSize: 16, fontWeight: '600', marginBottom: 4 },
    unreadName: { fontWeight: '700' },
    preview: { color: '#8E96A3', fontSize: 14 },
    unreadPreview: { fontWeight: '700', color: '#172033' },
    unreadDot: { width: 8, height: 8, borderRadius: 4, marginLeft: 10, backgroundColor: BRAND_COLOR },
});
