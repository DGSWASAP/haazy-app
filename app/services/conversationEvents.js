const listeners = new Set();

// 채팅 화면에서 바뀐 최근 메시지를 대화 목록에 즉시 알립니다.
export function publishConversationUpdate(conversation) {
    listeners.forEach((listener) => listener(conversation));
}

export function subscribeToConversationUpdates(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
