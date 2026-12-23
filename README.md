# 랜덤 편지

이름 없이 연말 편지를 쓰고, 무작위로 한 통을 받는 웹앱입니다. React + Vite + TypeScript 정적 빌드(GitHub Pages)와 Supabase Free(Postgres, Auth, Storage, Edge Functions)를 씁니다.

## 규칙

- 첫 편지는 그냥 열 수 있고, 이후에는 한 통 보낼 때마다 한 통 더 열 수 있습니다(연 수 < 1 + 보낸 수).
- 동료가 쓴 편지를 먼저 주고, 없으면 준비된 기본 편지를 줍니다. 동료 편지는 한 사람만 받고, 기본 편지는 같은 사람에게 두 번 가지 않습니다.
- 신고하면 바로 숨겨지고 기록이 남습니다. 동료 편지는 완전히 숨기고, 기본 편지는 신고한 사람에게만 숨깁니다.

## 로컬에서 실행

Node 24가 필요합니다. Docker나 Postgres 설치는 필요 없습니다(npm 패키지에 든 Postgres를 임시 폴더에서 띄웁니다).

```sh
npm install
npm run dev          # http://localhost:5173
```

`.env`가 없으면 개발용 가짜 백엔드로 동작합니다. 실제 마이그레이션 SQL과 편지 전송 코드를 그대로 쓰고, 로그인과 파일 저장만 흉내 냅니다. 로그인 화면의 개발용 계정 두 개를 서로 다른 탭에서 쓰면 주고받기를 확인할 수 있습니다. 서버를 끄면 데이터는 사라집니다.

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

3. SQL Editor에서 허용할 이메일 도메인을 넣습니다. 이 값이 없으면 아무도 쓸 수 없습니다.

   ```sql
   insert into public.app_config values ('allowed_domain', 'example.com')
   on conflict (key) do update set value = excluded.value;
   ```

4. 위의 `private/load.sql`을 실행합니다.
5. **Authentication → Hooks → Before User Created**에서 Postgres 함수 `public.before_user_created`를 켭니다(다른 도메인은 가입 자체를 막습니다).
6. **Authentication → Sign In / Providers**에서 **Email 로그인을 끕니다.** Google만 남깁니다.
7. **Project Settings → API**에서 Project URL과 anon(publishable) 키를 복사합니다. `service_role` 키는 어디에도 넣지 않습니다(Edge Function에는 자동으로 들어갑니다).

### 2. Google 로그인

1. [Google Cloud Console](https://console.cloud.google.com)에서 프로젝트를 만듭니다.
2. **Google Auth Platform**에서 동의 화면을 설정합니다. 회사 Google Workspace 조직 안에서 만들 수 있으면 대상(Audience)을 **Internal**로 합니다. 아니면 External로 만들고 게시(Publish)합니다.
3. **Clients → Create client → Web application**
   - Authorized JavaScript origins: `https://<github-user>.github.io`
   - Authorized redirect URI: `https://<ref>.supabase.co/auth/v1/callback`
4. Client ID와 Secret을 Supabase **Authentication → Providers → Google**에 넣고 켭니다.
5. Supabase **Authentication → URL Configuration**
   - Site URL: `https://<github-user>.github.io/<repo>/`
   - Redirect URLs: 같은 주소(로컬에서 실제 Supabase를 쓰려면 `http://localhost:5173/`도 추가)

### 3. GitHub Pages

1. 공개(Public) 저장소를 만들기 전에 `git status --ignored`로 `private/`, `.env`, `screenshots/`가 제외되는지 확인합니다.
2. 저장소를 만들고 `main`에 push합니다.
3. **Settings → Secrets and variables → Actions → Variables**에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 등록합니다.
4. **Settings → Pages → Source**를 **GitHub Actions**로 바꿉니다.
5. **Actions → Deploy to GitHub Pages → Run workflow**를 실행합니다.
6. **Actions → Keep the database awake → Run workflow**로 ping이 성공하는지 확인합니다. GitHub는 공개 저장소에 60일 동안 활동이 없으면 예약 실행을 끕니다.

### 배포 후 확인

- 회사 계정으로 로그인 → 편지 열기 → 사진 붙여 보내기 → 다른 계정으로 받기 → 신고
- 다른 도메인 계정은 로그인이 거부되는지
- 비속어가 막히는지
- 저장된 이미지에 업로더가 남지 않는지(`owner`, `owner_id`가 비어 있어야 합니다):
  `select name, owner, owner_id from storage.objects where bucket_id = 'letter-images';`

Actions의 `npm test`가 DB를 띄우지 못해 실패하면, `deploy.yml`의 해당 줄을 `npx vitest run tests/profanity.test.ts tests/send.test.ts`로 바꾸고 DB 테스트는 로컬에서 실행하세요.

### 실제 환경에서 확인하지 않은 것

아래는 Windows 로컬의 임시 Postgres와 가짜 백엔드로만 개발했고, 실제 서비스에서 실행한 적이 없습니다.

- `send-letter` Edge Function(`index.ts`의 타입 검사는 Deno가 아니라 로컬 `tsc`와 설치된 supabase-js 기준입니다)
- Google 로그인과 Before User Created 훅
- Supabase Storage의 읽기 정책(로컬에서는 흉내 낸 테이블로 검사)
- 마이그레이션 적용(`db push`)
- GitHub Actions 워크플로와 Pages 배포(DB 테스트의 Linux 실행 포함)

## 신고 확인(운영자)

SQL Editor에서:

```sql
select r.created_at, r.letter_id, r.reporter_id, l.body, l.image_path, author.email as author, reporter.email as reporter
from public.reports r
join public.letters l on l.id = r.letter_id
left join auth.users author on author.id = l.author_id
join auth.users reporter on reporter.id = r.reporter_id
order by r.created_at desc;
```

잘못 신고된 편지를 되살리는 방법은 다릅니다.

- 동료 편지: `update public.letters set hidden = false where id = '...';`
- 기본 편지(신고한 사람에게만 숨겨진 상태): `delete from public.reports where letter_id = '...' and reporter_id = '...';`

기본 편지를 모두에게서 내리려면 `update public.letters set hidden = true where id = '...';`를 실행합니다.

## 보안 구조

- 브라우저는 테이블에 직접 접근할 수 없습니다. 권한을 회수하고 RLS를 켰으며, `security definer` 함수만 열어 두었습니다.
- 편지 저장은 `send-letter` Edge Function만 할 수 있습니다. 여기서 비속어, 길이, 이미지 형식과 크기를 검사합니다.
- 이미지는 비공개 버킷에 무작위 이름으로 저장하고, 작성자와 받은 사람만 읽습니다.
- 받는 쪽 응답에는 작성자나 작성 시각이 없습니다.

## 알아 둘 한계

- 받은 사람이 이미지 파일의 저장 시각 같은 메타데이터를 API로 조회하면 작성 시점을 짐작할 수 있습니다.
- 위치 정보(EXIF) 제거는 브라우저의 재인코딩이 합니다. 앱을 거치지 않고 직접 보낸 JPEG의 메타데이터는 서버가 지우지 않습니다.
- 비속어 필터는 모든 변형을 잡지 못합니다(예: 모음을 늘인 형태, 영문 자판 입력). 신고로 보완합니다.
- 편지를 많이 보내면 그만큼 많이 열 수 있고, 내용 없는 편지를 걸러내지는 않습니다.
