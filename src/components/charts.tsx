/**
 * charts.tsx — asılılıqsız (pure SVG) qrafik primitivləri.
 * Yeni npm paketi əlavə olunmur; temaya uyğun rənglər props ilə ötürülür.
 * Hər qrafik viewBox əsaslıdır → responsive, mobil uyğun.
 */

export type SeriesPoint = { bin: string; value: number }

export type MultiSeries = {
  label: string
  color: string
  points: SeriesPoint[]
}

// ---------------------------------------------------------------------
// LineChart — çoxseriyalı xətt qrafiki (istifadə artımı, kredit iqtisadiyyatı)
// ---------------------------------------------------------------------
export function LineChart({ series, height = 220 }: { series: MultiSeries[]; height?: number }) {
  const all = series.flatMap(s => s.points.map(p => p.value))
  const max = Math.max(1, ...all)
  const count = Math.max(1, ...series.map(s => s.points.length))
  const W = 600
  const H = height
  const padX = 34
  const padY = 18

  const stepX = count > 1 ? (W - padX * 2) / (count - 1) : 0

  function xAt(i: number) {
    return count > 1 ? padX + i * stepX : W / 2
  }

  function yAt(v: number) {
    return H - padY - (v / max) * (H - padY * 2)
  }

  // Y şəbəkə xətləri (4 bölmə)
  const gridVals = [0.25, 0.5, 0.75, 1].map(f => Math.round(max * f))

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img">
      {gridVals.map(v => (
        <g key={v}>
          <line
            x1={padX}
            x2={W - padX / 2}
            y1={yAt(v)}
            y2={yAt(v)}
            stroke="currentColor"
            strokeWidth="0.5"
            className="text-[#e6c8f2] dark:text-[#3d2f66]"
          />
          <text
            x={padX - 6}
            y={yAt(v) + 3}
            textAnchor="end"
            className="fill-[#a18bb8] dark:fill-[#8d7cb4]"
            fontSize="9"
          >
            {v}
          </text>
        </g>
      ))}

      {series.map(s => (
        <g key={s.label}>
          {s.points.length > 1 && (
            <polyline
              points={s.points.map((p, i) => `${xAt(i)},${yAt(p.value)}`).join(' ')}
              fill="none"
              stroke={s.color}
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {s.points.map((p, i) => (
            <circle
              key={p.bin}
              cx={xAt(i)}
              cy={yAt(p.value)}
              r="3"
              fill={s.color}
            >
              <title>{`${p.bin}: ${p.value}`}</title>
            </circle>
          ))}
        </g>
      ))}
    </svg>
  )
}

// ---------------------------------------------------------------------
// GroupedBarChart — qruplaşdırılmış sütunlar (dərs aktivliyi, statuslar)
// ---------------------------------------------------------------------
export function GroupedBarChart({
  rows,
  keys,
  height = 220,
}: {
  rows: Record<string, string | number>[]  // { bin: string, [key]: number }
  keys: { key: string; label: string; color: string }[]
  height?: number
}) {
  const max = Math.max(
    1,
    ...rows.flatMap(r => keys.map(k => Number(r[k.key]) || 0))
  )
  const W = 600
  const H = height
  const padX = 30
  const padY = 18
  const groupW = (W - padX * 2) / Math.max(1, rows.length)
  const barW = Math.min(14, (groupW - 6) / keys.length)

  function yAt(v: number) {
    return H - padY - (v / max) * (H - padY * 2)
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img">
      {[0.5, 1].map(f => (
        <line
          key={f}
          x1={padX}
          x2={W - padX / 2}
          y1={yAt(max * f)}
          y2={yAt(max * f)}
          stroke="currentColor"
          strokeWidth="0.5"
          className="text-[#e6c8f2] dark:text-[#3d2f66]"
        />
      ))}
      <text x={padX - 6} y={yAt(max) + 3} textAnchor="end" fontSize="9" className="fill-[#a18bb8] dark:fill-[#8d7cb4]">
        {max}
      </text>

      {rows.map((row, gi) => {
        const groupX = padX + gi * groupW
        return (
          <g key={String(row.bin)}>
            {keys.map((k, ki) => {
              const v = Number(row[k.key]) || 0
              const x = groupX + 3 + ki * barW
              const y = yAt(v)
              const h = H - padY - y
              return (
                <rect
                  key={k.key}
                  x={x}
                  y={y}
                  width={Math.max(3, barW - 2)}
                  height={Math.max(0, h)}
                  rx="2"
                  fill={k.color}
                >
                  <title>{`${row.bin} · ${k.label}: ${v}`}</title>
                </rect>
              )
            })}
            {rows.length <= 12 && (
              <text
                x={groupX + groupW / 2}
                y={H - 4}
                textAnchor="middle"
                fontSize="8"
                className="fill-[#a18bb8] dark:fill-[#8d7cb4]"
              >
                {String(row.bin).slice(5)}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

// ---------------------------------------------------------------------
// HBarChart — üfüqi sütunlar (populyar bacarıqlar)
// ---------------------------------------------------------------------
export function HBarChart({
  items,
  color,
  valueLabel,
}: {
  items: { label: string; value: number; sub?: string }[]
  color: string
  valueLabel?: (item: { label: string; value: number; sub?: string }) => string
}) {
  const max = Math.max(1, ...items.map(i => i.value))

  return (
    <div className="space-y-2.5">
      {items.map(item => (
        <div key={item.label} className="flex items-center gap-3">
          <span className="w-28 shrink-0 truncate text-[11px] font-semibold text-[#281078] dark:text-[#ece5fb]" title={item.label}>
            {item.label}
          </span>
          <div className="h-4 flex-1 overflow-hidden rounded-full bg-[#f0dcfa] dark:bg-[#2a2048]">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${(item.value / max) * 100}%`, backgroundColor: color }}
            />
          </div>
          <span className="w-24 shrink-0 text-right text-[10px] font-semibold text-[#8065a8] dark:text-[#a795cd]">
            {valueLabel ? valueLabel(item) : item.value}
          </span>
        </div>
      ))}
    </div>
  )
}
