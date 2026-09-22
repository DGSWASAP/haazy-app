import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SEMANTIC as palette } from "../src/constants/color";

export default function Login() {
    return (
        <KeyboardAvoidingView
            style={[styles.container, { backgroundColor: palette.background }]}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
            <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                <View>
                    <Text>Home</Text>
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

/*
test@a
qwer1234!

 */
