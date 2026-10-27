import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, ActivityIndicator, FlatList, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { fetchConversations } from '../services/chatApi';
import { subscribeToConversationUpdates } from '../services/conversationEvents';
import ConversationRow from '../../src/components/ConversationRow';

const REFRESH_INTERVAL_MS = 15000;
const SCREEN_BACKGROUND = '#FFFFFF';

// 마지막 메시지 시간이 최신인 대화를 목록 맨 위에 표시합니다.
function sortByLatestConversation(conversations) {
    return [...conversations].sort((first, second) => {
        const firstTime = Date.parse(first.updatedAt || 0) || 0;
        const secondTime = Date.parse(second.updatedAt || 0) || 0;
        return secondTime - firstTime;
    });
}

function mergeConversations(currentConversations, latestConversations) {
    const currentById = new Map(currentConversations.map((conversation) => [conversation.id, conversation]));
    const latestIds = new Set(latestConversations.map((conversation) => conversation.id));

    // 최신 서버 응답을 반영하되, 아직 서버 응답에 없는 기존 항목도 유지합니다.
    return sortByLatestConversation([
        ...latestConversations.map((conversation) => {
            const current = currentById.get(conversation.id);
            const currentTime = Date.parse(current?.updatedAt || 0) || 0;
            const incomingTime = Date.parse(conversation.updatedAt || 0) || 0;

            // 방금 보낸 메시지는 서버 목록이 갱신되기 전에도 최신 상태로 유지합니다.
            return currentTime > incomingTime ? { ...conversation, ...current } : { ...current, ...conversation };
        }),
        ...currentConversations.filter((conversation) => !latestIds.has(conversation.id)),
    ]);
}

export default function ConversationListScreen({ onSelectConversation }) {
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
            // 이미 표시 중인 목록이 있으면 일시적인 갱신 오류로 목록을 숨기지 않습니다.
            setError(e.message);
        } finally {
            if (showLoader) setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        // 첫 진입 시 불러오고 이후 새 대화·새 메시지를 주기적으로 확인합니다.
        loadConversations({ showLoader: true });
        const refreshTimer = setInterval(loadConversations, REFRESH_INTERVAL_MS);
        return () => clearInterval(refreshTimer);
    }, [loadConversations]);

    useEffect(() => {
        // 채팅 화면에서 보낸 메시지를 받으면 해당 대화를 즉시 최상단으로 올립니다.
        return subscribeToConversationUpdates((conversation) => {
            setConversations((current) => mergeConversations(current, [conversation]));
        });
    }, []);

    // 이름 또는 최근 메시지 내용으로 대화 목록을 즉시 검색합니다.
    const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
    const visibleConversations = normalizedQuery
        ? conversations.filter((conversation) => `${conversation.name} ${conversation.lastMessage}`.toLocaleLowerCase().includes(normalizedQuery))
        : conversations;
    // 대화를 한 번 열면 DB 연동 전에도 앱에서 즉시 읽음 상태로 표시합니다.
    const displayConversations = visibleConversations.map((conversation) => ({
        ...conversation,
        unread: conversation.unread && !readConversationIds.has(conversation.id),
    }));

    function openConversation(conversation) {
        // DB 연동 전에는 대화를 연 즉시 앱 상태에서 읽음 처리합니다.
        // 이후에는 여기에서 read API를 호출하면 됩니다.
        setReadConversationIds((current) => new Set([...current, conversation.id]));
        onSelectConversation?.(conversation);
    }

    return (
        <SafeAreaView style={styles.safeArea}>
            <StatusBar style="dark" backgroundColor={SCREEN_BACKGROUND} translucent={false} />
            <View style={styles.content}>
                <View style={styles.header}>
                    <Text style={styles.eyebrow}>HAAZY</Text>
                    <Text style={styles.title}>메시지</Text>
                </View>
                <View style={styles.searchBox}>
                    <Ionicons name="search" size={22} color="#697386" />
                    <TextInput
                        accessibilityLabel="대화 검색"
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        placeholder="검색"
                        placeholderTextColor="#6B6B6B"
                        returnKeyType="search"
                        style={styles.searchInput}
                    />
                </View>
                <View style={styles.listPanel}>
                {isLoading && <ActivityIndicator size="large" color="#00AEFF" style={styles.loader} />}
                {!!error && <Text style={styles.error}>{error}</Text>}
                {!isLoading && conversations.length > 0 && (
                    <FlatList
                        data={displayConversations}
                        keyExtractor={(item) => item.id}
                        renderItem={({ item }) => <ConversationRow conversation={item} onPress={() => openConversation(item)} />}
                        ListEmptyComponent={<Text style={styles.empty}>검색 결과가 없습니다.</Text>}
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
    header: { paddingTop: 22, paddingBottom: 20 },
    eyebrow: { color: '#5066F6', fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
    title: { marginTop: 4, color: '#172033', fontSize: 32, fontWeight: '800', letterSpacing: -0.8 },
    searchBox: { height: 48, marginBottom: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: '#F2F4F7', borderWidth: 1, borderColor: '#E7E9ED' },
    searchInput: { flex: 1, height: '100%', marginLeft: 10, color: '#172033', fontSize: 16 },
    listPanel: { flex: 1 },
    list: { paddingBottom: 24 },
    loader: { marginTop: 40 },
    error: { textAlign: 'center', color: '#B42318', marginTop: 20 },
    empty: { paddingTop: 40, textAlign: 'center', color: '#8E96A3', fontSize: 15 },
});
