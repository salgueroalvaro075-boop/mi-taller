import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { STATUS_LABEL } from '../utils/format';
import type { OrderStatus } from '../types';

interface ConfirmOpts { title?: string; okText?: string; danger?: boolean }
interface UI { toast(m: string, k?: 'ok' | 'err'): void; confirm(m: string, o?: ConfirmOpts): Promise<boolean> }
const Ctx = createContext<UI>(null as any);
export const useUI = () => useContext(Ctx);

export function UIProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; m: string; k: string }[]>([]);
  const [dlg, setDlg] = useState<({ m: string; res: (v: boolean) => void } & ConfirmOpts) | null>(null);
  const n = useRef(0);
  const toast = useCallback((m: string, k: 'ok' | 'err' = 'ok') => {
    const id = ++n.current;
    setToasts((t) => [...t, { id, m, k }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);
  const confirm = useCallback((m: string, o: ConfirmOpts = {}) => new Promise<boolean>((res) => setDlg({ m, res, ...o })), []);
  const close = (v: boolean) => { dlg?.res(v); setDlg(null); };
  return (
    <Ctx.Provider value={{ toast, confirm }}>
      {children}
      <div className="toasts">{toasts.map((t) => <div key={t.id} className={'toast ' + t.k}>{t.m}</div>)}</div>
      {dlg && (
        <div className="overlay" onClick={() => close(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{dlg.title || 'Confirmar'}</h3>
            <p>{dlg.m}</p>
            <div className="row end">
              <button className="btn" onClick={() => close(false)}>Cancelar</button>
              <button className={'btn ' + (dlg.danger ? 'danger' : 'primary')} onClick={() => close(true)}>{dlg.okText || 'Aceptar'}</button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

export const PageHead = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="pagehead"><h1>{title}</h1><div className="row">{children}</div></div>
);
export const Empty = ({ text }: { text: string }) => <div className="empty">{text}</div>;
export const PendingTag = () => <span className="badge warn" title="Pendiente de sincronizar">⏳ pendiente</span>;
export const StatusBadge = ({ s }: { s: OrderStatus }) => (
  <span className={'badge ' + (s === 'en_reparacion' ? 'warn' : s === 'terminado' ? 'info' : 'ok')}>{STATUS_LABEL[s]}</span>
);
export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="field"><span>{label}</span>{children}</label>
);
export function BarChart({ data }: { data: { label: string; value: number; text?: string }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="bars">
      {data.map((d) => (
        <div key={d.label} className="barrow">
          <span className="barlabel">{d.label}</span>
          <div className="bartrack"><div className="barfill" style={{ width: (d.value / max) * 100 + '%' }} /></div>
          <span className="barval">{d.text ?? d.value}</span>
        </div>
      ))}
    </div>
  );
}
