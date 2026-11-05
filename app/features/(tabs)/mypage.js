import MenuCard from "@components/mypage/MenuCard";
import { styles } from "@components/mypage/style";
import { IMAGES } from "@constants/images";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { ROUTES } from "@routes/routes";
import { getMyProfile } from "@services/api/mypageApi";
import { getAccessToken } from "@services/session";
import { getCachedUserStats, setCachedUserStats } from "@services/userStatsCache";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function MyPage({
  name: propName = "박찬우",
  tier: propTier = "실버",
  points: propPoints = 3500,
  errandsCount: propErrandsCount = 5,
  postsCount: propPostsCount = 2,
  avatarSource,
  onPressMyPosts,
  onPressMyApplications,
  onPressPoints,
  onPressSettings,
}) {
  const router = useRouter();

  const [stats, setStats] = useState({
    name: propName,
    nickname: "사용자 이름",
    tier: propTier,
    points: propPoints,
    errandsCount: propErrandsCount,
    postsCount: propPostsCount,
  });

  useFocusEffect(
    useCallback(() => {
      let active = true;

      // 1. AsyncStorage 캐시에서 즉시 복원하여 화면 깜빡임 방지
      getCachedUserStats().then(cached => {
        if (active && cached) {
          setStats(prev => ({
            ...prev,
            ...cached,
          }));
        }
      });

      // 2. 백그라운드에서 서버 최신 데이터 동기화
      getAccessToken()
        .then(token => getMyProfile(token))
        .then(fresh => {
          if (active && fresh) {
            setStats(prev => ({
              ...prev,
              name: fresh.name ?? prev.name,
              nickname: fresh.nickname ?? prev.nickname,
              tier: fresh.tier ?? prev.tier,
              points: fresh.points ?? prev.points,
              errandsCount: fresh.errandsCount ?? prev.errandsCount,
              postsCount: fresh.postsCount ?? prev.postsCount,
            }));
            setCachedUserStats(fresh);
          }
        })
        .catch(() => {
          // 오프라인이거나 서버 에러 시 캐시된 데이터 유지
        });

      return () => {
        active = false;
      };
    }, [])
  );

  const handleMyPosts = onPressMyPosts || (() => router.navigate(ROUTES.MYPOST));
  const handleMyApplications = onPressMyApplications || (() => router.navigate(ROUTES.MYERRAND));
  const handlePoints = onPressPoints || (() => router.navigate(ROUTES.MYPOINT));
  const handleSettings = onPressSettings || (() => router.navigate(ROUTES.MYCONFIG));

  const profileImageSource = avatarSource || IMAGES.PROFILE_DEFAULT;

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* 상단 프로필 및 활동 요약 카드 */}
        <View style={styles.profileCard}>
          <View style={styles.profileHeader}>
            <View style={styles.avatarWrap}>
              <View style={styles.avatarCircle}>
                <Image source={profileImageSource} style={styles.avatarImage} resizeMode="cover" />
              </View>
            </View>

            <View style={styles.profileMeta}>
              <Text style={styles.userName}>{stats.nickname}</Text>
              <Text style={styles.userTier}>등급 {stats.tier}</Text>
            </View>
          </View>

          {/* 3단 통계 (포인트 / 심부름 횟수 / 게시글) */}
          <View style={styles.statsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`포인트 ${stats.points}점`}
              onPress={handlePoints}
              style={styles.statCol}
            >
              <Text style={styles.statNumber}>
                {typeof stats.points === "number" ? stats.points.toLocaleString() : stats.points}
              </Text>
              <Text style={styles.statLabel}>포인트</Text>
            </Pressable>
            <View style={styles.statDivider} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`심부름 횟수 ${stats.errandsCount}회`}
              onPress={handleMyApplications}
              style={styles.statCol}
            >
              <Text style={styles.statNumber}>{stats.errandsCount}</Text>
              <Text style={styles.statLabel}>심부름 횟수</Text>
            </Pressable>
            <View style={styles.statDivider} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`게시글 ${stats.postsCount}개`}
              onPress={handleMyPosts}
              style={styles.statCol}
            >
              <Text style={styles.statNumber}>{stats.postsCount}</Text>
              <Text style={styles.statLabel}>게시글</Text>
            </Pressable>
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
            title="내 심부름 내역"
            description="내가 지원한 업무 보기"
            onPress={handleMyApplications}
          />
          <MenuCard
            icon={
              <MaterialCommunityIcons
                name="star-four-points-circle-outline"
                size={24}
                color="black"
              />
            }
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
