import AppLoading from "./app-loading";
import App from "./screens/App";
import { useEffect, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';

export default function Index() {
    const [isAppReady, setIsAppReady] = useState(false);
    const [destination, setDestination] = useState(null);

    useEffect(() => {
        async function prepare() {
            try {
                await SplashScreen.preventAutoHideAsync();

                // 이미 app-loading.js에서 처리했으니 여기서는 간단히 대기만
                await new Promise((resolve) => setTimeout(resolve, 100));
            } catch (e) {
                console.warn(e);
            } finally {
                setIsAppReady(true);
                await SplashScreen.hideAsync();
            }
        }

        prepare();
      
        let active = true;
        getAccessToken()
          .then(token => {
            if (active) setDestination(token ? ROUTES.HOME : ROUTES.HOME);
          })
          .catch(() => {
            if (active) setDestination(ROUTES.LOGIN);
          });
        return () => {
          active = false;
        };
    }, []);

    if (!isAppReady) {
        return <AppLoading />;
    }

    return <App />;
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator } from "react-native";
import { ROUTES } from "../src/routes/routes";
import { getAccessToken } from "../src/services/session";

export default function Index() {
  
  return destination ? (
    <Redirect href={destination} />
  ) : (
    <ActivityIndicator accessibilityLabel="로그인 확인 중" />
  );
}
