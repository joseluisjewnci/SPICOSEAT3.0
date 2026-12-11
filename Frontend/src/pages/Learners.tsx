import { useEffect, useState } from 'react';
import { Plus, Search, FileText, Clock } from 'lucide-react';
import { api, errorMessage } from '../api';
import type { Aprendiz, Historial, Usuario } from '../types';
import { useDebounced } from '../hooks';
import { Badge, Empty, ErrorBox, Field, Loading, Modal, SectionHead, fmtFecha, fmtFechaHora, hoyISO, useToast } from '../components/ui';

export default function Learners({ can }: { user: Usuario; can: (p: string) => boolean; go: any }) {
  const notify = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim(), 350);
  const [results, setResults] = useState<Aprendiz[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Aprendiz | null>(null);
  const [historial, setHistorial] = useState<Historial | null>(null);
  const [loadingH, setLoadingH] = useState(false);
  const [errorH, setErrorH] = useState('');

  // seguimiento modal
  const [segFor, setSegFor] = useState<number | null>(null);
  const [segObs, setSegObs] = useState('');
  const [segFecha, setSegFecha] = useState('');
  const [savingSeg, setSavingSeg] = useState(false);

  useEffect(() => {
    if (dq.length < 2) { setResults([]); setError(''); return; }
    let alive = true;
    setLoading(true); setError('');
    api.get<Aprendiz[]>('/aprendices/buscar', { q: dq })
      .then(r => { if (alive) setResults(r); })
      .catch(e => { if (alive) setError(errorMessage(e)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [dq]);

  async function openHistorial(a: Aprendiz) {
    setSelected(a); setHistorial(null); setErrorH(''); setLoadingH(true);
    try {
      const h = await api.get<Historial>(/aprendices//historial);
      setHistorial(h);
    } catch (e) { setErrorH(errorMessage(e)); } finally { setLoadingH(false); }
  }

  async function guardarSeguimiento(e: React.FormEvent) {
    e.preventDefault();
    if (!segFor) return;
    setSavingSeg(true);
    try {
      const body: any = { observaciones: segObs };
      if (segFecha) body.fechaSeguimiento = new Date(segFecha).toISOString();
      await api.post(/atenciones//seguimientos, body);
      notify('Seguimiento registrado correctamente.');
      setSegFor(null); setSegObs(''); setSegFecha('');
      if (selected) await openHistorial(selected);
    } catch (err) { notify(errorMessage(err), true); } finally { setSavingSeg(false); }
  }

  return (
    <div className="page-stack">
      <div className="panel">
        <SectionHead title="Buscar aprendiz" sub="Busque por n?mero de documento o por nombre/apellidos (RF-003 / CU-002)." />
        <div className="search-bar">
          <Search size={18} />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Ej: 12345678 o nombre del aprendiz..." maxLength={100} />
        </div>
        {q.trim().length > 0 && q.trim().length < 2 && <p className="muted" style={{marginTop:10}}>Escriba al menos 2 caracteres.</p>}
        <ErrorBox error={error} />
        {loading && <Loading text="Buscando?" />}
        {!loading && dq.length >= 2 && results.length === 0 && !error && <Empty title="Sin resultados" text="No se encontraron aprendices con ese criterio." />}
        {results.length > 0 && (
          <div className="table-wrap" style={{marginTop:14}}>
            <table className="table">
              <thead><tr><th>Documento</th><th>Aprendiz</th><th>Ficha</th><th>Programa</th><th>Estado</th><th>Atenciones</th><th>?ltima atenci?n</th><th></th></tr></thead>
              <tbody>
                {results.map(a => (
                  <tr key={a.id_aprendiz} className={selected?.id_aprendiz === a.id_aprendiz ? 'row-selected' : ''}>
                    <td>{a.tipo_documento} {a.numero_documento}</td>
                    <td><b>{a.nombres} {a.apellidos}</b></td>
                    <td>{a.ficha || '?'}</td>
                    <td>{a.programa_formacion || '?'}</td>
                    <td><Badge>{a.estado}</Badge></td>
                    <td>{a.total_atenciones ?? 0}</td>
                    <td>{fmtFecha(a.ultima_atencion || undefined)}</td>
                    <td><button className="btn btn-secondary btn-sm" onClick={() => void openHistorial(a)}><FileText size={14}/> Ver historial</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(selected || loadingH || errorH) && (
        <div className="panel">
          <SectionHead
            title={selected ? Historial:   : 'Historial'}
            sub={selected ? ${selected.tipo_documento}  ?  ? Ficha  : undefined}
            action={selected && <button className="btn btn-secondary btn-sm" onClick={() => { setSelected(null); setHistorial(null); }}>Cerrar</button>}
          />
          <ErrorBox error={errorH} />
          {loadingH && <Loading text="Cargando historial consolidado?" />}
          {historial && (
            <div className="history">
              {historial.atenciones.length === 0 && <Empty title="Sin atenciones registradas" text="Este aprendiz no tiene atenciones psicosociales." />}
              {historial.atenciones.map((at) => (
                <article className="history-card" key={at.id_atencion}>
                  <div className="history-card-head">
                    <div>
                      <div className="eyebrow muted">ATENCI?N INICIAL ? {fmtFecha(at.fecha_atencion)}</div>
                      <h3>{at.motivo_consulta}</h3>
                      <p className="muted">Profesional responsable: <b>{at.profesional}</b>{at.coordinacion ?  ? Coordinaci?n:  : ''}</p>
                    </div>
                    {can('PSICO_SEGUIMIENTO_CREAR') && (
                      <button className="btn btn-primary btn-sm" onClick={() => { setSegFor(at.id_atencion); setSegObs(''); setSegFecha(''); }}>
                        <Plus size={14}/> Registrar seguimiento
                      </button>
                    )}
                  </div>
                  <div className="history-block">
                    <span className="label">Observaciones</span>
                    <p className="prewrap">{at.observaciones}</p>
                  </div>
                  <div className="history-followups">
                    <div className="followups-head"><Clock size={15} /> <b>Seguimientos ({at.seguimientos.length})</b> <span className="muted">? orden cronol?gico, inmutables</span></div>
                    {at.seguimientos.length === 0 && <p className="muted" style={{padding:'8px 0'}}>Sin seguimientos registrados.</p>}
                    {at.seguimientos.map(s => (
                      <div className="followup" key={s.id_seguimiento}>
                        <div className="followup-meta">
                          <b>{fmtFechaHora(s.fecha_seguimiento)}</b>
                          <span className="muted"> ? {s.profesional}</span>
                        </div>
                        <p className="prewrap">{s.observaciones}</p>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {segFor && (
        <Modal title="Registrar seguimiento (CU-003)" onClose={() => setSegFor(null)}>
          <form className="form-grid" onSubmit={guardarSeguimiento}>
            <Field label="Fecha y hora (opcional)" hint="Si se deja vac?o, se usa la fecha/hora actual. No puede ser anterior a la atenci?n inicial." >
              <input type="datetime-local" value={segFecha} onChange={e=>setSegFecha(e.target.value)} />
            </Field>
            <div />
            <Field label="Observaciones" full>
              <textarea value={segObs} onChange={e=>setSegObs(e.target.value)} required maxLength={8000} rows={5} placeholder="Describa la sesi?n de seguimiento..." />
            </Field>
            <div className="form-actions full">
              <button type="button" className="btn btn-secondary" onClick={() => setSegFor(null)}>Cancelar</button>
              <button className="btn btn-primary" disabled={savingSeg}>{savingSeg ? 'Guardando?' : 'Guardar seguimiento'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
