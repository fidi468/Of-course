/**
 * Skeleton — yüklənmə skeleti primitivləri (Bug #1 — skeleton loaderlər).
 *
 * - Shimmer animasiyası transform (translateX) ilə işləyir — GPU-tərifli
 *   (Bug #6): layout/paint əvəzinə composite animasiya
 * - prefers-reduced-motion: reduce olduqda shimmer yerinə sabit fon
 * - Komponentlər theme tokenlərindən istifadə edir — dark/light hər ikisi
 */

import type { CSSProperties } from 'react'

type SkeletonProps = {
  className?: string
  style?: CSSProperties
  /** Ekran oxucuları üçün etiket */
  label?: string
}

export function Skeleton({ className = '', style, label }: SkeletonProps) {
  return (
    <span
      role={label ? 'status' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`of-skeleton inline-block rounded-md ${className}`}
      style={style}
    />
  )
}

/** Bacarıq kartı formasında skelet — Skills kataloqu üçün */
export function SkeletonSkillCard() {
  return (
    <div className="flex min-h-[205px] flex-col rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
      <Skeleton className="h-6 w-24 rounded-full" />
      <Skeleton className="mt-3 h-4 w-3/5" />
      <div className="mt-3 flex items-center gap-2">
        <Skeleton className="h-7 w-7 rounded-full" />
        <Skeleton className="h-3 w-24" />
      </div>
      <Skeleton className="mt-2 h-3 w-2/5" />
      <Skeleton className="mt-2 h-3 w-4/5" />
      <Skeleton className="mt-auto h-9 w-full rounded-lg" />
    </div>
  )
}

/** Kataloq skeleti — 6 kartlıq grid */
export function SkeletonSkillGrid({ count = 6 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
      role="status"
      aria-busy="true"
    >
      {Array.from({ length: count }, (_, i) => (
        <SkeletonSkillCard key={i} />
      ))}
    </div>
  )
}

/** Siyahı sətri skeleti — bildirişlər, rəylər və s. */
export function SkeletonRow({ lines = 2 }: { lines?: number }) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-3.5 w-1/3" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      </div>
      {lines > 2 && (
        <div className="mt-3 space-y-2">
          {Array.from({ length: lines - 2 }, (_, i) => (
            <Skeleton key={i} className="h-3 w-full" />
          ))}
        </div>
      )}
    </div>
  )
}

/** Statistika kartı skeleti — profil üstü 4 kart üçün */
export function SkeletonStatCard() {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-5">
      <Skeleton className="h-3.5 w-24" />
      <Skeleton className="mt-3 h-7 w-16" />
    </div>
  )
}
