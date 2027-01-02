# 2027 새해 일출 비교

평택에서 새벽에 출발해 볼 수 있는 새해 일출 장소 15곳을 사진과 예보로 비교하는 페이지입니다.

- 주소: https://emelmusekor.github.io/sunrise-2027/

## 파일

| 파일 | 내용 |
|---|---|
| `index.html` | 화면과 장소 설명 |
| `weather.json` | 기상청 예보와 Open-Meteo 자료. 1월 1일 아침까지 받은 값입니다 |
| `tools/update_weather.py` | 예보를 받아 `weather.json`에 저장하는 프로그램 |

## 고치기

파일을 나누어 불러오는 페이지라서 로컬 서버로 엽니다. 폴더에서 `python -m http.server 8000`을 실행하고 `http://localhost:8000`으로 들어갑니다. main 브랜치에 올리면 위 주소에 반영됩니다.

사진을 찍은 사람과 사용 허락은 페이지에 적었습니다. 대부분 한국관광공사 포토코리아(공공누리 제1유형) 사진입니다.
