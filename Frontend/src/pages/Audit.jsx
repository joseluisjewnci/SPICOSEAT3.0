import React, { useState } from 'react';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { Badge, ErrorBox, Loading, fmtFechaHora } from '../ui.jsx';

export default function Audit() {
  const [f, setF] = useState({ accion: '', entidad: '', resultado: '', desde: '', hasta: '' });
  const [applied, setApplied] = useState(f);
  const [pagina, setPagina] = useState(1);
  const { data: d, loading, error, reload } = useLoad(() => api.get('/auditoria', { ...applied, pagina, porPagina: 25 }), [applied, pagina]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const paginas = d ? Math.max(1, Math.ceil(d.total / d.porPagina)) : 1;
  return (<>
    <form className="filter-strip" onSubmit={(e) => { e.preventDefault(); setPagina(1); setApplied(f); }}>
      <label>Acción<input value={f.accion} onChange={set('accion')} placeholder="LOGIN, ATENCION_CREAR…" /></label>
      <label>Entidad<input value={f.entidad} onChange={set('entidad')} placeholder="organizaciones…" /></label>
      <label>Resultado<select value={f.resultado} onChange={set('resultado')}><option value="">Todos</option><option>Exitoso</option><option>Denegado</option><option>Error</option></select></label>
      <label>Desde<input type="date" value={f.desde} onChange={set('desde')} /></label>
      <label>Hasta<input type="date" value={f.hasta} onChange={set('hasta')} /></label>
      <button className="btn btn-primary">Filtrar</button>
    </form>
    <ErrorBox error={error} onRetry={reload} />
    <div className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>FECHA Y HORA</th><th>USUARIO</th><th>ACCIÓN</th><th>ENTIDAD</th><th>RESULTADO</th><th>DETALLE</th><th>IP</th></tr></thead>
      <tbody>{(d?.filas || []).map((a) => (<tr key={a.id}><td>{fmtFechaHora(a.fechaHora)}</td><td><b>{a.usuario || 'Anónimo'}</b><small>{a.rol || '—'}</small></td><td>{a.accion}</td>
        <td>{a.entidad}{a.idRegistro ? ` #${a.idRegistro}` : ''}</td><td><Badge>{a.resultado}</Badge></td><td>{a.detalle || '—'}</td><td>{a.direccionIp || '—'}</td></tr>))}</tbody></table>
      {loading && !d && <Loading />}{d?.filas.length === 0 && <div className="no-results">Sin eventos para el filtro.</div>}</div>
      <div className="pager"><span>{d?.total ?? 0} evento(s) · página {pagina} de {paginas}</span>
        <div><button className="btn btn-outline" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</button><button className="btn btn-outline" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Siguiente</button></div></div></div>
  </>);
}
