import { EXAMPLE_PARLOUR, exampleStory, quickLosing } from "@/lib/proof/calculator";
import { formatINR } from "@/lib/utils";

/**
 * "A 3-chair parlour in Behala" (an example, clearly labelled): regulars and
 * ₹ month by month, without and with reminders, plus a leaking-bucket picture.
 */
export function ExampleStory() {
  const story = exampleStory(EXAMPLE_PARLOUR);
  const r = quickLosing(EXAMPLE_PARLOUR);
  const last = story[story.length - 1];
  const maxRupees = story[0].withRupees;
  return (
    <div className="grid gap-6 md:grid-cols-[220px_1fr] md:items-center">
      <LeakingBucket />
      <div className="min-w-0 space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Example, not a real salon</p>
          <h3 className="mt-1 text-xl font-semibold">A 3-chair parlour in Behala</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {EXAMPLE_PARLOUR.regulars} regulars, ₹{EXAMPLE_PARLOUR.averageBill} average bill, a paper register and no reminders.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full table-fixed text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="w-12 py-1.5 font-medium">Month</th>
                <th className="py-1.5 font-medium">Without Accelio</th>
                <th className="py-1.5 font-medium">With reminders</th>
              </tr>
            </thead>
            <tbody>
              {story.map((m) => (
                <tr key={m.month} className="border-t border-border">
                  <td className="py-2">{m.month}</td>
                  <td className="py-2 pr-3">
                    <Bar value={m.withoutRupees} max={maxRupees} tone="bg-rose-400" />
                    <span className="block text-xs text-muted-foreground">
                      {m.without} regulars
                      <br />
                      {formatINR(m.withoutRupees)}
                    </span>
                  </td>
                  <td className="py-2">
                    <Bar value={m.withRupees} max={maxRupees} tone="bg-success-500" />
                    <span className="block text-xs text-muted-foreground">
                      {m.with} regulars
                      <br />
                      {formatINR(m.withRupees)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm">
          After 6 months, reminders keep <strong>{last.with - last.without} more regulars</strong>: about {formatINR(last.withRupees - last.withoutRupees)} more every
          month, and growing. Over a year the parlour would otherwise lose about {formatINR(r.yearlyLoss)} (estimated).
        </p>
      </div>
    </div>
  );
}

function Bar({ value, max, tone }: { value: number; max: number; tone: string }) {
  return (
    <span className="mb-1 block h-2.5 w-full max-w-40 overflow-hidden rounded-full bg-muted pr-0">
      <span className={`block h-full rounded-full ${tone}`} style={{ width: `${Math.max(4, Math.round((value / max) * 100))}%` }} />
    </span>
  );
}

/** Coins dropping out of a leaking bucket: money walking out of the register. */
function LeakingBucket() {
  return (
    <svg viewBox="0 0 220 220" role="img" aria-label="A bucket of coins leaking from a hole at the bottom" className="mx-auto h-48 w-48">
      <defs>
        <linearGradient id="bucket" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#93c5fd" />
          <stop offset="1" stopColor="#2f52e0" />
        </linearGradient>
      </defs>
      <ellipse cx="110" cy="40" rx="70" ry="14" fill="#1d2c6e" />
      <path d="M40 40 L60 160 Q110 176 160 160 L180 40 Q110 56 40 40 Z" fill="url(#bucket)" />
      {[70, 95, 120, 145].map((x, i) => (
        <circle key={x} cx={x} cy={44 + (i % 2) * 6} r="10" fill="#fbbf24" stroke="#b45309" strokeWidth="2" />
      ))}
      <circle cx="110" cy="166" r="5" fill="#0f172a" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <circle cx={110 + (i - 1) * 8} cy={182 + i * 12} r="7" fill="#fbbf24" stroke="#b45309" strokeWidth="2">
            <animate attributeName="cy" values={`${172 + i * 4};${214}`} dur={`${1.4 + i * 0.3}s`} repeatCount="indefinite" />
            <animate attributeName="opacity" values="1;0" dur={`${1.4 + i * 0.3}s`} repeatCount="indefinite" />
          </circle>
        </g>
      ))}
      <text x="110" y="112" textAnchor="middle" fontSize="20" fontWeight="700" fill="#fff">
        ₹
      </text>
    </svg>
  );
}
