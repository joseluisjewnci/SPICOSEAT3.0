import React, { useState } from 'react';
import { Check, LockKeyhole, ShieldCheck } from 'lucide-react';
import { api, errorMessage } from '../api.js';
import { useLoad } from '../hooks.js';
import { SectionHead, hoyISO, useToast } from '../ui.jsx';

const vacio = () => ({ tipoDocumento: 'CC', numeroDocumento: '', nombres: '', apellidos: '', idCoordinacion: '', fechaAtencion: hoyISO(), motivoConsulta: '', observaciones: '' });

export default function Attention() {
  const notify = useToast();
  const { data: coords } = useLoad(() => api.get('/psicosocial/coordinaciones'), []);
  const [f, setF] = useState(vacio());
  const [existente, setExistente] = useState(false);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const buscar = async () => {
    const doc = f.numeroDocumento.trim();
    if (!doc) return;
    try {
      const a = await api.get(`/psicosocial/aprendices/documento/${encodeURIComponent(doc)}`);
      if (a) { setExistente(true); setF((x) => ({ ...x, tipoDocumento: a.tipoDocumento, nombres: a.nombres, apellidos: a.apellidos })); }
      else setExistente(false);
    } catch { /* el envío validará */ }
  };

  const guardar = async (e) => {
    e.preventDefault(); setBusy(true); setSaved(null);
    try {
      const r = await api.post('/psicosocial/atenciones', {
        aprendiz: { tipoDocumento: f.tipoDocumento, numeroDocumento: f.numeroDocumento.trim(), nombres: f.nombres, apellidos: f.apellidos },
        idCoordinacion: f.idCoordinacion ? Number(f.idCoordinacion) : null,
        fechaAtencion: f.fechaAtencion, motivoConsulta: f.motivoConsulta, observaciones: f.observaciones,
      });
      setSaved(r); setF(vacio()); setExistente(false); notify('Atención registrada.');
    } catch (err) { notify(errorMessage(err), true); } finally { setBusy(false); }
  };

  return (<>
    <div className="privacy-banner"><LockKeyhole size={18} /><div><b>Información confidencial</b><span>Los datos de atención solo son visibles para perfiles autorizados del Módulo A y cada acceso queda auditado.</span></div></div>
    <div className="panel form-panel">
      <SectionHead title="Datos de la atención" sub="Los campos marcados con * son obligatorios." />
      <form onSubmit={guardar}>
        <div className="form-grid">
          <label>Tipo de documento *<select value={f.tipoDocumento} onChange={set('tipoDocumento')} disabled={existente}>{['CC', 'TI', 'CE', 'PPT', 'PEP', 'Pasaporte', 'RC'].map((t) => <option key={t}>{t}</option>)}</select></label>
          <label>Documento del aprendiz *<input value={f.numeroDocumento} onChange={(e) => { setF({ ...f, numeroDocumento: e.target.value }); setExistente(false); }} onBlur={buscar} required /><small>Si ya está registrado, sus datos se completan solos.</small></label>
          <label>Nombres *<input value={f.nombres} onChange={set('nombres')} disabled={existente} required /></label>
          <label>Apellidos *<input value={f.apellidos} onChange={set('apellidos')} disabled={existente} required /></label>
          <label>Fecha de atención *<input type="date" value={f.fechaAtencion} max={hoyISO()} onChange={set('fechaAtencion')} required /></label>
          <label>Coordinación<select value={f.idCoordinacion} onChange={set('idCoordinacion')}><option value="">Sin coordinación</option>{(coords || []).map((c) => <option key={c.idCoordinacion} value={c.idCoordinacion}>{c.nombre}</option>)}</select></label>
          <label className="full">Motivo de consulta *<textarea rows="3" value={f.motivoConsulta} onChange={set('motivoConsulta')} required /></label>
          <label className="full">Observaciones *<textarea rows="5" value={f.observaciones} onChange={set('observaciones')} required /></label>
        </div>
        <div className="form-actions">
          <span><ShieldCheck size={15} /> El profesional responsable es tu usuario autenticado.</span>
          <button className="btn btn-primary" disabled={busy}><Check size={16} /> {busy ? 'Guardando…' : 'Guardar atención'}</button>
        </div>
      </form>
      {saved && <div className="success-inline"><Check size={17} /> Atención #{saved.idAtencion} guardada{saved.aprendizCreado ? ' (aprendiz nuevo registrado)' : ''}.</div>}
    </div>
  </>);
}
