import React, { useState } from 'react';
import { ArrowDownToLine, Building2, Check } from 'lucide-react';
import { api, qs } from '../api.js';
import { useLoad } from '../hooks.js';
import { ErrorBox, Loading, SectionHead, Stat } from '../ui.jsx';
import { Progress } from './StatsPsico.jsx';

export default function StatsMesas() {
  const [f, setF] = useState({ idMesa: '', desde: '', hasta: '' });
  const [applied, setApplied] = useState(f);
  const { data: d, loading, error, reload } = useLoad(() => api.get('/mesas/indicadores', applied), [applied]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const tones = ['blue', 'teal', 'violet', 'amber', 'green'];
  const mesas = d ? [...new Set(d.porMesa.map((r) => r.mesa))] : [];

  return (<>
    <form className="filter-strip" onSubmit={(e) => { e.preventDefault(); setApplied(f); }}>
      <label>Mesa Sectorial<select value={f.idMesa} onChange={set('idMesa')}><option value="">Todas las mesas</option><option value="sin">Sin asignar</option>{d?.filtros.mesas.map((m) => <option key={m.idMesa} value={m.idMesa}>{m.nombre}</option>)}</select></label>
      <label>Registradas desde<input type="date" value={f.desde} onChange={set('desde')} /></label>
      <label>Hasta<input type="date" value={f.hasta} onChange={set('hasta')} /></label>
      <button className="btn btn-primary">Aplicar filtros</button>
    </form>
    <ErrorBox error={error} onRetry={reload} />
    {loading && !d && <Loading />}
    {d && (<>
      <div className="stats-grid">{d.porEstado.map((x, i) => <Stat key={x.estado} label={x.estado} value={x.total} detail="Organizaciones" icon={i === 4 ? Check : Building2} tone={tones[i]} />)}</div>
      <div className="panel"><SectionHead title="Resumen de vinculación" sub={`${d.total} organización(es) en el filtro. Los totales coinciden con el listado exportable.`} />
        <Progress rows={d.porEstado.map((x) => ({ estado: x.estado, total: x.total }))} labelKey="estado" total={d.total} />
        <a className="btn btn-outline" href={`/api/mesas/organizaciones/exportar${qs({ ...applied })}`}><ArrowDownToLine size={16} /> Descargar listado filtrado CSV</a></div>
      <div className="panel table-panel" style={{ marginTop: 15 }}><div className="table-heading"><div><b>Por mesa sectorial</b></div></div>
        <div className="table-wrap"><table><thead><tr><th>MESA</th>{d.porEstado.map((x) => <th key={x.estado}>{x.estado.toUpperCase()}</th>)}</tr></thead>
          <tbody>{mesas.map((m) => <tr key={m}><td><b>{m}</b></td>{d.porEstado.map((x) => <td key={x.estado}>{d.porMesa.find((r) => r.mesa === m && r.estado === x.estado)?.total ?? 0}</td>)}</tr>)}</tbody></table>
          {mesas.length === 0 && <div className="no-results">Sin datos.</div>}</div></div>
    </>)}
  </>);
}
