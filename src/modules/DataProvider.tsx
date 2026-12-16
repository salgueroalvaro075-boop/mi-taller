import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getAll, onChange } from '../storage/db';
import type { Client, OrderEvent, OrderItem, Payment, Profile, Settings, Truck, WorkOrder } from '../types';

export interface Summary { total: number; paid: number; balance: number }
interface DataCtx {
  loaded: boolean;
  clients: Client[]; trucks: Truck[]; orders: WorkOrder[]; items: OrderItem[];
  events: OrderEvent[]; payments: Payment[]; profiles: Profile[]; settings: Settings | null;
  clientMap: Map<string, Client>; truckMap: Map<string, Truck>; orderMap: Map<string, WorkOrder>;
  summary: Map<string, Summary>; debtByClient: Map<string, number>;
  userName(id: string): string;
}
const Ctx = createContext<DataCtx>(null as any);
export const useData = () => useContext(Ctx);

export function DataProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState({
    loaded: false, clients: [] as Client[], trucks: [] as Truck[], orders: [] as WorkOrder[], items: [] as OrderItem[],
    events: [] as OrderEvent[], payments: [] as Payment[], profiles: [] as Profile[], settings: null as Settings | null
  });
  const load = useCallback(async () => {
    const [clients, trucks, orders, items, events, payments, profiles, st] = await Promise.all([
      getAll<Client>('clients'), getAll<Truck>('trucks'), getAll<WorkOrder>('work_orders'), getAll<OrderItem>('work_order_items'),
      getAll<OrderEvent>('work_order_events'), getAll<Payment>('payments'), getAll<Profile>('profiles'), getAll<Settings>('workshop_settings')
    ]);
    setS({ loaded: true, clients, trucks, orders, items, events, payments, profiles, settings: st[0] || null });
  }, []);
  useEffect(() => { load(); return onChange(load); }, [load]);

  const value = useMemo<DataCtx>(() => {
    const clientMap = new Map(s.clients.map((c) => [c.id, c]));
    const truckMap = new Map(s.trucks.map((c) => [c.id, c]));
    const orderMap = new Map(s.orders.map((c) => [c.id, c]));
    const profileMap = new Map(s.profiles.map((c) => [c.id, c]));
    const summary = new Map<string, Summary>();
    for (const o of s.orders) summary.set(o.id, { total: 0, paid: 0, balance: 0 });
    for (const i of s.items) { const x = summary.get(i.order_id); if (x) x.total += Number(i.price); }
    for (const p of s.payments) if (p.status === 'confirmado') { const x = summary.get(p.order_id); if (x) x.paid += Number(p.amount); }
    const debtByClient = new Map<string, number>();
    for (const o of s.orders) {
      const x = summary.get(o.id)!; x.balance = Math.max(0, x.total - x.paid);
      if (x.balance > 0.004) debtByClient.set(o.client_id, (debtByClient.get(o.client_id) || 0) + x.balance);
    }
    return { ...s, clientMap, truckMap, orderMap, summary, debtByClient,
      userName: (id: string) => profileMap.get(id)?.full_name || profileMap.get(id)?.email || 'Usuario' };
  }, [s]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
