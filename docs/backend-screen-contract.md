# Home and random matching API contract

The home and random matching screens accept server supplied titles, descriptions, prices, user names, profile images, post images, and status values. The home screen currently keeps its Figma sample cards as a visual preview if the request fails; a successful feed response replaces all three sections with live data.

## `GET /api/home/feed`

Authenticated home-feed endpoint. Return independently curated lists so popular errands are not repeated as the recruiting list and general community posts are not shown as lost-and-found items.

```json
{
  "hotErrands": [
    {
      "id": 101,
      "title": "짐 옮기는거 도와주실분",
      "content": "기숙사 2층에서 3층으로 옮겨주세요",
      "price": 1000,
      "status": "RECRUITING",
      "hotScore": 42,
      "requester": {
        "id": 7,
        "displayName": "민지",
        "profileImageUrl": "https://example.com/profile.jpg"
      },
      "imageUrl": "https://example.com/errand.jpg"
    }
  ],
  "openErrands": [],
  "lostFoundPosts": [
    {
      "id": 501,
      "title": "지갑 찾아주세요!",
      "content": "도서관에서 검은 지갑을 잃어버렸어요.",
      "author": {
        "id": 12,
        "displayName": "서준",
        "profileImageUrl": "https://example.com/author.jpg"
      },
      "imageUrl": "https://example.com/lost-item.jpg",
      "createdAt": "2026-11-18T10:30:00Z"
    }
  ]
}
```

Lists may be empty. Items should include a stable `id`; user names and image URLs can be omitted, in which case the app uses the user id or the Figma default image. `hotErrands` should be ordered by the backend's popularity score. `openErrands` should include only errands that are accepting helpers. `lostFoundPosts` should include only active lost-and-found posts.

If this endpoint is not deployed yet, the app falls back to the existing `GET /api/errands` list for the first two sections. It intentionally does not use general community posts as lost-and-found data.

## `POST /api/errands/random-matching/draw`

Authenticated draw endpoint. Select and return one currently available errand on the server so selection and any draw quota remain authoritative.

```json
{
  "errand": {
    "id": 102,
    "title": "매점에서 빵 사오기",
    "content": "오늘 안에 부탁해요",
    "price": 3000,
    "status": "RECRUITING",
    "requester": {
      "id": 9,
      "displayName": "유나",
      "profileImageUrl": "https://example.com/requester.jpg"
    },
    "imageUrl": "https://example.com/bread.jpg"
  }
}
```

Return HTTP `409` with an optional `{ "code": "ALREADY_DRAWN" }` body when the user cannot draw again. The app displays the Figma already-drawn state for this response. While this endpoint is unavailable, the app selects one available item from the existing errand list.

## `POST /api/errands/{id}/accept`

The result screen's `네` button calls this authenticated endpoint for the drawn errand. Return a successful 2xx response after the user is recorded as its helper; the app then opens the errands area. A failure leaves the result visible and shows the server error message.
