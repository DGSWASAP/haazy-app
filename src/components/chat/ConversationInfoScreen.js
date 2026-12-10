import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
    Dimensions,
    FlatList,
    Image,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { fetchConversationInfo, getConversationMedia } from '../../services/chatApi';

const SCREEN_WIDTH = Dimensions.get('window').width;

// 대화별 알림·공유 미디어·대화 검색 정보를 표시합니다.
export default function ConversationInfoScreen({
    conversationId,
    partnerId,
    partnerName = '상대방',
    partnerAvatar = '',
    onBack,
    onOpenSearch,
}) {
    const router = useRouter();
    const initial = partnerName?.[0]?.toUpperCase() || '?';
    const [conversationInfo, setConversationInfo] = useState(null);
    const [notificationsEnabled, setNotificationsEnabled] = useState(true);
    const [sharedMedia, setSharedMedia] = useState([]);
    const [isMediaExpanded, setIsMediaExpanded] = useState(false);
    const [selectedImage, setSelectedImage] = useState(null);

    useEffect(() => {
        const loadInfo = async () => {
            try {
                const info = await fetchConversationInfo({ conversationId: conversationId || '1' });
                setConversationInfo(info);
                setNotificationsEnabled(info.notificationsEnabled ?? true);
                const media = info.media || getConversationMedia(conversationId || '1');
                setSharedMedia(media);
            } catch {
                const media = getConversationMedia(conversationId || '1');
                setSharedMedia(media);
            }
        };
        loadInfo();
    }, [conversationId]);

    const handleBack = () => {
        if (onBack) {
            onBack();
        } else {
            router.back();
        }
    };

    const handleSearchPress = () => {
        if (onOpenSearch) {
            onOpenSearch();
        } else {
            router.push({
                pathname: '/chat',
                params: {
                    conversationId: conversationId || '1',
                    partnerId: partnerId || '',
                    partnerName,
                    partnerAvatar,
                    search: 'true',
                },
            });
        }
    };

    const mediaCount = sharedMedia.length;
    const mediaCountText = mediaCount > 0 ? `${mediaCount}개` : '아직 없음';

    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.header}>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="뒤로 가기"
                    hitSlop={12}
                    onPress={handleBack}
                    style={styles.backButton}
                >
                    <Ionicons name="chevron-back" size={28} color="#222222" />
                </Pressable>
                <Text style={styles.headerTitle}>채팅 정보</Text>
                <View style={styles.backButton} />
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${partnerName} 프로필 보기`}
                    onPress={() =>
                        router.push({
                            pathname: '/profile',
                            params: {
                                partnerId: partnerId || '',
                                partnerName,
                                partnerAvatar,
                            },
                        })
                    }
                    style={styles.partnerRow}
                >
                    {partnerAvatar ? (
                        <Image source={{ uri: partnerAvatar }} style={styles.avatar} />
                    ) : (
                        <View style={[styles.avatar, styles.avatarFallback]}>
                            <Text style={styles.initial}>{initial}</Text>
                        </View>
                    )}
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
                        <Switch
                            value={notificationsEnabled}
                            onValueChange={setNotificationsEnabled}
                            trackColor={{ false: '#D6DAE1', true: '#AEBBFF' }}
                            thumbColor={notificationsEnabled ? '#5066F6' : '#FFFFFF'}
                        />
                    </View>

                    {/* 공유한 미디어 */}
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="공유한 미디어 보기"
                        onPress={() => setIsMediaExpanded((prev) => !prev)}
                        style={styles.itemRow}
                    >
                        <View>
                            <Text style={styles.item}>공유한 미디어</Text>
                            <Text style={styles.itemSub}>{mediaCountText}</Text>
                        </View>
                        <Ionicons
                            name={isMediaExpanded ? 'chevron-down' : 'chevron-forward'}
                            size={20}
                            color="#A3AAB6"
                        />
                    </Pressable>

                    {/* 미디어 갤러리 섹션 */}
                    {isMediaExpanded && (
                        <View style={styles.mediaContainer}>
                            {sharedMedia.length > 0 ? (
                                <View style={styles.mediaGrid}>
                                    {sharedMedia.map((item) => (
                                        <Pressable
                                            key={item.id}
                                            onPress={() => setSelectedImage(item.uri)}
                                            style={styles.mediaThumbnailWrap}
                                        >
                                            <Image source={{ uri: item.uri }} style={styles.mediaThumbnail} />
                                        </Pressable>
                                    ))}
                                </View>
                            ) : (
                                <View style={styles.emptyMedia}>
                                    <Ionicons name="images-outline" size={32} color="#C4C9D2" />
                                    <Text style={styles.emptyMediaText}>공유된 사진이 없습니다.</Text>
                                </View>
                            )}
                        </View>
                    )}

                    {/* 대화 검색 */}
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="대화 검색"
                        onPress={handleSearchPress}
                        style={styles.itemRow}
                    >
                        <View>
                            <Text style={styles.item}>대화 검색</Text>
                            <Text style={styles.itemSub}>메시지 키워드로 검색하기</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color="#A3AAB6" />
                    </Pressable>
                </View>
            </ScrollView>

            {/* 이미지 전체 화면 모달 */}
            <Modal visible={!!selectedImage} transparent animationType="fade">
                <View style={styles.modalOverlay}>
                    <Pressable
                        style={styles.modalCloseButton}
                        onPress={() => setSelectedImage(null)}
                    >
                        <Ionicons name="close" size={28} color="#FFFFFF" />
                    </Pressable>
                    {selectedImage && (
                        <Image
                            source={{ uri: selectedImage }}
                            style={styles.fullImage}
                            resizeMode="contain"
                        />
                    )}
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
    header: {
        height: 60,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#E7E9ED',
    },
    backButton: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: '#172033', fontSize: 17, fontWeight: '700' },
    scrollContent: { paddingBottom: 40 },
    partnerRow: {
        marginHorizontal: 20,
        marginTop: 12,
        paddingVertical: 20,
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#E7E9ED',
    },
    avatar: { width: 62, height: 62, borderRadius: 20, marginRight: 14, backgroundColor: '#D1D1D6' },
    avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#5066F6' },
    initial: { color: '#FFFFFF', fontSize: 25, fontWeight: '700' },
    partnerCopy: { flex: 1 },
    name: { color: '#172033', fontSize: 18, fontWeight: '700' },
    note: { marginTop: 4, color: '#8E96A3', fontSize: 14 },
    section: { marginHorizontal: 20, paddingTop: 24 },
    sectionTitle: { color: '#8E96A3', fontSize: 13, fontWeight: '700', marginBottom: 7 },
    itemRow: {
        minHeight: 60,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#EEF0F3',
        paddingVertical: 10,
    },
    item: { color: '#172033', fontSize: 16, fontWeight: '500' },
    itemSub: { marginTop: 3, color: '#8E96A3', fontSize: 13 },
    mediaContainer: {
        paddingVertical: 12,
        backgroundColor: '#F9FAFB',
        borderRadius: 12,
        marginVertical: 8,
        paddingHorizontal: 8,
    },
    mediaGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    mediaThumbnailWrap: {
        width: '31%',
        aspectRatio: 1,
        borderRadius: 10,
        overflow: 'hidden',
        backgroundColor: '#E7E9ED',
    },
    mediaThumbnail: {
        width: '100%',
        height: '100%',
    },
    emptyMedia: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 24,
    },
    emptyMediaText: {
        marginTop: 6,
        color: '#8E96A3',
        fontSize: 13,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.92)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalCloseButton: {
        position: 'absolute',
        top: 50,
        right: 20,
        zIndex: 10,
        padding: 8,
        backgroundColor: 'rgba(0,0,0,0.5)',
        borderRadius: 20,
    },
    fullImage: {
        width: '94%',
        height: '80%',
    },
});
