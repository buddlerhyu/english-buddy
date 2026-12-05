# English buddy

하고 싶은 말을 한국어로 적으면 다음을 정리해 주는 나만의 영어 회화 노트예요.

- 원어민이 실제로 말할 법한 **자연스러운 영어 문장**
- 같은 표현을 쓴 **짧은 예문 2개** (비즈니스 상황 우선, 맞는 게 없으면 일상 표현)
- 외워둘 **숙어와 단어**
- 문장마다 붙는 **ID(`S0001`)**: 표현장에서 단어만 보다가도 어느 문장에서 나왔는지 바로 찾아갈 수 있어요
- 자연스러운 **음성(TTS)** 듣기

안드로이드 폰에 앱처럼 설치해서(PWA) 혼자 쓰는 용도로 만들었고, **모두 무료 서비스**로 운영돼요.

| 역할 | 사용한 것 | 비용 |
|---|---|---|
| 앱 | PWA (폰 홈 화면에 추가) | 무료 |
| 번역, 예문, 표현 추출 | Google Gemini API | 무료 티어 |
| 저장 | Supabase (Postgres DB) | 무료 플랜 |
| 음성 | Microsoft Edge 뉴럴 음성 (실패하면 폰 내장 음성) | 무료 |
| 호스팅, 서버 함수 | Vercel | 무료 (Hobby) |

---

## 어떻게 동작하나요

```mermaid
sequenceDiagram
    participant P as 폰 (PWA)
    participant V as Vercel 서버 함수 (/api)
    participant G as Gemini
    participant S as Supabase
    participant E as Edge TTS

    P->>V: 한국어 문장 + 말투(정중/캐주얼) + 앱 비밀번호
    V->>V: 비밀번호 확인
    V->>G: 프롬프트 + JSON 형식 지정
    G-->>V: 영어 문장, 팁, 예문 2개, 표현 목록 (JSON)
    V->>S: sentences / examples / expressions 저장
    S-->>V: 새 문장 ID (예: 12)
    V-->>P: 카드로 표시 (S0012)

    P->>V: 🔊 누르면 영어 텍스트 전송
    V->>E: 뉴럴 음성 합성 요청
    E-->>V: MP3
    V-->>P: 재생 (실패하면 폰 내장 음성으로 재생)
```

### 1. 화면 (폰)
- `src/` 의 React 앱이에요. Vercel이 정적 파일로 배포하고, 폰 Chrome에서 **홈 화면에 추가**하면 앱처럼 열려요.
- 화면은 두 개예요. **대화**에서 한국어를 입력하고, **표현장**에서 모은 숙어와 단어를 봐요.
- 앱은 키를 하나도 갖고 있지 않아요. 모든 요청은 자기 서버 함수(`/api/*`)로만 보내요.

### 2. 서버 함수 (Vercel `/api`)
`api/` 폴더의 파일은 Vercel이 각각 서버 함수로 배포해요. Gemini와 Supabase 키는 여기서만 쓰여요.

| 파일 | 하는 일 |
|---|---|
| `api/translate.js` | 한국어를 Gemini에 보내 영어, 예문, 표현을 받고 Supabase에 저장 |
| `api/entries.js` | 문장 목록(최신순 페이지), 문장 하나 조회, 삭제 |
| `api/expressions.js` | 표현장에 쓸 모든 숙어/단어와 출처 문장 ID |
| `api/tts.js` | 영어 텍스트를 Edge 뉴럴 음성 MP3로 변환 |

### 3. 번역 (Gemini)
- `api/translate.js` 의 프롬프트가 규칙을 정해요. 회사에서 말하는 상황을 전제로, 예문은 12단어 이하로 짧게, 비즈니스 상황을 우선하고 맞는 게 없으면 일상 표현을 써요.
- `responseSchema` 로 JSON 형식을 강제해서 항상 같은 구조로 받아요.
- 기본 모델은 `gemini-flash-latest` 예요. 최신 Flash 모델을 자동으로 따라가요.

### 4. 저장 구조 (Supabase)
```
sentences    id(→ S0001), korean, english, tone, note, created_at
examples     sentence_id → sentences.id, english, korean
expressions  sentence_id → sentences.id, text, meaning, type(idiom/word)
```
- 문장 ID는 DB가 자동으로 1, 2, 3… 번호를 매기고, 화면에서 `S0001` 형태로 보여줘요.
- 예문과 표현에는 모두 출처 문장의 `sentence_id` 가 붙어요. 그래서 표현장에서 ID를 누르면 원래 문장이 열려요.
- 같은 표현이 여러 문장에 나오면 표현장에서 하나로 묶고 ID를 모두 보여줘요.
- 문장을 지우면 그 문장의 예문과 표현도 함께 지워져요.

### 5. 음성 (TTS)
- Microsoft Edge의 "소리 내어 읽기"에 쓰이는 뉴럴 음성을 [`msedge-tts`](https://www.npmjs.com/package/msedge-tts)로 받아와요. 무료이고 아주 자연스럽지만 **비공식**이라 언젠가 막힐 수 있어요.
- 그래서 실패하면 폰에 내장된 음성(안드로이드는 Google 음성)으로 자동으로 바뀌어요.
- 한 번 받은 음성은 앱을 닫기 전까지 기억해 둬서 다시 누르면 바로 재생돼요.
- 설정에서 목소리(Ava, Andrew, Emma, Brian, Sonia)와 속도를 바꿀 수 있어요.

### 6. 보안
- **앱 비밀번호**: 처음 열면 `APP_PASSWORD` 를 물어봐요. 주소를 아는 다른 사람이 내 Gemini 사용량을 쓰거나 내 문장을 볼 수 없게 하려는 거예요. 한 번 맞게 입력하면 그 기기에 저장돼요.
- **키는 서버에만**: Gemini 키와 Supabase Secret key는 Vercel 환경변수에만 있고, 앱이나 GitHub에는 없어요.
- **DB 잠금**: 세 테이블 모두 RLS를 켜고 접근 규칙을 만들지 않았어요. 그래서 Publishable key로는 아무것도 못 하고, Secret key를 가진 서버만 읽고 쓸 수 있어요.

---

## 직접 만들어 쓰기

준비물: GitHub 계정, Google 계정. 30분 정도 걸려요.

### 1. 이 repo 가져오기
오른쪽 위 **Fork** 를 눌러 내 GitHub 계정으로 복사해요.

### 2. Supabase 만들기 (데이터 저장)
1. https://supabase.com 에 가입하고 **New project** 를 만들어요. 지역은 `Northeast Asia (Seoul)` 을 추천해요.
2. 왼쪽 메뉴의 **SQL Editor** (`>_` 아이콘) → **New query** 를 열어요.
3. [`supabase/schema.sql`](supabase/schema.sql) 내용을 전부 복사해 붙여넣고 **Run** (⌘/Ctrl + Enter) 을 눌러요. **Success** 가 나오면 돼요.
   - "destructive operation" 경고가 뜨면 **Run this query** 를 눌러도 괜찮아요. 테이블을 만들기만 해요.
4. **Table Editor** 에 `sentences`, `examples`, `expressions` 가 보이면 성공이에요.
5. **Project Settings → API Keys** 에서 두 값을 복사해 둬요.
   - **Project URL** → `SUPABASE_URL`
   - **Secret key** (`sb_secret_...`) → `SUPABASE_SERVICE_ROLE_KEY`
     - ⚠️ **Publishable key (`sb_publishable_...`) 가 아니에요.**
     - Legacy 탭의 `service_role` 키 (`eyJ...`) 도 똑같이 동작해요.
     - DB 전체 권한을 가진 키라서 Vercel 환경변수에만 넣어요.

> 무료 플랜은 7일 동안 사용하지 않으면 프로젝트가 일시정지돼요. 대시보드에서 **Restore** 를 누르면 데이터 그대로 돌아와요.

### 3. Gemini API 키 받기 (번역)
1. https://aistudio.google.com/apikey 에서 Google 계정으로 로그인하고 **Create API key** 를 눌러요.
2. 이 값이 `GEMINI_API_KEY` 예요. 결제 정보를 넣지 않으면 무료 티어로만 동작해요.

> 무료 티어는 분당/하루 요청 수 제한이 있지만 혼자 공부하기엔 충분해요. 무료 티어에 입력한 내용은 Google이 서비스 개선에 쓸 수 있으니 회사 기밀은 일반적인 표현으로 바꿔서 입력하세요.

### 4. Vercel에 배포하기
1. https://vercel.com/new 에서 **Continue with GitHub** 로 로그인해요.
2. 목록에서 fork한 `english-buddy` 의 **Import** 를 눌러요. 안 보이면 **Adjust GitHub App Permissions** 에서 repo 접근을 허용해요.
3. Framework Preset은 자동으로 **Vite** 가 잡혀요. 다른 빌드 설정은 그대로 둬요.
4. **Environment Variables** 를 펼쳐 다음 값을 넣어요.

   | 이름 | 값 |
   |---|---|
   | `APP_PASSWORD` | 앱에 들어갈 때 쓸 비밀번호 (직접 정하기) |
   | `GEMINI_API_KEY` | 3번에서 받은 키 |
   | `SUPABASE_URL` | 2번의 Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | 2번의 Secret key |
   | `GEMINI_MODEL` | (선택) 비워두면 `gemini-flash-latest` |

5. **Deploy** 를 누르면 1분쯤 뒤 `https://….vercel.app` 주소가 나와요.

> 배포한 **뒤에** 환경변수를 추가하거나 고쳤다면 **Deployments → 맨 위 배포의 ⋯ → Redeploy** 를 눌러야 반영돼요.

이후에는 GitHub에 push할 때마다 Vercel이 자동으로 다시 배포해요.

### 5. 안드로이드 폰에 설치
1. 폰의 **Chrome** 에서 배포 주소를 열고 `APP_PASSWORD` 로 들어가요.
2. ⋮ 메뉴 → **홈 화면에 추가** (또는 **앱 설치**) 를 눌러요.
3. 이제 홈 화면 아이콘으로 앱처럼 열려요.

---

## 문제 해결

| 오류 메시지 | 원인과 해결 |
|---|---|
| `permission denied for table sentences` | Secret key에 테이블 권한이 없어요. 최근 Supabase 프로젝트는 자동으로 주지 않을 수 있어요. SQL Editor에서 아래 SQL을 실행하세요 (최신 `schema.sql` 에는 이미 들어 있어요). 그래도 안 되면 Publishable key를 넣은 건 아닌지 확인하세요. |
| `비밀번호가 맞지 않아요` | Vercel의 `APP_PASSWORD` 값과 같은지, 앞뒤 공백이 없는지 확인하세요. 환경변수를 고쳤다면 **Redeploy** 해야 해요. |
| `APP_PASSWORD가 설정되지 않았어요` | Vercel 환경변수에 `APP_PASSWORD` 를 추가하고 **Redeploy** 하세요. |
| `Gemini 무료 사용량을 잠시 초과했어요` | 1분쯤 기다렸다가 **다시 시도** 를 누르세요. |
| `Gemini 오류 (404)` | 모델 이름이 바뀐 경우예요. `GEMINI_MODEL` 을 AI Studio에 보이는 최신 Flash 모델 이름으로 바꾸고 Redeploy 하세요. |
| 음성이 로봇처럼 들림 | Edge 음성 연결이 실패해서 폰 내장 음성으로 바뀐 거예요. 잠시 뒤 다시 눌러 보세요. |

```sql
grant usage on schema public to service_role;
grant all on table sentences, examples, expressions to service_role;
grant usage, select on all sequences in schema public to service_role;
```

---

## 내 컴퓨터에서 실행해 보기

Node.js 18 이상이 필요해요.

```bash
npm install
```

```bash
npm run dev
```

- `.env` 가 없으면 **가짜 API(mock)** 로 실행돼요. 비밀번호는 `dev` 이고, 화면과 음성만 확인할 수 있어요.
- `.env.example` 을 복사해 `.env` 를 만들고 값을 채우면 실제 Gemini와 Supabase를 써요. `.env` 는 `.gitignore` 에 들어 있어서 GitHub에 올라가지 않아요.

## 문장 한꺼번에 넣기

`.env` 에 키를 채운 뒤 내 컴퓨터에서 실행해요.

- **이미 만든 데이터 넣기 (Gemini 안 씀)**: [`scripts/meeting-phrases.json`](scripts/meeting-phrases.json) 처럼 영어, 예문, 표현까지 적은 JSON을 Supabase에 바로 넣어요. 회의 필수 표현 25개가 들어 있어요.

  ```bash
  npm run import
  ```

- **한국어만 적어서 넣기 (Gemini가 만듦)**: [`scripts/seed-meeting.txt`](scripts/seed-meeting.txt) 처럼 한 줄에 한 문장씩 적으면 앱과 똑같이 Gemini로 만들어 저장해요. 무료 사용량 때문에 문장마다 7초씩 쉬어요.

  ```bash
  npm run seed
  ```

두 방법 모두 이미 저장된 한국어 문장은 건너뛰어서 여러 번 실행해도 중복되지 않아요. 다른 파일을 쓰려면 `npm run import -- 파일경로` 처럼 뒤에 붙이면 돼요.

## 폴더 구조

```
api/                 서버 함수 (Vercel이 /api/* 로 자동 배포)
  _lib.js            공통 함수: 비밀번호 확인, Supabase 연결 ("_" 로 시작해서 라우트가 아님)
  translate.js       한국어 → Gemini → 저장  (예문 규칙은 여기 프롬프트에서 수정)
  entries.js         문장 목록 / 한 문장 / 삭제
  expressions.js     표현장 데이터
  tts.js             음성 생성
src/                 화면 (React)
  App.jsx            대화, 표현장, 설정, 로그인 화면
  api.js             서버 호출
  tts.js             음성 재생과 폰 음성 대체
public/              PWA 설정(manifest), 아이콘, 서비스 워커
supabase/schema.sql  DB 테이블과 권한
dev/mock-api.js      로컬 테스트용 가짜 API (배포되지 않음)
```

## 앞으로 추가하면 좋은 것
- **복습**: 저장한 문장의 한국어만 보여주고 영어로 말해본 다음 정답 확인하기
- 음성 파일을 Supabase Storage에 저장해서 다시 받지 않기
