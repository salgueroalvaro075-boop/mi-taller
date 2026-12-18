import type { jsPDF } from 'jspdf';
import type { Client, OrderEvent, OrderItem, Payment, Settings, Truck, WorkOrder } from '../types';
import { ITEM_LABEL, METHOD_LABEL, STATUS_LABEL, fmtDateTime, localDay, money, orderCode } from './format';

async function libs() {
  const [{ jsPDF: PDF }, at] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const m: any = at;
  const autoTable = (typeof m.default === 'function' ? m.default : m.default?.default ?? m.autoTable) as typeof at.default;
  return { PDF, autoTable };
}
async function logoData(): Promise<string | null> {
  try {
    const b = await (await fetch('/icons/logo.png')).blob();
    return await new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result as string); f.readAsDataURL(b); });
  } catch { return null; }
}
function header(doc: jsPDF, logo: string | null, s: Settings | null, title: string, sub: string) {
  let x = 14;
  if (logo) { doc.addImage(logo, 'PNG', 14, 10, 20, 20); x = 38; }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(11, 16, 32);
  doc.text(s?.name || 'Taller de Camiones', x, 17);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(100);
  const line = [s?.phone && `Tel: ${s.phone}`, s?.address].filter(Boolean).join('  ·  ');
  if (line) doc.text(line, x, 23);
  doc.setDrawColor(37, 71, 196); doc.setLineWidth(0.6); doc.line(14, 34, 196, 34);
  doc.setTextColor(0); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(title, 14, 44);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(90); doc.text(sub, 14, 50); doc.setTextColor(0);
  return 58;
}
function footer(doc: jsPDF) {
  const n = doc.getNumberOfPages(), w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(130);
    doc.text(`Generado el ${new Date().toLocaleString('es-BO')}`, 14, h - 8);
    doc.text(`Página ${i} de ${n}`, w - 14, h - 8, { align: 'right' });
  }
}
const finalY = (doc: jsPDF) => (doc as any).lastAutoTable.finalY as number;
const HEAD = { fillColor: [11, 16, 32] as [number, number, number], textColor: 255 };

export interface OrderPdfData {
  settings: Settings | null; order: WorkOrder; client?: Client; truck?: Truck; items: OrderItem[];
  events: OrderEvent[]; payments: Payment[]; total: number; paid: number; balance: number;
  locked: boolean; userName(id: string): string;
}

export async function downloadOrderPdf(d: OrderPdfData) {
  const { PDF, autoTable } = await libs();
  const logo = await logoData();
  const doc = new PDF({ unit: 'mm', format: 'a4' });
  const code = orderCode(d.order);
  let y = header(doc, logo, d.settings, `Orden de trabajo ${code}`,
    `Estado: ${STATUS_LABEL[d.order.status]}${d.locked ? ' (cerrada)' : ''}  ·  Fecha: ${fmtDateTime(d.order.created_at)}`);

  autoTable(doc, {
    startY: y, theme: 'plain', styles: { fontSize: 10, cellPadding: 1.5 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 35 } },
    body: [
      ['Cliente', d.client?.name || '—'], ['Teléfono', d.client?.phone || '—'],
      ['Camión', [d.truck?.plate, d.truck?.brand, d.truck?.model].filter(Boolean).join(' ') || '—'],
      ['Registrada por', d.userName(d.order.created_by)]
    ]
  });
  y = finalY(doc) + 6;

  const para = (label: string, text: string | null) => {
    if (y > 262) { doc.addPage(); y = 20; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(label, 14, y); y += 5;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    for (const l of doc.splitTextToSize(text || '—', 182) as string[]) {
      if (y > 280) { doc.addPage(); y = 20; }
      doc.text(l, 14, y); y += 5;
    }
    y += 4;
  };
  para('Problema reportado', d.order.problem);

  autoTable(doc, {
    startY: y, head: [['Trabajo', 'Estado', 'Precio (Bs)']], headStyles: HEAD, styles: { fontSize: 10 },
    body: d.items.map((i) => [i.description, ITEM_LABEL[i.status], money(Number(i.price)).replace('Bs ', '')]),
    columnStyles: { 1: { cellWidth: 30 }, 2: { halign: 'right', cellWidth: 35 } },
    foot: [['', 'Total', money(d.total)], ['', 'Pagado', money(d.paid)], ['', 'Saldo', money(d.balance)]],
    footStyles: { fillColor: [238, 241, 246], textColor: 0, halign: 'right', fontStyle: 'bold' }
  });
  y = finalY(doc) + 8;

  para('Informe final — trabajos realizados', d.order.final_description);
  para('Informe final — diagnóstico / resultado', d.order.final_diagnosis);

  const notes = d.events.filter((e) => e.kind === 'avance' || e.kind === 'observacion').sort((a, b) => a.created_at.localeCompare(b.created_at));
  if (notes.length) {
    if (y > 250) { doc.addPage(); y = 20; }
    autoTable(doc, {
      startY: y, head: [['Fecha', 'Usuario', 'Tipo', 'Detalle']], headStyles: HEAD, styles: { fontSize: 9 },
      body: notes.map((e) => [fmtDateTime(e.created_at), d.userName(e.user_id), e.kind === 'avance' ? 'Avance' : 'Observación', e.description]),
      columnStyles: { 0: { cellWidth: 30 }, 1: { cellWidth: 30 }, 2: { cellWidth: 24 } }
    });
    y = finalY(doc) + 8;
  }
  if (d.payments.length) {
    if (y > 250) { doc.addPage(); y = 20; }
    autoTable(doc, {
      startY: y, head: [['Fecha de pago', 'Método', 'Registró', 'Estado', 'Importe (Bs)']], headStyles: HEAD, styles: { fontSize: 9 },
      body: d.payments.slice().sort((a, b) => a.paid_at.localeCompare(b.paid_at)).map((p) => [
        fmtDateTime(p.paid_at), METHOD_LABEL[p.method], d.userName(p.registered_by), p.status === 'anulado' ? 'Anulado' : 'Confirmado',
        money(Number(p.amount)).replace('Bs ', '')]),
      columnStyles: { 4: { halign: 'right' } }
    });
    y = finalY(doc) + 8;
  }
  if (y > 255) { doc.addPage(); y = 30; }
  y = Math.max(y + 14, 250);
  doc.setDrawColor(120); doc.setLineWidth(0.3);
  doc.line(20, y, 90, y); doc.line(120, y, 190, y);
  doc.setFontSize(9); doc.setTextColor(90);
  doc.text('Firma del cliente', 55, y + 5, { align: 'center' }); doc.text('Firma del taller', 155, y + 5, { align: 'center' });
  footer(doc);
  doc.save(`orden-${code}.pdf`);
}

export interface ListRow { code: string; date: string; client: string; truck: string; status: string; total: number; balance: number }
export async function downloadOrdersListPdf(o: { settings: Settings | null; title: string; subtitle: string; rows: ListRow[] }) {
  const { PDF, autoTable } = await libs();
  const logo = await logoData();
  const doc = new PDF({ unit: 'mm', format: 'a4' });
  const y = header(doc, logo, o.settings, o.title, o.subtitle);
  const total = o.rows.reduce((a, r) => a + r.total, 0), bal = o.rows.reduce((a, r) => a + r.balance, 0);
  autoTable(doc, {
    startY: y, head: [['N°', 'Fecha', 'Cliente', 'Camión', 'Estado', 'Total (Bs)', 'Saldo (Bs)']], headStyles: HEAD, styles: { fontSize: 9 },
    body: o.rows.map((r) => [r.code, r.date, r.client, r.truck, r.status, money(r.total).replace('Bs ', ''), money(r.balance).replace('Bs ', '')]),
    columnStyles: { 5: { halign: 'right' }, 6: { halign: 'right' } },
    foot: [[`${o.rows.length} orden(es)`, '', '', '', 'Totales', money(total).replace('Bs ', ''), money(bal).replace('Bs ', '')]],
    footStyles: { fillColor: [238, 241, 246], textColor: 0, fontStyle: 'bold' }
  });
  footer(doc);
  doc.save(`ordenes-${localDay(new Date())}.pdf`);
}
