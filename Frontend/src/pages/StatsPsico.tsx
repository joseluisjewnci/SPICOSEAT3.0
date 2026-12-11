import { useState } from 'react';
import { BarChart3, Filter, Users, Building2 } from 'lucide-react';
import { api } from '../api';
import type { Indicadores } from '../types';
import { useLoad } from '../hooks';
import { ErrorBox, Field, Loading, SectionHead, Stat } from '../components/ui';

export default function StatsPsico() {
  const [f, setF] = useState({ idProfesional: '', idCoordinacion: '', desde: '', hasta: '' });
  const set = (k: string, v: string) => setF(s => ({ ...s, [k]: v }));
  const { data, loading, error, reload } = useLoad(
    () => api.get<Indicadores>('/indicadores', { idProfesional: f.idProfesional || undefined, idCoordinacion: f.idCoordinacion || undefined, desde: f.desde || undefined, hasta: f.hasta || undefined }),
    [f.idProfesional, f.idCoordinacion, f.desde, f.hasta]
  );

  return (
    <div className="page-stack">
      <div className="panel">
        <SectionHead title="Filtros" sub="Filtre por profesional, coordinaci?n y per?odo. La consistencia num?rica se garantiza desde la vista SQL (RF-008 / PA-04)." />
        <div className="filters-grid">
          <Field label="Profesional">
            <select value={f.idProfesional} onChange={e=>set('idProfesional', e.target.value)}>
              <option value="">Todos</option>
              {(data?.filtros.profesionales || []).map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </Field>
          <Field label="Coordinaci?n">
            <select value={f.idCoordinacion} onChange={e=>set('idCoordinacion', e.target.value)}>
              <option value="">Todas</option>
              {(data?.filtros.coordinaciones || []).map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </Field>
          <Field label="Desde"><input type="date" value={f.desde} onChange={e=>set('desde', e.target.value)} /></Field>
          <Field label="Hasta"><input type="date" value={f.hasta} onChange={e=>set('hasta', e.target.value)} /></Field>
        </div>
        <div style={{marginTop:10}}><button className="btn btn-secondary btn-sm" onClick={() => setF({idProfesional:'',idCoordinacion:'',desde:'',hasta:''})}><Filter size={14}/> Limpiar filtros</button></div>
      </div>

      <ErrorBox error={error} onRetry={() => void reload()} />
      {loading && <Loading />}
      {data && (
        <>
          <div className="stats-grid">
            <Stat label="Total atenciones" value={data.total} detail="En el filtro seleccionado" icon={BarChart3} tone="blue" />
            <Stat label="Profesionales" value={data.profesionales} detail="Con atenciones en el filtro" icon={Users} tone="green" />
            <Stat label="Coordinaciones" value={data.coordinaciones} detail="Con atenciones en el filtro" icon={Building2} tone="amber" />
          </div>

          <div className="two-col">
            <div className="panel">
              <SectionHead title="Por profesional" sub="Conteo de atenciones por responsable." />
              <DataTable rows={data.porProfesional} empty="No hay datos para los filtros seleccionados." />
            </div>
            <div className="panel">
              <SectionHead title="Por coordinaci?n" sub="Conteo de atenciones por coordinaci?n." />
              <DataTable rows={data.porCoordinacion} empty="No hay datos para los filtros seleccionados." />
            </div>
          </div>

          <div className="panel">
            <SectionHead title="Por per?odo (mes)" sub="Tendencia mensual de atenciones." />
            <DataTable rows={data.porPeriodo.map(r => ({ nombre: r.periodo, total: r.total }))} empty="No hay datos para los filtros seleccionados." labelName="Per?odo" />
          </div>
        </>
      )}
    </div>
  );
}

function DataTable({ rows, empty, labelName = 'Nombre' }: { rows: { nombre: string; total: number }[]; empty: string; labelName?: string }) {
  if (!rows.length) return <p className="muted">{empty}</p>;
  const max = Math.max(...rows.map(r => r.total), 1);
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>{labelName}</th><th>Total</th><th style={{width:'40%'}}>Distribuci?n</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>{r.nombre}</td>
              <td><b>{r.total}</b></td>
              <td><div className="bar-track"><div className="bar-fill" style={{width:${(r.total/max)*100}%}} /></div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
