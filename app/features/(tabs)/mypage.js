import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Image, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "../../../src/components/mypage/style";
import { IMAGES } from "../../../src/constants/images";
import { ROUTES } from "../../../src/routes/routes";
import CrownBadge from "../../../src/components/mypage/CrownBadge";
import MenuCard from "../../../src/components/mypage/MenuCard";
import PointIcon from "../../../src/components/mypage/PointIcon";

export default function MyPage({
  name = "박찬우",
  tier = "실버",
  points = 30,
  errandsCount = 7,
  postsCount = 3,
  avatarSource,
  onPressMyPosts,
  onPressMyApplications,
  onPressPoints,
  onPressSettings,
}) {
  const router = useRouter();

  const handleMyPosts = onPressMyPosts || (() => router.navigate(ROUTES.HOME));
  const handleMyApplications = onPressMyApplications || (() => router.navigate(ROUTES.ERRANDS));
  const handlePoints = onPressPoints || (() => {});
  const handleSettings = onPressSettings || (() => {});

  const profileImageSource = avatarSource || IMAGES.PROFILE_DEFAULT;

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* 상단 프로필 및 활동 요약 카드 */}
        <View style={styles.profileCard}>
          <View style={styles.profileHeader}>
            <View style={styles.avatarWrap}>
              <CrownBadge />
              <View style={styles.avatarCircle}>
                <Image source={profileImageSource} style={styles.avatarImage} resizeMode="cover" />
              </View>
            </View>

            <View style={styles.profileMeta}>
              <Text style={styles.userName}>{name}</Text>
              <Text style={styles.userTier}>등급 {tier}</Text>
            </View>
          </View>

          {/* 3단 통계 (포인트 / 심부름 횟수 / 게시글) */}
          <View style={styles.statsRow}>
            <View style={styles.statCol}>
              <Text style={styles.statNumber}>{points}</Text>
              <Text style={styles.statLabel}>포인트</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statNumber}>{errandsCount}</Text>
              <Text style={styles.statLabel}>심부름 횟수</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statNumber}>{postsCount}</Text>
              <Text style={styles.statLabel}>게시글</Text>
            </View>
          </View>
        </View>

        {/* 메뉴 리스트 카드들 */}
        <View style={styles.menuSection}>
          <MenuCard
            icon={<Ionicons name="document-text" size={24} color="#111111" />}
            title="내 게시글"
            description="내가 작성한 도움 요청 보기"
            onPress={handleMyPosts}
          />
          <MenuCard
            icon={<Ionicons name="checkmark-circle-outline" size={26} color="#111111" />}
            title="내 지원내역"
            description="내가 지원한 업무 보기"
            onPress={handleMyApplications}
          />
          <MenuCard
            icon={<PointIcon />}
            title="포인트 내역"
            description="내 포인트 내역보기"
            onPress={handlePoints}
          />
          <MenuCard
            icon={<Ionicons name="settings-sharp" size={24} color="#111111" />}
            title="앱 설정"
            description="알림, 보안 및 계정 관리"
            onPress={handleSettings}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
