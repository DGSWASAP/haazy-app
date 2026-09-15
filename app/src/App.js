import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import PostCreateScreen from './screens/PostCreateScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <PostCreateScreen />
    </SafeAreaProvider>
  );
}
