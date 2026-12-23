/**
 * CrowAvatar — Of Course-un QARĞA brend maskotu: loqo şəklinin
 * baş hissəsi (object-fit: cover; object-position: top center).
 *
 * Ayrı "bilo-crow.png" asseti gələndə yalnız bu faylda SRC dəyişdirilir.
 */

const SRC = '/logo.png'

export default function CrowAvatar({
  size = 40,
  className = '',
}: {
  size?: number
  className?: string
}) {
  return (
    <span
      className={`crow-avatar${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <img src={SRC} alt="" loading="lazy" decoding="async" />
    </span>
  )
}
