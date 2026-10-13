import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { ScrollView, Text } from "react-native";
import { FormField } from "../src/components/FormField";
import { PrimaryButton } from "../src/components/PrimaryButton";
import { ErrorText } from "../src/components/ErrorText";
import { createUser, getUser, updateUser, deleteUser } from "../src/services/adminApi";
export default function Admin() {
    const router = useRouter();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [name, setName] = useState("");
    const [nickname, setNickname] = useState("");
    const [grade, setGrade] = useState("");
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [confirm, setConfirm] = useState(false);
    const pending = useRef(false);
    async function run(task) {
        if (pending.current) return;
        pending.current = true;
        setBusy(true);
        setError("");
        try {
            setResult(await task());
        } catch (e) {
            setError(e.message);
        } finally {
            pending.current = false;
            setBusy(false);
        }
    }
    const validGrade = ["BRONZE", "SILVER", "GOLD", "VIP", "ADMIN"].includes(grade);
    return (
        <ScrollView
            contentContainerStyle={{ padding: 24, gap: 12 }}
            keyboardShouldPersistTaps="handled"
        >
            <Text accessibilityRole="link" onPress={() => router.back()}>
                커뮤니티로 돌아가기
            </Text>
            <Text style={{ fontSize: 28 }}>사용자 관리</Text>
            <Text>관리자 계정으로 로그인해야 사용할 수 있습니다.</Text>
            <FormField
                label="이메일"
                value={email}
                onChangeText={value => {
                    setEmail(value);
                    setConfirm(false);
                }}
                keyboardType="email-address"
            />
            <PrimaryButton
                title="사용자 조회"
                disabled={busy || !email.trim()}
                onPress={() => run(() => getUser(email.trim()))}
            />
            <FormField label="이름 (생략하면 유지)" value={name} onChangeText={setName} />
            <FormField label="닉네임 (생략하면 유지)" value={nickname} onChangeText={setNickname} />
            <FormField
                label="등급 (BRONZE/SILVER/GOLD/VIP/ADMIN)"
                value={grade}
                onChangeText={setGrade}
            />
            <FormField
                label="생성할 계정의 초기 비밀번호"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
            />
            <PrimaryButton
                title="사용자 생성"
                disabled={
                    busy ||
                    !email.trim() ||
                    !name.trim() ||
                    !nickname.trim() ||
                    !password ||
                    !validGrade
                }
                onPress={() =>
                    run(() => createUser({ email: email.trim(), password, name, nickname, grade }))
                }
            />
            <PrimaryButton
                title="사용자 수정"
                disabled={
                    busy ||
                    !email.trim() ||
                    (!name.trim() && !nickname.trim() && !validGrade) ||
                    (!!grade && !validGrade)
                }
                onPress={() =>
                    run(() =>
                        updateUser(email.trim(), {
                            ...(name.trim() ? { name: name.trim() } : {}),
                            ...(nickname.trim() ? { nickname: nickname.trim() } : {}),
                            ...(grade ? { grade } : {}),
                        })
                    )
                }
            />
            <PrimaryButton
                title={confirm ? "사용자 삭제 확인" : "사용자 삭제"}
                disabled={busy || !email.trim()}
                onPress={() =>
                    confirm
                        ? run(async () => {
                              await deleteUser(email.trim());
                              setConfirm(false);
                              return { message: "삭제했습니다." };
                          })
                        : setConfirm(true)
                }
            />
            {confirm && (
                <PrimaryButton
                    title="삭제 취소"
                    disabled={busy}
                    onPress={() => setConfirm(false)}
                />
            )}
            <ErrorText message={error} />
            {result && (
                <Text accessibilityLiveRegion="polite">{JSON.stringify(result, null, 2)}</Text>
            )}
        </ScrollView>
    );
}
