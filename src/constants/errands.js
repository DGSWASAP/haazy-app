import { PALETTE } from "./theme/color";

const STATUS_INFO = {
  MATCHING: { label: "모집중", color: "#F59E0B" },
  MATCHED: { label: "매칭완료", color: "#2563EB" },
  IN_PROGRESS: { label: "진행중", color: PALETTE.green },
  COMPLETION_PENDING: { label: "완료 확인중", color: "#0E7490" },
  CANCELLATION_PENDING: { label: "취소 확인중", color: "#C2410C" },
  UNDER_REVIEW: { label: "검토중", color: "#7C3AED" },
  COMPLETED: { label: "완료", color: PALETTE.gray500 },
  CANCELLED: { label: "취소됨", color: "#B43C3C" },
};
const UNKNOWN_STATUS = { label: "상태 확인 필요", color: PALETTE.gray400 };

export function getErrandStatusInfo(status) {
  return Object.hasOwn(STATUS_INFO, status) ? STATUS_INFO[status] : UNKNOWN_STATUS;
}

export function getErrandStatusLabel(status) {
  return getErrandStatusInfo(status).label;
}
