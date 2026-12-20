export function PageLoading({ label = 'Loading workspace...' }: { label?: string }) {
  return (
    <div
      className="flex flex-col gap-gutter-md py-gutter-lg animate-pulse"
      role="status"
      aria-live="polite"
    >
      <span className="sr-only">{label}</span>
      <div className="h-8 w-56 rounded bg-surface-container-low" />
      <div className="h-4 w-80 max-w-full rounded bg-surface-container-low" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md mt-gutter-sm">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-24 rounded-md bg-surface-container-lowest border border-outline-variant p-gutter-md"
          />
        ))}
      </div>
      <div className="h-64 rounded-md bg-surface-container-lowest border border-outline-variant mt-gutter-sm" />
    </div>
  );
}

export function FullScreenLoading() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-surface px-gutter-md">
      <div className="flex flex-col items-center gap-gutter-md" role="status" aria-live="polite">
        <div className="w-8 h-8 rounded-full border-2 border-outline-variant border-t-primary animate-spin" />
        <p className="font-body text-body-md text-on-surface-variant">
          Loading Garad Foundation workspace...
        </p>
      </div>
    </main>
  );
}
