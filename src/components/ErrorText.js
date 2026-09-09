import { StyleSheet, Text } from 'react-native';

export function ErrorText({ message }) {
    if (!message) return null;
    return <Text style={styles.text}>{message}</Text>;
}

const styles = StyleSheet.create({
    text: {
        color: '#c00',
        fontSize: 14,
        marginBottom: 12,
        textAlign: 'center',
    },
});
