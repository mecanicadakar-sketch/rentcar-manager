import { useEffect, useRef } from 'react';

export function Signature({ onChange, label = 'Firma del cliente' }: { onChange: (dataUrl: string | null) => void; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null); const drawing = useRef(false); const dirty = useRef(false);
  useEffect(() => {
    const cv = ref.current!; const ctx = cv.getContext('2d')!; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.strokeStyle = '#0f2747';
    const pos = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (cv.width / r.width), (e.clientY - r.top) * (cv.height / r.height)]; };
    const down = (e: PointerEvent) => { drawing.current = true; cv.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); };
    const move = (e: PointerEvent) => { if (!drawing.current) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); dirty.current = true; };
    const up = () => { if (!drawing.current) return; drawing.current = false; if (dirty.current) onChange(cv.toDataURL('image/png')); };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointerleave', up);
    return () => { cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointerleave', up); };
  }, [onChange]);
  const clear = () => { const cv = ref.current!; cv.getContext('2d')!.clearRect(0, 0, cv.width, cv.height); dirty.current = false; onChange(null); };
  return (
    <div>
      <div className="mb-1 flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">{label} *</span><button type="button" onClick={clear} className="text-xs font-semibold text-brand-dark">Borrar</button></div>
      <canvas ref={ref} width={600} height={180} className="h-36 w-full touch-none rounded-lg border-2 border-dashed border-slate-300 bg-white" />
      <p className="mt-1 text-xs text-slate-400">Firmá con el dedo o el mouse dentro del recuadro.</p>
    </div>
  );
}
