const ISO_TIMESTAMP =
  /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d)(?:\.(\d{1,9}))?)?(Z|[+-]\d\d:\d\d)?$/i;

// The server sends LocalDateTime in Seoul wall time. Never use the device time zone.
export function chatTimestamp(value) {
  const match = typeof value === "string" && ISO_TIMESTAMP.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, second = "00", fraction = "", zone = "+09:00"] = match;
  if (Number(hour) > 23 || Number(day) > new Date(Date.UTC(+year, +month, 0)).getUTCDate())
    return null;
  const ms = fraction.padEnd(3, "0").slice(0, 3);
  const stamp = Date.parse(
    `${year}-${month}-${day}T${hour}:${minute}:${second}.${ms}${zone.toUpperCase()}`
  );
  return Number.isFinite(stamp) ? stamp : null;
}
