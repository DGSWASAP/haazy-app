import { File, Paths } from "expo-file-system";
import { uuid } from "expo-modules-core";
import { Platform } from "react-native";
import { getChatPhoto } from "./chatPhotoApi";

export async function saveChatPhoto(roomId, messageId, signal) {
  if (Platform.OS === "web") {
    const photo = await getChatPhoto(roomId, messageId, signal);
    if (signal.aborted) {
      photo.close?.();
      return;
    }
    let uri;
    let link;
    try {
      uri = URL.createObjectURL(photo);
      link = document.createElement("a");
      link.href = uri;
      link.download = `haazy-chat-${messageId}.jpg`;
      document.body.appendChild(link);
      link.click();
    } finally {
      link?.remove();
      setTimeout(() => {
        if (uri) URL.revokeObjectURL(uri);
        photo.close?.();
      }, 1000);
    }
    return;
  }

  let save;
  if (Platform.OS === "android" && Number(Platform.Version) >= 30) {
    let Asset;
    try {
      ({ Asset } = require("expo-media-library"));
    } catch {
      throw new Error("사진 저장을 사용하려면 최신 앱 빌드가 필요합니다.");
    }
    save = uri => Asset.create(uri);
  } else {
    let library;
    try {
      library = require("expo-media-library/legacy");
    } catch {
      throw new Error("사진 저장을 사용하려면 최신 앱 빌드가 필요합니다.");
    }
    const permission = await library.requestPermissionsAsync(true, ["photo"]);
    if (!permission.granted) throw new Error("사진을 저장하려면 사진 추가 권한을 허용해주세요.");
    save = library.saveToLibraryAsync;
  }
  if (signal.aborted) return;
  const { bytes } = await getChatPhoto(roomId, messageId, signal);
  if (signal.aborted) return;
  const file = new File(Paths.cache, `haazy-chat-${uuid.v4()}.jpg`);
  try {
    file.create();
    file.write(bytes);
    await save(file.uri);
  } finally {
    if (file.exists) file.delete();
  }
}
