import React, { useState } from 'react';
import { BriefcaseBusiness, HeartHandshake, Users } from 'lucide-react';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { ErrorBox, Loading, SectionHead, Stat } from '../ui.jsx';

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export function Bars({ rows, label }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  if (!rows.length) return <div className="no-results">Sin datos para el filtro elegido.</div>;
  return (<>
    <div className="bar-chart">{rows.map((r) => (
      <div className="bar-col" key={r.periodo}><small>{r.total}</small><div className="bar" style={{ height: `${(r.total / max) * 82}%` }} title={`${r.total}`} />
        <small>{MESES[Number(r.periodo.slice(5, 7)) - 1]} {r.periodo.slice(2, 4)}</small></div>))}</div>
    <div className="chart-legend"><span /> {label}</div>
  </>);
}

export function Progress({ rows, labelKey, total }) {
  return <div className="progress-list">{rows.map((r) => (
    <div className="progress-row" key={r[labelKey]}><span>{r[labelKey]}</span>
      <div className="progress-track"><i style={{ width: `${total ? (r.total / total) * 100 : 0}%` }} /></div><b>{r.total}</b></div>))}</div>;
}

export default function StatsPsico() {
  const [f, setF] = useState({ idProfesional: '', idCoordinacion: '', desde: '', hasta: '' });
  const [applied, setApplied] = useState(f);
  const { data: d, loading, error, reload } = useLoad(() => api.get('/psicosocial/indicadores', applied), [applied]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (<>
    <form className="filter-strip" onSubmit={(e) => { e.preventDefault(); setApplied(f); }}>
      <label>Profesional<select value={f.idProfesional} onChange={set('idProfesional')}><option value="">Todos</option>{d?.filtros.profesionales.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
      <label>Coordinación<select value={f.idCoordinacion} onChange={set('idCoordinacion')}><option value="">Todas</option>{d?.filtros.coordinaciones.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
      <label>Desde<input type="date" value={f.desde} onChange={set('desde')} /></label>
      <label>Hasta<input type="date" value={f.hasta} onChange={set('hasta')} /></label>
      <button className="btn btn-primary">Aplicar filtros</button>
    </form>
    <ErrorBox error={error} onRetry={reload} />
    {loading && !d && <Loading />}
    {d && (<>
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }}>
        <Stat label="Total de atenciones" value={d.total} detail="Período seleccionado" icon={HeartHandshake} />
        <Stat label="Profesionales" value={d.profesionales} detail="Con registros" icon={Users} tone="teal" />
        <Stat label="Coordinaciones" value={d.coordinaciones} detail="Con registros" icon={BriefcaseBusiness} tone="violet" />
      </div>
      <div className="panel chart-panel"><SectionHead title="Atenciones por mes" /><Bars rows={d.porPeriodo} label="Atenciones registradas" /></div>
      <div className="bottom-grid" style={{ marginTop: 15 }}>
        <div className="panel"><SectionHead title="Por profesional" /><Progress rows={d.porProfesional} labelKey="nombre" total={d.total} /></div>
        <div className="panel"><SectionHead title="Por coordinación" /><Progress rows={d.porCoordinacion} labelKey="nombre" total={d.total} /></div>
      </div>
    </>)}
  </>);
}
