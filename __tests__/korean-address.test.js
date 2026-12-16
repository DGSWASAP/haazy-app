const createLoader = require("../tests/helpers/load-module.cjs");
const { formatKoreanAddress } = createLoader()("src/services/koreanAddress.js");

test("normalizes decomposed Hangul, repeated regions and a street number", () => {
  expect(
    formatKoreanAddress({
      region: "\u202e대구광역시\u202c",
      city: "대구광역시".normalize("NFD"),
      subregion: "대구광역시  달성군",
      district: "현풍읍",
      street: "예시\u200b로\n12-3",
      streetNumber: "12-3",
      name: "건물 이름",
    })
  ).toBe("대구광역시 달성군 현풍읍 예시로 12-3");
});

test.each([
  [{ formattedAddress: "대한민국, 서울특별시 중구\n세종대로 110" }, "서울특별시 중구 세종대로 110"],
  [{ city: "서울", street: "Main St.", name: "서울 도서관" }, "서울 도서관"],
  [{ city: "부산", street: "중앙대로", streetNumber: "3-2" }, "부산 중앙대로 3-2"],
  [{ street: "중앙대로", streetNumber: "not a number" }, "중앙대로"],
  [{ formattedAddress: "Daegu, 대한민국" }, ""],
  [{ name: "대한민국" }, ""],
  [{ name: "위도 35.67123, 경도 128.44123" }, ""],
  [{ formattedAddress: "좌표 35.67123,128.44123" }, ""],
  [{ city: "Daegu", name: 1, street: null }, ""],
  [{ formattedAddress: "가".repeat(260) }, "가".repeat(255)],
  [null, ""],
])("formats Korean location %# or leaves it for manual entry", (address, expected) => {
  expect(formatKoreanAddress(address)).toBe(expected);
});
