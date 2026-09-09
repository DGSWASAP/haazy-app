import { StyleSheet, View } from 'react-native';
import { useColorScheme } from './hooks/useColorScheme';
import Signup from "../app/signup";
import {Colors} from "./constants/color";

export default function App() {
    const colorScheme = useColorScheme() ?? 'light';
    const palette = Colors[colorScheme];


    return (
        <View style={[styles.container, { backgroundColor: palette.background }]}>
            <Signup/>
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
