import { ClipboardList, HeartPulse, LineChart, Search, ShieldCheck, UserCog, Users } from 'lucide-react';
import type { Usuario } from '../types';
import { Stat } from '../components/ui';

export const PAGE_PERM: Record<string, string> = {
  attention: 'PSICO_ATENCION_CREAR',
  learners: 'PSICO_ANTECEDENTES_CONSULTAR',
  stats: 'PSICO_INDICADORES_CONSULTAR',
  aprendices: 'APRENDICES_GESTIONAR',
  users: 'USUARIOS_GESTIONAR',
  audit: 'AUDITORIA_CONSULTAR',
};

export default function Home({ user, can, go }: { user: Usuario; can: (p: string) => boolean; go: (id: any) => void }) {
  const cards = [
    { id: 'attention', perm: PAGE_PERM.attention, icon: HeartPulse, tone: 'green', title: 'Registrar atenci?n', desc: 'Registre una atenci?n psicosocial inicial con la autor?a del profesional autenticado (HU-01).' },
    { id: 'learners', perm: PAGE_PERM.learners, icon: Search, tone: 'blue', title: 'Consultar antecedentes', desc: 'Busque aprendices por documento o nombre y visualice su historial consolidado (HU-02).' },
    { id: 'stats', perm: PAGE_PERM.stats, icon: LineChart, tone: 'amber', title: 'Indicadores', desc: 'Consulte estad?sticas por profesional, coordinaci?n y per?odo (HU-04).' },
    { id: 'aprendices', perm: PAGE_PERM.aprendices, icon: UserCog, tone: 'blue', title: 'Padr?n de aprendices', desc: 'Registre y actualice aprendices del padr?n institucional (RF-013).' },
    { id: 'users', perm: PAGE_PERM.users, icon: ShieldCheck, tone: 'slate', title: 'Perfiles y permisos', desc: 'Gestione usuarios, roles diferenciados y restricciones de acceso (HU-05).' },
    { id: 'audit', perm: PAGE_PERM.audit, icon: ClipboardList, tone: 'slate', title: 'Auditor?a', desc: 'Consulte la bit?cora inmutable de eventos del sistema (HU-05 / RF-012).' },
  ].filter(c => can(c.perm));

  return (
    <div className="page-stack">
      <div className="panel hero">
        <div>
          <span className="eyebrow">BIENVENIDO/A</span>
          <h2 style={{ margin: '6px 0 8px', fontSize: 26 }}>Hola, {user.nombres}</h2>
          <p className="muted" style={{ maxWidth: 720 }}>
            PSICOSEAT centraliza el registro de atenciones psicosociales, la consulta de antecedentes y el seguimiento
            cronol?gico, con control de acceso por rol y auditor?a inmutable.
          </p>
        </div>
        <div className="hero-role">
          <ShieldCheck size={18} />
          <div><small>Rol activo</small><strong>{user.rol}</strong></div>
        </div>
      </div>

      <div className="stats-grid">
        <Stat label="Rol" value={user.rol} detail="Permisos aplicados en servidor" icon={ShieldCheck} tone="blue" />
        <Stat label="M?dulos disponibles" value={cards.length} detail="Seg?n su perfil" icon={Users} tone="green" />
        <Stat label="Confidencialidad" value="Activa" detail="Datos cl?nicos protegidos por rol" icon={HeartPulse} tone="amber" />
      </div>

      <div className="panel">
        <div className="section-head"><div><h2>Accesos r?pidos</h2><p>Opciones habilitadas para su rol.</p></div></div>
        <div className="quick-grid">
          {cards.map((c) => { const Icon = c.icon; return (
            <button key={c.id} className="quick-card" onClick={() => go(c.id)}>
              <div className={stat-icon }><Icon size={20} /></div>
              <div><h3>{c.title}</h3><p>{c.desc}</p></div>
            </button>
          ); })}
          {cards.length === 0 && <p className="muted">Su rol no tiene m?dulos asignados. Contacte al administrador.</p>}
        </div>
      </div>
    </div>
  );
}
