import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, ActivityIndicator, FlatList, StyleSheet, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { fetchConversations, BRAND_COLOR } from '../services/chatApi';
import { subscribeToConversationUpdates } from '../services/conversationEvents';
import ConversationRow from '../../src/components/ConversationRow';

const REFRESH_INTERVAL_MS = 15000;
const SCREEN_BACKGROUND = '#FFFFFF';

function sortByLatestConversation(conversations) {
    return [...conversations].sort((first, second) => {
        const firstTime = Date.parse(first.updatedAt || 0) || 0;
        const secondTime = Date.parse(second.updatedAt || 0) || 0;
        return secondTime - firstTime;
    });
}

function mergeConversations(currentConversations, latestConversations) {
    const currentById = new Map(currentConversations.map((conversation) => [String(conversation.id), conversation]));
    const latestIds = new Set(latestConversations.map((conversation) => String(conversation.id)));

    return sortByLatestConversation([
        ...latestConversations.map((conversation) => {
            const current = currentById.get(String(conversation.id));
            const currentTime = Date.parse(current?.updatedAt || 0) || 0;
            const incomingTime = Date.parse(conversation.updatedAt || 0) || 0;
            return currentTime > incomingTime ? { ...conversation, ...current } : { ...current, ...conversation };
        }),
        ...currentConversations.filter((conversation) => !latestIds.has(String(conversation.id))),
    ]);
}

export default function ConversationListScreen({
    onSelectConversation,
    selectedConversationId,
    isSplitView = false,
}) {
    const [conversations, setConversations] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [readConversationIds, setReadConversationIds] = useState(() => new Set());

    const loadConversations = useCallback(async ({ showLoader = false } = {}) => {
        try {
            if (showLoader) setIsLoading(true);
            const data = await fetchConversations();
            setConversations((current) => mergeConversations(current, data));
            setError(null);
        } catch (e) {
            setError(e.message);
        } finally {
            if (showLoader) setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadConversations({ showLoader: true });
        const refreshTimer = setInterval(loadConversations, REFRESH_INTERVAL_MS);
        return () => clearInterval(refreshTimer);
    }, [loadConversations]);

    // 실시간 메시지 발송 시 대화를 무조건 최상단(1위)으로 배치
    useEffect(() => {
        return subscribeToConversationUpdates((updatedConv) => {
            setConversations((current) => {
                const key = String(updatedConv.id);
                const existing = current.find((c) => String(c.id) === key);
                const merged = { ...(existing || {}), ...updatedConv };
                const rest = current.filter((c) => String(c.id) !== key);
                return [merged, ...rest];
            });
        });
    }, []);

    const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
    const visibleConversations = normalizedQuery
        ? conversations.filter((conversation) =>
            `${conversation.name} ${conversation.lastMessage}`.toLocaleLowerCase().includes(normalizedQuery)
        )
        : conversations;

    const displayConversations = visibleConversations.map((conversation) => ({
        ...conversation,
        unread: conversation.unread && !readConversationIds.has(String(conversation.id)),
    }));

    function openConversation(conversation) {
        setReadConversationIds((current) => new Set([...current, String(conversation.id)]));
        onSelectConversation?.(conversation);
    }

    return (
        <SafeAreaView edges={['top', 'left']} style={styles.safeArea}>
            <StatusBar style="dark" backgroundColor={SCREEN_BACKGROUND} translucent={false} />
            <View style={[styles.content, isSplitView && styles.splitContent]}>
                <View style={[styles.header, isSplitView && styles.splitHeader]}>
                    <Text style={styles.eyebrow}>HAAZY</Text>
                    <Text style={[styles.title, isSplitView && styles.splitTitle]}>메시지</Text>
                </View>
                <View style={styles.searchBox}>
                    <Ionicons name="search" size={20} color="#697386" />
                    <TextInput
                        accessibilityLabel="대화 검색"
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        placeholder="이웃 또는 심부름 검색"
                        placeholderTextColor="#9E9E9E"
                        returnKeyType="search"
                        style={styles.searchInput}
                    />
                    {searchQuery.length > 0 && (
                        <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                            <Ionicons name="close-circle" size={18} color="#8E96A3" />
                        </Pressable>
                    )}
                </View>
                <View style={styles.listPanel}>
                    {isLoading && <ActivityIndicator size="large" color={BRAND_COLOR} style={styles.loader} />}
                    {!!error && <Text style={styles.error}>{error}</Text>}
                    {!isLoading && (
                        <FlatList
                            data={displayConversations}
                            keyExtractor={(item) => String(item.id)}
                            renderItem={({ item }) => (
                                <ConversationRow
                                    conversation={item}
                                    isSelected={String(selectedConversationId) === String(item.id)}
                                    onPress={() => openConversation(item)}
                                />
                            )}
                            ListEmptyComponent={<Text style={styles.empty}>진행 중인 심부름 대화가 없습니다.</Text>}
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={styles.list}
                            refreshing={isLoading}
                            onRefresh={() => loadConversations({ showLoader: true })}
                        />
                    )}
                </View>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: SCREEN_BACKGROUND },
    content: { flex: 1, paddingHorizontal: 20 },
    splitContent: { paddingHorizontal: 16 },
    header: { paddingTop: 20, paddingBottom: 14 },
    splitHeader: { paddingTop: 16, paddingBottom: 12 },
    eyebrow: { color: BRAND_COLOR, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
    title: { marginTop: 4, color: '#172033', fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
    splitTitle: { fontSize: 24 },
    searchBox: {
        height: 44,
        marginBottom: 12,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 12,
        backgroundColor: '#F2F4F7',
        borderWidth: 1,
        borderColor: '#EEF0F3',
    },
    searchInput: { flex: 1, height: '100%', marginLeft: 8, color: '#172033', fontSize: 15 },
    listPanel: { flex: 1 },
    list: { paddingBottom: 24 },
    loader: { marginTop: 40 },
    error: { textAlign: 'center', color: '#B42318', marginTop: 20 },
    empty: { paddingTop: 40, textAlign: 'center', color: '#8E96A3', fontSize: 15 },
});
