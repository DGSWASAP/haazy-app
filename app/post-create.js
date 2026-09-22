import React, { useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';

const MAX_IMAGES = 10;
const MAX_POINT = 100000;
const TITLE_MAX_LENGTH = 50;
const DESCRIPTION_MAX_LENGTH = 500;

function FormField({ label, children }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text>{children}</View>;
}

function PhotoPicker({ photos, onAddPhotos, onRemovePhoto }) {
  return (
    <ScrollView horizontal contentContainerStyle={styles.photoRow} showsHorizontalScrollIndicator={false}>
      <Pressable onPress={onAddPhotos} style={styles.addPhoto}>
        <Ionicons color="#7a7a7a" name="camera" size={31} />
        <Text style={styles.photoCount}>{photos.length}/{MAX_IMAGES}</Text>
      </Pressable>
      {photos.map((photo) => (
        <View key={photo.uri} style={styles.previewWrap}>
          <Image source={{ uri: photo.uri }} style={styles.preview} />
          <Pressable onPress={() => onRemovePhoto(photo.uri)} style={styles.removePhoto}>
            <Text style={styles.removeText}>×</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}

export default function PostCreatePage() {
  const [photos, setPhotos] = useState([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [point, setPoint] = useState('');

  const addPhotos = async () => {
    if (photos.length >= MAX_IMAGES) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return Alert.alert('사진 권한 필요', '게시물 사진을 추가하려면 사진 접근을 허용해 주세요.');
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.8, selectionLimit: MAX_IMAGES - photos.length });
    if (!result.canceled) setPhotos((current) => [...current, ...result.assets].slice(0, MAX_IMAGES));
  };

  const updatePoint = (value) => {
    const digits = value.replace(/[^0-9]/g, '');
    setPoint(digits ? String(Math.min(Number(digits), MAX_POINT)) : '');
  };

  const submit = () => {
    if (!title.trim()) return Alert.alert('제목을 입력해 주세요.');
    if (!description.trim()) return Alert.alert('자세한 설명을 입력해 주세요.');
    if (!point.trim()) return Alert.alert('포인트를 입력해 주세요.');
    Alert.alert('작성 완료', '게시물이 등록되었습니다.', [{ text: '확인', onPress: () => { setPhotos([]); setTitle(''); setDescription(''); setPoint(''); } }]);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={styles.screenTitle}>내 심부름 올리기</Text>
          <PhotoPicker photos={photos} onAddPhotos={addPhotos} onRemovePhoto={(uri) => setPhotos((current) => current.filter((photo) => photo.uri !== uri))} />
          <FormField label="제목"><TextInput autoCorrect inputMode="text" keyboardType="default" maxLength={TITLE_MAX_LENGTH} onChangeText={setTitle} placeholder="제목을 입력해주세요." placeholderTextColor="#7a7a7a" style={styles.input} value={title} /></FormField>
          <FormField label="자세한 설명"><TextInput maxLength={DESCRIPTION_MAX_LENGTH} multiline onChangeText={setDescription} placeholder={'사용자들에게 시킬 심부름 내용을 작성해주세요.\n(적절하지 않은 심부름을 게시가 제한될 수 있어요.)'} placeholderTextColor="#7a7a7a" style={[styles.input, styles.descriptionInput]} textAlignVertical="top" value={description} /></FormField>
          <FormField label="포인트"><TextInput inputMode="numeric" keyboardType="number-pad" maxLength={6} onChangeText={updatePoint} placeholder="포인트를 입력해주세요(최대 100,000 포인트)" placeholderTextColor="#7a7a7a" style={styles.input} value={point} /></FormField>
          <Pressable onPress={submit} style={({ hovered, pressed }) => [styles.submitButton, hovered && styles.submitButtonHovered, pressed && styles.pressed]}><Text style={styles.submitText}>작성 완료</Text></Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 }, safeArea: { flex: 1, backgroundColor: '#fbfbfb' }, content: { paddingHorizontal: 21, paddingTop: 28, paddingBottom: 118 }, screenTitle: { alignSelf: 'center', color: '#111', fontSize: 20, fontWeight: '700', marginBottom: 23 }, photoRow: { gap: 10, paddingBottom: 18 }, addPhoto: { alignItems: 'center', borderColor: '#9f9f9f', borderRadius: 15, borderWidth: 1, height: 72, justifyContent: 'center', width: 72 }, photoCount: { color: '#929292', fontSize: 12, marginTop: 2 }, previewWrap: { height: 72, width: 72 }, preview: { borderRadius: 15, height: 72, width: 72 }, removePhoto: { alignItems: 'center', backgroundColor: '#333', borderRadius: 10, height: 20, justifyContent: 'center', position: 'absolute', right: -5, top: -5, width: 20 }, removeText: { color: '#fff', fontSize: 18, lineHeight: 20 }, field: { marginBottom: 35 }, label: { color: '#171717', fontSize: 17, fontWeight: '600', marginBottom: 11 }, input: { backgroundColor: '#fff', borderRadius: 24, color: '#222', elevation: 5, fontSize: 16, height: 57, paddingHorizontal: 26, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8 }, descriptionInput: { height: 121, lineHeight: 21, paddingTop: 17 }, submitButton: { alignItems: 'center', backgroundColor: '#6699f6', borderRadius: 28, elevation: 4, height: 53, justifyContent: 'center', marginHorizontal: 43, marginTop: 19, shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.2, shadowRadius: 4 }, submitButtonHovered: { transform: [{ scale: 1.03 }] }, pressed: { opacity: 0.8 }, submitText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
