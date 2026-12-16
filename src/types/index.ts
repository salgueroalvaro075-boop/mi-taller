import type { TableName } from '../storage/db';

export type OrderStatus = 'en_reparacion' | 'terminado' | 'entregado';
export type ItemStatus = 'pendiente' | 'en_proceso' | 'terminado';
export type PayMethod = 'efectivo' | 'transferencia' | 'qr';
export type EventKind = 'creacion' | 'estado' | 'avance' | 'observacion' | 'informe' | 'trabajo' | 'pago';

export interface Client { id: string; name: string; phone: string | null; notes: string | null; created_at: string; updated_at: string }
export interface Truck { id: string; client_id: string; plate: string; brand: string | null; model: string | null; created_at: string; updated_at: string }
export interface WorkOrder {
  id: string; order_number?: number | null; client_id: string; truck_id: string; problem: string;
  status: OrderStatus; final_description: string | null; final_diagnosis: string | null;
  created_by: string; created_at: string; updated_at: string;
}
export interface OrderItem { id: string; order_id: string; description: string; price: number; status: ItemStatus; created_at: string; updated_at: string }
export interface OrderEvent { id: string; order_id: string; kind: EventKind; description: string; user_id: string; created_at: string }
export interface Payment {
  id: string; order_id: string; amount: number; method: PayMethod; status: 'confirmado' | 'anulado';
  paid_at: string; registered_by: string; notes: string | null; void_reason?: string | null; created_at: string;
}
export interface Profile { id: string; email: string; full_name: string; role: 'principal' | 'admin'; is_active: boolean; created_at: string; updated_at: string }
export interface Settings { id: string; name: string; phone: string | null; address: string | null; currency: string; updated_at: string }

export interface OutboxOp {
  id: string; seq: number; table: TableName; op: 'insert' | 'update' | 'delete';
  row_id: string; payload: any; base_updated_at: string | null;
  status: 'pending' | 'error' | 'conflict'; error?: string; created_at: string;
}
