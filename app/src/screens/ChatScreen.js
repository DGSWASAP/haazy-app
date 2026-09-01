import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import {
    FlatList,
    KeyboardAvoidingView,
    Platform,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useColorScheme } from '../util/hooks/useColorScheme';
import { useThemeColor } from '../util/hooks/useThemeColor';

/**
 * @typedef {{ id: string, text: string, from: 'user' | 'bot', timestamp: Date }} Message
 */

export default function ChatScreen() {
    const router = useRouter();
    const colorScheme = useColorScheme();
    const backgroundColor = useThemeColor({}, 'background');
    const textColor = useThemeColor({}, 'text');
    const tintColor = useThemeColor({}, 'tint');
    const iconColor = useThemeColor({}, 'icon');

    const isDark = colorScheme === 'dark';

    /** @type {[Message[], Function]} */
    const [messages, setMessages] = useState([
        {
            id: '0',
            text: '안녕하세요! 무엇이든 물어보세요 😊',
            from: 'bot',
            timestamp: new Date(),
        },
    ]);
    const [input, setInput] = useState('');
    const flatListRef = useRef(null);

    function sendMessage() {
        const trimmed = input.trim();
        if (!trimmed) return;

        const userMsg = {
            id: Date.now().toString(),
            text: trimmed,
            from: 'user',
            timestamp: new Date(),
        };

        // 간단한 에코 봇 응답
        const botMsg = {
            id: (Date.now() + 1).toString(),
            text: `"${trimmed}" 라고 하셨군ssssss요! (준비 중)`,
            from: 'bot',
            timestamp: new Date(),
        };

        setMessages((prev) => [...prev, userMsg, botMsg]);
        setInput('');
    }

    /** @param {{ item: Message }} param */
    function renderMessage({ item }) {
        const isUser = item.from === 'user';
        return (
            <View
                style={[
                    styles.messageRow,
                    isUser ? styles.messageRowUser : styles.messageRowBot,
                ]}
            >
                <View
                    style={[
                        styles.bubble,
                        isUser
                            ? [styles.bubbleUser, { backgroundColor: tintColor }]
                            : [
                                  styles.bubbleBot,
                                  {
                                      backgroundColor: isDark ? '#c54343' : '#f0f0f0',
                                  },
                              ],
                    ]}
                >
                    <Text
                        style={[
                            styles.bubbleText,
                            { color: isUser ? '#fff' : textColor },
                        ]}
                    >
                        {item.text}
                    </Text>
                </View>
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor }]}>
            <StatusBar style={isDark ? 'light' : 'dark'} />

            {/* 헤더 */}
            <View
                style={[
                    styles.header,
                    {
                        borderBottomColor: isDark ? '#333' : '#e0e0e0',
                        backgroundColor,
                    },
                ]}
            >
                <TouchableOpacity
                    onPress={() => router.back()}
                    style={styles.backButton}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                    <Text style={[styles.backIcon, { color: tintColor }]}>‹</Text>
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: textColor }]}>채팅</Text>
                <View style={styles.backButton} />
            </View>

            {/* 메시지 목록 */}
            <FlatList
                ref={flatListRef}
                data={messages}
                keyExtractor={(item) => item.id}
                renderItem={renderMessage}
                contentContainerStyle={styles.messageList}
                onContentSizeChange={() =>
                    flatListRef.current?.scrollToEnd({ animated: true })
                }
            />

            {/* 입력창 */}
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                keyboardVerticalOffset={0}
            >
                <View
                    style={[
                        styles.inputRow,
                        {
                            borderTopColor: isDark ? '#333' : '#e0e0e0',
                            backgroundColor,
                        },
                    ]}
                >
                    <TextInput
                        style={[
                            styles.input,
                            {
                                backgroundColor: isDark ? '#2a2a2a' : '#f5f5f5',
                                color: textColor,
                            },
                        ]}
                        value={input}
                        onChangeText={setInput}
                        placeholder="메시지를 입력하세요..."
                        placeholderTextColor={iconColor}
                        returnKeyType="send"
                        onSubmitEditing={sendMessage}
                        multiline={false}
                    />
                    <TouchableOpacity
                        style={[
                            styles.sendButton,
                            {
                                backgroundColor:
                                    input.trim() ? tintColor : (isDark ? '#333' : '#ddd'),
                            },
                        ]}
                        onPress={sendMessage}
                        disabled={!input.trim()}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.sendIcon}>↑</Text>
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: Platform.OS === 'ios' ? 56 : 40,
        paddingBottom: 12,
        paddingHorizontal: 16,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    backButton: {
        width: 40,
        alignItems: 'center',
    },
    backIcon: {
        fontSize: 36,
        lineHeight: 36,
        fontWeight: '300',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '600',
    },
    messageList: {
        padding: 16,
        gap: 8,
    },
    messageRow: {
        flexDirection: 'row',
        marginVertical: 4,
    },
    messageRowUser: {
        justifyContent: 'flex-end',
    },
    messageRowBot: {
        justifyContent: 'flex-start',
    },
    bubble: {
        maxWidth: '75%',
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 18,
    },
    bubbleUser: {
        borderBottomRightRadius: 4,
    },
    bubbleBot: {
        borderBottomLeftRadius: 4,
    },
    bubbleText: {
        fontSize: 16,
        lineHeight: 22,
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        paddingBottom: Platform.OS === 'ios' ? 28 : 10,
        borderTopWidth: StyleSheet.hairlineWidth,
        gap: 8,
    },
    input: {
        flex: 1,
        fontSize: 16,
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 24,
        maxHeight: 100,
    },
    sendButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sendIcon: {
        color: '#fff',
        fontSize: 20,
        fontWeight: 'bold',
    },
});
