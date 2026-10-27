import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { fetchConversationInfo, getChatApiConfigError } from '../services/chatApi';

// 대화별 알림·공유 미디어 같은 채팅 정보를 표시합니다.
export default function ConversationInfoScreen({ conversationId, partnerId, partnerName = '상대방', partnerAvatar = '' }) {
    const router = useRouter();
    const initial = partnerName?.[0]?.toUpperCase() || '?';
    const [conversationInfo, setConversationInfo] = useState(null);
    const [notificationsEnabled, setNotificationsEnabled] = useState(true);

    useEffect(() => {
        if (!conversationId || getChatApiConfigError()) return;

        // 백엔드 연결 후 공유 미디어·알림 같은 대화 정보를 이 화면에 반영합니다.
        fetchConversationInfo({ conversationId }).then((info) => {
            setConversationInfo(info);
            setNotificationsEnabled(info.notificationsEnabled ?? true);
        }).catch(() => {});
    }, [conversationId]);

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Pressable accessibilityRole="button" accessibilityLabel="뒤로 가기" hitSlop={12} onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="chevron-back" size={28} color="#222222" />
                </Pressable>
                <Text style={styles.headerTitle}>채팅 정보</Text>
                <View style={styles.backButton} />
            </View>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${partnerName} 프로필 보기`}
                onPress={() => router.push({ pathname: '/profile', params: { partnerId: partnerId || '', partnerName, partnerAvatar } })}
                style={styles.partnerRow}
            >
                {partnerAvatar ? <Image source={{ uri: partnerAvatar }} style={styles.avatar} /> : <View style={[styles.avatar, styles.avatarFallback]}><Text style={styles.initial}>{initial}</Text></View>}
                <View style={styles.partnerCopy}>
                    <Text style={styles.name}>{partnerName}</Text>
                    <Text style={styles.note}>프로필 보기</Text>
                </View>
                <Ionicons name="chevron-forward" size={22} color="#969696" />
            </Pressable>
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>대화</Text>
                <View style={styles.itemRow}>
                    <Text style={styles.item}>알림</Text>
                    <Switch value={notificationsEnabled} onValueChange={setNotificationsEnabled} trackColor={{ false: '#D6DAE1', true: '#AEBBFF' }} thumbColor={notificationsEnabled ? '#5066F6' : '#FFFFFF'} />
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="공유한 미디어 보기" style={styles.itemRow}><View><Text style={styles.item}>공유한 미디어</Text><Text style={styles.itemSub}>{conversationInfo?.sharedMediaCount != null ? `${conversationInfo.sharedMediaCount}개` : '아직 없음'}</Text></View><Ionicons name="chevron-forward" size={20} color="#A3AAB6" /></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="대화 검색" style={styles.itemRow}><Text style={styles.item}>대화 검색</Text><Ionicons name="chevron-forward" size={20} color="#A3AAB6" /></Pressable>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
    header: { height: 60, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E7E9ED' },
    backButton: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: '#172033', fontSize: 17, fontWeight: '700' },
    partnerRow: { marginHorizontal: 20, marginTop: 12, paddingVertical: 20, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E7E9ED' },
    avatar: { width: 62, height: 62, borderRadius: 20, marginRight: 14, backgroundColor: '#D1D1D6' },
    avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#5066F6' },
    initial: { color: '#FFFFFF', fontSize: 25, fontWeight: '700' },
    partnerCopy: { flex: 1 },
    name: { color: '#172033', fontSize: 18, fontWeight: '700' },
    note: { marginTop: 4, color: '#8E96A3', fontSize: 14 },
    section: { marginHorizontal: 20, paddingTop: 24 },
    sectionTitle: { color: '#8E96A3', fontSize: 13, fontWeight: '700', marginBottom: 7 },
    itemRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#EEF0F3' },
    item: { color: '#172033', fontSize: 16, fontWeight: '500' },
    itemSub: { marginTop: 3, color: '#8E96A3', fontSize: 13 },
});
