import { ScrollView, Text, TextInput } from "react-native";
import { styles } from "./CommunityUI";

export default function PostEditor({
    title,
    body,
    onTitleChange,
    onBodyChange,
    disabled,
    categoryId,
    onCategoryChange,
    editing,
}) {
    return (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.editor}>
            {!editing && (
                <TextInput
                    accessibilityLabel="카테고리 ID"
                    placeholder="카테고리 ID"
                    keyboardType="numeric"
                    value={categoryId}
                    onChangeText={onCategoryChange}
                    editable={!disabled}
                    style={styles.searchInput}
                />
            )}
            <TextInput
                editable={!disabled}
                accessibilityLabel="게시글 제목"
                placeholder="어떤 이야기를 나누고 싶나요?"
                placeholderTextColor="#9BA1AE"
                value={title}
                onChangeText={onTitleChange}
                maxLength={100}
                style={styles.titleInput}
            />
            <TextInput
                editable={!disabled}
                accessibilityLabel="게시글 내용"
                placeholder={
                    "소소한 일상, 궁금한 점, 고마웠던 순간…\n친구들에게 자유롭게 들려주세요."
                }
                placeholderTextColor="#9BA1AE"
                multiline
                textAlignVertical="top"
                value={body}
                onChangeText={onBodyChange}
                maxLength={3000}
                style={styles.bodyInput}
            />
            <Text style={styles.counter}>{body.length} / 3,000</Text>
            <Text style={styles.editorNote}>
                로그인한 계정으로 게시글이 등록됩니다. 서로를 배려해주세요.
            </Text>
        </ScrollView>
    );
}
