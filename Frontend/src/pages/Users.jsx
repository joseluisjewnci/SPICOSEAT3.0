import React, { useState } from 'react';
import { Check, HeartHandshake, Plus, ShieldCheck, ChartNoAxesCombined } from 'lucide-react';
import { api, errorMessage } from '../api.js';
import { useLoad } from '../hooks.js';
import { Badge, ErrorBox, Loading, Modal, SectionHead, fmtFechaHora, useToast } from '../ui.jsx';

const icono = (n) => (n === 'Administrador' ? <ShieldCheck /> : n === 'Coordinador' ? <ChartNoAxesCombined /> : <HeartHandshake />);

function UserModal({ user, roles, selfId, onClose, onSaved }) {
  const notify = useToast();
  const [f, setF] = useState(user
    ? { nombres: user.nombres, apellidos: user.apellidos, correo: user.correo, idRol: user.idRol, activo: user.activo, password: '' }
    : { nombres: '', apellidos: '', tipoDocumento: 'CC', numeroDocumento: '', correo: '', idRol: roles[0].idRol, password: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const esYo = user?.id === selfId;
  const guardar = async (e) => {
    e.preventDefault();
    try {
      if (user) {
        const { password, ...resto } = f;
        await api.patch(`/usuarios/${user.id}`, { ...resto, idRol: Number(f.idRol), ...(password ? { password } : {}) });
      } else await api.post('/usuarios', { ...f, idRol: Number(f.idRol) });
      notify(user ? 'Usuario actualizado.' : 'Usuario creado.'); onSaved();
    } catch (err) { notify(errorMessage(err), true); }
  };
  return (
    <Modal title={user ? 'Editar usuario' : 'Nuevo usuario'} onClose={onClose}>
      <form className="modal-form" onSubmit={guardar}>
        <div className="form-grid two"><label>Nombres *<input value={f.nombres} onChange={set('nombres')} required /></label><label>Apellidos *<input value={f.apellidos} onChange={set('apellidos')} required /></label></div>
        {!user && <div className="form-grid two"><label>Tipo de documento<select value={f.tipoDocumento} onChange={set('tipoDocumento')}>{['CC', 'CE', 'Pasaporte', 'TI', 'PPT'].map((t) => <option key={t}>{t}</option>)}</select></label><label>Número de documento *<input value={f.numeroDocumento} onChange={set('numeroDocumento')} required /></label></div>}
        <label>Correo electrónico *<input type="email" value={f.correo} onChange={set('correo')} required /></label>
        <label>Rol<select value={f.idRol} onChange={set('idRol')} disabled={esYo}>{roles.map((r) => <option key={r.idRol} value={r.idRol}>{r.nombre}</option>)}</select></label>
        <label>{user ? 'Nueva contraseña (dejar vacío para no cambiarla)' : 'Contraseña inicial *'}<input type="password" autoComplete="new-password" minLength={8} value={f.password} onChange={set('password')} required={!user} /></label>
        {user && <label className="check-row"><input type="checkbox" checked={f.activo} disabled={esYo} onChange={(e) => setF({ ...f, activo: e.target.checked })} /> Cuenta activa</label>}
        <div className="modal-actions"><button type="button" className="btn btn-outline" onClick={onClose}>Cancelar</button><button className="btn btn-primary">Guardar</button></div>
      </form>
    </Modal>
  );
}

export default function Users({ user: yo }) {
  const { data: users, loading, error, reload } = useLoad(() => api.get('/usuarios'), []);
  const { data: roles } = useLoad(() => api.get('/usuarios/roles'), []);
  const [modal, setModal] = useState(null);
  return (<>
    <div className="panel table-panel">
      <div className="table-heading"><div><b>Usuarios</b><small>Solo un administrador puede crear cuentas y asignar roles.</small></div>
        <button className="btn btn-primary" disabled={!roles} onClick={() => setModal('nuevo')}><Plus size={16} /> Nuevo usuario</button></div>
      <ErrorBox error={error} onRetry={reload} />
      <div className="table-wrap"><table><thead><tr><th>USUARIO</th><th>DOCUMENTO</th><th>ROL</th><th>ÚLTIMO ACCESO</th><th>ESTADO</th><th /></tr></thead>
        <tbody>{(users || []).map((u) => (<tr key={u.id}><td><b>{u.nombres} {u.apellidos}</b><small>{u.correo}</small></td><td>{u.tipoDocumento} {u.documento}</td><td>{u.rol}</td><td>{fmtFechaHora(u.ultimoAcceso)}</td>
          <td><Badge>{u.activo ? 'Activo' : 'Inactivo'}</Badge></td><td><button className="btn btn-outline" onClick={() => setModal(u)}>Editar</button></td></tr>))}</tbody></table>
        {loading && !users && <Loading />}</div>
    </div>
    <div className="panel" style={{ marginTop: 15 }}>
      <SectionHead title="Roles y permisos" sub="Definidos en la base de datos; el servidor los verifica en cada operación." />
      <div className="role-list">{(roles || []).map((r) => (
        <div className="role-row" key={r.idRol} style={{ alignItems: 'flex-start' }}><div className="role-avatar">{icono(r.nombre)}</div>
          <div className="grow"><b>{r.nombre}</b><small>{r.descripcion}</small>
            <div className="perm-grid">{r.permisos.map((p) => <span key={p.codigo} title={p.descripcion}><Check size={12} />{p.nombre}</span>)}</div></div></div>))}</div>
    </div>
    {modal && roles && <UserModal user={modal === 'nuevo' ? null : modal} roles={roles} selfId={yo.id} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />}
  </>);
}
