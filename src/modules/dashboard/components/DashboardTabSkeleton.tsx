export function DashboardTabSkeleton() {
  return (
    <div className="animate-pulse motion-reduce:animate-none space-y-5" aria-busy="true">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-xl border border-border bg-card/70 p-4">
            <div className="h-3 w-24 rounded bg-muted" />
            <div className="mt-3 h-6 w-16 rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-8 w-24 rounded-md bg-muted" />
        ))}
      </div>
      <div className="h-64 rounded-xl border border-border bg-card/60" />
    </div>
  )
}
