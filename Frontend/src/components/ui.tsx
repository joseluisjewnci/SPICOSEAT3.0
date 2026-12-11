import React, { createContext, useCallback, useContext, useState } from 'react';
import { Check, CircleAlert, X } from 'lucide-react';

export const hoyISO = () => new Date().toLocaleDateString('sv-SE');
export const fmtFecha = (s?: string | null) => (s ? ${s.slice(8, 10)}// : '?');
export const fmtFechaHora = (s?: string | null) => (s ? new Date(s).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : '?');
const slug = (s: string) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll(' ', '-');

export const Badge = ({ children }: { children: string }) => <span className={adge }>{children}</span>;

export function Stat({ label, value, detail, icon: Icon, tone = 'blue' }: { label: string; value: string | number; detail?: string; icon: React.ElementType; tone?: string }) {
  return (
    <div className="stat-card">
      <div className={stat-icon }><Icon size={19} /></div>
      <div className="stat-copy"><span>{label}</span><strong>{value ?? '?'}</strong>{detail && <small>{detail}</small>}</div>
    </div>
  );
}

export const SectionHead = ({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) => (
  <div className="section-head"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{action}</div>
);

export const Loading = ({ text = 'Cargando?' }: { text?: string }) => <div className="no-results">{text}</div>;
export const ErrorBox = ({ error, onRetry }: { error: string; onRetry?: () => void }) => error ? (
  <div className="auth-error" role="alert">{error}{onRetry && <> <button className="text-btn inline" onClick={onRetry}>Reintentar</button></>}</div>
) : null;
export const Empty = ({ title, text }: { title: string; text?: string }) => (
  <div className="empty-state"><h3>{title}</h3>{text && <p>{text}</p>}</div>
);

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={modal } role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div><span className="eyebrow muted">PSICOSEAT</span><h2>{title}</h2></div>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={19} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

type Notify = (msg: string, error?: boolean) => void;
const ToastCtx = createContext<Notify>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [t, setT] = useState<{ msg: string; error: boolean } | null>(null);
  const notify = useCallback<Notify>((msg, error = false) => {
    setT({ msg, error });
    window.clearTimeout((notify as any)._t);
    (notify as any)._t = window.setTimeout(() => setT(null), error ? 5000 : 2800);
  }, []);
  return (
    <ToastCtx.Provider value={notify}>
      {children}
      {t && <div className={	oast } role="status">{t.error ? <CircleAlert size={17} /> : <Check size={17} />}{t.msg}</div>}
    </ToastCtx.Provider>
  );
}

export const Field = ({ label, children, full, hint }: { label: string; children: React.ReactNode; full?: boolean; hint?: string }) => (
  <label className={full ? 'full' : ''}>{label}{children}{hint && <small className="field-hint">{hint}</small>}</label>
);
