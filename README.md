# English buddy

하고 싶은 말을 한국어로 적으면 자연스러운 영어 문장, 비슷한 예문(비즈니스 위주로 짧게), 숙어/단어를 정리해 주는 나만의 영어 노트예요.
문장마다 `S0001` 같은 ID가 붙고, 표현장에서 ID를 누르면 원래 문장이 열립니다.

| 역할 | 사용한 것 | 비용 |
|---|---|---|
| 앱 | PWA (안드로이드 홈 화면에 추가) | 무료 |
| 번역/예문/표현 추출 | Google Gemini API | 무료 티어 |
| 저장 | Supabase (Postgres) | 무료 플랜 |
| 음성 | Microsoft Edge 뉴럴 음성 (안 될 때는 폰 내장 음성) | 무료 |
| 호스팅 | Vercel | 무료 (Hobby) |

---

## 1. Supabase 만들기 (데이터 저장)

1. https://supabase.com 에 가입하고 **New project**를 만들어요. 지역은 `Northeast Asia (Seoul)`, 비밀번호는 아무거나 길게 정하면 됩니다.
2. 왼쪽 메뉴 **SQL Editor**를 열고 [`supabase/schema.sql`](supabase/schema.sql) 내용을 전부 붙여넣은 다음 **Run**을 눌러요.
3. **Project Settings → API**(또는 **API Keys**)에서 두 값을 복사해 둬요.
   - Project URL → `SUPABASE_URL`
   - `service_role` 키 (또는 새 방식의 **Secret key**) → `SUPABASE_SERVICE_ROLE_KEY`
   - 이 키는 비밀이에요. 서버(Vercel)에만 넣고, 다른 곳에 올리지 마세요.

> 무료 플랜은 7일 동안 사용하지 않으면 프로젝트가 일시정지돼요. 대시보드에서 **Restore**를 누르면 데이터 그대로 돌아옵니다.

## 2. Gemini API 키 받기 (번역)

1. https://aistudio.google.com/apikey 에서 Google 계정으로 로그인하고 **Create API key**를 눌러요.
2. 키를 `GEMINI_API_KEY`로 써요. 결제 정보를 넣지 않으면 무료 티어로만 동작해요.

> 무료 티어는 분당/하루 요청 수 제한이 있어요. 혼자 공부하는 용도라면 충분합니다. 무료 티어 데이터는 Google이 서비스 개선에 쓸 수 있으니 회사 기밀은 입력하지 마세요.

## 3. Vercel에 배포하기

1. https://vercel.com 에 가입해요 (GitHub 계정으로 가입하면 편해요).
2. 이 폴더에서 터미널을 열고 실행해요. 처음에는 브라우저에서 로그인을 물어봐요.

   ```bash
   npx vercel
   ```

   질문에는 모두 기본값(Enter)으로 답하면 돼요.
3. Vercel 대시보드 → 프로젝트 → **Settings → Environment Variables**에 다음 값을 넣어요.

   | 이름 | 값 |
   |---|---|
   | `APP_PASSWORD` | 앱에 들어갈 때 쓸 비밀번호 (직접 정하기) |
   | `GEMINI_API_KEY` | 2번에서 받은 키 |
   | `SUPABASE_URL` | 1번의 Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | 1번의 service_role 키 |
   | `GEMINI_MODEL` | (선택) 기본값 `gemini-flash-latest` |

4. 값을 넣은 뒤 실제 주소로 다시 배포해요.

   ```bash
   npx vercel --prod
   ```

   마지막에 나오는 `https://….vercel.app` 주소가 앱 주소예요.

## 4. 안드로이드 폰에 설치

1. 폰의 **Chrome**에서 앱 주소를 열고, 정한 비밀번호로 들어가요.
2. 오른쪽 위 ⋮ 메뉴 → **홈 화면에 추가**(또는 **앱 설치**)를 눌러요.
3. 이제 홈 화면 아이콘으로 일반 앱처럼 열려요.

---

## 내 컴퓨터에서 실행해 보기

```bash
npm install
```

```bash
npm run dev
```

- `.env` 파일이 없으면 **가짜 API(mock)** 로 실행돼요. 비밀번호는 `dev`이고, 화면과 음성만 확인할 수 있어요.
- `.env.example`을 복사해 `.env`를 만들고 값을 채우면 실제 Gemini와 Supabase를 사용해요.

## 폴더 구조

```
api/            서버 함수 (Vercel이 자동으로 /api/* 로 배포)
  translate.js  한국어 → Gemini → Supabase 저장 (예문 조건은 여기 프롬프트에서 수정)
  entries.js    문장 목록 / 한 문장 / 삭제
  expressions.js 표현장 데이터
  tts.js        음성 생성 (Edge 뉴럴 음성)
src/            화면 (React)
supabase/schema.sql  DB 테이블
dev/mock-api.js 로컬 테스트용 가짜 API
```

## 자주 생길 수 있는 문제

- **"Gemini 무료 사용량을 잠시 초과했어요"**: 1분쯤 기다렸다가 **다시 시도**를 누르세요.
- **Gemini 모델 오류(404)**: 모델 이름이 바뀐 경우예요. Vercel의 `GEMINI_MODEL`을 AI Studio에 보이는 최신 Flash 모델 이름으로 바꾸고 다시 배포하세요.
- **음성이 로봇처럼 들림**: Edge 음성 연결이 실패해서 폰 내장 음성으로 바뀐 상태예요. 잠시 뒤 다시 눌러 보세요. 설정에서 목소리와 속도를 바꿀 수 있어요.
