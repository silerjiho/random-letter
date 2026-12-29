import { useEffect } from 'react'

export function Toast({ sends, onClose }: { sends: number; onClose: () => void }) {
  useEffect(() => {
    if (!sends) return
    const timer = setTimeout(onClose, 4000)
    return () => clearTimeout(timer)
  }, [sends, onClose])

  // the region stays mounted so screen readers hear the text arrive; the key makes a repeat send arrive again
  return (
    <p role="status" className="toast">
      {sends > 0 && <span key={sends}>편지를 보냈어요</span>}
    </p>
  )
}
