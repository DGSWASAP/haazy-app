import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
// import CommunityScreen from './screens/CommunityScreen';

export default function App() {
    return (
        <SafeAreaProvider>
            <SafeAreaView style={{ flex: 1, backgroundColor: "#F7F8FA" }}>
                <StatusBar style="dark" />
                {/*<CommunityScreen />*/}
            </SafeAreaView>
        </SafeAreaProvider>
    );
}
