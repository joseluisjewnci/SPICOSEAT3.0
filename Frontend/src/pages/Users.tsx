import { useState } from 'react';
import { Plus, Pencil, Shield } from 'lucide-react';
import { api, errorMessage } from '../api';
import type { Rol, UsuarioRow } from '../types';
import { useLoad } from '../hooks';
import { Badge, Empty, ErrorBox, Field, Loading, Modal, SectionHead, fmtFechaHora, useToast } from '../components/ui';

const TIPOS = ['CC', 'CE', 'Pasaporte', 'TI', 'PPT'];
const emptyForm = { nombres: '', apellidos: '', tipoDocumento: 'CC', numeroDocumento: '', correo: '', idRol: '', password: '', activo: true };

export default function Users() {
  const notify = useToast();
  const { data: users, loading, error, reload } = useLoad(() => api.get<UsuarioRow[]>('/usuarios'), []);
  const { data: roles } = useLoad(() => api.get<Rol[]>('/usuarios/roles'), []);
  const [modal, setModal] = useState<'create' | UsuarioRow | null>(null);
  const [form, setForm] = useState<any>(emptyForm);
  const [saving, setSaving] = useState(false);
  const set = (k: string, v: any) => setForm((s: any) => ({ ...s, [k]: v }));

  function openCreate() { setForm({ ...emptyForm, idRol: roles?.[0]?.id_rol ? String(roles[0].id_rol) : '' }); setModal('create'); }
  function openEdit(u: UsuarioRow) {
    setForm({ nombres: u.nombres, apellidos: u.apellidos, correo: u.correo, idRol: String(u.id_rol), activo: u.activo, password: '' });
    setModal(u);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      if (modal === 'create') {
        await api.post('/usuarios', { ...form, idRol: Number(form.idRol) });
        notify('Usuario creado correctamente.');
      } else if (modal && typeof modal === 'object') {
        const body: any = { nombres: form.nombres, apellidos: form.apellidos, correo: form.correo, idRol: Number(form.idRol), activo: form.activo };
        if (form.password) body.password = form.password;
        await api.patch(/usuarios/, body);
        notify('Usuario actualizado.');
      }
      setModal(null);
      await reload();
    } catch (err) { notify(errorMessage(err), true); } finally { setSaving(false); }
  }

  return (
    <div className="page-stack">
      <div className="panel">
        <SectionHead title="Usuarios del sistema" sub="Gestione perfiles con roles diferenciados (RF-009 / CU-005). Las contrase?as se almacenan con bcrypt." action={<button className="btn btn-primary" onClick={openCreate}><Plus size={16}/> Nuevo usuario</button>} />
        <ErrorBox error={error} onRetry={() => void reload()} />
        {loading && <Loading />}
        {!loading && users && users.length === 0 && <Empty title="Sin usuarios" />}
        {users && users.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Nombre</th><th>Documento</th><th>Correo</th><th>Rol</th><th>Estado</th><th>?ltimo acceso</th><th></th></tr></thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td><b>{u.nombres} {u.apellidos}</b></td>
                    <td>{u.tipo_documento} {u.documento}</td>
                    <td>{u.correo}</td>
                    <td><Badge>{u.rol}</Badge></td>
                    <td><Badge>{u.activo ? 'Activo' : 'Inactivo'}</Badge></td>
                    <td>{fmtFechaHora(u.ultimo_acceso)}</td>
                    <td><button className="btn btn-secondary btn-sm" onClick={() => openEdit(u)}><Pencil size={14}/> Editar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="panel">
        <SectionHead title="Roles y permisos" sub="Permisos por rol (solo lectura; definidos en la base de datos seg?n script/RF-010)." />
        <div className="roles-grid">
          {(roles || []).map(r => (
            <div className="role-card" key={r.id_rol}>
              <div className="role-card-head"><Shield size={18} /><div><h3>{r.nombre}</h3><p className="muted">{r.descripcion}</p></div></div>
              <ul className="perm-list">
                {r.permisos.map(p => <li key={p.codigo}><code>{p.codigo}</code><span>{p.nombre}</span></li>)}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {modal && (
        <Modal title={modal === 'create' ? 'Nuevo usuario' : 'Editar usuario'} onClose={() => setModal(null)}>
          <form className="form-grid" onSubmit={submit}>
            <Field label="Nombres"><input value={form.nombres} onChange={e=>set('nombres',e.target.value)} required maxLength={100} /></Field>
            <Field label="Apellidos"><input value={form.apellidos} onChange={e=>set('apellidos',e.target.value)} required maxLength={100} /></Field>
            {modal === 'create' && (
              <>
                <Field label="Tipo de documento">
                  <select value={form.tipoDocumento} onChange={e=>set('tipoDocumento',e.target.value)}>{TIPOS.map(t=><option key={t}>{t}</option>)}</select>
                </Field>
                <Field label="N?mero de documento"><input value={form.numeroDocumento} onChange={e=>set('numeroDocumento',e.target.value)} required maxLength={30} /></Field>
              </>
            )}
            <Field label="Correo electr?nico"><input type="email" value={form.correo} onChange={e=>set('correo',e.target.value)} required maxLength={150} /></Field>
            <Field label="Rol">
              <select value={form.idRol} onChange={e=>set('idRol',e.target.value)} required>
                <option value="">Seleccione?</option>
                {(roles || []).map(r => <option key={r.id_rol} value={r.id_rol}>{r.nombre}</option>)}
              </select>
            </Field>
            <Field label={modal === 'create' ? 'Contrase?a' : 'Nueva contrase?a (opcional)'} hint="M?nimo 8 caracteres.">
              <input type="password" value={form.password} onChange={e=>set('password',e.target.value)} minLength={modal==='create'?8:undefined} required={modal==='create'} maxLength={72} />
            </Field>
            {modal !== 'create' && (
              <Field label="Estado">
                <select value={form.activo ? '1' : '0'} onChange={e=>set('activo', e.target.value === '1')}>
                  <option value="1">Activo</option>
                  <option value="0">Inactivo</option>
                </select>
              </Field>
            )}
            <div className="form-actions full">
              <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Cancelar</button>
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Guardando?' : 'Guardar'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
