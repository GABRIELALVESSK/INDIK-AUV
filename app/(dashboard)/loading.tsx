export default function DashboardLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
      <div className="h-1 w-24 rounded-full bg-[#ea4c00]/70" />
      <div className="space-y-2">
        <div className="h-7 w-64 rounded-lg bg-neutral-200" />
        <div className="h-4 w-96 max-w-full rounded bg-neutral-100" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="h-28 rounded-xl border border-neutral-200 bg-neutral-50" />
        <div className="h-28 rounded-xl border border-neutral-200 bg-neutral-50" />
        <div className="h-28 rounded-xl border border-neutral-200 bg-neutral-50" />
      </div>
      <div className="h-64 rounded-xl border border-neutral-200 bg-neutral-50" />
    </div>
  );
}
