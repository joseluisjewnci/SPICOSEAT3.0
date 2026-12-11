import { useState } from 'react';
import { HeartHandshake, Lock, UserRound } from 'lucide-react';
import { api, errorMessage } from '../api';
import type { Usuario } from '../types';
import { useToast, Field } from '../components/ui';

export default function Login({ requiereBootstrap, onLoggedIn, onBootstrapped }: {
  requiereBootstrap: boolean;
  onLoggedIn: (u: Usuario) => void;
  onBootstrapped: () => void;
}) {
  const notify = useToast();
  const [mode, setMode] = useState<'login' | 'bootstrap'>(requiereBootstrap ? 'bootstrap' : 'login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [doc, setDoc] = useState('');
  const [pass, setPass] = useState('');

  const [b, setB] = useState({ nombres: '', apellidos: '', tipoDocumento: 'CC', numeroDocumento: '', correo: '', password: '', password2: '' });
  const set = (k: string, v: string) => setB((s) => ({ ...s, [k]: v }));

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      const r = await api.post<{ usuario: Usuario }>('/auth/login', { documento: doc.trim(), password: pass });
      onLoggedIn(r.usuario);
    } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  }

  async function submitBootstrap(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (b.password !== b.password2) { setError('Las contrase?as no coinciden.'); return; }
    setLoading(true);
    try {
      await api.post('/auth/registro-inicial', {
        nombres: b.nombres, apellidos: b.apellidos, tipoDocumento: b.tipoDocumento,
        numeroDocumento: b.numeroDocumento, correo: b.correo, password: b.password,
      });
      notify('Administrador inicial creado. Ahora inicie sesi?n.');
      onBootstrapped();
      setMode('login');
      setDoc(b.numeroDocumento);
      setPass('');
    } catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  }

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-mark"><HeartHandshake size={28} /></div>
          <div>
            <h1>PSICOSEAT</h1>
            <p>Sistema de Consolidado y Seguimiento de Atenciones Psicosociales</p>
          </div>
        </div>

        {requiereBootstrap && mode === 'bootstrap' ? (
          <>
            <div className="login-head">
              <span className="eyebrow">CONFIGURACI?N INICIAL</span>
              <h2>Crear administrador inicial</h2>
              <p>El sistema no tiene usuarios. Registre la primera cuenta con rol <b>Administrador</b>. Despu?s, el administrador crear? los dem?s perfiles.</p>
            </div>
            {error && <div className="auth-error" role="alert">{error}</div>}
            <form className="form-grid" onSubmit={submitBootstrap}>
              <Field label="Nombres"><input value={b.nombres} onChange={e=>set('nombres',e.target.value)} required maxLength={100} /></Field>
              <Field label="Apellidos"><input value={b.apellidos} onChange={e=>set('apellidos',e.target.value)} required maxLength={100} /></Field>
              <Field label="Tipo de documento">
                <select value={b.tipoDocumento} onChange={e=>set('tipoDocumento',e.target.value)}>
                  {['CC','CE','Pasaporte','TI','PPT'].map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </Field>
              <Field label="N?mero de documento"><input value={b.numeroDocumento} onChange={e=>set('numeroDocumento',e.target.value)} required maxLength={30} /></Field>
              <Field label="Correo electr?nico" full><input type="email" value={b.correo} onChange={e=>set('correo',e.target.value)} required maxLength={150} /></Field>
              <Field label="Contrase?a" hint="M?nimo 8 caracteres."><input type="password" value={b.password} onChange={e=>set('password',e.target.value)} required minLength={8} maxLength={72} /></Field>
              <Field label="Confirmar contrase?a"><input type="password" value={b.password2} onChange={e=>set('password2',e.target.value)} required minLength={8} maxLength={72} /></Field>
              <div className="form-actions full">
                <button className="btn btn-primary" disabled={loading}>{loading ? 'Creando?' : 'Crear administrador'}</button>
              </div>
            </form>
          </>
        ) : (
          <>
            <div className="login-head">
              <span className="eyebrow">ACCESO SEGURO</span>
              <h2>Iniciar sesi?n</h2>
              <p>Ingrese con su documento y contrase?a. El acceso est? controlado por rol (HU-05 / RNF-002).</p>
            </div>
            {error && <div className="auth-error" role="alert">{error}</div>}
            <form className="form-stack" onSubmit={submitLogin}>
              <label className="input-icon-wrap">
                <span>N?mero de documento</span>
                <div className="input-icon"><UserRound size={18} /><input value={doc} onChange={e=>setDoc(e.target.value)} required maxLength={30} autoComplete="username" /></div>
              </label>
              <label className="input-icon-wrap">
                <span>Contrase?a</span>
                <div className="input-icon"><Lock size={18} /><input type="password" value={pass} onChange={e=>setPass(e.target.value)} required autoComplete="current-password" /></div>
              </label>
              <button className="btn btn-primary btn-block" disabled={loading}>{loading ? 'Ingresando?' : 'Ingresar'}</button>
            </form>
            {requiereBootstrap && <p className="login-switch">?Primera vez? <button className="text-btn" onClick={() => { setMode('bootstrap'); setError(''); }}>Crear administrador inicial</button></p>}
          </>
        )}
        <p className="login-foot">Uso institucional. La informaci?n psicosocial es confidencial (Ley 1581 de 2012).</p>
      </div>
    </div>
  );
}
