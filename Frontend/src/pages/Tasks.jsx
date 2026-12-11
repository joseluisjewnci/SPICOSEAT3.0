import React, { useState } from 'react';
import { CalendarDays, CircleAlert, Plus } from 'lucide-react';
import { api, errorMessage } from '../api.js';
import { useLoad } from '../hooks.js';
import { Badge, ErrorBox, Loading, Modal, fmtFecha, hoyISO, useToast } from '../ui.jsx';

export default function Tasks({ user }) {
  const notify = useToast();
  const [estado, setEstado] = useState('Pendiente');
  const { data: rows, loading, error, reload } = useLoad(() => api.get('/mesas/tareas', { estado }), [estado]);
  const { data: orgs } = useLoad(() => api.get('/mesas/organizaciones'), []);
  const { data: cat } = useLoad(() => api.get('/mesas/catalogos'), []);
  const [nueva, setNueva] = useState(null);
  const [cerrar, setCerrar] = useState(null);
  const [resultado, setResultado] = useState('');

  const abrirNueva = () => setNueva({ idOrganizacion: orgs?.[0]?.idOrganizacion ?? '', idResponsable: user.id, fechaProgramada: hoyISO(), descripcion: '' });
  const guardar = async (e) => {
    e.preventDefault();
    try {
      await api.post('/mesas/tareas', { ...nueva, idOrganizacion: Number(nueva.idOrganizacion), idResponsable: Number(nueva.idResponsable) });
      setNueva(null); notify('Próximo contacto programado.'); reload();
    } catch (err) { notify(errorMessage(err), true); }
  };
  const cerrarTarea = async (e) => {
    e.preventDefault();
    try { await api.patch(`/mesas/tareas/${cerrar.idTarea}`, { accion: 'cerrar', resultado }); setCerrar(null); setResultado(''); notify('Tarea cerrada y resultado conservado.'); reload(); }
    catch (err) { notify(errorMessage(err), true); }
  };
  const cancelar = async (t) => {
    if (!window.confirm('¿Cancelar este próximo contacto?')) return;
    try { await api.patch(`/mesas/tareas/${t.idTarea}`, { accion: 'cancelar' }); notify('Tarea cancelada.'); reload(); } catch (err) { notify(errorMessage(err), true); }
  };

  return (<>
    <div className="toolbar">
      <div className="toolbar-info" style={{ display: 'flex', gap: 8, alignItems: 'center', flex: 1, color: '#587087', fontSize: 12 }}><CalendarDays size={18} /> Agenda de próximos contactos</div>
      <div className="filter-control"><select value={estado} onChange={(e) => setEstado(e.target.value)}><option value="">Todas</option><option>Pendiente</option><option>Realizada</option><option>Cancelada</option></select></div>
      <button className="btn btn-primary" disabled={!orgs?.length} onClick={abrirNueva}><Plus size={16} /> Programar contacto</button>
    </div>
    <ErrorBox error={error} onRetry={reload} />
    {loading && !rows && <Loading />}
    <div className="task-list">
      {rows?.length === 0 && <div className="no-results panel">No hay tareas para este filtro.</div>}
      {(rows || []).map((t) => (
        <div className={`task-card panel ${t.vencida ? 'overdue' : ''}`} key={t.idTarea}>
          <div className="task-date"><CalendarDays size={18} /><b>{fmtFecha(t.fechaProgramada)}</b></div>
          <div className="grow"><b>{t.organizacion}</b><small>Responsable: {t.responsable}{t.descripcion ? ` · ${t.descripcion}` : ''}</small>
            {t.resultado && <p className="task-result">Resultado: {t.resultado}</p>}</div>
          <div className="task-right">
            {t.vencida && <span className="overdue-label"><CircleAlert size={14} /> Vencida</span>}
            <Badge>{t.estado}</Badge>
            {t.estado === 'Pendiente' && <><button className="btn btn-outline" onClick={() => setCerrar(t)}>Cerrar tarea</button><button className="btn btn-outline" onClick={() => cancelar(t)}>Cancelar</button></>}
          </div>
        </div>))}
    </div>

    {nueva && <Modal title="Programar próximo contacto" onClose={() => setNueva(null)}>
      <form className="modal-form" onSubmit={guardar}>
        <label>Organización<select value={nueva.idOrganizacion} onChange={(e) => setNueva({ ...nueva, idOrganizacion: e.target.value })}>{orgs.map((o) => <option key={o.idOrganizacion} value={o.idOrganizacion}>{o.nombre}</option>)}</select></label>
        <label>Fecha programada<input type="date" min={hoyISO()} value={nueva.fechaProgramada} onChange={(e) => setNueva({ ...nueva, fechaProgramada: e.target.value })} required /></label>
        <label>Responsable<select value={nueva.idResponsable} onChange={(e) => setNueva({ ...nueva, idResponsable: e.target.value })}>{(cat?.responsables || []).map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}</select></label>
        <label>Descripción<textarea rows="3" value={nueva.descripcion} onChange={(e) => setNueva({ ...nueva, descripcion: e.target.value })} /></label>
        <div className="modal-actions"><button type="button" className="btn btn-outline" onClick={() => setNueva(null)}>Cancelar</button><button className="btn btn-primary">Programar</button></div>
      </form></Modal>}

    {cerrar && <Modal title="Cerrar tarea" onClose={() => setCerrar(null)}>
      <form className="modal-form" onSubmit={cerrarTarea}>
        <div className="detail-title"><div><b>{cerrar.organizacion}</b><small>Programada: {fmtFecha(cerrar.fechaProgramada)}</small></div></div>
        <label>Resultado del seguimiento *<textarea rows="4" value={resultado} onChange={(e) => setResultado(e.target.value)} required /></label>
        <div className="modal-actions"><button type="button" className="btn btn-outline" onClick={() => setCerrar(null)}>Cancelar</button><button className="btn btn-primary">Cerrar tarea</button></div>
      </form></Modal>}
  </>);
}
