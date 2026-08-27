import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { useColorScheme } from './util/hooks/useColorScheme';
import { useThemeColor } from './util/hooks/useThemeColor';

export default function App() {
    const colorScheme = useColorScheme();
    const backgroundColor = useThemeColor({}, 'background');
    const textColor = useThemeColor({}, 'text');

    return (
        <View style={[styles.container, { backgroundColor }]}>
            <View style={styles.main}>
                <Text style={[styles.title, { color: textColor }]}>HAAZY-RN</Text>
                <Text style={[styles.subtitle, { color: textColor }]}>Open up App.js to start working on your app!</Text>
                <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
            </View>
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
        maxWidth: 960,
        marginHorizontal: 'auto',
    },
    title: {
        fontSize: 64,
        fontWeight: 'bold',
    },
    subtitle: {
        fontSize: 36,
    },
});
