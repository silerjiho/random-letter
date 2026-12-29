export function InboxToggle({ open, count }: { open: boolean; count: number }) {
  return (
    <a href={open ? '#/' : '#/inbox'} aria-expanded={open}>
      받은 편지 {count}
    </a>
  )
}
