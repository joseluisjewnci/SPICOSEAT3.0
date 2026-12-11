import { useState } from 'react';
import { Plus, Pencil, Search } from 'lucide-react';
import { api, errorMessage } from '../api';
import type { Aprendiz } from '../types';
import { useLoad } from '../hooks';
import { Badge, Empty, ErrorBox, Field, Loading, Modal, SectionHead, useToast } from '../components/ui';

const TIPOS = ['CC','CE','Pasaporte','TI','PPT','RC','PEP'];
const ESTADOS = ['Activo','Inactivo','Retirado'];
const empty = { tipoDocumento: 'CC', numeroDocumento: '', nombres: '', apellidos: '', correo: '', telefono: '', ficha: '', programaFormacion: '', estado: 'Activo' };

export default function AprendicesAdmin() {
  const notify = useToast();
  const [q, setQ] = useState('');
  const { data: rows, loading, error, reload } = useLoad(() => api.get<Aprendiz[]>('/aprendices', { q: q || undefined }), [q]);
  const [modal, setModal] = useState<'create' | Aprendiz | null>(null);
  const [form, setForm] = useState<any>(empty);
  const [saving, setSaving] = useState(false);
  const set = (k: string, v: any) => setForm((s: any) => ({ ...s, [k]: v }));

  function openCreate() { setForm(empty); setModal('create'); }
  function openEdit(a: Aprendiz) {
    setForm({ tipoDocumento: a.tipo_documento, numeroDocumento: a.numero_documento, nombres: a.nombres, apellidos: a.apellidos, correo: a.correo || '', telefono: a.telefono || '', ficha: a.ficha || '', programaFormacion: a.programa_formacion || '', estado: a.estado });
    setModal(a);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      const body: any = { ...form, correo: form.correo || null, telefono: form.telefono || null, ficha: form.ficha || null, programaFormacion: form.programaFormacion || null };
      if (modal === 'create') { await api.post('/aprendices', body); notify('Aprendiz registrado.'); }
      else if (modal && typeof modal === 'object') { await api.patch(/aprendices/, body); notify('Aprendiz actualizado.'); }
      setModal(null); await reload();
    } catch (err) { notify(errorMessage(err), true); } finally { setSaving(false); }
  }

  return (
    <div className="page-stack">
      <div className="panel">
        <SectionHead title="Padr?n de aprendices" sub="Registrar y actualizar aprendices (RF-013). La b?squeda aqu? es administrativa; el historial cl?nico lo consulta el profesional psicosocial." action={<button className="btn btn-primary" onClick={openCreate}><Plus size={16}/> Nuevo aprendiz</button>} />
        <div className="search-bar"><Search size={18} /><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Filtrar por documento o nombre..." /></div>
        <ErrorBox error={error} onRetry={() => void reload()} />
        {loading && <Loading />}
        {!loading && rows && rows.length === 0 && <Empty title="No hay aprendices" text="Registre un aprendiz o ajuste el filtro." />}
        {rows && rows.length > 0 && (
          <div className="table-wrap" style={{marginTop:14}}>
            <table className="table">
              <thead><tr><th>Documento</th><th>Nombre</th><th>Ficha</th><th>Programa</th><th>Estado</th><th></th></tr></thead>
              <tbody>
                {rows.map(a => (
                  <tr key={a.id_aprendiz}>
                    <td>{a.tipo_documento} {a.numero_documento}</td>
                    <td><b>{a.nombres} {a.apellidos}</b></td>
                    <td>{a.ficha || '?'}</td>
                    <td>{a.programa_formacion || '?'}</td>
                    <td><Badge>{a.estado}</Badge></td>
                    <td><button className="btn btn-secondary btn-sm" onClick={()=>openEdit(a)}><Pencil size={14}/> Editar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal && (
        <Modal title={modal === 'create' ? 'Registrar aprendiz' : 'Editar aprendiz'} onClose={()=>setModal(null)}>
          <form className="form-grid" onSubmit={submit}>
            <Field label="Tipo de documento"><select value={form.tipoDocumento} onChange={e=>set('tipoDocumento',e.target.value)}>{TIPOS.map(t=><option key={t}>{t}</option>)}</select></Field>
            <Field label="N?mero de documento"><input value={form.numeroDocumento} onChange={e=>set('numeroDocumento',e.target.value)} required maxLength={30} /></Field>
            <Field label="Nombres"><input value={form.nombres} onChange={e=>set('nombres',e.target.value)} required maxLength={100} /></Field>
            <Field label="Apellidos"><input value={form.apellidos} onChange={e=>set('apellidos',e.target.value)} required maxLength={100} /></Field>
            <Field label="Correo (opcional)"><input type="email" value={form.correo} onChange={e=>set('correo',e.target.value)} maxLength={150} /></Field>
            <Field label="Tel?fono (opcional)"><input value={form.telefono} onChange={e=>set('telefono',e.target.value)} maxLength={30} /></Field>
            <Field label="Ficha (opcional)"><input value={form.ficha} onChange={e=>set('ficha',e.target.value)} maxLength={30} /></Field>
            <Field label="Programa de formaci?n (opcional)"><input value={form.programaFormacion} onChange={e=>set('programaFormacion',e.target.value)} maxLength={150} /></Field>
            <Field label="Estado"><select value={form.estado} onChange={e=>set('estado',e.target.value)}>{ESTADOS.map(s=><option key={s}>{s}</option>)}</select></Field>
            <div className="form-actions full">
              <button type="button" className="btn btn-secondary" onClick={()=>setModal(null)}>Cancelar</button>
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Guardando?' : 'Guardar'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
