import { Alert, Linking, Platform } from "react-native";

export async function openNotificationSettings() {
  if (Platform.OS === "web") {
    window.alert(
      "알림 설정\n브라우저의 사이트 설정에서 알림 권한을 관리해주세요. 앱 푸시 알림은 준비 중입니다."
    );
    return;
  }
  try {
    await Linking.openSettings();
  } catch {
    Alert.alert(
      "알림 설정",
      "기기 설정을 열지 못했습니다. 기기 설정에서 직접 권한을 확인해주세요."
    );
  }
}
