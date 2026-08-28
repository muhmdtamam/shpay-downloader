// Deterministic "barcode" made of bars with pseudo-random widths,
// seeded from a string so it looks stable per render (e.g. a title).
export default function Barcode({ seed = 'shpayxz', bars = 28 }: { seed?: string; bars?: number }) {
  const widths: number[] = [];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  for (let i = 0; i < bars; i++) {
    h = (h * 1103515245 + 12345) >>> 0;
    widths.push(1 + (h % 3));
  }
  return (
    <div className="barcode" aria-hidden="true">
      {widths.map((w, i) => (
        <span key={i} style={{ width: w, height: i % 5 === 0 ? '100%' : '65%' }} />
      ))}
    </div>
  );
}
