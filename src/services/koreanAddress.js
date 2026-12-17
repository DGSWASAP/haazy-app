function clean(value) {
  return typeof value === "string"
    ? value
        .replace(/[\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
        .normalize("NFC")
        .replace(/\s+/g, " ")
        .trim()
    : "";
}

function koreanPart(value) {
  const part = clean(value)
    .replace(/^(?:대한민국|South Korea|Republic of Korea)(?:[,\s]+|$)/i, "")
    .replace(/(?:[,\s]+)(?:대한민국|South Korea|Republic of Korea)$/i, "");
  if (/(?:위도|경도)\s*[:=]?\s*-?\d|\d+\.\d+\s*,\s*-?\d+\.\d+/.test(part)) return "";
  return /[가-힣]/.test(part) ? part : "";
}

// Geocoders may repeat the city in the district or return the whole address as the name.
export function formatKoreanAddress(address) {
  if (!address) return "";
  const street = koreanPart(address.street);
  const formatted = koreanPart(address.formattedAddress);
  if (!street && formatted) return formatted.slice(0, 255).trim();

  const parts = [address.region, address.city, address.subregion, address.district]
    .map(koreanPart)
    .concat(street || koreanPart(address.name))
    .filter(Boolean);
  const number = clean(address.streetNumber);
  if (street && /^(?:산\s*)?\d+(?:-\d+)?(?:번지)?$/.test(number)) parts.push(number);
  return [...new Set(parts.flatMap(part => part.split(" ")))].join(" ").slice(0, 255).trim();
}
