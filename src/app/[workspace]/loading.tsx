export default function Loading() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-48 animate-pulse rounded bg-surface-muted" />
      <div className="h-24 animate-pulse rounded-[var(--radius-card)] bg-surface-muted" />
      <div className="h-24 animate-pulse rounded-[var(--radius-card)] bg-surface-muted" />
    </div>
  );
}
