import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

// 상대의 사진·이름 등 개인 프로필만 보여 주는 화면입니다.
export default function PartnerProfileScreen({ partnerName = '상대방', partnerAvatar = '' }) {
    const router = useRouter();
    const initial = partnerName?.[0]?.toUpperCase() || '?';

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
                {partnerAvatar ? <Image source={{ uri: partnerAvatar }} style={styles.avatar} /> : <View style={[styles.avatar, styles.avatarFallback]}><Text style={styles.initial}>{initial}</Text></View>}
                <Text style={styles.name}>{partnerName}</Text>
                <Text style={styles.placeholder}>소개 정보는 백엔드 프로필 데이터와 연결됩니다.</Text>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
    header: { height: 56, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    backButton: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: '#111111', fontSize: 17, fontWeight: '700' },
    profile: { alignItems: 'center', paddingTop: 58 },
    avatar: { width: 112, height: 112, borderRadius: 56, marginBottom: 18, backgroundColor: '#D1D1D6' },
    avatarFallback: { alignItems: 'center', justifyContent: 'center' },
    initial: { color: '#FFFFFF', fontSize: 40, fontWeight: '700' },
    name: { color: '#111111', fontSize: 25, fontWeight: '700' },
    placeholder: { marginTop: 9, color: '#777777', fontSize: 14 },
});
