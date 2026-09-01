import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

export default function AppLoading() {
    const [isReady, setIsReady] = useState(false);

    useEffect(() => {
        async function prepare() {
            try {
                // 스플래시 화면 유지
                await SplashScreen.preventAutoHideAsync();

                // assets 로딩 (필요시 추가)
                // await Font.loadAsync(...);
                // await Asset.loadAsync(...);

                // 로딩 대기 (예: 1.5초)
                await new Promise((resolve) => setTimeout(resolve, 1500));

                setIsReady(true);
            } catch (e) {
                console.warn(e);
                setIsReady(true);
            } finally {
                await SplashScreen.hideAsync();
            }
        }

        prepare();
    }, []);

    if (!isReady) {
        return (
            <View style={styles.container}>
                <Image
                    source={require('../assets/images/loading.png')}
                    style={styles.image}
                    resizeMode="contain"
                />
            </View>
        );
    }

    return null;
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
    },
    image: {
        width: 200,
        height: 200,
    },
});