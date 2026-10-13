import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { FormField } from "../src/components/FormField";
import { PrimaryButton } from "../src/components/PrimaryButton";
import { ErrorText } from "../src/components/ErrorText";
import {
    listErrands,
    listMyErrands,
    getErrand,
    createErrand,
    updateErrand,
    deleteErrand,
} from "../src/services/errandApi";
export default function Errands() {
    const router = useRouter();
    const [items, setItems] = useState([]);
    const [page, setPage] = useState(0);
    const [total, setTotal] = useState(0);
    const [mine, setMine] = useState(false);
    const [keyword, setKeyword] = useState("");
    const [id, setId] = useState(null);
    const [title, setTitle] = useState("");
    const [content, setContent] = useState("");
    const [category, setCategory] = useState("");
    const [price, setPrice] = useState("");
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState(false);
    const pending = useRef(false);
    async function run(task) {
        if (pending.current) return;
        pending.current = true;
        setBusy(true);
        setError("");
        try {
            await task();
        } catch (e) {
            setError(e.message);
        } finally {
            pending.current = false;
            setBusy(false);
        }
    }
    async function load(next = 0, onlyMine = mine) {
        const result = onlyMine
            ? await listMyErrands({ page: next })
            : await listErrands({ keyword, page: next });
        setItems(result.content);
        setTotal(result.totalPages);
        setPage(next);
        setMine(onlyMine);
    }
    function reset() {
        setId(null);
        setTitle("");
        setContent("");
        setCategory("");
        setPrice("");
        setConfirm(false);
    }
    const valid = title.trim() && /^\d+$/.test(category) && /^\d+$/.test(price);
    return (
        <ScrollView
            contentContainerStyle={{ padding: 24, gap: 12 }}
            keyboardShouldPersistTaps="handled"
        >
            <Text accessibilityRole="link" onPress={() => router.back()}>
                커뮤니티로 돌아가기
            </Text>
            <Text style={{ fontSize: 28 }}>심부름</Text>
            <FormField label="검색어" value={keyword} onChangeText={setKeyword} />
            <PrimaryButton
                title="전체 심부름 조회"
                disabled={busy}
                onPress={() => run(() => load(0, false))}
            />
            <PrimaryButton
                title="내 심부름 조회"
                disabled={busy}
                onPress={() => run(() => load(0, true))}
            />
            {items.map(item => (
                <View key={item.id}>
                    <Text>
                        {item.title} · {item.price}원 · {item.status}
                    </Text>
                    <PrimaryButton
                        title="상세 조회"
                        disabled={busy}
                        onPress={() =>
                            run(async () => {
                                const detail = await getErrand(item.id);
                                setId(detail.id);
                                setTitle(detail.title);
                                setContent(detail.content || "");
                                setCategory(String(detail.categoryId));
                                setPrice(String(detail.price));
                                setConfirm(false);
                            })
                        }
                    />
                </View>
            ))}
            <Text>{total ? `${page + 1} / ${total}` : "조회 결과 없음"}</Text>
            <PrimaryButton
                title="이전 페이지"
                disabled={busy || page === 0}
                onPress={() => run(() => load(page - 1))}
            />
            <PrimaryButton
                title="다음 페이지"
                disabled={busy || page + 1 >= total}
                onPress={() => run(() => load(page + 1))}
            />
            <Text style={{ fontSize: 24 }}>{id ? `심부름 #${id} 수정` : "새 심부름"}</Text>
            <FormField label="제목" value={title} onChangeText={setTitle} />
            <FormField label="내용" value={content} onChangeText={setContent} />
            <FormField
                label="카테고리 ID"
                value={category}
                onChangeText={setCategory}
                keyboardType="numeric"
            />
            <FormField
                label="금액 (원)"
                value={price}
                onChangeText={setPrice}
                keyboardType="numeric"
            />
            <PrimaryButton
                title="저장"
                disabled={busy || !valid}
                onPress={() =>
                    run(async () => {
                        const body = {
                            title: title.trim(),
                            content,
                            categoryId: Number(category),
                            price: Number(price),
                        };
                        if (id) await updateErrand(id, body);
                        else await createErrand(body);
                        reset();
                        setNotice("저장했습니다.");
                        await load();
                    })
                }
            />
            {id && (
                <>
                    <PrimaryButton
                        title={confirm ? "삭제 확인" : "삭제"}
                        disabled={busy}
                        onPress={() =>
                            confirm
                                ? run(async () => {
                                      await deleteErrand(id);
                                      reset();
                                      setNotice("삭제했습니다.");
                                      await load();
                                  })
                                : setConfirm(true)
                        }
                    />
                    <PrimaryButton title="새 심부름 작성" disabled={busy} onPress={reset} />
                </>
            )}
            <Text accessibilityLiveRegion="polite">{notice}</Text>
            <ErrorText message={error} />
        </ScrollView>
    );
}
