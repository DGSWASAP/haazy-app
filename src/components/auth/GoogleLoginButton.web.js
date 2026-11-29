import { useIsFocused } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { getGoogleConfig } from "../../services/api/auth/auth";
import { AuthButton } from "./AuthButton";
import { ErrorText } from "./ErrorText";

let sdkPromise;
function loadGoogleSdk() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (!sdkPromise) {
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      const timeout = setTimeout(() => fail(), 15000);
      const fail = () => {
        clearTimeout(timeout);
        script.remove();
        sdkPromise = undefined;
        reject(new Error("Google 로그인 버튼을 불러오지 못했습니다."));
      };
      script.onerror = fail;
      script.onload = () => {
        clearTimeout(timeout);
        if (window.google?.accounts?.id) resolve(window.google.accounts.id);
        else fail();
      };
      document.head.appendChild(script);
    });
  }
  return sdkPromise;
}

export default function GoogleLoginButton({ onLogin, disabled, loading, forLinking = false }) {
  const isFocused = useIsFocused();
  const container = useRef(null);
  const onLoginRef = useRef(onLogin);
  const disabledRef = useRef(disabled);
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(null);
  const requestKey = String(isFocused) + ":" + attempt + ":" + forLinking;
  const [previousRequestKey, setPreviousRequestKey] = useState(requestKey);
  if (requestKey !== previousRequestKey) {
    setPreviousRequestKey(requestKey);
    setError(null);
    setReady(false);
  }

  useEffect(() => {
    onLoginRef.current = onLogin;
    disabledRef.current = disabled;
  }, [onLogin, disabled]);

  useEffect(() => {
    if (!isFocused) return;
    const controller = new AbortController();
    const node = container.current;
    async function prepare() {
      try {
        const [config, google] = await Promise.all([
          getGoogleConfig(controller.signal),
          loadGoogleSdk(),
        ]);
        if (controller.signal.aborted) return;
        const clientId = typeof config?.clientId === "string" ? config.clientId.trim() : "";
        if (!clientId) throw new Error("Google 로그인이 아직 설정되지 않았습니다.");
        google.initialize({
          client_id: clientId,
          auto_select: false,
          callback: response => {
            if (!controller.signal.aborted && !disabledRef.current) {
              onLoginRef.current(async () => response.credential);
            }
          },
        });
        google.renderButton(node, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: forLinking ? "continue_with" : "signin_with",
          shape: "pill",
          locale: "ko",
        });
        setReady(true);
      } catch {
        if (!controller.signal.aborted) {
          setError("Google 로그인 버튼을 불러오지 못했습니다. 다시 시도해주세요.");
        }
      }
    }
    prepare();
    return () => {
      controller.abort();
      node?.replaceChildren();
    };
  }, [isFocused, attempt, forLinking]);

  return (
    <View style={{ alignItems: "center", minHeight: 48 }}>
      <div
        ref={container}
        inert={disabled || !ready}
        style={{ display: ready ? "block" : "none", opacity: disabled ? 0.5 : 1 }}
      />
      {loading && <ActivityIndicator accessibilityLabel="Google 로그인 중" />}
      {!ready && !error && <Text accessibilityLiveRegion="polite">Google 로그인 준비 중…</Text>}
      {error && (
        <>
          <ErrorText message={error} />
          <AuthButton
            title="Google 로그인 다시 시도"
            disabled={disabled}
            onPress={() => setAttempt(value => value + 1)}
          />
        </>
      )}
    </View>
  );
}
