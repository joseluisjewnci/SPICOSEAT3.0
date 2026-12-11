import React, { useState } from 'react';
import { Building2, HeartHandshake, LockKeyhole } from 'lucide-react';
import { api, errorMessage } from '../api.js';

const vacio = { nombres: '', apellidos: '', tipoDocumento: 'CC', numeroDocumento: '', correo: '', password: '', confirm: '' };

export default function Login({ requiereBootstrap, onLoggedIn, onBootstrapped }) {
  const [mode, setMode] = useState(requiereBootstrap ? 'register' : 'login');
  const [login, setLogin] = useState({ documento: '', password: '' });
  const [reg, setReg] = useState(vacio);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const submitLogin = async (e) => {
    e.preventDefault(); setError(''); setNotice(''); setBusy(true);
    try {
      const { usuario } = await api.post('/auth/login', { documento: login.documento.trim(), password: login.password });
      onLoggedIn(usuario);
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  const submitRegister = async (e) => {
    e.preventDefault(); setError('');
    if (reg.password !== reg.confirm) return setError('Las contraseñas no coinciden.');
    setBusy(true);
    try {
      const { confirm, ...datos } = reg;
      await api.post('/auth/registro-inicial', { ...datos, numeroDocumento: datos.numeroDocumento.trim() });
      setLogin({ documento: reg.numeroDocumento.trim(), password: '' });
      setReg(vacio); setMode('login'); onBootstrapped();
      setNotice('Administrador creado. Ahora puede iniciar sesión.');
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  const r = (k) => ({ value: reg[k], onChange: (e) => setReg({ ...reg, [k]: e.target.value }) });

  return (
    <div className="auth-shell">
      <section className="auth-brand-panel">
        <div className="auth-brand"><div className="brand-mark"><HeartHandshake size={25} /></div><div><strong>PSICOSEAT</strong><small>GESTIÓN INSTITUCIONAL</small></div></div>
        <div className="auth-brand-copy">
          <span className="auth-kicker">PLATAFORMA INTEGRAL</span>
          <h1>Organiza, conecta y haz seguimiento.</h1>
          <p>Un espacio para gestionar las atenciones psicosociales y los procesos de las Mesas Sectoriales.</p>
          <div className="auth-feature"><HeartHandshake size={18} /><span>Atenciones Psicosociales · Módulo A</span></div>
          <div className="auth-feature"><Building2 size={18} /><span>Mesas Sectoriales · Módulo B</span></div>
        </div>
        <small className="auth-copy">© 2026 PSICOSEAT · Plataforma de gestión institucional</small>
      </section>
      <section className="auth-form-side"><div className="auth-form-wrap">
        <div className="auth-mobile-brand"><div className="brand-mark"><HeartHandshake size={22} /></div><b>PSICOSEAT</b></div>
        {mode === 'login' ? (<>
          <span className="eyebrow muted">ACCESO A LA PLATAFORMA</span>
          <h2>Bienvenido de nuevo</h2>
          <p className="auth-subtitle">Ingresa con tu número de documento y contraseña para continuar.</p>
          <form className="auth-form" onSubmit={submitLogin}>
            <label>Número de documento<input inputMode="numeric" autoComplete="username" placeholder="Escribe tu número de documento" value={login.documento} onChange={(e) => setLogin({ ...login, documento: e.target.value })} required /></label>
            <label>Contraseña<input type="password" autoComplete="current-password" placeholder="Ingresa tu contraseña" value={login.password} onChange={(e) => setLogin({ ...login, password: e.target.value })} required /></label>
            {notice && <div className="auth-notice">{notice}</div>}
            {error && <div className="auth-error" role="alert">{error}</div>}
            <button className="btn btn-primary auth-submit" disabled={busy}>{busy ? 'Validando…' : 'Iniciar sesión'}</button>
          </form>
          <p className="auth-demo-note">¿No tienes cuenta? Las cuentas las crea un administrador desde «Perfiles y permisos».</p>
        </>) : (<>
          <span className="eyebrow muted">CONFIGURACIÓN INICIAL</span>
          <h2>Crear administrador</h2>
          <p className="auth-subtitle">El sistema aún no tiene usuarios. Esta cuenta tendrá el rol Administrador y desde ella se crearán las demás.</p>
          <form className="auth-form" onSubmit={submitRegister}>
            <div className="auth-two">
              <label>Nombres<input autoComplete="given-name" {...r('nombres')} required /></label>
              <label>Apellidos<input autoComplete="family-name" {...r('apellidos')} required /></label>
            </div>
            <div className="auth-two">
              <label>Tipo de documento<select {...r('tipoDocumento')}><option value="CC">Cédula de ciudadanía</option><option value="CE">Cédula de extranjería</option><option value="Pasaporte">Pasaporte</option></select></label>
              <label>Número de documento<input inputMode="numeric" {...r('numeroDocumento')} required /></label>
            </div>
            <label>Correo electrónico<input type="email" autoComplete="email" {...r('correo')} required /></label>
            <div className="auth-two">
              <label>Contraseña<input type="password" autoComplete="new-password" minLength={8} {...r('password')} required /></label>
              <label>Confirmar contraseña<input type="password" autoComplete="new-password" minLength={8} {...r('confirm')} required /></label>
            </div>
            <p className="auth-role-note"><LockKeyhole size={14} /> Mínimo 8 caracteres. La contraseña se almacena cifrada (bcrypt) en el servidor.</p>
            {error && <div className="auth-error" role="alert">{error}</div>}
            <button className="btn btn-primary auth-submit" disabled={busy}>{busy ? 'Creando…' : 'Crear administrador'}</button>
          </form>
        </>)}
      </div></section>
    </div>
  );
}
