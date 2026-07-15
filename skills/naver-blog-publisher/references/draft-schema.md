# draft.json 계약

## 예시

```json
{
  "version": 1,
  "topic": "food",
  "blog_id": "my_blog_id",
  "title": "매장명에서 다시 주문하고 싶은 메뉴",
  "visibility": "private",
  "tags": ["매장명", "내돈내산"],
  "source_dir": "/절대경로/visits/input/방문명",
  "source_note": "사용자가 직접 말한 경험",
  "sources": [
    {
      "type": "naver_place",
      "url": "https://map.naver.com/p/entry/place/PLACE_ID",
      "checked_at": "YYYY-MM-DD"
    }
  ],
  "blocks": [
    {
      "type": "image",
      "path": "../../input/방문명/photos/food.jpg",
      "caption": ""
    },
    {
      "type": "text",
      "text": "소제목\n\n사용자가 실제로 느낀 내용"
    },
    {
      "type": "map",
      "query": "매장명 지점명",
      "name": "매장명 지점명",
      "address": "확인한 주소"
    }
  ],
  "missing_facts": []
}
```

`topic` 값: `food` | `travel` | `festival`

여행·축제 예시의 `sources`는 공식 페이지를 쓸 수 있다.

```json
{
  "type": "official",
  "url": "https://example.com/festival",
  "checked_at": "YYYY-MM-DD"
}
```

## 필수 규칙

- `visibility`: 반드시 `private`.
- `blog_id`: 영문, 숫자, `_`, `-`만 허용.
- `blocks`: `text`, `image`, `map`만 허용.
- `missing_facts`: 발행 전 빈 배열.
- `sources`: 현재 영업/운영·주차·대기 정보를 썼다면 URL과 확인 날짜를 둔다.
- `tags`: 실제 장소·메뉴·지역·행사와 직접 관련된 것만.

## 이미지 개인정보

파일명에 다음이 들어가면 개인정보 가능 이미지로 취급한다.

`receipt`, `scan`, `영수증`, `전표`, `ticket`, `boarding`, `passport`, `여권`, `탑승권`, `입장권`, `티켓`

기본값은 발행 차단이다. 육안으로 개인정보가 없거나 가려졌음을 확인한 경우에만:

```json
"privacy_reviewed": true
```

영수증·티켓 원본은 정보 확인에만 쓰고 본문 이미지에서는 제외하는 것을 기본으로 한다.

## 사실 기록 원칙

- 사용자 경험을 네이버 리뷰로 채우지 않는다.
- 사진에 안 보이는 감각·서비스는 추정하지 않는다.
- 가격·일정이 출처마다 다르면 날짜와 출처를 구분한다.
- 네이버 플레이스·공식 일정은 바뀔 수 있으므로 확인 날짜를 남긴다.
