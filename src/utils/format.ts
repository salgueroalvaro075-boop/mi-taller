import type { OrderStatus, PayMethod, WorkOrder } from '../types';

export const uuid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
export const money = (n: number) =>
  'Bs ' + (n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtDateTime = (s: string) => new Date(s).toLocaleString('es-BO', { dateStyle: 'short', timeStyle: 'short' });
export const fmtDate = (s: string) => new Date(s).toLocaleDateString('es-BO');
const p2 = (n: number) => String(n).padStart(2, '0');
export const localDay = (s: string | Date) => {
  const d = new Date(s);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
};
export const weekStart = (day: string) => {
  const d = new Date(day + 'T00:00:00');
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localDay(d);
};
export const monthStartStr = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-01`; };

export const STATUS_LABEL: Record<OrderStatus, string> = {
  en_reparacion: 'En reparación', terminado: 'Terminado', entregado: 'Entregado'
};
export const ITEM_LABEL = { pendiente: 'Pendiente', en_proceso: 'En proceso', terminado: 'Terminado' } as const;
export const METHOD_LABEL: Record<PayMethod, string> = { efectivo: 'Efectivo', transferencia: 'Transferencia', qr: 'QR' };
export const orderCode = (o: Pick<WorkOrder, 'order_number'>) =>
  o.order_number ? `OT-${String(o.order_number).padStart(5, '0')}` : 'OT-(pendiente)';
