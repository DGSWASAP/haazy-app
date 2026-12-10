import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";
import { getGoogleConfig } from "./api/auth/auth";

export async function getGoogleIdToken(signal) {
  if (isRunningInExpoGo()) {
    throw new Error(
      "Expo Go에서 실행 중입니다. Google 로그인을 사용하려면 설치된 Haazy 개발 앱을 열어주세요."
    );
  }
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  if (Platform.OS === "ios" && !iosClientId) {
    throw new Error("iOS Google 로그인 설정이 필요합니다.");
  }
  const config = await getGoogleConfig(signal);
  if (signal?.aborted) return null;
  const webClientId = typeof config?.clientId === "string" ? config.clientId.trim() : "";
  if (!webClientId) throw new Error("Google 로그인이 아직 설정되지 않았습니다.");
  // Expo Go에는 네이티브 모듈이 없으므로 로그인 시점에 불러옵니다.
  let sdk;
  try {
    sdk = require("@react-native-google-signin/google-signin");
  } catch {
    throw new Error("Google 로그인 모듈이 포함된 새 앱 빌드를 설치해주세요.");
  }
  const { GoogleSignin, statusCodes } = sdk;
  try {
    GoogleSignin.configure({ webClientId, iosClientId });
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    if (signal?.aborted) return null;
    // 서버 인증 실패 후에도 계정을 다시 선택할 수 있도록 SDK의 이전 계정을 해제합니다.
    await GoogleSignin.signOut();
    if (signal?.aborted) return null;
    const result = await GoogleSignin.signIn();
    if (result.type === "cancelled") return null;
    const token = result.data?.idToken;
    if (typeof token !== "string" || !token.trim()) {
      throw new Error("Missing Google ID token");
    }
    return token;
  } catch (error) {
    if (error.code === statusCodes.SIGN_IN_CANCELLED) return null;
    if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new Error("Google Play 서비스를 업데이트한 뒤 다시 시도해주세요.");
    }
    if (Platform.OS === "android" && String(error.code) === "10") {
      throw new Error(
        "이 Android 앱의 Google 로그인 설정이 올바르지 않습니다. 관리자에게 문의해주세요. (오류 10)"
      );
    }
    throw new Error("Google 로그인에 실패했습니다. 네트워크와 앱의 Google 설정을 확인해주세요.");
  }
}
