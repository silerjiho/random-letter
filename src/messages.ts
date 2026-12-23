const MESSAGES: Record<string, string> = {
  profanity: '보낼 수 없는 표현이 있어요. 고쳐서 다시 보내 주세요.',
  empty: '편지 내용을 적어 주세요.',
  too_long: '편지는 500자까지 쓸 수 있어요.',
  bad_image: 'JPG, PNG, WebP 사진만 붙일 수 있어요.',
  image_too_large: '사진이 너무 커요. 5MB 이하 사진을 골라 주세요.',
  not_allowed: '이 계정으로는 쓸 수 없어요. 회사 Google 계정으로 로그인해 주세요.',
  unauthorized: '로그인이 풀렸어요. 다시 로그인해 주세요.',
}

export const message = (error: unknown) =>
  MESSAGES[error instanceof Error ? error.message : ''] ?? '잠시 문제가 생겼어요. 다시 해 주세요.'
