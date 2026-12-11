import { useEffect, useState } from 'react';
import { Search, Save } from 'lucide-react';
import { api, errorMessage } from '../api';
import type { Aprendiz, Coordinacion, Usuario } from '../types';
import { useLoad } from '../hooks';
import { Field, SectionHead, hoyISO, useToast } from '../components/ui';

const TIPOS = ['CC', 'CE', 'Pasaporte', 'TI', 'PPT', 'RC', 'PEP'];

export default function Attention({ user }: { user: Usuario; can: any; go: any }) {
  const notify = useToast();
  const { data: coordinaciones } = useLoad(() => api.get<Coordinacion[]>('/catalogos/coordinaciones'), []);
  const [saving, setSaving] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [encontrado, setEncontrado] = useState<Aprendiz | null>(null);

  const [f, setF] = useState({
    tipoDocumento: 'CC', numeroDocumento: '', nombres: '', apellidos: '', correo: '', telefono: '', ficha: '', programaFormacion: '',
    idCoordinacion: '', fechaAtencion: hoyISO(), motivoConsulta: '', observaciones: '',
  });
  const set = (k: string, v: string) => setF(s => ({ ...s, [k]: v }));

  // autocompletar aprendiz por documento (flujo CU-001 A1)
  useEffect(() => {
    const doc = f.numeroDocumento.trim();
    if (doc.length < 4) { setEncontrado(null); return; }
    let alive = true;
    const t = setTimeout(async () => {
      setBuscando(true);
      try {
        const a = await api.get<Aprendiz | null>(/aprendices/documento/);
        if (!alive) return;
        setEncontrado(a);
        if (a) {
          setF(s => ({ ...s, tipoDocumento: a.tipo_documento, nombres: a.nombres, apellidos: a.apellidos, correo: a.correo || '', telefono: a.telefono || '', ficha: a.ficha || '', programaFormacion: a.programa_formacion || '' }));
        }
      } catch { /* silencioso */ } finally { if (alive) setBuscando(false); }
    }, 400);
    return () => { alive = false; clearTimeout(t); };
  }, [f.numeroDocumento]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      const r = await api.post<{ idAtencion: number; aprendizCreado: boolean }>('/atenciones', {
        aprendiz: {
          tipoDocumento: f.tipoDocumento, numeroDocumento: f.numeroDocumento.trim(),
          nombres: f.nombres || undefined, apellidos: f.apellidos || undefined,
          correo: f.correo || undefined, telefono: f.telefono || undefined,
          ficha: f.ficha || undefined, programaFormacion: f.programaFormacion || undefined,
        },
        idCoordinacion: f.idCoordinacion ? Number(f.idCoordinacion) : null,
        fechaAtencion: f.fechaAtencion,
        motivoConsulta: f.motivoConsulta,
        observaciones: f.observaciones,
      });
      notify(r.aprendizCreado ? 'Atenci?n registrada y aprendiz creado en el padr?n.' : 'Atenci?n psicosocial registrada correctamente.');
      setF(s => ({ ...s, numeroDocumento: '', nombres: '', apellidos: '', correo: '', telefono: '', ficha: '', programaFormacion: '', motivoConsulta: '', observaciones: '', fechaAtencion: hoyISO() }));
      setEncontrado(null);
    } catch (err) { notify(errorMessage(err), true); } finally { setSaving(false); }
  }

  return (
    <div className="page-stack">
      <div className="panel">
        <SectionHead title="Registrar atenci?n psicosocial inicial" sub="La autor?a se asigna autom?ticamente al profesional autenticado y no puede modificarse (RF-002 / RN-02)." />
        <form className="form-grid" onSubmit={submit}>
          <div className="full subheading">Aprendiz</div>
          <Field label="Tipo de documento">
            <select value={f.tipoDocumento} onChange={e=>set('tipoDocumento', e.target.value)}>
              {TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="N?mero de documento" hint={buscando ? 'Buscando?' : (encontrado ? Aprendiz encontrado:   : 'Si ya existe, se autocompleta.') }>
            <div className="input-icon"><Search size={16} /><input value={f.numeroDocumento} onChange={e=>set('numeroDocumento', e.target.value)} required maxLength={30} /></div>
          </Field>
          <Field label="Nombres" hint={!encontrado ? 'Obligatorio si el aprendiz es nuevo.' : undefined}>
            <input value={f.nombres} onChange={e=>set('nombres', e.target.value)} required={!encontrado} maxLength={100} />
          </Field>
          <Field label="Apellidos">
            <input value={f.apellidos} onChange={e=>set('apellidos', e.target.value)} required={!encontrado} maxLength={100} />
          </Field>
          <Field label="Correo (opcional)"><input type="email" value={f.correo} onChange={e=>set('correo', e.target.value)} maxLength={150} /></Field>
          <Field label="Tel?fono (opcional)"><input value={f.telefono} onChange={e=>set('telefono', e.target.value)} maxLength={30} /></Field>
          <Field label="Ficha (opcional)"><input value={f.ficha} onChange={e=>set('ficha', e.target.value)} maxLength={30} /></Field>
          <Field label="Programa de formaci?n (opcional)"><input value={f.programaFormacion} onChange={e=>set('programaFormacion', e.target.value)} maxLength={150} /></Field>

          <div className="full subheading">Atenci?n</div>
          <Field label="Fecha de atenci?n">
            <input type="date" value={f.fechaAtencion} max={hoyISO()} onChange={e=>set('fechaAtencion', e.target.value)} required />
          </Field>
          <Field label="Coordinaci?n (opcional)">
            <select value={f.idCoordinacion} onChange={e=>set('idCoordinacion', e.target.value)}>
              <option value="">Sin coordinaci?n</option>
              {(coordinaciones || []).map(c => <option key={c.id_coordinacion} value={c.id_coordinacion}>{c.nombre}</option>)}
            </select>
          </Field>
          <Field label="Profesional responsable (autom?tico)" hint="Se toma de su sesi?n (RF-002).">
            <input value={${user.nombres} } disabled />
          </Field>
          <Field label="Motivo de consulta" full>
            <textarea value={f.motivoConsulta} onChange={e=>set('motivoConsulta', e.target.value)} required maxLength={4000} rows={3} />
          </Field>
          <Field label="Observaciones" full>
            <textarea value={f.observaciones} onChange={e=>set('observaciones', e.target.value)} required maxLength={8000} rows={5} />
          </Field>
          <div className="form-actions full">
            <button className="btn btn-primary" disabled={saving}><Save size={16} /> {saving ? 'Guardando?' : 'Registrar atenci?n'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
