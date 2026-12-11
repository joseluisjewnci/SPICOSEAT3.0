import React, { useState } from 'react';
import { CircleAlert, Plus } from 'lucide-react';
import { api, errorMessage } from '../api.js';
import { useLoad } from '../hooks.js';
import { Badge, ErrorBox, Loading, Modal, fmtFecha, hoyISO, useToast } from '../ui.jsx';

const plantilla = (org) =>
  `Buen día,\n\nNos comunicamos en representación de la Mesa Sectorial ${org.mesa || '[mesa sectorial]'} para presentar una invitación de acercamiento a ${org.nombre}.\n\nQuedamos atentos a su respuesta.\n\nCordialmente,\nEquipo PSICOSEAT`;

function ComModal({ item, orgs, onClose, onSaved }) {
  const notify = useToast();
  const editable = !item || item.estado === 'Borrador';
  const [f, setF] = useState({
    idOrganizacion: item?.idOrganizacion ?? orgs[0]?.idOrganizacion ?? '',
    asunto: item?.asunto ?? 'Invitación de acercamiento',
    contenido: item?.contenidoBorrador ?? (orgs[0] ? plantilla(orgs[0]) : ''),
    fecha: hoyISO(), canal: 'Correo', cerrar: false,
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const cambiarOrg = (e) => {
    const o = orgs.find((x) => x.idOrganizacion === Number(e.target.value));
    setF({ ...f, idOrganizacion: Number(e.target.value), contenido: plantilla(o) });
  };
  const run = async (fn, msg) => { try { await fn(); notify(msg); onSaved(); } catch (err) { notify(errorMessage(err), true); } };
  const guardar = () => run(() => item
    ? api.patch(`/mesas/comunicaciones/${item.idComunicacion}`, { asunto: f.asunto, contenidoBorrador: f.contenido })
    : api.post('/mesas/comunicaciones', { idOrganizacion: Number(f.idOrganizacion), asunto: f.asunto, contenidoBorrador: f.contenido }), 'Borrador guardado.');

  return (
    <Modal title={item ? 'Comunicación' : 'Nueva comunicación'} onClose={onClose}>
      <div className="modal-form">
        <div className="draft-warning"><CircleAlert size={16} /> PSICOSEAT no envía mensajes: copia el texto y envíalo por tu canal; luego regístralo como realizado.</div>
        <label>Organización<select value={f.idOrganizacion} onChange={cambiarOrg} disabled={!!item}>{orgs.map((o) => <option key={o.idOrganizacion} value={o.idOrganizacion}>{o.nombre}</option>)}</select></label>
        <label>Asunto<input value={f.asunto} onChange={set('asunto')} disabled={!editable} /></label>
        <label>Texto del borrador<textarea rows="9" value={f.contenido} onChange={set('contenido')} disabled={!editable} /></label>
        {item && !editable && <div className="detail-title"><div><b>{item.estado}</b><small>{item.fechaContacto ? `${fmtFecha(item.fechaContacto)} · ${item.canalContacto}` : 'Cerrada sin contacto'}</small></div></div>}
        {editable && f.cerrar && <div className="form-grid two">
          <label>Fecha del contacto *<input type="date" max={hoyISO()} value={f.fecha} onChange={set('fecha')} required /></label>
          <label>Canal *<select value={f.canal} onChange={set('canal')}>{['Correo', 'Teléfono', 'WhatsApp', 'Reunión', 'Otro'].map((c) => <option key={c}>{c}</option>)}</select></label></div>}
        <div className="modal-actions">
          <button className="btn btn-outline" onClick={() => { navigator.clipboard?.writeText(f.contenido); notify('Texto copiado.'); }}>Copiar texto</button>
          {editable && item && <button className="btn btn-outline" onClick={() => window.confirm('¿Cancelar esta comunicación? No podrá modificarse después.') && run(() => api.patch(`/mesas/comunicaciones/${item.idComunicacion}`, { estado: 'Cancelado' }), 'Comunicación cancelada.')}>Cancelar comunicación</button>}
          {editable && item && !f.cerrar && <button className="btn btn-outline" onClick={() => setF({ ...f, cerrar: true })}>Marcar como realizada</button>}
          {editable && item && f.cerrar && <button className="btn btn-primary" onClick={() => run(() => api.patch(`/mesas/comunicaciones/${item.idComunicacion}`, { estado: 'Realizado', fechaContacto: f.fecha, canalContacto: f.canal }), 'Contacto registrado.')}>Confirmar contacto realizado</button>}
          {editable && <button className="btn btn-primary" onClick={guardar}>Guardar borrador</button>}
        </div>
      </div>
    </Modal>
  );
}

export default function Communications() {
  const [estado, setEstado] = useState('');
  const { data: orgs } = useLoad(() => api.get('/mesas/organizaciones'), []);
  const { data: rows, loading, error, reload } = useLoad(() => api.get('/mesas/comunicaciones', { estado }), [estado]);
  const [modal, setModal] = useState(null);
  return (<>
    <div className="toolbar">
      <div className="filter-control"><select value={estado} onChange={(e) => setEstado(e.target.value)}><option value="">Todos los estados</option><option>Borrador</option><option>Realizado</option><option>Cancelado</option></select></div>
      <div style={{ flex: 1 }} />
      <button className="btn btn-primary" disabled={!orgs?.length} onClick={() => setModal('nueva')}><Plus size={16} /> Nueva comunicación</button>
    </div>
    <ErrorBox error={error} onRetry={reload} />
    <div className="table-panel panel"><div className="table-wrap"><table><thead><tr><th>ORGANIZACIÓN</th><th>ASUNTO</th><th>ESTADO</th><th>CONTACTO</th><th>CREADO POR</th><th /></tr></thead>
      <tbody>{(rows || []).map((c) => (<tr key={c.idComunicacion}><td><b>{c.organizacion}</b></td><td>{c.asunto || '—'}</td><td><Badge>{c.estado}</Badge></td>
        <td>{c.fechaContacto ? `${fmtFecha(c.fechaContacto)} · ${c.canalContacto}` : '—'}</td><td>{c.creadoPor}</td>
        <td><button className="btn btn-outline" onClick={() => setModal(c)}>Abrir</button></td></tr>))}</tbody></table>
      {loading && !rows && <Loading />}{rows?.length === 0 && <div className="no-results">No hay comunicaciones.</div>}</div></div>
    {modal && orgs && <ComModal item={modal === 'nueva' ? null : modal} orgs={orgs} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />}
  </>);
}
