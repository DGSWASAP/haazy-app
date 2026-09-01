import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useColorScheme } from '../util/hooks/useColorScheme';
import { useThemeColor } from '../util/hooks/useThemeColor';

export default function HomeScreen() {
    const router = useRouter();
    const colorScheme = useColorScheme();
    const backgroundColor = useThemeColor({}, 'background');
    const textColor = useThemeColor({}, 'text');
    const tintColor = useThemeColor({}, 'tint');

    return (
        <View style={[styles.container, { backgroundColor }]}>
            <View style={styles.main}>
                <Text style={[styles.title, { color: textColor }]}>HAAZY</Text>
                <Text style={[styles.subtitle, { color: textColor }]}>
                    AI와 대화를 시작해보세요
                </Text>

                <TouchableOpacity
                    style={[styles.button, { backgroundColor: tintColor }]}
                    onPress={() => router.push('/chat')}
                    activeOpacity={0.8}
                >
                    <Text style={styles.buttonText}>채팅 시작하기</Text>
                </TouchableOpacity>
            </View>
            <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        alignItems: 'center',
        padding: 24,
    },
    main: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        width: '100%',
        maxWidth: 480,
    },
    title: {
        fontSize: 64,
        fontWeight: 'bold',
        letterSpacing: 2,
        marginBottom: 12,
    },
    subtitle: {
        fontSize: 18,
        opacity: 0.7,
        marginBottom: 48,
        textAlign: 'center',
    },
    button: {
        paddingVertical: 16,
        paddingHorizontal: 48,
        borderRadius: 32,
    },
    buttonText: {
        color: '#fff',
        fontSize: 18,
        fontWeight: '600',
    },
});
