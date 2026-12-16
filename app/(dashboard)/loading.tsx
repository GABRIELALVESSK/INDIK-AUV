export default function DashboardLoading() {
  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-4 animate-pulse">
      {/* Skeleton do PageHeader */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-4 sm:px-5">
        <div className="flex items-center gap-3.5">
          <div className="h-10 w-10 rounded-xl bg-orange-100/80" />
          <div className="space-y-2">
            <div className="h-5 w-48 rounded-lg bg-slate-200/80" />
            <div className="h-3 w-72 max-w-[60vw] rounded bg-slate-100" />
          </div>
        </div>
        <div className="hidden h-8 w-28 rounded-xl bg-slate-100 sm:block" />
      </div>

      {/* Skeleton dos 4 KPIs Bento */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-28 rounded-2xl border border-slate-200/80 bg-white p-4"
          >
            <div className="flex items-start justify-between">
              <div className="space-y-2">
                <div className="h-3 w-24 rounded bg-slate-100" />
                <div className="h-7 w-16 rounded-lg bg-slate-200/80" />
              </div>
              <div className="h-9 w-9 rounded-xl bg-orange-50" />
            </div>
            <div className="mt-4 h-2.5 w-28 rounded bg-slate-100" />
          </div>
        ))}
      </div>

      {/* Skeleton do card principal */}
      <div className="h-72 rounded-2xl border border-slate-200/80 bg-white p-5">
        <div className="space-y-3">
          <div className="h-9 w-full rounded-xl bg-slate-100" />
          <div className="h-12 w-full rounded-xl bg-slate-50" />
          <div className="h-12 w-full rounded-xl bg-slate-50" />
          <div className="h-12 w-full rounded-xl bg-slate-50" />
        </div>
      </div>
    </div>
  );
}
