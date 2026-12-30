import { useId, useState } from 'react'

export interface TrendChartPoint {
  label: string
  value: number
  secondaryValue?: number
  meta?: string
}

export function DashboardTrendChart({
  points,
  primaryLabel,
  secondaryLabel,
  unit = '',
  height = 200,
  emptyLabel = 'No trend points available in selected range.',
}: {
  points: TrendChartPoint[]
  primaryLabel: string
  secondaryLabel?: string
  unit?: string
  height?: number
  emptyLabel?: string
}) {
  const gradientId = useId()
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  if (points.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
        {emptyLabel}
      </div>
    )
  }

  const width = 640
  const padX = 18
  const padY = 18
  const plotW = width - padX * 2
  const plotH = height - padY * 2

  const allVals = points.flatMap((p) =>
    p.secondaryValue !== undefined ? [p.value, p.secondaryValue] : [p.value],
  )
  const minVal = Math.min(0, ...allVals)
  const maxVal = Math.max(1, ...allVals)
  const range = Math.max(1e-6, maxVal - minVal)

  const xAt = (idx: number) =>
    points.length === 1 ? padX + plotW / 2 : padX + (idx / (points.length - 1)) * plotW
  const yAt = (val: number) => padY + plotH - ((val - minVal) / range) * plotH

  const primaryCoords = points.map((p, idx) => ({
    x: xAt(idx),
    y: yAt(p.value),
  }))
  const polylinePoints = primaryCoords.map((c) => `${c.x},${c.y}`).join(' ')
  const areaPath =
    primaryCoords.length > 0
      ? `M ${primaryCoords[0].x} ${padY + plotH} L ${primaryCoords
          .map((c) => `${c.x} ${c.y}`)
          .join(' L ')} L ${primaryCoords[primaryCoords.length - 1].x} ${padY + plotH} Z`
      : ''

  const hasSecondary = points.some((p) => p.secondaryValue !== undefined)
  const secondaryPolyline = hasSecondary
    ? points.map((p, idx) => `${xAt(idx)},${yAt(p.secondaryValue ?? 0)}`).join(' ')
    : ''

  const hovered = hoveredIdx !== null ? points[hoveredIdx] : null

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {primaryLabel}
          </span>
          {secondaryLabel && hasSecondary && (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              {secondaryLabel}
            </span>
          )}
        </div>
        {hovered ? (
          <div className="font-mono text-[11px] text-foreground">
            <span className="text-muted-foreground">{hovered.label}: </span>
            <span className="font-semibold">
              {hovered.value.toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })}
              {unit ? ` ${unit}` : ''}
            </span>
            {hovered.secondaryValue !== undefined && secondaryLabel && (
              <span className="ms-2 text-[var(--status-amber-text)]">
                ({secondaryLabel}:{' '}
                {hovered.secondaryValue.toLocaleString(undefined, {
                  maximumFractionDigits: 2,
                })}
                )
              </span>
            )}
          </div>
        ) : (
          <span className="font-mono text-[11px] text-muted-foreground">
            {points[0]?.label} → {points[points.length - 1]?.label}
          </span>
        )}
      </div>

      <div className="relative w-full overflow-hidden rounded-lg border border-border/60 bg-background/40 p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-44 w-full select-none"
          preserveAspectRatio="none"
          role="img"
          aria-label={primaryLabel}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(16 185 129)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="rgb(16 185 129)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75].map((ratio) => {
            const y = padY + plotH * ratio
            return (
              <line
                key={ratio}
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity="0.08"
                strokeDasharray="4 4"
              />
            )
          })}

          {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}

          {points.length > 1 && (
            <polyline
              fill="none"
              stroke="rgb(16 185 129)"
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polylinePoints}
            />
          )}

          {hasSecondary && points.length > 1 && (
            <polyline
              fill="none"
              stroke="rgb(245 158 11)"
              strokeWidth="1.8"
              strokeDasharray="5 3"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={secondaryPolyline}
            />
          )}

          {primaryCoords.map((c, idx) => (
            <g key={`${points[idx].label}-${c.x}`}>
              <circle
                cx={c.x}
                cy={c.y}
                r={hoveredIdx === idx ? 5 : points.length <= 15 ? 3 : 0}
                fill="rgb(16 185 129)"
              />
              <rect
                x={Math.max(0, c.x - plotW / Math.max(2, points.length * 2))}
                y={0}
                width={Math.max(12, plotW / Math.max(1, points.length))}
                height={height}
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={`${points[idx].label}: ${points[idx].value}${unit ? ` ${unit}` : ''}${points[idx].secondaryValue !== undefined && secondaryLabel ? `, ${secondaryLabel}: ${points[idx].secondaryValue}` : ''}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                className="focus:outline-none"
              />
            </g>
          ))}
        </svg>
      </div>
    </div>
  )
}

export interface HorizontalBarItem {
  id: string
  label: string
  sublabel?: string
  value: number
  formattedValue: string
  sharePercent?: number | null
  badge?: string
}

export function DashboardHorizontalBarChart({
  items,
  emptyLabel = 'No distribution records available.',
}: {
  items: HorizontalBarItem[]
  emptyLabel?: string
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
        {emptyLabel}
      </div>
    )
  }

  const maxVal = Math.max(1, ...items.map((i) => Math.max(0, i.value)))

  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const pct = Math.max(2, Math.min(100, (Math.max(0, item.value) / maxVal) * 100))
        return (
          <div key={item.id} className="space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 truncate font-medium text-foreground">
                {item.label}
                {item.sublabel && (
                  <span className="ms-1.5 text-[11px] font-normal text-muted-foreground">
                    {item.sublabel}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                {item.badge && (
                  <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    {item.badge}
                  </span>
                )}
                <span className="font-semibold text-foreground">{item.formattedValue}</span>
                {item.sharePercent !== undefined && item.sharePercent !== null && (
                  <span className="text-muted-foreground">({item.sharePercent}%)</span>
                )}
              </div>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
