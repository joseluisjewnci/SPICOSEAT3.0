import { useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../api';
import type { AuditoriaResp } from '../types';
import { useLoad } from '../hooks';
import { Badge, Empty, ErrorBox, Field, Loading, SectionHead, fmtFechaHora } from '../components/ui';

export default function Audit() {
  const [f, setF] = useState({ accion: '', entidad: '', resultado: '', desde: '', hasta: '', pagina: '1' });
  const set = (k: string, v: string) => setF(s => ({ ...s, [k]: v, ...(k !== 'pagina' ? { pagina: '1' } : {}) }));
  const { data, loading, error, reload } = useLoad(
    () => api.get<AuditoriaResp>('/auditoria', { accion: f.accion || undefined, entidad: f.entidad || undefined, resultado: f.resultado || undefined, desde: f.desde || undefined, hasta: f.hasta || undefined, pagina: f.pagina, porPagina: 25 }),
    [f.accion, f.entidad, f.resultado, f.desde, f.hasta, f.pagina]
  );

  const totalPaginas = data ? Math.max(1, Math.ceil(data.total / data.porPagina)) : 1;

  return (
    <div className="page-stack">
      <div className="panel">
        <SectionHead title="Bit?cora de auditor?a" sub="Eventos inmutables (solo inserci?n). Se registran creaci?n de atenciones/seguimientos, consultas de historial, accesos denegados y gesti?n de usuarios (RF-011, RF-012, RNF-005)." />
        <div className="filters-grid">
          <Field label="Acci?n"><input value={f.accion} onChange={e=>set('accion', e.target.value)} placeholder="Ej: LOGIN, ATENCION_CREAR?" /></Field>
          <Field label="Entidad"><input value={f.entidad} onChange={e=>set('entidad', e.target.value)} placeholder="Ej: usuarios, aprendices?" /></Field>
          <Field label="Resultado">
            <select value={f.resultado} onChange={e=>set('resultado', e.target.value)}>
              <option value="">Todos</option>
              <option value="Exitoso">Exitoso</option>
              <option value="Denegado">Denegado</option>
              <option value="Error">Error</option>
            </select>
          </Field>
          <Field label="Desde"><input type="date" value={f.desde} onChange={e=>set('desde', e.target.value)} /></Field>
          <Field label="Hasta"><input type="date" value={f.hasta} onChange={e=>set('hasta', e.target.value)} /></Field>
        </div>
      </div>

      <div className="panel">
        <ErrorBox error={error} onRetry={() => void reload()} />
        {loading && <Loading />}
        {!loading && data && data.filas.length === 0 && <Empty title="Sin eventos" text="No hay registros para los filtros seleccionados." />}
        {data && data.filas.length > 0 && (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Fecha / hora</th><th>Usuario</th><th>Rol</th><th>Acci?n</th><th>Entidad</th><th>ID</th><th>Resultado</th><th>Detalle</th><th>IP</th></tr></thead>
                <tbody>
                  {data.filas.map(r => (
                    <tr key={r.id}>
                      <td>{fmtFechaHora(r.fecha_hora)}</td>
                      <td>{r.usuario || '?'}</td>
                      <td>{r.rol || '?'}</td>
                      <td><code>{r.accion}</code></td>
                      <td>{r.entidad}</td>
                      <td>{r.id_registro ?? '?'}</td>
                      <td><Badge>{r.resultado}</Badge></td>
                      <td className="muted" style={{maxWidth:260}}>{r.detalle || '?'}</td>
                      <td className="muted">{r.direccion_ip || '?'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <span className="muted">Total: {data.total} eventos ? P?gina {data.pagina} de {totalPaginas}</span>
              <div className="pager-actions">
                <button className="btn btn-secondary btn-sm" disabled={data.pagina <= 1} onClick={()=>set('pagina', String(data.pagina-1))}>Anterior</button>
                <button className="btn btn-secondary btn-sm" disabled={data.pagina >= totalPaginas} onClick={()=>set('pagina', String(data.pagina+1))}>Siguiente</button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
