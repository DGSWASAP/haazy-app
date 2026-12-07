import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { positiveId } from "../services/api/id";
import { createRequestId } from "../services/requestId";

const emptySubmission = () => ({ id: null, photos: [], uploaded: 0, saving: false });

export default function usePostPhotos() {
  const pending = useRef(null);
  const [created, setCreated] = useState(false);
  const resetPhotos = useCallback(() => {
    pending.current = emptySubmission();
    setCreated(false);
  }, []);
  useLayoutEffect(() => {
    pending.current = emptySubmission();
    return () => {
      pending.current = null;
    };
  }, []);

  const selectPhotos = useCallback(assets => {
    const next = pending.current;
    if (!next || next.id || next.saving) return;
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
    next.saving = true;
    try {
      if (!next.id) {
        const id = await createPost();
        if (pending.current !== next) return false;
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
      if (next.id)
        throw new Error(
          `게시글은 등록되었지만 사진 첨부를 마치지 못했습니다. 작성 완료를 눌러 다시 시도해주세요. ${error.message || ""}`
        );
      throw error;
    } finally {
      next.saving = false;
    }
  }

  return { created, selectPhotos, saveWithPhotos, resetPhotos };
}
