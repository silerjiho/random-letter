export type Letter = {
  id: string
  body: string
  image_path: string | null
  opened_at: string
  is_default: boolean
}

export type OpenResult = { status: 'opened'; letter: Letter } | { status: 'limit' | 'empty' }

/** Failures throw an Error whose message is a short code such as "profanity" or "not_allowed". */
export type Api = {
  /** Sign-in choices for the dev backend; absent in production. */
  devUsers?: string[]
  signedIn: () => Promise<boolean>
  signIn: (devUser?: string) => Promise<void>
  signOut: () => Promise<void>
  status: () => Promise<{ remaining: number }>
  open: () => Promise<OpenResult>
  inbox: () => Promise<Letter[]>
  image: (path: string) => Promise<Blob>
  report: (id: string) => Promise<void>
  send: (body: string, image: Blob | null) => Promise<void>
}

export const sendForm = (body: string, image: Blob | null) => {
  const form = new FormData()
  form.set('body', body)
  if (image) form.set('image', image, 'photo.jpg')
  return form
}
