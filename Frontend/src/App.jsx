import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen, Bell, Building2, CalendarDays, ChartNoAxesCombined, ChevronDown, ChevronRight, ClipboardList,
  HeartHandshake, LayoutDashboard, LogOut, Mail, Menu, Plus, ShieldCheck, Users as UsersIcon, X,
} from 'lucide-react';
import { api, setUnauthorizedHandler } from './api.js';
import { ToastProvider } from './ui.jsx';
import Login from './pages/Login.jsx';
import Home, { PAGE_PERM } from './pages/Home.jsx';
import Attention from './pages/Attention.jsx';
import Learners from './pages/Learners.jsx';
import StatsPsico from './pages/StatsPsico.jsx';
import Organizations from './pages/Organizations.jsx';
import Communications from './pages/Communications.jsx';
import Tasks from './pages/Tasks.jsx';
import StatsMesas from './pages/StatsMesas.jsx';
import Users from './pages/Users.jsx';
import Audit from './pages/Audit.jsx';

const navGroups = [
  { title: 'GENERAL', items: [{ id: 'home', label: 'Panel principal', icon: LayoutDashboard }] },
  { title: 'MÓDULO A · PSICOSOCIAL', items: [
    { id: 'attention', label: 'Nueva atención', icon: Plus },
    { id: 'learners', label: 'Aprendices e historial', icon: UsersIcon },
    { id: 'statsA', label: 'Estadísticas psicosociales', icon: ChartNoAxesCombined },
  ] },
  { title: 'MÓDULO B · MESAS SECTORIALES', items: [
    { id: 'prospects', label: 'Organizaciones', icon: Building2 },
    { id: 'communications', label: 'Comunicaciones', icon: Mail },
    { id: 'tasks', label: 'Próximos contactos', icon: CalendarDays },
    { id: 'statsB', label: 'Indicadores de vinculación', icon: ChartNoAxesCombined },
  ] },
  { title: 'ADMINISTRACIÓN', items: [
    { id: 'users', label: 'Perfiles y permisos', icon: ShieldCheck },
    { id: 'audit', label: 'Auditoría', icon: ClipboardList },
  ] },
];

const titles = {
  home: ['Panel principal', 'Resumen general de la plataforma'],
  attention: ['Nueva atención psicosocial', 'Registro inicial · Módulo A'],
  learners: ['Aprendices e historial', 'Búsqueda y consulta de antecedentes · Módulo A'],
  statsA: ['Estadísticas psicosociales', 'Indicadores filtrables de atención · Módulo A'],
  prospects: ['Organizaciones prospecto', 'Registro, clasificación y seguimiento · Módulo B'],
  communications: ['Comunicaciones', 'Preparación de borradores de acercamiento · Módulo B'],
  tasks: ['Próximos contactos', 'Agenda y seguimiento de gestiones · Módulo B'],
  statsB: ['Indicadores de vinculación', 'Resumen por Mesa Sectorial y período · Módulo B'],
  users: ['Perfiles y permisos', 'Usuarios, roles y permisos'],
  audit: ['Bitácora de auditoría', 'Trazabilidad de eventos del sistema'],
};

export default function App() {
  const [boot, setBoot] = useState({ loading: true, user: null, requiereBootstrap: false, offline: false });
  const [page, setPage] = useState('home');
  const [mobileOpen, setMobileOpen] = useState(false);

  const cargarSesion = useCallback(async () => {
    try {
      const { requiereBootstrap } = await api.get('/auth/estado');
      let user = null;
      if (!requiereBootstrap) { try { user = (await api.get('/auth/me')).usuario; } catch { /* sin sesión */ } }
      setBoot({ loading: false, user, requiereBootstrap, offline: false });
    } catch { setBoot({ loading: false, user: null, requiereBootstrap: false, offline: true }); }
  }, []);

  useEffect(() => { cargarSesion(); }, [cargarSesion]);
  useEffect(() => { setUnauthorizedHandler(() => setBoot((b) => ({ ...b, user: null }))); }, []);

  const user = boot.user;
  const can = useCallback((perm) => !!perm && perm.split('|').some((p) => user?.permisos.includes(p)), [user]);
  const canPage = useCallback((id) => id === 'home' || can(PAGE_PERM[id]), [can]);
  const nav = useMemo(() => navGroups.map((g) => ({ ...g, items: g.items.filter((i) => canPage(i.id)) })).filter((g) => g.items.length), [canPage]);

  const go = (id) => { if (canPage(id)) { setPage(id); setMobileOpen(false); } };
  const logout = async () => { try { await api.post('/auth/logout'); } catch { /* ya expiró */ } setBoot((b) => ({ ...b, user: null })); setPage('home'); };

  if (boot.loading) return <div className="no-results" style={{ padding: 60 }}>Cargando PSICOSEAT…</div>;
  if (boot.offline) return <div className="empty-state panel" style={{ maxWidth: 520, margin: '80px auto' }}><h3>No se pudo conectar con el servidor</h3><p>Verifica que el backend esté en ejecución (npm run dev en la carpeta backend).</p><button className="btn btn-primary" style={{ marginTop: 16 }} onClick={cargarSesion}>Reintentar</button></div>;

  if (!user) {
    return (<ToastProvider><Login requiereBootstrap={boot.requiereBootstrap}
      onLoggedIn={(u) => { setBoot((b) => ({ ...b, user: u })); setPage('home'); }}
      onBootstrapped={() => setBoot((b) => ({ ...b, requiereBootstrap: false }))} /></ToastProvider>);
  }

  const vista = !canPage(page) ? 'home' : page;
  const props = { user, can, go };
  const pages = {
    home: <Home {...props} />, attention: <Attention {...props} />, learners: <Learners {...props} />, statsA: <StatsPsico {...props} />,
    prospects: <Organizations {...props} />, communications: <Communications {...props} />, tasks: <Tasks {...props} />,
    statsB: <StatsMesas {...props} />, users: <Users {...props} />, audit: <Audit {...props} />,
  };

  return (
    <ToastProvider>
      <div className="app-shell">
        <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
          <div className="brand"><div className="brand-mark"><HeartHandshake size={23} /></div><div><strong>PSICOSEAT</strong><small>GESTIÓN INSTITUCIONAL</small></div>
            <button className="close-sidebar" onClick={() => setMobileOpen(false)} aria-label="Cerrar menú"><X size={18} /></button></div>
          <div className="workspace"><span className="workspace-dot" /><div><b>Plataforma principal</b><small>{user.rol}</small></div></div>
          <nav>{nav.map((g) => (<section className="nav-group" key={g.title}><p>{g.title}</p>{g.items.map((i) => { const Icon = i.icon; return (
            <button key={i.id} className={`nav-item ${vista === i.id ? 'active' : ''}`} onClick={() => go(i.id)}><Icon size={18} /><span>{i.label}</span>{vista === i.id && <i />}</button>); })}</section>))}</nav>
          <div className="sidebar-bottom">
            <div className="help-card"><div className="help-icon"><BookOpen size={17} /></div><b>Centro de ayuda</b><small>Consulta la guía de uso de la plataforma.</small></div>
            <button className="logout" onClick={logout}><LogOut size={17} /> Cerrar sesión</button>
            <small className="version">PSICOSEAT · v1.0</small>
          </div>
        </aside>
        <main className="main-area">
          <header className="topbar">
            <button className="icon-btn mobile-menu" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Abrir menú"><Menu size={20} /></button>
            <div className="crumb"><span>PSICOSEAT</span><ChevronRight size={14} /><b>{titles[vista][0]}</b></div>
            <div className="top-actions">
              {can('MESA_TAREAS_GESTIONAR') && <button className="icon-btn notification" onClick={() => go('tasks')} aria-label="Próximos contactos"><Bell size={18} /><i /></button>}
              <div className="user-chip"><div className="avatar">{user.nombres[0]}</div><div><b>{user.nombres} {user.apellidos}</b><small>{user.rol}</small></div><ChevronDown size={15} /></div>
            </div>
          </header>
          <div className="content">
            <div className="page-heading"><div><div className="eyebrow muted">PLATAFORMA DE GESTIÓN</div><h1>{titles[vista][0]}</h1><p>{titles[vista][1]}</p></div>
              <div className="role-switch"><span>Mi rol</span><strong>{user.rol}</strong></div></div>
            {pages[vista]}
            <footer>© 2026 PSICOSEAT <span>·</span> Plataforma de gestión institucional</footer>
          </div>
        </main>
      </div>
    </ToastProvider>
  );
}
