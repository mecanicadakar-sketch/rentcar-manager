import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Client, Damage, Inspection, Reservation, Settings, Vehicle } from './types';
import { diasAlquiler } from './logic';
import { fmtDT, fmtDate, fmtN, money, todayStr } from './format';
import { DEFAULT_CONTRATO } from './contrato';
import { signedUrl } from './storage';

const NAVY: [number, number, number] = [15, 39, 71];
type Doc = jsPDF & { lastAutoTable?: { finalY: number } };
const finalY = (d: Doc, fallback: number) => d.lastAutoTable?.finalY ?? fallback;

function header(doc: Doc, s: Settings, title: string, sub?: string) {
  const a = s.agencia; const W = doc.internal.pageSize.getWidth();
  doc.setFillColor(...NAVY).rect(0, 0, W, 24, 'F');
  doc.setTextColor(255).setFont('helvetica', 'bold').setFontSize(15).text(a.nombre || 'RENTCAR MANAGER', 14, 11);
  doc.setFont('helvetica', 'normal').setFontSize(8.5).text([a.ruc ? 'RUC ' + a.ruc : '', [a.direccion, a.ciudad].filter(Boolean).join(' - '), [a.telefono, a.email].filter(Boolean).join(' · ')].filter(Boolean).join('   |   '), 14, 18);
  doc.setTextColor(...NAVY).setFont('helvetica', 'bold').setFontSize(13).text(title, W / 2, 35, { align: 'center' });
  if (sub) doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(100).text(sub, W / 2, 40, { align: 'center' });
}
function footer(doc: Doc) {
  const n = doc.getNumberOfPages(); const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(130).text(`Página ${i} de ${n}`, W - 14, H - 8, { align: 'right' }); }
}
const pad = (n: number) => String(n).padStart(6, '0');

/* ================= CONTRATO ================= */
export function contratoPDF(r: Reservation, v: Vehicle, c: Client, s: Settings) {
  const doc: Doc = new jsPDF({ unit: 'mm', format: 'a4' }); const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const a = s.agencia;
  header(doc, s, `CONTRATO DE ALQUILER Nº ${pad(r.numero)}`, 'Emitido el ' + fmtDate(todayStr()));
  const vars: Record<string, string> = {
    agencia_nombre: a.nombre || '', agencia_ruc: a.ruc || '', agencia_direccion: a.direccion || '', agencia_telefono: a.telefono || '', representante: a.representante || '', ciudad: a.ciudad || '',
    fecha_hoy: fmtDate(todayStr()), cliente_nombre: c.nombre, cliente_cedula: c.cedula, cliente_licencia: c.licencia || '-', cliente_licencia_vence: fmtDate(c.lic_vence),
    cliente_telefono: c.telefono || '-', cliente_domicilio: c.direccion || '-', vehiculo: `${v.marca} ${v.modelo} ${v.anio || ''}`.trim(), matricula: v.matricula, chasis: v.chasis || '-', color: v.color || '-',
    fecha_entrega: fmtDT(r.inicio), fecha_devolucion: fmtDT(r.fin), dias: String(diasAlquiler(r)), precio_total: money(r.precio_total, r.moneda), garantia: money(r.garantia_prevista, r.moneda), numero: pad(r.numero),
    km_incluidos: s.politicas?.km_incluidos_dia ? `${fmtN(s.politicas.km_incluidos_dia)} km por día` : 'sin límite', precio_km_extra: s.politicas?.precio_km_extra ? money(s.politicas.precio_km_extra) + ' por km' : 'no aplica'
  };
  let y = 46;
  const box = (title: string, rows: [string, string][]) => {
    autoTable(doc, { startY: y, head: [[{ content: title, colSpan: 4, styles: { halign: 'left' } }]], body: rows.reduce<string[][]>((acc, row, i) => { if (i % 2 === 0) acc.push([row[0], row[1]]); else acc[acc.length - 1].push(row[0], row[1]); return acc; }, []).map(x => (x.length === 2 ? [...x, '', ''] : x)),
      theme: 'grid', styles: { fontSize: 8.5, cellPadding: 1.8 }, headStyles: { fillColor: NAVY }, columnStyles: { 0: { fontStyle: 'bold', fillColor: [243, 245, 249], cellWidth: 30 }, 2: { fontStyle: 'bold', fillColor: [243, 245, 249], cellWidth: 30 } }, margin: { left: 14, right: 14 } });
    y = finalY(doc, y) + 4;
  };
  box('ARRENDATARIO (CLIENTE)', [['Nombre', c.nombre], ['Cédula', c.cedula], ['Licencia', c.licencia || '-'], ['Vence', fmtDate(c.lic_vence) || '-'], ['Teléfono', c.telefono || '-'], ['Domicilio', c.direccion || '-']]);
  box('VEHÍCULO', [['Vehículo', vars.vehiculo], ['Matrícula', v.matricula], ['Color', v.color || '-'], ['Chasis', v.chasis || '-'], ['Km de salida', r.checkout ? fmtN(r.checkout.km) : fmtN(v.km)], ['Combustible', r.checkout?.combustible || '-']]);
  box('PLAZO Y CONDICIONES ECONÓMICAS', [['Entrega', fmtDT(r.inicio)], ['Devolución', fmtDT(r.fin)], ['Días', vars.dias], ['Moneda', r.moneda], ['Precio total', money(r.precio_total, r.moneda)], ['Garantía', money(r.garantia_prevista, r.moneda)]]);

  const tpl = (s.contrato_plantilla?.trim() || DEFAULT_CONTRATO).replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');
  const ensure = (h: number) => { if (y + h > H - 20) { doc.addPage(); y = 20; } };
  doc.setTextColor(30);
  tpl.split(/\n\s*\n/).forEach(par => {
    const p = par.trim(); if (!p) return;
    if (p.startsWith('# ')) return; // el título ya está en el encabezado
    doc.setFont('helvetica', 'normal').setFontSize(9.2);
    const lines = doc.splitTextToSize(p, W - 28) as string[]; ensure(lines.length * 4.3 + 3);
    const m = p.match(/^([A-ZÁÉÍÓÚÑ]+ – [A-ZÁÉÍÓÚÑ ]+:)/);
    if (m) { doc.setFont('helvetica', 'bold'); doc.text(m[1], 14, y); const wlead = doc.getTextWidth(m[1] + ' '); doc.setFont('helvetica', 'normal'); const rest = doc.splitTextToSize(' '.repeat(Math.ceil(wlead / doc.getTextWidth(' '))) + p.slice(m[1].length).trim(), W - 28) as string[]; doc.text(rest, 14, y); }
    else doc.text(lines, 14, y);
    y += lines.length * 4.3 + 3;
  });
  ensure(46); y += 12;
  const sig = r.checkout?.firma; const colW = (W - 28 - 20) / 2;
  if (sig) { try { doc.addImage(sig, 'PNG', 14 + 10, y - 20, 50, 15); } catch { /* firma inválida */ } }
  doc.setDrawColor(80).line(14, y, 14 + colW, y).line(W - 14 - colW, y, W - 14, y);
  doc.setFontSize(8.5).setFont('helvetica', 'bold').text('EL ARRENDATARIO', 14 + colW / 2, y + 5, { align: 'center' }).text('EL ARRENDADOR', W - 14 - colW / 2, y + 5, { align: 'center' });
  doc.setFont('helvetica', 'normal').text([c.nombre, 'C.I. ' + c.cedula], 14 + colW / 2, y + 10, { align: 'center' }).text([a.representante || a.nombre || '', a.ruc ? 'RUC ' + a.ruc : ''], W - 14 - colW / 2, y + 10, { align: 'center' });
  footer(doc); doc.save(`Contrato-${pad(r.numero)}-${v.matricula.replace(/\s/g, '')}.pdf`);
}

/* ================= INFORME DE ENTREGA Y RECEPCIÓN ================= */
async function toDataUrl(path: string): Promise<string | null> {
  try { const u = await signedUrl('inspecciones', path); if (!u) return null; const b = await (await fetch(u)).blob(); return await new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result as string); f.readAsDataURL(b); }); } catch { return null; }
}
function drawCar(doc: Doc, x: number, y: number, w: number, previos: Damage[], danos: Damage[]) {
  const h = w * 2; const sx = (v: number) => x + (v / 100) * w, sy = (v: number) => y + (v / 200) * h;
  doc.setDrawColor(...NAVY).setFillColor(255, 255, 255).roundedRect(sx(18), sy(12), w * 0.64, h * 0.88, 6, 6, 'FD');
  doc.setFillColor(219, 228, 240).rect(sx(28), sy(52), w * 0.44, h * 0.12, 'F').rect(sx(28), sy(132), w * 0.44, h * 0.1, 'F');
  [...previos.map(d => ({ d, c: [245, 158, 11] })), ...danos.map(d => ({ d, c: [220, 38, 38] }))].forEach(({ d, c }, i) => { doc.setFillColor(c[0], c[1], c[2]).circle(sx(d.x), sy(d.y), 2.2, 'F'); doc.setTextColor(255).setFontSize(6).text(String(i + 1), sx(d.x), sy(d.y) + 0.8, { align: 'center' }); });
}
export async function inspeccionPDF(r: Reservation, v: Vehicle, c: Client | undefined, s: Settings) {
  const doc: Doc = new jsPDF({ unit: 'mm', format: 'a4' }); const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const o = r.checkout, i = r.checkin;
  header(doc, s, `INFORME DE ENTREGA Y RECEPCIÓN – Alquiler Nº ${pad(r.numero)}`, `${v.marca} ${v.modelo} · ${v.matricula} · ${c?.nombre || r.solicitante?.nombre || ''}`);
  const rec = o && i ? i.km - o.km : null;
  const row = (l: string, f: (x: Inspection) => string): string[] => [l, o ? f(o) : '-', i ? f(i) : '-'];
  autoTable(doc, { startY: 46, head: [['', 'SALIDA (Check-out)', 'DEVOLUCIÓN (Check-in)']], theme: 'grid', styles: { fontSize: 9 }, headStyles: { fillColor: NAVY }, columnStyles: { 0: { fontStyle: 'bold', fillColor: [243, 245, 249], cellWidth: 42 } },
    body: [row('Fecha y hora', x => fmtDT(x.fecha)), row('Kilometraje', x => fmtN(x.km) + ' km'), row('Combustible', x => x.combustible), row('Estado exterior', x => x.exterior), row('Estado interior', x => x.interior), row('Observaciones', x => x.obs || '-'),
      ['Kilómetros recorridos', rec !== null ? fmtN(rec) + ' km' : '-', ''], ['Multas / gastos adicionales', '', i?.multas ? `${money(i.multas, r.moneda)} ${i.multas_desc ? '(' + i.multas_desc + ')' : ''}` : '-']], margin: { left: 14, right: 14 } });
  let y = finalY(doc, 100) + 8;
  const nuevos = (i?.danos || []).filter(d => d.nuevo);
  doc.setTextColor(...NAVY).setFont('helvetica', 'bold').setFontSize(10).text('Comparación de daños', 14, y);
  y += 3;
  drawCar(doc, 20, y, 30, o?.danos || [], []); drawCar(doc, 85, y, 30, o?.danos || [], nuevos);
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(90).text('Salida (naranja = daños existentes)', 35, y + 64, { align: 'center' }).text('Devolución (rojo = daños nuevos)', 100, y + 64, { align: 'center' });
  y += 70;
  const listD = (t: string, arr: Damage[], off = 0) => arr.length ? [[t, arr.map((d, k) => `${off + k + 1}. ${d.tipo}${d.nota ? ' – ' + d.nota : ''}`).join('\n')]] : [[t, 'Sin daños registrados']];
  autoTable(doc, { startY: y, theme: 'grid', styles: { fontSize: 8.5 }, columnStyles: { 0: { fontStyle: 'bold', fillColor: [243, 245, 249], cellWidth: 42 } }, body: [...listD('Daños en la salida', o?.danos || []), ...(i ? listD('Daños NUEVOS en la devolución', nuevos, (o?.danos || []).length) : [])], margin: { left: 14, right: 14 } });
  y = finalY(doc, y) + 6;
  const photos: { d: string; l: string }[] = [];
  for (const [lbl, ins] of [['Salida', o], ['Devolución', i]] as const) for (const p of (ins?.fotos || []).slice(0, 4)) { const d = await toDataUrl(p); if (d) photos.push({ d, l: lbl }); }
  if (photos.length) {
    if (y + 40 > H - 40) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(...NAVY).text('Fotografías', 14, y); y += 3;
    photos.forEach((p, k) => { const col = k % 4; if (col === 0 && k > 0) y += 36; if (y + 36 > H - 40) { doc.addPage(); y = 20; } try { doc.addImage(p.d, 'JPEG', 14 + col * 46, y, 43, 32); doc.setFontSize(7).setTextColor(90).text(p.l, 14 + col * 46, y + 35); } catch { /* imagen */ } });
    y += 40;
  }
  if (y > H - 42) { doc.addPage(); y = 24; } y = Math.max(y, H - 48);
  const colW = (W - 28 - 16) / 2; doc.setDrawColor(80);
  [[o?.firma, 14, 'Cliente – entrega'], [i?.firma, W - 14 - colW, 'Cliente – devolución']].forEach(([f, x, l]) => { if (f) { try { doc.addImage(f as string, 'PNG', (x as number) + 5, y - 17, 45, 14); } catch { /* firma */ } } doc.line(x as number, y, (x as number) + colW, y); doc.setFontSize(8.5).setTextColor(60).text(String(l), (x as number) + colW / 2, y + 5, { align: 'center' }); });
  footer(doc); doc.save(`Informe-entrega-recepcion-${pad(r.numero)}.pdf`);
}
