import React, { useState } from 'react';
import { ChevronRight, LockKeyhole, Plus, Search, Users } from 'lucide-react';
import { api, errorMessage } from '../api.js';
import { Badge, ErrorBox, Loading, Modal, fmtFecha, fmtFechaHora, useToast } from '../ui.jsx';

export default function Learners({ can }) {
  const notify = useToast();
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [error, setError] = useState('');
  const [hist, setHist] = useState(null);
  const [loading, setLoading] = useState(false);
  const [segModal, setSegModal] = useState(null); // atención seleccionada
  const [seg, setSeg] = useState({ fecha: '', obs: '' });

  const buscar = async (e) => {
    e?.preventDefault(); setError(''); setHist(null);
    if (q.trim().length < 2) return setError('Escribe al menos 2 caracteres.');
    setLoading(true);
    try { setRes(await api.get('/psicosocial/aprendices', { q: q.trim() })); }
    catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  };
  const abrir = async (id) => {
    setLoading(true); setError('');
    try { setHist(await api.get(`/psicosocial/aprendices/${id}/historial`)); }
    catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  };
  const guardarSeg = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/psicosocial/atenciones/${segModal.idAtencion}/seguimientos`, {
        observaciones: seg.obs, ...(seg.fecha ? { fechaSeguimiento: new Date(seg.fecha).toISOString() } : {}),
      });
      setSegModal(null); setSeg({ fecha: '', obs: '' }); notify('Seguimiento registrado.');
      abrir(hist.aprendiz.idAprendiz);
    } catch (err) { notify(errorMessage(err), true); }
  };

  return (<>
    <form className="search-large" onSubmit={buscar}>
      <Search size={19} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por número de documento o nombre del aprendiz…" />
      <button className="btn btn-primary">Buscar</button>
    </form>
    <div style={{ height: 14 }} />
    <ErrorBox error={error} />
    {loading && <Loading />}

    {!hist && res && !loading && (res.length === 0
      ? <div className="empty-state panel"><div className="empty-icon"><Users size={28} /></div><h3>Sin coincidencias</h3><p>No hay aprendices con esa búsqueda. Si es un caso nuevo, regístralo desde «Nueva atención».</p></div>
      : <div className="panel"><div className="org-pick-list">{res.map((a) => (
        <div className="org-pick" key={a.idAprendiz}>
          <div className="org-symbol"><Users size={18} /></div>
          <div className="grow"><b>{a.nombres} {a.apellidos}</b><small>{a.tipoDocumento} {a.numeroDocumento} · {a.totalAtenciones} atención(es){a.ultimaAtencion ? ` · última ${fmtFecha(a.ultimaAtencion)}` : ''}</small></div>
          <button className="btn btn-outline" onClick={() => abrir(a.idAprendiz)}>Ver historial <ChevronRight size={15} /></button>
        </div>))}</div></div>)}

    {!hist && !res && !loading && <div className="empty-state panel"><div className="empty-icon"><Users size={28} /></div><h3>Consulta de aprendices</h3>
      <p>Busca por documento o nombre para ver la historia consolidada de atenciones y seguimientos en orden cronológico.</p>
      <div className="empty-hint"><LockKeyhole size={15} /> Cada consulta de historial queda registrada en la auditoría.</div></div>}

    {hist && (<>
      <button className="back-link" onClick={() => setHist(null)}>← Volver a resultados</button>
      <div className="panel"><div className="detail-title"><div className="org-symbol"><Users size={18} /></div>
        <div><b>{hist.aprendiz.nombres} {hist.aprendiz.apellidos}</b><small>{hist.aprendiz.tipoDocumento} {hist.aprendiz.numeroDocumento}{hist.aprendiz.ficha ? ` · Ficha ${hist.aprendiz.ficha}` : ''}{hist.aprendiz.programaFormacion ? ` · ${hist.aprendiz.programaFormacion}` : ''}</small></div></div></div>
      <div className="timeline" style={{ marginTop: 14 }}>
        {hist.atenciones.length === 0 && <div className="no-results">Sin atenciones registradas.</div>}
        {hist.atenciones.map((a) => (
          <div className="tl-item" key={a.idAtencion}>
            <div className="tl-head"><b>Atención · {fmtFecha(a.fechaAtencion)}</b><small>{a.profesional}{a.coordinacion ? ` · ${a.coordinacion}` : ''}</small></div>
            <span className="lbl">MOTIVO DE CONSULTA</span><p>{a.motivoConsulta}</p>
            <span className="lbl">OBSERVACIONES</span><p>{a.observaciones}</p>
            {a.seguimientos.map((s) => (
              <div className="tl-seg" key={s.idSeguimiento}><small>Seguimiento · {fmtFechaHora(s.fechaSeguimiento)} · {s.profesional}</small><p>{s.observaciones}</p></div>))}
            {can('PSICO_SEGUIMIENTO_CREAR') && <button className="btn btn-outline" onClick={() => setSegModal(a)}><Plus size={15} /> Registrar seguimiento</button>}
          </div>))}
      </div>
    </>)}

    {segModal && <Modal title="Registrar seguimiento" onClose={() => setSegModal(null)}>
      <form className="modal-form" onSubmit={guardarSeg}>
        <div className="draft-warning"><LockKeyhole size={16} /> Los seguimientos no se pueden editar ni eliminar una vez guardados.</div>
        <label>Fecha y hora (vacío = ahora)<input type="datetime-local" value={seg.fecha} onChange={(e) => setSeg({ ...seg, fecha: e.target.value })} /></label>
        <label>Observaciones *<textarea rows="6" value={seg.obs} onChange={(e) => setSeg({ ...seg, obs: e.target.value })} required /></label>
        <div className="modal-actions"><button type="button" className="btn btn-outline" onClick={() => setSegModal(null)}>Cancelar</button><button className="btn btn-primary">Guardar seguimiento</button></div>
      </form></Modal>}
  </>);
}
