import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { useColorScheme } from './util/hooks/useColorScheme';
import { Colors } from './util/theme/theme';

export default function App() {
    const colorScheme = useColorScheme() ?? 'light';
    const palette = Colors[colorScheme];

    return (
        <View style={[styles.container, { backgroundColor: palette.background }]}>
            <View style={styles.main}>
                <Text style={[styles.title, { color: palette.text }]}>HAAZY-RN</Text>
                <Text style={[styles.subtitle, { color: palette.text }]}>fascinated</Text>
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
