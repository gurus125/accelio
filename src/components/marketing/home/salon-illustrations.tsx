/**
 * Flat illustrations shown until real shop photos are added to
 * public/marketing/photos (see salon-photo.tsx). Decorative only.
 */

export type SalonKind = "mens" | "unisex" | "parlour";

export function SalonIllustration({ kind }: { kind: SalonKind }) {
  if (kind === "mens") return <MensSalon />;
  if (kind === "parlour") return <Parlour />;
  return <Unisex />;
}

function Floor({ color }: { color: string }) {
  return (
    <>
      <rect x="0" y="262" width="480" height="98" fill={color} />
      {Array.from({ length: 9 }).map((_, i) => (
        <line key={i} x1={i * 60} y1="262" x2={i * 60 - 30} y2="360" stroke="#000" strokeOpacity="0.05" strokeWidth="2" />
      ))}
    </>
  );
}

function BarberChair({ x, seat = "#1f2937" }: { x: number; seat?: string }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <rect x="-6" y="300" width="72" height="10" rx="5" fill="#475569" />
      <rect x="24" y="258" width="12" height="44" fill="#64748b" />
      <rect x="-4" y="226" width="68" height="34" rx="10" fill={seat} />
      <rect x="2" y="150" width="56" height="84" rx="14" fill={seat} />
      <rect x="16" y="134" width="28" height="18" rx="6" fill={seat} />
      <rect x="-14" y="220" width="18" height="10" rx="5" fill="#94a3b8" />
      <rect x="56" y="220" width="18" height="10" rx="5" fill="#94a3b8" />
    </g>
  );
}

function Mirror({ x, y, w, h, frame }: { x: number; y: number; w: number; h: number; frame: string }) {
  return (
    <g>
      <rect x={x - 6} y={y - 6} width={w + 12} height={h + 12} rx="14" fill={frame} />
      <rect x={x} y={y} width={w} height={h} rx="10" fill="#dbeafe" />
      <path d={`M${x + 14} ${y + h - 20} L${x + w * 0.45} ${y + 14}`} stroke="#fff" strokeOpacity="0.8" strokeWidth="8" strokeLinecap="round" />
      <path d={`M${x + 34} ${y + h - 14} L${x + w * 0.62} ${y + 30}`} stroke="#fff" strokeOpacity="0.5" strokeWidth="4" strokeLinecap="round" />
    </g>
  );
}

function Bottles({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="0" y="18" width="14" height="26" rx="3" fill="#0ea5e9" />
      <rect x="4" y="10" width="6" height="9" fill="#0369a1" />
      <rect x="20" y="10" width="16" height="34" rx="4" fill="#f59e0b" />
      <rect x="24" y="4" width="8" height="7" fill="#b45309" />
      <rect x="42" y="22" width="12" height="22" rx="3" fill="#10b981" />
      <rect x="60" y="14" width="10" height="30" rx="5" fill="#e11d48" />
    </g>
  );
}

function Plant({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M20 0 C 0 10, 2 30, 20 40 C 38 30, 40 10, 20 0Z" fill="#16a34a" />
      <path d="M8 18 C -8 26, -4 44, 14 46" fill="#22c55e" />
      <path d="M32 18 C 48 26, 44 44, 26 46" fill="#22c55e" />
      <rect x="6" y="44" width="28" height="26" rx="4" fill="#c2410c" />
    </g>
  );
}

function MensSalon() {
  return (
    <svg viewBox="0 0 480 360" className="h-full w-full" role="img" aria-label="Illustration of a men's salon">
      <rect width="480" height="360" fill="#f3e8d6" />
      <rect x="0" y="0" width="480" height="40" fill="#e7d6bb" />
      <Floor color="#d6c1a1" />
      {/* Barber pole */}
      <g transform="translate(30 70)">
        <rect x="0" y="0" width="26" height="10" rx="3" fill="#94a3b8" />
        <rect x="3" y="10" width="20" height="120" fill="#fff" />
        {Array.from({ length: 7 }).map((_, i) => (
          <path key={i} d={`M3 ${18 + i * 17} L23 ${8 + i * 17} L23 ${16 + i * 17} L3 ${26 + i * 17}Z`} fill={i % 2 ? "#2563eb" : "#dc2626"} />
        ))}
        <rect x="0" y="130" width="26" height="10" rx="3" fill="#94a3b8" />
      </g>
      <Mirror x={110} y={60} w={130} h={150} frame="#7c5a3a" />
      <Mirror x={290} y={60} w={130} h={150} frame="#7c5a3a" />
      <rect x="96" y="214" width="340" height="12" rx="4" fill="#7c5a3a" />
      <Bottles x={120} y={170} />
      <Bottles x={300} y={170} />
      <BarberChair x={145} />
      <BarberChair x={325} seat="#7f1d1d" />
      <Plant x={436} y={196} />
    </svg>
  );
}

function Parlour() {
  return (
    <svg viewBox="0 0 480 360" className="h-full w-full" role="img" aria-label="Illustration of a beauty parlour">
      <rect width="480" height="360" fill="#fce7f3" />
      <Floor color="#f5d0e0" />
      {/* Vanity mirror with bulbs */}
      <rect x="140" y="40" width="200" height="180" rx="100" fill="#be185d" />
      <rect x="152" y="52" width="176" height="156" rx="88" fill="#dbeafe" />
      <path d="M190 180 L250 70" stroke="#fff" strokeOpacity="0.75" strokeWidth="9" strokeLinecap="round" />
      {Array.from({ length: 9 }).map((_, i) => {
        const a = Math.PI + (i / 8) * Math.PI;
        return <circle key={i} cx={240 + Math.cos(a) * 110} cy={130 + Math.sin(a) * 100} r="8" fill="#fde68a" stroke="#f59e0b" strokeWidth="2" />;
      })}
      <rect x="110" y="214" width="260" height="14" rx="5" fill="#9d174d" />
      {/* Cosmetics */}
      <g transform="translate(130 176)">
        <rect x="0" y="12" width="12" height="26" rx="3" fill="#e11d48" />
        <rect x="2" y="2" width="8" height="11" rx="2" fill="#fb7185" />
        <rect x="20" y="4" width="22" height="34" rx="6" fill="#fff" stroke="#f9a8d4" strokeWidth="2" />
        <circle cx="31" cy="20" r="5" fill="#f472b6" />
        <rect x="50" y="20" width="26" height="18" rx="4" fill="#a855f7" />
      </g>
      <g transform="translate(300 160)">
        <rect x="0" y="20" width="26" height="34" rx="6" fill="#fbbf24" />
        <path d="M6 20 L4 0 M13 20 L13 -4 M20 20 L23 0" stroke="#78350f" strokeWidth="3" strokeLinecap="round" />
        <rect x="34" y="28" width="20" height="26" rx="5" fill="#14b8a6" />
      </g>
      {/* Chair */}
      <g transform="translate(200 0)">
        <rect x="-4" y="300" width="88" height="10" rx="5" fill="#9d174d" />
        <rect x="34" y="262" width="12" height="40" fill="#be185d" />
        <rect x="0" y="234" width="80" height="30" rx="12" fill="#ec4899" />
        <rect x="10" y="168" width="60" height="74" rx="22" fill="#ec4899" />
      </g>
      <Plant x={40} y={196} />
      <Plant x={410} y={196} />
    </svg>
  );
}

function Unisex() {
  return (
    <svg viewBox="0 0 480 360" className="h-full w-full" role="img" aria-label="Illustration of a unisex salon">
      <rect width="480" height="360" fill="#e0f2f1" />
      <Floor color="#b9dcd8" />
      <rect x="0" y="0" width="480" height="34" fill="#cce7e4" />
      {/* Lights */}
      {[120, 240, 360].map((x) => (
        <g key={x}>
          <line x1={x} y1="0" x2={x} y2="40" stroke="#334155" strokeWidth="2" />
          <path d={`M${x - 18} 56 L${x + 18} 56 L${x + 10} 40 L${x - 10} 40Z`} fill="#0f766e" />
          <circle cx={x} cy="60" r="5" fill="#fde68a" />
        </g>
      ))}
      <Mirror x={60} y={84} w={110} h={130} frame="#0f766e" />
      <Mirror x={185} y={84} w={110} h={130} frame="#0f766e" />
      <Mirror x={310} y={84} w={110} h={130} frame="#0f766e" />
      <rect x="48" y="218" width="384" height="12" rx="4" fill="#115e59" />
      <Bottles x={78} y={174} />
      <Bottles x={328} y={174} />
      <BarberChair x={85} seat="#134e4a" />
      <BarberChair x={210} seat="#be185d" />
      <BarberChair x={335} seat="#134e4a" />
    </svg>
  );
}
