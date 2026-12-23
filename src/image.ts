export const MAX_INPUT = 5 * 1024 * 1024
export const TARGET = 300 * 1024
export const TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** Redraws the photo as a small JPEG. Redrawing drops EXIF, including location. */
export async function reencode(file: File): Promise<Blob> {
  if (!TYPES.includes(file.type)) throw new Error('bad_image')
  if (file.size > MAX_INPUT) throw new Error('image_too_large')
  const source = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('bad_image')
  })
  const canvas = document.createElement('canvas')
  try {
    for (let side = 1600; side >= 400; side = Math.round(side * 0.75)) {
      const scale = Math.min(1, side / Math.max(source.width, source.height))
      canvas.width = Math.max(1, Math.round(source.width * scale))
      canvas.height = Math.max(1, Math.round(source.height * scale))
      const context = canvas.getContext('2d')!
      context.fillStyle = '#fff' // JPEG has no transparency
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(source, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.85, 0.7, 0.55]) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
        if (blob && blob.size <= TARGET) return blob
      }
    }
    throw new Error('image_too_large')
  } finally {
    source.close()
  }
}
