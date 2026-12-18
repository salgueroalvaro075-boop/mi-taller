import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../lib/auth';
import { insertRow, logEvent } from '../services/data';
import { METHOD_LABEL, money, nowIso, uuid } from '../utils/format';
import type { PayMethod } from '../types';
import { useUI } from './ui';

export default function PaymentForm({ orderId, balance, onDone }: { orderId: string; balance: number; onDone?: () => void }) {
  const { profile } = useAuth();
  const { toast } = useUI();
  const [amount, setAmount] = useState(balance > 0 ? balance.toFixed(2) : '');
  // El importe sugerido siempre es el saldo total pendiente (se puede editar)
  useEffect(() => { setAmount(balance > 0.004 ? balance.toFixed(2) : ''); }, [orderId, balance]);
  const [method, setMethod] = useState<PayMethod>('efectivo');
  const [notes, setNotes] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const a = Math.round(parseFloat(amount) * 100) / 100;
    if (!(a > 0)) return toast('Ingrese un importe válido', 'err');
    if (a > balance + 0.004) return toast(`El pago supera el saldo pendiente (${money(balance)})`, 'err');
    const now = nowIso();
    await insertRow('payments', {
      id: uuid(), order_id: orderId, amount: a, method, status: 'confirmado', paid_at: now,
      registered_by: profile!.id, notes: notes.trim() || null, created_at: now
    });
    await logEvent(orderId, 'pago', `Pago registrado: ${money(a)} (${METHOD_LABEL[method]})`, profile!.id);
    toast('Pago registrado'); setNotes(''); onDone?.();
  };
  if (balance <= 0.004) return <p className="muted">La orden no tiene saldo pendiente.</p>;
  return (
    <form className="form" onSubmit={submit}>
      <label className="field"><span>Importe (Bs) — saldo {money(balance)}</span>
        <input type="number" step="0.01" min="0" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <label className="field"><span>Método</span><select value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
        {(Object.keys(METHOD_LABEL) as PayMethod[]).map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</select></label>
      <label className="field full"><span>Nota (opcional)</span><input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <div className="full row end">
        <button type="button" className="btn" onClick={() => setAmount(balance.toFixed(2))}>Usar total pendiente</button>
        <button className="btn primary">Registrar pago</button></div>
    </form>
  );
}
