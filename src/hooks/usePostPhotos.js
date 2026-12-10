import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { positiveId } from "../services/api/id";
import { createRequestId } from "../services/requestId";

export const POST_CREATION_UNCERTAIN_MESSAGE =
  "등록 결과를 확인하지 못했습니다. 이미 등록됐을 수 있으니 게시글 목록을 먼저 확인해주세요.";

const emptySubmission = () => ({
  id: null,
  photos: [],
  uploaded: 0,
  saving: false,
  uncertain: false,
});

export default function usePostPhotos() {
  const pending = useRef(null);
  const [created, setCreated] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const resetPhotos = useCallback(() => {
    pending.current = emptySubmission();
    setCreated(false);
    setUncertain(false);
  }, []);
  useLayoutEffect(() => {
    pending.current = emptySubmission();
    return () => {
      pending.current = null;
    };
  }, []);

  const selectPhotos = useCallback(assets => {
    const next = pending.current;
    if (!next || next.id || next.saving || next.uncertain) return;
    for (const asset of assets) {
      if (
        !Number.isSafeInteger(asset.width) ||
        asset.width <= 0 ||
        !Number.isSafeInteger(asset.height) ||
        asset.height <= 0 ||
        asset.width * asset.height > 20_000_000
      )
        throw new Error("해상도를 확인할 수 있는 2,000만 화소 이하의 사진을 선택해주세요.");
    }
    next.photos = assets.map(asset => ({ asset, requestId: createRequestId() }));
  }, []);

  async function saveWithPhotos(createPost, uploadPhoto, isCurrent) {
    const next = pending.current;
    if (!next || next.saving || !isCurrent()) return false;
    if (next.uncertain) throw new Error(POST_CREATION_UNCERTAIN_MESSAGE);
    next.saving = true;
    let receivedCreateResponse = false;
    try {
      if (!next.id) {
        const id = await createPost();
        if (pending.current !== next) return false;
        receivedCreateResponse = true;
        next.id = positiveId(id);
        setCreated(true);
      }
      while (next.uploaded < next.photos.length) {
        if (pending.current !== next || !isCurrent()) return false;
        const { asset, requestId } = next.photos[next.uploaded];
        await uploadPhoto(next.id, asset, requestId);
        next.uploaded += 1;
      }
      return pending.current === next && isCurrent();
    } catch (error) {
      const status = error?.status;
      const unknownResult =
        receivedCreateResponse ||
        error?.code === "INVALID_CREATE_RESPONSE" ||
        error?.code === "SESSION_CHANGED" ||
        error?.code === "NETWORK_ERROR" ||
        error?.code === "REQUEST_TIMEOUT" ||
        error?.name === "AbortError" ||
        status === 0 ||
        status === 408 ||
        status >= 500 ||
        (status >= 200 && status < 300);
      if (!next.id && unknownResult) {
        next.uncertain = true;
        if (pending.current === next) setUncertain(true);
        throw new Error(POST_CREATION_UNCERTAIN_MESSAGE);
      }
      if (next.id)
        throw new Error(
          `게시글은 등록되었지만 사진 첨부를 마치지 못했습니다. 작성 완료를 눌러 다시 시도해주세요. ${error.message || ""}`
        );
      throw error;
    } finally {
      next.saving = false;
    }
  }

  return { created, uncertain, selectPhotos, saveWithPhotos, resetPhotos };
}
