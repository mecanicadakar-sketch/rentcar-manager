import type { Damage } from '../lib/types';

export const TIPOS_DANO = ['Rayón', 'Golpe', 'Abolladura', 'Rotura', 'Pintura', 'Otro'];

/** Vista superior del auto. Coordenadas 0-100 (ancho) x 0-200 (largo). */
export function CarDiagram({ previos = [], danos, onAdd, onRemove, readOnly }: { previos?: Damage[]; danos: Damage[]; onAdd?: (x: number, y: number) => void; onRemove?: (id: string) => void; readOnly?: boolean }) {
  const click = (e: React.MouseEvent<SVGSVGElement>) => {
    if (readOnly || !onAdd) return;
    const r = e.currentTarget.getBoundingClientRect();
    onAdd(Math.round(((e.clientX - r.left) / r.width) * 100), Math.round(((e.clientY - r.top) / r.height) * 200));
  };
  return (
    <svg viewBox="0 0 100 200" onClick={click} className={`mx-auto w-full max-w-[220px] rounded-xl bg-slate-50 ${readOnly ? '' : 'cursor-crosshair'}`}>
      <rect x="18" y="12" width="64" height="176" rx="26" fill="#fff" stroke="#0f2747" strokeWidth="2" />
      <path d="M26 52 Q50 40 74 52 L72 76 L28 76 Z" fill="#dbe4f0" stroke="#0f2747" strokeWidth="1.2" />
      <rect x="28" y="80" width="44" height="46" rx="6" fill="#f1f5f9" stroke="#0f2747" strokeWidth="1" />
      <path d="M28 130 L72 130 L74 152 Q50 160 26 152 Z" fill="#dbe4f0" stroke="#0f2747" strokeWidth="1.2" />
      {[[12, 40], [88, 40], [12, 146], [88, 146]].map(([x, y], i) => <rect key={i} x={x - 6} y={y} width="12" height="26" rx="4" fill="#334155" />)}
      <text x="50" y="26" textAnchor="middle" fontSize="7" fill="#64748b">FRENTE</text>
      <text x="50" y="182" textAnchor="middle" fontSize="7" fill="#64748b">ATRÁS</text>
      {previos.map((d, i) => <g key={d.id}><circle cx={d.x} cy={d.y} r="6" fill="#f59e0b" stroke="#fff" strokeWidth="1.2" /><text x={d.x} y={d.y + 2.5} textAnchor="middle" fontSize="7" fill="#fff" fontWeight="700">{i + 1}</text></g>)}
      {danos.map((d, i) => (
        <g key={d.id} onClick={e => { e.stopPropagation(); if (!readOnly) onRemove?.(d.id); }} className={readOnly ? '' : 'cursor-pointer'}>
          <circle cx={d.x} cy={d.y} r="6" fill="#dc2626" stroke="#fff" strokeWidth="1.2" />
          <text x={d.x} y={d.y + 2.5} textAnchor="middle" fontSize="7" fill="#fff" fontWeight="700">{previos.length + i + 1}</text>
        </g>
      ))}
    </svg>
  );
}
