import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export interface TableData { title: string; subtitle?: string; head: string[]; rows: (string | number)[][]; foot?: (string | number)[] }

export function exportPDF(t: TableData, agencia: string, file: string) {
  const doc = new jsPDF({ orientation: t.head.length > 6 ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(15, 39, 71).text(agencia || 'RENTCAR MANAGER', 14, 15);
  doc.setFontSize(12).text(t.title, 14, 23);
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(100);
  if (t.subtitle) doc.text(t.subtitle, 14, 29);
  autoTable(doc, { startY: 33, head: [t.head], body: t.rows.map(r => r.map(String)), foot: t.foot ? [t.foot.map(String)] : undefined, styles: { fontSize: 8.5 }, headStyles: { fillColor: [15, 39, 71] }, footStyles: { fillColor: [243, 245, 249], textColor: [15, 39, 71] }, alternateRowStyles: { fillColor: [248, 250, 252] } });
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8).setTextColor(130).text(`Página ${i} de ${n}`, doc.internal.pageSize.getWidth() - 14, doc.internal.pageSize.getHeight() - 8, { align: 'right' }); }
  doc.save(file + '.pdf');
}
export function exportXLSX(t: TableData, file: string) {
  const ws = XLSX.utils.aoa_to_sheet([[t.title], t.subtitle ? [t.subtitle] : [], t.head, ...t.rows, ...(t.foot ? [t.foot] : [])]);
  ws['!cols'] = t.head.map((h, i) => ({ wch: Math.min(40, Math.max(h.length + 2, ...t.rows.map(r => String(r[i] ?? '').length + 2))) }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Reporte'.slice(0, 31));
  XLSX.writeFile(wb, file + '.xlsx');
}
