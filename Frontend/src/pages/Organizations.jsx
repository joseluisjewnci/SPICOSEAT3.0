import React, { useState } from 'react';
import { ArrowDownToLine, Building2, CircleAlert, Eye, Filter, Plus, Search } from 'lucide-react';
import { api, errorMessage, qs } from '../api.js';
import { useDebounced, useLoad } from '../hooks.js';
import { Badge, ErrorBox, Loading, Modal, fmtFechaHora, useToast } from '../ui.jsx';

const PERTINENCIAS = ['Alta', 'Media', 'Baja'];

function NuevaOrg({ cat, can, onClose, onSaved }) {
  const notify = useToast();
  const [f, setF] = useState({ nombre: '', idTipoEntidad: '', pais: 'Colombia', medioContacto: 'Correo', datoContacto: '', ambito: '', idMesa: '', pertinencia: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const guardar = async (e) => {
    e.preventDefault();
    try {
      await api.post('/mesas/organizaciones', {
        nombre: f.nombre, pais: f.pais, idTipoEntidad: f.idTipoEntidad ? Number(f.idTipoEntidad) : null,
        contacto: { medioContacto: f.medioContacto, datoContacto: f.datoContacto },
        ...(can('MESA_CATEGORIZAR') ? { ambito: f.ambito || null, idMesa: f.idMesa ? Number(f.idMesa) : null, pertinencia: f.pertinencia || null } : {}),
      });
      notify('Organización registrada.'); onSaved();
    } catch (err) { notify(errorMessage(err), true); }
  };
  return (
    <Modal title="Registrar organización" onClose={onClose}>
      <form onSubmit={guardar} className="modal-form">
        <label>Nombre de organización *<input value={f.nombre} onChange={set('nombre')} required /></label>
        <div className="form-grid two">
          <label>Tipo de entidad<select value={f.idTipoEntidad} onChange={set('idTipoEntidad')}><option value="">Sin definir</option>{cat.tiposEntidad.map((t) => <option key={t.idTipoEntidad} value={t.idTipoEntidad}>{t.nombre}</option>)}</select></label>
          <label>País *<input list="paises" value={f.pais} onChange={set('pais')} required /><datalist id="paises">{['Colombia', 'México', 'Perú', 'Ecuador', 'Chile', 'Argentina', 'España'].map((p) => <option key={p} value={p} />)}</datalist></label>
        </div>
        <div className="form-grid two">
          <label>Medio de contacto *<select value={f.medioContacto} onChange={set('medioContacto')}>{cat.medios.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label>Dato de contacto *<input value={f.datoContacto} onChange={set('datoContacto')} required /></label>
        </div>
        {can('MESA_CATEGORIZAR') && <div className="form-grid two">
          <label>Ámbito<select value={f.ambito} onChange={set('ambito')}><option value="">Sin definir</option><option>Nacional</option><option>Internacional</option></select></label>
          <label>Mesa Sectorial<select value={f.idMesa} onChange={set('idMesa')}><option value="">Sin asignar</option>{cat.mesas.map((m) => <option key={m.idMesa} value={m.idMesa}>{m.nombre}</option>)}</select></label>
          <label>Pertinencia<select value={f.pertinencia} onChange={set('pertinencia')}><option value="">Pendiente de definición</option>{PERTINENCIAS.map((p) => <option key={p}>{p}</option>)}</select></label>
        </div>}
        <div className="draft-warning"><CircleAlert size={16} /> No se permiten duplicados con el mismo nombre y país (se ignoran mayúsculas y espacios).</div>
        <div className="modal-actions"><button type="button" className="btn btn-outline" onClick={onClose}>Cancelar</button><button className="btn btn-primary">Guardar organización</button></div>
      </form>
    </Modal>
  );
}

function DetalleOrg({ id, cat, can, onClose, onChanged }) {
  const notify = useToast();
  const { data: o, error, reload } = useLoad(() => api.get(`/mesas/organizaciones/${id}`), [id]);
  const [cls, setCls] = useState(null);
  const [nc, setNc] = useState({ medioContacto: 'Correo', datoContacto: '', nombreContacto: '' });
  const [g, setG] = useState({ tipoGestion: '', observacion: '', estadoResultante: 'Contactada' });
  const c = cls ?? (o && { ambito: o.ambito || '', idMesa: o.idMesa || '', pertinencia: o.pertinencia || '' });

  const run = async (fn, okMsg) => {
    try { await fn(); notify(okMsg); setCls(null); await reload(); onChanged(); } catch (err) { notify(errorMessage(err), true); }
  };

  return (
    <Modal title="Detalle y categorización" onClose={onClose} wide>
      <ErrorBox error={error} />
      {!o && !error && <Loading />}
      {o && (<div className="modal-form">
        <div className="detail-title"><div className="org-symbol"><Building2 /></div>
          <div><b>{o.nombre}</b><small>{o.pais} · {o.tipoEntidad || 'Tipo sin definir'}</small></div><span style={{ marginLeft: 'auto' }}><Badge>{o.estadoVinculacion}</Badge></span></div>

        <div className="modal-section"><h3>Clasificación</h3>
          <div className="inline-form">
            <label>Ámbito<select disabled={!can('MESA_CATEGORIZAR')} value={c.ambito} onChange={(e) => setCls({ ...c, ambito: e.target.value })}><option value="">Sin definir</option><option>Nacional</option><option>Internacional</option></select></label>
            <label>Mesa Sectorial<select disabled={!can('MESA_CATEGORIZAR')} value={c.idMesa} onChange={(e) => setCls({ ...c, idMesa: e.target.value })}><option value="">Sin asignar</option>{cat.mesas.map((m) => <option key={m.idMesa} value={m.idMesa}>{m.nombre}</option>)}</select></label>
            <label>Pertinencia<select disabled={!can('MESA_CATEGORIZAR')} value={c.pertinencia} onChange={(e) => setCls({ ...c, pertinencia: e.target.value })}><option value="">Pendiente de definición</option>{PERTINENCIAS.map((p) => <option key={p}>{p}</option>)}</select></label>
          </div>
          {can('MESA_CATEGORIZAR') && cls && <div className="modal-actions"><button className="btn btn-primary" onClick={() => run(() => api.patch(`/mesas/organizaciones/${id}`, { ambito: c.ambito || null, idMesa: c.idMesa ? Number(c.idMesa) : null, pertinencia: c.pertinencia || null }), 'Clasificación actualizada.')}>Guardar clasificación</button></div>}
        </div>

        <div className="modal-section"><h3>Contactos</h3>
          <div className="mini-list">{o.contactos.map((k) => (
            <div className="mini-row" key={k.idContacto}><div><b>{k.medioContacto}: {k.datoContacto}{k.principal ? ' · principal' : ''}</b><small>{[k.nombreContacto, k.cargo].filter(Boolean).join(' · ') || '—'}</small></div>
              {can('MESA_ORGANIZACION_GESTIONAR') && o.contactos.length > 1 && <button className="btn btn-outline" onClick={() => run(() => api.del(`/mesas/contactos/${k.idContacto}`), 'Contacto eliminado.')}>Quitar</button>}</div>))}</div>
          {can('MESA_ORGANIZACION_GESTIONAR') && <form className="inline-form" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); run(async () => { await api.post(`/mesas/organizaciones/${id}/contactos`, nc); setNc({ medioContacto: 'Correo', datoContacto: '', nombreContacto: '' }); }, 'Contacto agregado.'); }}>
            <label>Medio<select value={nc.medioContacto} onChange={(e) => setNc({ ...nc, medioContacto: e.target.value })}>{cat.medios.map((m) => <option key={m}>{m}</option>)}</select></label>
            <label>Dato *<input value={nc.datoContacto} onChange={(e) => setNc({ ...nc, datoContacto: e.target.value })} required /></label>
            <label className="full">Nombre de la persona (opcional)<input value={nc.nombreContacto} onChange={(e) => setNc({ ...nc, nombreContacto: e.target.value })} /></label>
            <div className="full"><button className="btn btn-outline"><Plus size={15} /> Agregar contacto</button></div></form>}
        </div>

        <div className="modal-section"><h3>Historial de vinculación</h3>
          <div className="mini-list">{o.gestiones.length === 0 && <small>Aún no hay gestiones registradas.</small>}
            {o.gestiones.map((x) => (<div className="mini-row" key={x.idGestion}><div><b>{x.tipoGestion} → {x.estadoResultante}</b><small>{fmtFechaHora(x.fechaGestion)} · {x.responsable}</small><small style={{ color: '#536a7e' }}>{x.observacion}</small></div></div>))}</div>
          {can('MESA_GESTION_REGISTRAR') && <form className="inline-form" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); run(async () => { await api.post(`/mesas/organizaciones/${id}/gestiones`, g); setG({ tipoGestion: '', observacion: '', estadoResultante: g.estadoResultante }); }, 'Gestión registrada.'); }}>
            <label>Tipo de gestión *<input value={g.tipoGestion} onChange={(e) => setG({ ...g, tipoGestion: e.target.value })} placeholder="Llamada, correo, reunión…" required /></label>
            <label>Estado resultante *<select value={g.estadoResultante} onChange={(e) => setG({ ...g, estadoResultante: e.target.value })}>{cat.estados.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label className="full">Observación *<textarea rows="3" value={g.observacion} onChange={(e) => setG({ ...g, observacion: e.target.value })} required /></label>
            <div className="full"><button className="btn btn-primary">Registrar gestión</button></div></form>}
        </div>
      </div>)}
    </Modal>
  );
}

export default function Organizations({ can }) {
  const [q, setQ] = useState(''); const [idMesa, setIdMesa] = useState(''); const [estado, setEstado] = useState('');
  const dq = useDebounced(q);
  const params = { q: dq, idMesa, estado };
  const { data: cat } = useLoad(() => api.get('/mesas/catalogos'), []);
  const { data: rows, loading, error, reload } = useLoad(() => api.get('/mesas/organizaciones', params), [dq, idMesa, estado]);
  const [modal, setModal] = useState(null); // 'nueva' | {id}

  return (<>
    <div className="toolbar">
      <div className="search-box"><Search size={17} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar organización o país…" /></div>
      <div className="filter-control"><Filter size={16} /><select value={idMesa} onChange={(e) => setIdMesa(e.target.value)}><option value="">Todas las mesas</option><option value="sin">Sin asignar</option>{cat?.mesas.map((m) => <option key={m.idMesa} value={m.idMesa}>{m.nombre}</option>)}</select></div>
      <div className="filter-control"><select value={estado} onChange={(e) => setEstado(e.target.value)}><option value="">Todos los estados</option>{cat?.estados.map((s) => <option key={s}>{s}</option>)}</select></div>
      {can('MESA_ORGANIZACION_GESTIONAR') && <button className="btn btn-primary" onClick={() => setModal('nueva')}><Plus size={16} /> Nueva organización</button>}
    </div>
    <ErrorBox error={error} onRetry={reload} />
    <div className="table-panel panel">
      <div className="table-heading"><div><b>Listado de organizaciones</b><small>{rows ? `${rows.length} registro(s) encontrado(s)` : '…'}</small></div>
        <a className="btn btn-outline" href={`/api/mesas/organizaciones/exportar${qs(params)}`}><ArrowDownToLine size={16} /> Exportar CSV</a></div>
      <div className="table-wrap"><table><thead><tr><th>ORGANIZACIÓN</th><th>TIPO / PAÍS</th><th>MESA SECTORIAL</th><th>PERTINENCIA</th><th>ESTADO</th><th /></tr></thead>
        <tbody>{(rows || []).map((p) => (
          <tr key={p.idOrganizacion}><td><b>{p.nombre}</b><small>{p.datoContacto || '—'}</small></td>
            <td>{p.tipoEntidad || '—'}<small>{p.pais}{p.ambito ? ` · ${p.ambito}` : ''}</small></td><td>{p.mesa || 'Sin asignar'}</td>
            <td><Badge>{p.pertinencia || 'Pendiente de definición'}</Badge></td><td><Badge>{p.estadoVinculacion}</Badge></td>
            <td><button className="row-action" aria-label="Ver detalle" onClick={() => setModal({ id: p.idOrganizacion })}><Eye size={16} /></button></td></tr>))}</tbody></table>
        {loading && !rows && <Loading />}
        {rows?.length === 0 && <div className="no-results">No se encontraron organizaciones con esos filtros.</div>}</div>
    </div>
    {modal === 'nueva' && cat && <NuevaOrg cat={cat} can={can} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />}
    {modal?.id && cat && <DetalleOrg id={modal.id} cat={cat} can={can} onClose={() => setModal(null)} onChanged={reload} />}
  </>);
}
