import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

// 상대의 사진·이름 등 개인 프로필만 보여 주는 화면입니다.
export default function PartnerProfileScreen({
    partnerName = '상대방',
    partnerAvatar = '',
    profile = null,
}) {
    const router = useRouter();
    const initial = partnerName?.[0]?.toUpperCase() || '?';
    const bio = profile?.bio || profile?.introduction || '';
    const school = profile?.school || profile?.university || '';
    const department = profile?.department || profile?.major || '';
    const interests = Array.isArray(profile?.interests) ? profile.interests : [];

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Pressable accessibilityRole="button" accessibilityLabel="뒤로 가기" hitSlop={12} onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="chevron-back" size={28} color="#222222" />
                </Pressable>
                <Text style={styles.headerTitle}>프로필</Text>
                <View style={styles.backButton} />
            </View>
            <View style={styles.profile}>
                <View style={styles.avatarRing}>
                    {partnerAvatar ? <Image source={{ uri: partnerAvatar }} style={styles.avatar} /> : <View style={[styles.avatar, styles.avatarFallback]}><Text style={styles.initial}>{initial}</Text></View>}
                </View>
                <Text style={styles.name}>{profile?.name || partnerName}</Text>
                <Text style={styles.placeholder}>{school || department ? [school, department].filter(Boolean).join(' · ') : '상대방의 프로필'}</Text>

                <View style={styles.card}>
                    <Text style={styles.cardLabel}>소개</Text>
                    <Text style={[styles.bio, !bio && styles.emptyValue]}>{bio || '아직 등록된 소개가 없어요.'}</Text>
                </View>

                {(school || department || profile) && (
                    <View style={styles.card}>
                        <Text style={styles.cardLabel}>기본 정보</Text>
                        {!!school && <ProfileDetail icon="school-outline" label="학교" value={school} />}
                        {!!department && <ProfileDetail icon="book-outline" label="전공" value={department} />}
                        {!school && !department && <Text style={styles.emptyValue}>등록된 기본 정보가 없어요.</Text>}
                    </View>
                )}

                <View style={styles.card}>
                    <Text style={styles.cardLabel}>관심사</Text>
                    {interests.length > 0 ? (
                        <View style={styles.tagList}>
                            {interests.map((interest) => <Text key={interest} style={styles.tag}>{interest}</Text>)}
                        </View>
                    ) : (
                        <Text style={styles.emptyValue}>등록된 관심사가 없어요.</Text>
                    )}
                </View>
            </View>
        </SafeAreaView>
    );
}

function ProfileDetail({ icon, label, value }) {
    return (
        <View style={styles.detailRow}>
            <Ionicons name={icon} size={18} color="#5066F6" />
            <Text style={styles.detailLabel}>{label}</Text>
            <Text numberOfLines={1} style={styles.detailValue}>{value}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
    header: { height: 60, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E7E9ED' },
    backButton: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: '#172033', fontSize: 17, fontWeight: '700' },
    profile: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 42 },
    avatarRing: { padding: 4, marginBottom: 18, borderRadius: 62, backgroundColor: '#E7EBFF' },
    avatar: { width: 116, height: 116, borderRadius: 58, backgroundColor: '#D1D1D6' },
    avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#5066F6' },
    initial: { color: '#FFFFFF', fontSize: 40, fontWeight: '700' },
    name: { color: '#172033', fontSize: 24, fontWeight: '800' },
    placeholder: { marginTop: 8, color: '#8E96A3', fontSize: 14 },
    card: { width: '100%', marginTop: 22, padding: 16, borderWidth: 1, borderColor: '#E7E9ED', borderRadius: 16, backgroundColor: '#FFFFFF' },
    cardLabel: { marginBottom: 10, color: '#526174', fontSize: 13, fontWeight: '700' },
    bio: { color: '#172033', fontSize: 15, lineHeight: 22 },
    emptyValue: { color: '#9AA2AF', fontSize: 14, lineHeight: 20 },
    detailRow: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 8 },
    detailLabel: { width: 34, color: '#8E96A3', fontSize: 14 },
    detailValue: { flex: 1, color: '#172033', fontSize: 14, fontWeight: '500' },
    tagList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tag: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: '#F0F3FF', color: '#4055D8', fontSize: 13, fontWeight: '600' },
});
