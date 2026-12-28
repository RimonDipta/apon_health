export default function GlobalLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="flex items-center gap-3 text-sm text-ink-secondary">
        <span className="h-2 w-2 animate-pulse rounded-full bg-forest" />
        <span>Loading APON Healthcare Operations...</span>
      </div>
    </div>
  );
}
