const MESSAGES: Record<string, string> = {
  profanity: '보낼 수 없는 표현이 있어요. 고쳐서 다시 보내 주세요.',
  empty: '편지 내용을 적어 주세요.',
  too_long: '편지는 500자까지 쓸 수 있어요.',
  bad_image: 'JPG, PNG, WebP 사진만 붙일 수 있어요.',
  image_too_large: '사진이 너무 커요. 5MB 이하 사진을 골라 주세요.',
  unauthorized: '연결이 끊겼어요. 화면을 새로고침해 주세요.',
  connect: '편지함에 연결하지 못했어요. 같은 곳에서 처음 들어오는 사람이 많으면 잠시 막힐 수 있어요. 조금 뒤에 다시 해 주세요.',
}

export const message = (error: unknown) =>
  MESSAGES[error instanceof Error ? error.message : ''] ?? '잠시 문제가 생겼어요. 다시 해 주세요.'
