import { File } from "expo-file-system";
import { Platform } from "react-native";

export function appendPhoto(form, asset, field = "image") {
  // Expo fetch reads the file's bytes when it builds the multipart body.
  form.append(field, Platform.OS === "web" ? asset.file : new File(asset.uri));
}
