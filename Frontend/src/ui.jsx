import React, { createContext, useCallback, useContext, useState } from 'react';
import { Check, CircleAlert, X } from 'lucide-react';

export const hoyISO = () => new Date().toLocaleDateString('sv-SE'); // AAAA-MM-DD en hora local
export const fmtFecha = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—');
export const fmtFechaHora = (s) => (s ? new Date(s).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const statusClass = (s) => String(s).toLowerCase().replaceAll(' ', '-');

export const Badge = ({ children }) => <span className={`badge ${statusClass(children)}`}>{children}</span>;

export const Stat = ({ label, value, detail, icon: Icon, tone = 'blue' }) => (
  <div className="stat-card">
    <div className={`stat-icon ${tone}`}><Icon size={19} /></div>
    <div className="stat-copy"><span>{label}</span><strong>{value ?? '—'}</strong><small>{detail}</small></div>
  </div>
);

export const SectionHead = ({ title, sub, action }) => (
  <div className="section-head"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{action}</div>
);

export const Loading = ({ text = 'Cargando…' }) => <div className="no-results">{text}</div>;
export const ErrorBox = ({ error, onRetry }) => error ? (
  <div className="auth-error" role="alert">{error}{onRetry && <> <button className="text-btn inline" onClick={onRetry}>Reintentar</button></>}</div>
) : null;

export function Modal({ title, onClose, children, wide }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div><span className="eyebrow muted">PSICOSEAT</span><h2>{title}</h2></div>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={19} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [t, setT] = useState(null);
  const notify = useCallback((msg, error = false) => {
    setT({ msg, error });
    window.clearTimeout(notify.timer);
    notify.timer = window.setTimeout(() => setT(null), error ? 5000 : 2800);
  }, []);
  return (
    <ToastCtx.Provider value={notify}>
      {children}
      {t && <div className={`toast ${t.error ? 'toast-error' : ''}`} role="status">{t.error ? <CircleAlert size={17} /> : <Check size={17} />}{t.msg}</div>}
    </ToastCtx.Provider>
  );
}

export const Field = ({ label, children, full }) => <label className={full ? 'full' : ''}>{label}{children}</label>;
