import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import * as Font from 'expo-font';
import { Oxygen_400Regular, Oxygen_700Bold } from '@expo-google-fonts/oxygen';

// 앱 진입 전에 폰트와 스플래시 이미지를 준비합니다.
export default function AppLoading() {
    const [isReady, setIsReady] = useState(false);

    useEffect(() => {
        async function prepare() {
            try {
                await SplashScreen.preventAutoHideAsync();
                await Font.loadAsync({ Oxygen_400Regular, Oxygen_700Bold });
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
