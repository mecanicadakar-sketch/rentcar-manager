import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../context/Data';
import { computeAlerts } from '../lib/logic';
import { Empty } from '../components/ui';

export default function Alerts() {
  const d = useData(); const A = useMemo(() => computeAlerts(d), [d]);
  if (!A.length) return <Empty>No hay alertas. Todo en orden. ✅</Empty>;
  const L = { crit: ['Urgente', 'border-red-600'], warn: ['Atención', 'border-amber-500'], info: ['Informativo', 'border-blue-600'] } as const;
  return (
    <div>{(['crit', 'warn', 'info'] as const).map(n => { const l = A.filter(a => a.nivel === n); return l.length ? (
      <div key={n} className="mb-5"><h3 className="mb-2 font-bold text-navy">{L[n][0]} ({l.length})</h3>
        {l.map((a, i) => <div key={i} className={`mb-2 flex items-center gap-3 rounded-lg border border-l-4 border-slate-200 bg-white px-4 py-3 ${L[n][1]}`}><div className="flex-1"><b className="block text-sm">{a.texto}</b><span className="text-xs text-slate-500">{a.sub}</span></div><Link to={a.to} className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-navy hover:bg-slate-50">Ver</Link></div>)}</div>) : null; })}</div>
  );
}
