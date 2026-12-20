export function PageLoading({ label = 'Loading workspace...' }: { label?: string }) {
  return (
    <div
      className="flex flex-col gap-gutter-lg py-gutter-xs animate-page-enter"
      role="status"
      aria-live="polite"
    >
      <span className="sr-only">{label}</span>

      {/* Header skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <div className="h-8 w-56 rounded-sm skeleton-shimmer" />
          <div className="h-4 w-80 max-w-full rounded-sm skeleton-shimmer" />
        </div>
        <div className="h-11 w-36 rounded skeleton-shimmer shrink-0" />
      </div>

      {/* Stat cards skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="surface-card h-[112px] rounded-md p-gutter-md lg:p-gutter-lg flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-gutter-xs">
              <div className="h-3.5 w-20 rounded-sm skeleton-shimmer" />
              <div className="w-9 h-9 rounded-sm skeleton-shimmer" />
            </div>
            <div className="h-8 w-14 rounded-sm skeleton-shimmer" />
          </div>
        ))}
      </div>

      {/* Content panels skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-7 surface-card rounded-md overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-outline-variant/70 flex items-center justify-between">
            <div className="h-5 w-32 rounded-sm skeleton-shimmer" />
            <div className="h-4 w-16 rounded-sm skeleton-shimmer" />
          </div>
          <div className="divide-y divide-outline-variant/60">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-xs flex-1 min-w-0">
                  <div className="h-4 w-3/5 rounded-sm skeleton-shimmer" />
                  <div className="h-3 w-2/5 rounded-sm skeleton-shimmer" />
                </div>
                <div className="h-6 w-20 rounded-full skeleton-shimmer shrink-0" />
              </div>
            ))}
          </div>
        </div>
        <div className="lg:col-span-5 surface-card rounded-md overflow-hidden">
          <div className="px-gutter-lg py-gutter-md border-b border-outline-variant/70 flex items-center justify-between">
            <div className="h-5 w-36 rounded-sm skeleton-shimmer" />
            <div className="h-4 w-16 rounded-sm skeleton-shimmer" />
          </div>
          <div className="p-gutter-lg flex flex-col gap-gutter-md">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <div className="h-3.5 w-28 rounded-sm skeleton-shimmer" />
                  <div className="h-3 w-20 rounded-sm skeleton-shimmer" />
                </div>
                <div className="h-2 w-full rounded-full skeleton-shimmer" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function FullScreenLoading() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-surface px-gutter-md">
      <div
        className="surface-card rounded-md px-gutter-xl py-gutter-lg flex flex-col items-center gap-gutter-md animate-panel-enter"
        role="status"
        aria-live="polite"
      >
        <div className="w-8 h-8 rounded-full border-2 border-outline-variant border-t-primary animate-spin" />
        <p className="font-body text-body-md text-on-surface-variant">
          Loading Garad Foundation workspace...
        </p>
      </div>
    </main>
  );
}
