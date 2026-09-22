import AppLoading from "./app-loading";
import App from "./screens/App";
import { useEffect, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';

export default function Page() {
    const [isAppReady, setIsAppReady] = useState(false);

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
    }, []);

    if (!isAppReady) {
        return <AppLoading />;
    }

    return <App />;
}
