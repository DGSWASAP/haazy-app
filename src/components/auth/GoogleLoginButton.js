import { Image } from "react-native";
import { getGoogleIdToken } from "../../services/googleSignIn";
import { AuthButton } from "./AuthButton";

export default function GoogleLoginButton({ onLogin, disabled, loading, forLinking = false }) {
  return (
    <AuthButton
      title={forLinking ? "Google 계정 연결" : "Google로 로그인"}
      icon={
        <Image
          source={require("../../../assets/images/google-logo.png")}
          style={{ width: 20, height: 20 }}
          accessible={false}
        />
      }
      style={{
        backgroundColor: "#FFFFFF",
        borderWidth: 1,
        borderColor: "#747775",
        opacity: disabled ? 0.5 : 1,
      }}
      textStyle={{ color: "#1F1F1F" }}
      onPress={() => onLogin(getGoogleIdToken)}
      disabled={disabled}
      loading={loading}
    />
  );
}
