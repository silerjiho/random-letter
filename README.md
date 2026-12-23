# 랜덤 편지

이름 없이 연말 편지를 쓰고, 무작위로 한 통을 받는 웹앱입니다. React + Vite + TypeScript 정적 빌드(GitHub Pages)와 Supabase Free(Postgres, Auth, Storage, Edge Functions)를 씁니다.

## 규칙

- 첫 편지는 그냥 열 수 있고, 이후에는 한 통 보낼 때마다 한 통 더 열 수 있습니다(연 수 < 1 + 보낸 수).
- 동료가 쓴 편지를 먼저 주고, 없으면 준비된 기본 편지를 줍니다. 동료 편지는 한 사람만 받고, 기본 편지는 같은 사람에게 두 번 가지 않습니다.
- 로그인 화면이 없습니다. 처음 들어오면 브라우저마다 Supabase 익명 계정이 조용히 만들어지고, 위 규칙과 받은 편지 목록은 그 계정 기준입니다.

## 로컬에서 실행

Node 24가 필요합니다. Docker나 Postgres 설치는 필요 없습니다(npm 패키지에 든 Postgres를 임시 폴더에서 띄웁니다).

```sh
npm install
npm run dev          # http://localhost:5173
```

`.env`가 없으면 개발용 가짜 백엔드로 동작합니다. 실제 마이그레이션 SQL과 편지 전송 코드를 그대로 쓰고, 익명 로그인과 파일 저장만 흉내 냅니다. 일반 창과 시크릿 창(서로 다른 사용자가 됩니다)을 함께 쓰면 주고받기를 확인할 수 있습니다. 서버를 끄면 데이터는 사라집니다.

검사:

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Windows에서 dev 서버를 강제 종료하면 임시 `postgres.exe`가 남을 수 있습니다. 작업 관리자에서 끝내고 `rl-pg-*` 임시 폴더를 지우면 됩니다(폴더 안의 `native` 링크를 먼저 지우세요).

## 기본 편지와 금칙어

저장소에 올리지 않고 `private/`(git 제외)에 둡니다.

- `private/letters.txt`: 편지. `---`만 있는 줄로 구분합니다. 개수 제한은 없습니다.
- `private/banned.txt`: 한 줄에 한 단어. `+`로 시작하면 금칙어를 품은 정상 단어(예외)입니다.

```sh
npm run load-private   # private/load.sql 생성
```

생성된 `private/load.sql` 전체를 Supabase **SQL Editor**에 붙여 실행합니다. 편지와 단어를 더한 뒤 다시 실행해도 중복되지 않습니다. 파일에서 지운 항목은 DB에서 직접 지워야 합니다.

## 배포 설정

### 1. Supabase

1. [supabase.com](https://supabase.com)에서 가입하고 Free 플랜 프로젝트를 만듭니다.
2. 프로젝트 ref(대시보드 주소의 `/project/<ref>`)를 확인하고 실행합니다.

   ```sh
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase db push
   npx supabase functions deploy send-letter
   ```

3. 위의 `private/load.sql`을 SQL Editor에서 실행합니다.
4. **Authentication → Sign In / Providers**에서 **Allow anonymous sign-ins**를 켭니다. 켜지 않으면 첫 화면에서 연결 오류가 납니다. Email 로그인은 쓰지 않으므로 끕니다.
5. **Authentication → Rate Limits**에서 익명 로그인 한도를 확인합니다. 기본값은 **IP 주소당 시간당 30회**입니다([Supabase 문서](https://supabase.com/docs/guides/auth/rate-limits), 2026년 12월 확인). 사무실에서 같은 IP를 쓰면 처음 접속하는 31번째 사람부터 잠시 막히므로, 인원에 맞게 올리세요(예: 200). 한 번 들어온 브라우저는 다시 만들지 않습니다.
6. CAPTCHA는 켜지 마세요. 이 앱은 CAPTCHA 토큰을 보내지 않아 로그인이 실패합니다.
7. **Project Settings → API**에서 Project URL과 anon(publishable) 키를 복사합니다. `service_role` 키는 어디에도 넣지 않습니다(Edge Function에는 자동으로 들어갑니다).

익명 계정을 정리하는 SQL(`delete from auth.users where is_anonymous ...`)은 실행하지 마세요. 그 사람이 쓴 편지와 받은 목록까지 함께 지워집니다.

### 2. GitHub Pages

1. 공개(Public) 저장소를 만들기 전에 `git status --ignored`로 `private/`, `.env`, `screenshots/`가 제외되는지 확인합니다.
2. 저장소를 만들고 `main`에 push합니다.
3. **Settings → Secrets and variables → Actions → Variables**에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 등록합니다.
4. **Settings → Pages → Source**를 **GitHub Actions**로 바꿉니다.
5. **Actions → Deploy to GitHub Pages → Run workflow**를 실행합니다.
6. **Actions → Keep the database awake → Run workflow**로 ping이 성공하는지 확인합니다. GitHub는 공개 저장소에 60일 동안 활동이 없으면 예약 실행을 끕니다.

### 배포 후 확인

- 로그인 없이 첫 화면이 열리는지
- 편지 열기 → 사진 붙여 보내기 → 다른 브라우저(또는 시크릿 창)에서 받기
- 비속어가 막히는지
- 저장된 이미지에 업로더가 남지 않는지(`owner`, `owner_id`가 비어 있어야 합니다):
  `select name, owner, owner_id from storage.objects where bucket_id = 'letter-images';`

Actions의 `npm test`가 DB를 띄우지 못해 실패하면, `deploy.yml`의 해당 줄을 `npx vitest run tests/profanity.test.ts tests/send.test.ts`로 바꾸고 DB 테스트는 로컬에서 실행하세요.

### 실제 환경에서 확인하지 않은 것

아래는 Windows 로컬의 임시 Postgres와 가짜 백엔드로만 개발했고, 실제 서비스에서 실행한 적이 없습니다.

- `send-letter` Edge Function(`index.ts`의 타입 검사는 Deno가 아니라 로컬 `tsc`와 설치된 supabase-js 기준입니다)
- Supabase 익명 로그인과 요청 한도
- Supabase Storage의 읽기 정책(로컬에서는 흉내 낸 테이블로 검사)
- 마이그레이션 적용(`db push`)
- GitHub Actions 워크플로와 Pages 배포(DB 테스트의 Linux 실행 포함)

## 편지 삭제(운영자)

앱에는 신고나 삭제 기능이 없습니다. 지워야 할 편지는 Supabase 대시보드에서 직접 지웁니다.

1. SQL Editor에서 편지를 찾습니다.

   ```sql
   select id, image_path, created_at, body from public.letters where body like '%찾을 문구%';
   ```

2. `image_path`가 있으면 **Storage → letter-images**에서 같은 이름의 파일을 지웁니다(Storage 파일은 SQL로 지우지 않습니다).
3. SQL Editor에서 편지를 지웁니다.

   ```sql
   delete from public.letters where id = '...';
   ```

받은 사람의 목록에서도 사라지고, 받은 사람은 한 통을 다시 열 수 있게 됩니다. 쓴 사람은 그만큼 열 수 있는 횟수가 줄어듭니다.

## 보안 구조

- 브라우저는 테이블에 직접 접근할 수 없습니다. 권한을 회수하고 RLS를 켰으며, `security definer` 함수만 열어 두었습니다.
- 사용자 ID는 Supabase가 검증한 토큰에서만 읽습니다. 요청에 담긴 값은 믿지 않습니다.
- 편지 저장은 `send-letter` Edge Function만 할 수 있습니다. 여기서 비속어, 길이, 이미지 형식과 크기를 검사합니다.
- 이미지는 비공개 버킷에 무작위 이름으로 저장하고, 작성자와 받은 사람만 읽습니다.
- 받는 쪽 응답에는 작성자나 작성 시각이 없습니다.

## 알아 둘 한계

- 받은 사람이 이미지 파일의 저장 시각 같은 메타데이터를 API로 조회하면 작성 시점을 짐작할 수 있습니다.
- 위치 정보(EXIF) 제거는 브라우저의 재인코딩이 합니다. 앱을 거치지 않고 직접 보낸 JPEG의 메타데이터는 서버가 지우지 않습니다.
- 비속어 필터는 모든 변형을 잡지 못합니다(예: 모음을 늘인 형태, 영문 자판 입력). 걸리지 않은 편지는 운영자가 직접 지웁니다.
- **로그인이 없으므로 주소를 아는 사람은 누구나 쓸 수 있습니다.** 외부인도 편지를 받고 보낼 수 있고, 운영자도 작성자가 누구인지 알 수 없습니다. 주소는 동료에게만 알려 주세요.
- 저장된 로그인이 서버에서 거부되면(계정 삭제, 토큰 만료·폐기) 안내 없이 새 사용자가 될 수 있습니다.
- 브라우저 데이터를 지우거나 다른 브라우저를 쓰면 새 사용자가 됩니다. 받은 목록은 사라지고 무료 편지를 다시 열 수 있으며, 자기 편지나 같은 기본 편지를 받을 수도 있습니다.
- 편지를 많이 보내면 그만큼 많이 열 수 있고, 내용 없는 편지를 걸러내지는 않습니다.
