import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import SessionGate from "../../src/components/SessionGate";
import SubPageHeader from "../../src/components/mypage/SubPageHeader";
import ProfileAvatar from "../../src/components/mypage/ProfileAvatar";
import MemberActions from "../../src/components/community/MemberActions";
import OpenChatButton from "../../src/components/chat/OpenChatButton";
import { styles } from "../../src/components/mypage/style";
import { useCurrentUser } from "../../src/providers/CurrentUserProvider";
import { ROUTES } from "../../src/routes/routes";
import { getPublicProfile } from "../../src/services/api/mypageApi";
import { getAccessToken } from "../../src/services/session";

export default function PublicProfile() {
  const { userId } = useLocalSearchParams();
  const { profile } = useCurrentUser();
  return (
    <SessionGate>
      <ProfileContent key={`${profile?.id}:${userId}`} userId={userId} />
    </SessionGate>
  );
}

function ProfileContent({ userId }) {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const pending = useRef(null);
  const requestedPage = useRef(0);
  const load = useCallback(
    async (page = 0) => {
      requestedPage.current = page;
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      setLoading(true);
      setError("");
      try {
        if (typeof userId !== "string" || !/^[1-9]\d*$/.test(userId))
          throw new Error("회원 정보를 확인해주세요.");
        const token = await getAccessToken();
        if (controller.signal.aborted) return;
        const result = await getPublicProfile(userId, { page }, token, controller.signal);
        if (!controller.signal.aborted) setProfile(result);
      } catch (e) {
        if (!controller.signal.aborted) setError(e.message || "프로필을 불러오지 못했습니다.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [userId]
  );
  useFocusEffect(
    useCallback(() => {
      load();
      return () => pending.current?.abort();
    }, [load])
  );
  const list = profile?.recruitingErrands;
  return (
    <View style={styles.safeArea}>
      <SubPageHeader title="회원 프로필" branded />
      <ScrollView contentContainerStyle={[styles.scrollContent, styles.publicProfileContent]}>
        {loading && <ActivityIndicator accessibilityLabel="프로필 불러오는 중" />}
        {error ? (
          <View>
            <Text accessibilityRole="alert">{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => load(requestedPage.current)}>
              <Text>다시 시도</Text>
            </Pressable>
          </View>
        ) : null}
        {profile && (
          <>
            <View style={styles.profileCard}>
              <View style={styles.profileHeader}>
                <OpenChatButton
                  key={profile.id}
                  kind="DIRECT"
                  targetId={profile.id}
                  accessibilityLabel={`${profile.nickname}님과 대화하기`}
                  style={styles.profileHeader}
                >
                  <ProfileAvatar avatarId={profile.avatarId} />
                  <View style={[styles.profileMeta, { flex: 1 }]}>
                    <Text style={styles.userName}>{profile.nickname}</Text>
                    <Text style={styles.userTier}>등급 {profile.tier}</Text>
                  </View>
                </OpenChatButton>
                <MemberActions userId={profile.id} />
              </View>
              <Text style={styles.userTier}>
                {profile.introduction || "등록된 자기소개가 없습니다."}
              </Text>
              <View style={styles.statsRow}>
                {[
                  ["포인트", profile.pointBalance],
                  ["완료한 수행", profile.completedErrandCount],
                  ["게시글", profile.communityPostCount],
                ].map(([label, value]) => (
                  <View key={label} style={styles.statCol}>
                    <Text style={styles.statNumber}>{value?.toLocaleString() ?? "—"}</Text>
                    <Text style={styles.statLabel}>{label}</Text>
                  </View>
                ))}
              </View>
            </View>
            <View style={styles.recruitingSection}>
              <Text accessibilityRole="header" style={styles.userName}>
                모집 중 심부름
              </Text>
              {!list.content.length && (
                <Text style={styles.userTier}>모집 중인 심부름이 없습니다.</Text>
              )}
              {list.content.map(item => (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.title} 상세 보기`}
                  style={[styles.profileCard, styles.recruitingCard]}
                  onPress={() =>
                    router.push({ pathname: ROUTES.ERRAND_DETAIL, params: { id: item.id } })
                  }
                >
                  <Text style={styles.userName}>{item.title}</Text>
                  <Text style={styles.userTier}>{item.price.toLocaleString()} P</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.pagination}>
              <Pressable
                accessibilityRole="button"
                disabled={loading || list.page === 0}
                onPress={() => load(list.page - 1)}
              >
                <Text style={{ opacity: loading || list.page === 0 ? 0.4 : 1 }}>이전 페이지</Text>
              </Pressable>
              <Text>
                {list.page + 1} / {Math.max(1, list.totalPages)}
              </Text>
              <Pressable
                accessibilityRole="button"
                disabled={loading || !list.hasNext}
                onPress={() => load(list.page + 1)}
              >
                <Text style={{ opacity: loading || !list.hasNext ? 0.4 : 1 }}>다음 페이지</Text>
              </Pressable>
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}
