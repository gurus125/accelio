/** Page-shaped placeholders shown while a screen loads (instead of a blank page). */

function Bar({ className }: { className: string }) {
  return <div className={`skeleton rounded-lg ${className}`} />;
}

export function CounterSkeleton() {
  return (
    <div className="mx-auto max-w-lg space-y-4 p-4" aria-busy="true" aria-label="Loading">
      <Bar className="h-14 w-full rounded-xl" />
      <div className="flex gap-2 overflow-hidden">
        {[0, 1, 2].map((i) => (
          <Bar key={i} className="h-11 w-28 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Bar className="h-14 rounded-xl" />
        <Bar className="h-14 rounded-xl" />
      </div>
    </div>
  );
}

export function ListSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="flex-1 space-y-4 p-4 sm:p-8" aria-busy="true" aria-label="Loading">
      <Bar className="h-11 w-full max-w-md rounded-xl" />
      <div className="flex gap-2">
        {[0, 1, 2, 3].map((i) => (
          <Bar key={i} className="h-10 w-20 rounded-full" />
        ))}
      </div>
      <div className="divide-y divide-border rounded-2xl border border-border bg-white">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-3 p-4">
            <Bar className="h-10 w-10 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Bar className="h-4 w-1/2" />
              <Bar className="h-3 w-1/3" />
            </div>
            <Bar className="h-6 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardsSkeleton({ cards = 5 }: { cards?: number }) {
  return (
    <div className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4 sm:p-8" aria-busy="true" aria-label="Loading">
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="space-y-3 rounded-2xl border border-border bg-white p-5">
          <Bar className="h-5 w-40" />
          <Bar className="h-4 w-full" />
          <Bar className="h-4 w-4/5" />
          <Bar className="h-24 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}
