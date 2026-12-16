import MenuCard from "@components/mypage/MenuCard";
import { styles } from "@components/mypage/style";
import ProfileAvatar from "@components/mypage/ProfileAvatar";
import SubPageHeader from "@components/mypage/SubPageHeader";
import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { ROUTES } from "@routes/routes";
import { useCurrentUser } from "@/providers/CurrentUserProvider";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

export default function MyPage({
  avatarSource,
  onPressMyPosts,
  onPressMyApplications,
  onPressPoints,
  onPressSettings,
}) {
  const router = useRouter();

  const { status, profile, stats, error, refreshProfile } = useCurrentUser();

  const handleMyPosts = onPressMyPosts || (() => router.push(ROUTES.MYPOST));
  const handleMyApplications = onPressMyApplications || (() => router.push(ROUTES.MYERRAND));
  const handlePoints = onPressPoints || (() => router.push(ROUTES.MYPOINT));
  const handleSettings = onPressSettings || (() => router.push(ROUTES.MYCONFIG));

  useFocusEffect(
    useCallback(() => {
      refreshProfile();
    }, [refreshProfile])
  );

  return (
    <View style={styles.safeArea}>
      <SubPageHeader
        title="마이페이지"
        branded
        onBack={() => (router.canGoBack() ? router.back() : router.navigate(ROUTES.HOME))}
      />
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* 상단 프로필 및 활동 요약 카드 */}
        <View style={styles.profileCard}>
          <View style={styles.profileHeader}>
            <View style={styles.avatarWrap}>
              <View style={styles.avatarCircle}>
                <ProfileAvatar avatarId={profile?.avatarId} source={avatarSource} size={78} />
              </View>
            </View>

            <View style={[styles.profileMeta, { flex: 1 }]}>
              <Text style={styles.userName}>{profile?.nickname || "닉네임 없음"}</Text>
              <Text style={styles.userTier}>등급 {profile?.tier || "미등급"}</Text>
              {profile?.introduction ? (
                <Text style={styles.userTier}>{profile.introduction}</Text>
              ) : null}
            </View>
          </View>

          {/* 3단 통계 (포인트 / 완료한 수행 / 게시글) */}
          <View style={styles.statsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`포인트 ${stats.points ?? "미확인"}점`}
              onPress={handlePoints}
              style={styles.statCol}
            >
              <Text style={styles.statNumber}>
                {typeof stats.points === "number" ? stats.points.toLocaleString() : "—"}
              </Text>
              <Text style={styles.statLabel}>포인트</Text>
            </Pressable>
            <View style={styles.statDivider} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`완료한 수행 ${stats.errandsCount ?? "미확인"}회`}
              onPress={handleMyApplications}
              style={styles.statCol}
            >
              <Text style={styles.statNumber}>{stats.errandsCount ?? "—"}</Text>
              <Text style={styles.statLabel}>완료한 수행</Text>
            </Pressable>
            <View style={styles.statDivider} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`게시글 ${stats.postsCount ?? "미확인"}개`}
              onPress={handleMyPosts}
              style={styles.statCol}
            >
              <Text style={styles.statNumber}>{stats.postsCount ?? "—"}</Text>
              <Text style={styles.statLabel}>게시글</Text>
            </Pressable>
          </View>
        </View>

        {error ? (
          <Pressable accessibilityRole="button" onPress={() => refreshProfile()}>
            <Text accessibilityRole="alert">사용자 정보를 새로 불러오지 못했습니다. 다시 시도</Text>
          </Pressable>
        ) : null}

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
          {status === "authenticated" && profile?.grade === "ADMIN" ? (
            <MenuCard
              icon={<Ionicons name="shield-checkmark-outline" size={24} color="#111111" />}
              title="신고·문의 처리"
              description="관리자 전용 접수 내역 및 답변 관리"
              onPress={() => router.push(ROUTES.ADMIN_SUPPORT)}
            />
          ) : null}
          {status === "authenticated" && profile?.grade === "ADMIN" ? (
            <MenuCard
              icon={<Ionicons name="shield-checkmark-outline" size={24} color="#111111" />}
              title="심부름 정산 검토"
              description="운영자 검토와 최종 판정"
              onPress={() => router.push(ROUTES.ADMIN_REVIEWS)}
            />
          ) : null}
          {status === "authenticated" && profile?.grade === "ADMIN" ? (
            <MenuCard
              icon={<Ionicons name="people-outline" size={24} color="#111111" />}
              title="회원 관리"
              description="관리자 전용 사용자 조회 및 계정 관리"
              onPress={() => router.push(ROUTES.ADMIN)}
            />
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
