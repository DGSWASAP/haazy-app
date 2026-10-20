import { useLocalSearchParams } from 'expo-router';
import PartnerProfileScreen from './screens/PartnerProfileScreen';

export default function PartnerProfilePage() {
    const params = useLocalSearchParams();
    return <PartnerProfileScreen partnerName={params.partnerName || '상대방'} partnerAvatar={params.partnerAvatar || ''} />;
}
