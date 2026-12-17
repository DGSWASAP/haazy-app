import { ROUTES } from "../routes/routes";
import { getErrand } from "./api/errand/errandApi";
import { getLostItem } from "./api/lostFound/lostFoundApi";
import { prepareRead, takeSessionRead } from "./api/navigationRead";

export function openBoardDetail(router, board, id, identityRevision) {
  const lost = board === "lost";
  const pathname = lost ? ROUTES.LOST_FOUND_DETAIL : ROUTES.ERRAND_DETAIL;
  if (Number.isSafeInteger(identityRevision) && /^[1-9]\d*$/.test(id)) {
    const read = lost ? getLostItem : getErrand;
    prepareRead(`${pathname}/${id}`, identityRevision, (token, signal) => read(id, token, signal));
  }
  router.push({ pathname, params: { id } });
}

// Only a screen opening may claim the tap. Retries and reads after a write stay live.
export function takeBoardDetail(pathname, id, signal) {
  return takeSessionRead(`${pathname}/${id}`, signal);
}
