import React from 'react';
import { Building2, CalendarDays, ChevronRight, HeartHandshake, LockKeyhole, ShieldCheck, Users } from 'lucide-react';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { Badge, ErrorBox, SectionHead, Stat, fmtFecha } from '../ui.jsx';

export default function Home({ user, can, go }) {
  const { data: d, error, reload } = useLoad(() => api.get('/dashboard'), []);
  const aPsico = ['attention', 'learners', 'statsA'].find((p) => can(PAGE_PERM[p]));
  const aMesas = ['prospects', 'communications', 'tasks', 'statsB'].find((p) => can(PAGE_PERM[p]));

  return (<>
    <div className="welcome">
      <div>
        <div className="eyebrow"><span /> SISTEMA INTEGRAL DE CONTROL Y SEGUIMIENTO</div>
        <h1>Hola, {user.nombres}</h1>
        <p>Gestiona la información institucional desde un solo lugar. Solo ves las opciones que corresponden a tu rol: {user.rol}.</p>
        <div className="welcome-actions"><span><ShieldCheck size={15} /> Permisos verificados en el servidor</span></div>
      </div>
      <div className="welcome-art"><div className="art-circle c1" /><div className="art-circle c2" />
        <div className="art-card"><HeartHandshake size={34} /><b>Gestión conectada</b><span>Personas · Organizaciones · Seguimiento</span></div></div>
    </div>

    <SectionHead title="Resumen general" sub="Datos en vivo de la base de datos." />
    <ErrorBox error={error} onRetry={reload} />
    <div className="stats-grid">
      {d?.psicosocial && <Stat label="Atenciones registradas" value={d.psicosocial.atenciones} detail="Módulo A" icon={HeartHandshake} />}
      {d?.psicosocial && <Stat label="Aprendices atendidos" value={d.psicosocial.aprendices} detail="Módulo A" icon={Users} tone="teal" />}
      {d?.misAtenciones != null && !d?.psicosocial && <Stat label="Mis atenciones" value={d.misAtenciones} detail="Registradas por ti" icon={HeartHandshake} />}
      {d?.organizaciones != null && <Stat label="Organizaciones" value={d.organizaciones} detail="Módulo B" icon={Building2} tone="violet" />}
      {d?.tareasPendientes != null && <Stat label="Contactos pendientes" value={d.tareasPendientes} detail={`${d.tareasVencidas} vencido(s)`} icon={CalendarDays} tone="amber" />}
    </div>

    <div className="module-grid">
      {aPsico && <div className="module-card module-a"><div className="module-top"><div className="module-icon"><HeartHandshake size={21} /></div><Badge>MÓDULO A</Badge></div>
        <h3>Atenciones Psicosociales</h3><p>Registro de atención inicial, consulta de antecedentes, seguimientos cronológicos e indicadores estadísticos.</p>
        <div className="module-footer"><span>Profesional psicosocial · Coordinador</span><button onClick={() => go(aPsico)}>Abrir módulo <ChevronRight size={16} /></button></div></div>}
      {aMesas && <div className="module-card module-b"><div className="module-top"><div className="module-icon"><Building2 size={21} /></div><Badge>MÓDULO B</Badge></div>
        <h3>Mesas Sectoriales</h3><p>Gestión de organizaciones, categorización, comunicaciones, vinculación, próximos contactos e indicadores.</p>
        <div className="module-footer"><span>Administrador · Coordinador</span><button onClick={() => go(aMesas)}>Abrir módulo <ChevronRight size={16} /></button></div></div>}
    </div>

    <div className="bottom-grid">
      {d?.proximosContactos ? (
        <div className="panel"><SectionHead title="Próximos contactos" sub="Tareas pendientes más cercanas" action={<button className="text-btn" onClick={() => go('tasks')}>Ver agenda <ChevronRight size={14} /></button>} />
          <div className="compact-list">
            {d.proximosContactos.length === 0 && <div className="no-results">No hay contactos pendientes.</div>}
            {d.proximosContactos.map((t) => (
              <div className="compact-row" key={t.idTarea}>
                <div className="date-tile"><b>{t.fechaProgramada.slice(8, 10)}</b><small>{new Date(t.fechaProgramada + 'T12:00:00').toLocaleDateString('es-CO', { month: 'short' })}</small></div>
                <div className="grow"><b>{t.organizacion}</b><small>Responsable: {t.responsable} · {fmtFecha(t.fechaProgramada)}</small></div>
                <Badge>{t.vencida ? 'Pendiente de respuesta' : 'Pendiente'}</Badge>
              </div>))}
          </div></div>
      ) : <div />}
      <div className="panel note-panel"><div className="note-icon"><LockKeyhole size={20} /></div><h3>Confidencialidad primero</h3>
        <p>Los antecedentes psicosociales permanecen aislados del módulo de organizaciones. Cada consulta queda registrada en la bitácora de auditoría.</p>
        <span>Control de acceso por roles · RBAC</span></div>
    </div>
  </>);
}

export const PAGE_PERM = {
  attention: 'PSICO_ATENCION_CREAR', learners: 'PSICO_ANTECEDENTES_CONSULTAR', statsA: 'PSICO_INDICADORES_CONSULTAR',
  prospects: 'MESA_ORGANIZACION_GESTIONAR|MESA_CATEGORIZAR', communications: 'MESA_COMUNICACION_GESTIONAR',
  tasks: 'MESA_TAREAS_GESTIONAR', statsB: 'MESA_INDICADORES_CONSULTAR', users: 'USUARIOS_GESTIONAR', audit: 'AUDITORIA_CONSULTAR',
};
