import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import {
  COMMUNITY_CONTENT_LIMIT,
  COMMUNITY_PHOTO_LIMIT,
  validateCommunityPhotos,
} from "../../services/api/community/communityApi";
import PhotoPostDraft from "../PhotoPostDraft";
import { styles } from "./CommunityUI";

export default function PostEditor({
  title,
  body,
  onTitleChange,
  onBodyChange,
  disabled,
  categories,
  categoryId,
  onCategoryChange,
  editing,
  onPhotosChange,
}) {
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.editor}>
      {!editing && (
        <View style={[styles.filters, { flexWrap: "wrap" }]}>
          {categories.map(({ id, name }) => {
            const selected = categoryId === id;
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled }}
                disabled={disabled}
                onPress={() => onCategoryChange(id)}
                style={[styles.chip, selected && styles.chipActive]}
              >
                <Text style={[styles.chipText, selected && styles.chipTextActive]}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {!editing ? (
        <>
          <Text style={styles.editorNote}>
            사진은 최대 5장, 전체 5MiB까지 선택한 순서대로 첨부됩니다. 초안 생성은 선택 사항입니다.
          </Text>
          <PhotoPostDraft
            postType="COMMUNITY"
            title={title}
            content={body}
            disabled={disabled}
            attachmentMode
            maxPhotos={COMMUNITY_PHOTO_LIMIT}
            onPhotosChange={photos => {
              validateCommunityPhotos(photos);
              onPhotosChange(photos);
            }}
            onApply={draft => {
              onTitleChange(draft.title);
              onBodyChange(draft.content);
            }}
          />
        </>
      ) : (
        <Text style={styles.editorNote}>
          기존 첨부 사진은 유지되며, 수정 화면에서는 사진을 바꿀 수 없습니다.
        </Text>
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
        placeholder={"소소한 일상, 궁금한 점, 고마웠던 순간…\n친구들에게 자유롭게 들려주세요."}
        placeholderTextColor="#9BA1AE"
        multiline
        textAlignVertical="top"
        value={body}
        onChangeText={onBodyChange}
        maxLength={COMMUNITY_CONTENT_LIMIT}
        style={styles.bodyInput}
      />
      <Text style={styles.counter}>
        {body.length} / {COMMUNITY_CONTENT_LIMIT.toLocaleString("en-US")}
      </Text>
      <Text style={styles.editorNote}>
        로그인한 계정으로 게시글이 등록됩니다. 서로를 배려해주세요.
      </Text>
    </ScrollView>
  );
}
