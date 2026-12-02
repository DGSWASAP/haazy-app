import { File } from "expo-file-system";
import { Platform } from "react-native";

export function appendPhoto(form, asset) {
  // Expo fetch reads the file's bytes when it builds the multipart body.
  form.append("image", Platform.OS === "web" ? asset.file : new File(asset.uri));
}
