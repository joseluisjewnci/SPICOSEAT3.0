import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen, ChartNoAxesCombined, ChevronDown, ChevronRight, ClipboardList,
  HeartHandshake, LayoutDashboard, LogOut, Menu, Plus, Search, ShieldCheck, UserCog, X,
} from 'lucide-react';
import { api, setUnauthorizedHandler } from './api';
import type { Usuario } from './types';
import { ToastProvider } from './components/ui';
import Login from './pages/Login';
import Home, { PAGE_PERM } from './pages/Home';
import Attention from './pages/Attention';
import Learners from './pages/Learners';
import StatsPsico from './pages/StatsPsico';
import Users from './pages/Users';
import Audit from './pages/Audit';
import AprendicesAdmin from './pages/AprendicesAdmin';

type PageId = 'home' | 'attention' | 'learners' | 'stats' | 'aprendices' | 'users' | 'audit';

const navGroups: { title: string; items: { id: PageId; label: string; icon: any }[] }[] = [
  { title: 'GENERAL', items: [{ id: 'home', label: 'Panel principal', icon: LayoutDashboard }] },
  { title: 'ATENCIONES PSICOSOCIALES', items: [
    { id: 'attention', label: 'Nueva atenci?n', icon: Plus },
    { id: 'learners', label: 'Aprendices e historial', icon: Search },
    { id: 'stats', label: 'Indicadores', icon: ChartNoAxesCombined },
  ] },
  { title: 'ADMINISTRACI?N', items: [
    { id: 'aprendices', label: 'Padr?n de aprendices', icon: UserCog },
    { id: 'users', label: 'Perfiles y permisos', icon: ShieldCheck },
    { id: 'audit', label: 'Auditor?a', icon: ClipboardList },
  ] },
];

const titles: Record<PageId, [string, string]> = {
  home: ['Panel principal', 'Resumen del sistema de atenciones psicosociales'],
  attention: ['Nueva atenci?n psicosocial', 'Registrar atenci?n inicial (HU-01 / CU-001)'],
  learners: ['Aprendices e historial', 'B?squeda y antecedentes consolidados (HU-02 / CU-002)'],
  stats: ['Indicadores de atenciones', 'Estad?sticas por profesional, coordinaci?n y per?odo (HU-04 / CU-004)'],
  aprendices: ['Padr?n de aprendices', 'Gesti?n institucional de aprendices (RF-013)'],
  users: ['Perfiles y permisos', 'Usuarios, roles y restricciones de acceso (HU-05 / CU-005)'],
  audit: ['Bit?cora de auditor?a', 'Trazabilidad inmutable de eventos (HU-05 / CU-006)'],
};

export default function App() {
  const [boot, setBoot] = useState<{ loading: boolean; user: Usuario | null; requiereBootstrap: boolean; offline: boolean }>({ loading: true, user: null, requiereBootstrap: false, offline: false });
  const [page, setPage] = useState<PageId>('home');
  const [mobileOpen, setMobileOpen] = useState(false);

  const cargarSesion = useCallback(async () => {
    try {
      const { requiereBootstrap } = await api.get<{ requiereBootstrap: boolean }>('/auth/estado');
      let user: Usuario | null = null;
      if (!requiereBootstrap) {
        try { user = (await api.get<{ usuario: Usuario }>('/auth/me')).usuario; } catch { /* sin sesi?n */ }
      }
      setBoot({ loading: false, user, requiereBootstrap, offline: false });
    } catch {
      setBoot({ loading: false, user: null, requiereBootstrap: false, offline: true });
    }
  }, []);

  useEffect(() => { void cargarSesion(); }, [cargarSesion]);
  useEffect(() => { setUnauthorizedHandler(() => setBoot((b) => ({ ...b, user: null }))); }, []);

  const user = boot.user;
  const can = useCallback((perm: string) => !!perm && perm.split('|').some((p) => user?.permisos.includes(p)), [user]);
  const canPage = useCallback((id: PageId) => id === 'home' || can(PAGE_PERM[id] || ''), [can]);
  const nav = useMemo(() => navGroups.map((g) => ({ ...g, items: g.items.filter((i) => canPage(i.id)) })).filter((g) => g.items.length), [canPage]);

  const go = (id: PageId) => { if (canPage(id)) { setPage(id); setMobileOpen(false); } };
  const logout = async () => { try { await api.post('/auth/logout'); } catch { /* ya expir? */ } setBoot((b) => ({ ...b, user: null })); setPage('home'); };

  if (boot.loading) return <div className="no-results" style={{ padding: 60 }}>Cargando PSICOSEAT?</div>;
  if (boot.offline) return (
    <div className="empty-state panel" style={{ maxWidth: 520, margin: '80px auto' }}>
      <h3>No se pudo conectar con el servidor</h3>
      <p>Verifique que el backend FastAPI est? en ejecuci?n en el puerto 4000.</p>
      <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => void cargarSesion()}>Reintentar</button>
    </div>
  );

  if (!user) {
    return (
      <ToastProvider>
        <Login
          requiereBootstrap={boot.requiereBootstrap}
          onLoggedIn={(u) => { setBoot((b) => ({ ...b, user: u })); setPage('home'); }}
          onBootstrapped={() => setBoot((b) => ({ ...b, requiereBootstrap: false }))}
        />
      </ToastProvider>
    );
  }

  const vista: PageId = !canPage(page) ? 'home' : page;
  const props = { user, can, go };
  const pages: Record<PageId, JSX.Element> = {
    home: <Home {...props} />,
    attention: <Attention {...props} />,
    learners: <Learners {...props} />,
    stats: <StatsPsico {...props} />,
    aprendices: <AprendicesAdmin {...props} />,
    users: <Users {...props} />,
    audit: <Audit {...props} />,
  };

  return (
    <ToastProvider>
      <div className="app-shell">
        <aside className={sidebar }>
          <div className="brand">
            <div className="brand-mark"><HeartHandshake size={23} /></div>
            <div><strong>PSICOSEAT</strong><small>ATENCI?N PSICOSOCIAL</small></div>
            <button className="close-sidebar" onClick={() => setMobileOpen(false)} aria-label="Cerrar men?"><X size={18} /></button>
          </div>
          <div className="workspace"><span className="workspace-dot" /><div><b>Plataforma principal</b><small>{user.rol}</small></div></div>
          <nav>
            {nav.map((g) => (
              <section className="nav-group" key={g.title}>
                <p>{g.title}</p>
                {g.items.map((i) => { const Icon = i.icon; return (
                  <button key={i.id} className={
av-item } onClick={() => go(i.id)}>
                    <Icon size={18} /><span>{i.label}</span>{vista === i.id && <i />}
                  </button>
                ); })}
              </section>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="help-card"><div className="help-icon"><BookOpen size={17} /></div><b>Uso del sistema</b><small>Registre atenciones, consulte antecedentes y mantenga la trazabilidad.</small></div>
            <button className="logout" onClick={() => void logout()}><LogOut size={17} /> Cerrar sesi?n</button>
            <small className="version">PSICOSEAT ? RETO C</small>
          </div>
        </aside>
        <main className="main-area">
          <header className="topbar">
            <button className="icon-btn mobile-menu" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Abrir men?"><Menu size={20} /></button>
            <div className="crumb"><span>PSICOSEAT</span><ChevronRight size={14} /><b>{titles[vista][0]}</b></div>
            <div className="top-actions">
              <div className="user-chip"><div className="avatar">{user.nombres[0]}</div><div><b>{user.nombres} {user.apellidos}</b><small>{user.rol}</small></div><ChevronDown size={15} /></div>
            </div>
          </header>
          <div className="content">
            <div className="page-heading">
              <div><div className="eyebrow muted">PLATAFORMA DE GESTI?N</div><h1>{titles[vista][0]}</h1><p>{titles[vista][1]}</p></div>
              <div className="role-switch"><span>Mi rol</span><strong>{user.rol}</strong></div>
            </div>
            {pages[vista]}
            <footer>? 2026 PSICOSEAT <span>?</span> Sistema de Consolidado y Seguimiento de Atenciones Psicosociales</footer>
          </div>
        </main>
      </div>
    </ToastProvider>
  );
}
