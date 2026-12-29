export function BrandLink() {
  // an address without a hash always loads the page again, from any view
  return (
    <a className="brand hand" href={import.meta.env.BASE_URL}>
      랜덤 편지
    </a>
  )
}
