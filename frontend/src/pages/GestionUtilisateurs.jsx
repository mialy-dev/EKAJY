import { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2, Pencil, X } from 'lucide-react';
import api from '../services/api';
import '../styles/ListeProjets.css';
import '../styles/GestionUtilisateurs.css';

const EMPTY_FORM = { nom: '', email: '', role: 'intervenant', actif: true };
const MAX_USERS = 10;
const EMPTY_LIGNE = () => ({ nom: '', email: '', role: 'intervenant' });

// ── Section demandes (vue éditeur) ───────────────────────────────────────────
function MesDemandes() {
  const [demandes, setDemandes] = useState([]);
  const [projets,  setProjets]  = useState([]);
  const [projetId, setProjetId] = useState('');
  const [message,  setMessage]  = useState('');
  const [loading,  setLoading]  = useState(false);

  const charger = useCallback(async () => {
    const [d, p] = await Promise.all([
      api.get('/demandes/miennes'),
      api.get('/demandes/projets-disponibles'),
    ]);
    setDemandes(d.data?.data || []);
    setProjets(p.data?.data || []);
  }, []);

  useEffect(() => {
    let ignore = false;

    (async () => {
      await Promise.resolve(); // defer past the effect's synchronous call stack
      if (!ignore) await charger();
    })();

    return () => {
      ignore = true;
    };
  }, [charger]);

  const soumettre = async () => {
    if (!projetId) return alert('Sélectionnez un projet');
    setLoading(true);
    try {
      await api.post('/demandes', { projet_id: projetId, message });
      setProjetId(''); setMessage('');
      await charger();
    } catch (err) {
      alert(err.response?.data?.message || 'Erreur');
    } finally { setLoading(false); }
  };

  const BADGE = { en_attente: { bg: '#fef9c3', color: '#92400e', label: 'En attente' }, acceptee: { bg: '#dcfce7', color: '#166534', label: 'Acceptée' }, refusee: { bg: '#fee2e2', color: '#991b1b', label: 'Refusée' } };

  return (
    <div style={{ padding: '20px 24px' }}>
      <h4 style={{ marginBottom: 16, color: '#1e2a3a', fontSize: 14 }}>Demander une affectation à un projet</h4>
      <div style={{ display: 'flex', gap: 10, marginBottom: 24, flexWrap: 'wrap' }}>
        <select className="form-sel" style={{ flex: 1, minWidth: 200 }} value={projetId} onChange={e => setProjetId(e.target.value)}>
          <option value="">-- Choisir un projet --</option>
          {projets.map(p => <option key={p.id} value={p.id}>{p.nom}</option>)}
        </select>
        <input className="form-inp" style={{ flex: 2, minWidth: 200 }} placeholder="Message (optionnel)" value={message} onChange={e => setMessage(e.target.value)} />
        <button className="btn-col-save" onClick={soumettre} disabled={loading}>Envoyer la demande</button>
      </div>

      <h4 style={{ marginBottom: 12, color: '#1e2a3a', fontSize: 14 }}>Mes demandes</h4>
      {demandes.length === 0 ? <p style={{ color: '#9aa3b1', fontSize: 13 }}>Aucune demande.</p> : (
        <table className="constats-table">
          <thead><tr><th>Projet</th><th>Message</th><th>Statut</th><th>Date</th></tr></thead>
          <tbody>
            {demandes.map(d => {
              const b = BADGE[d.statut] || BADGE.en_attente;
              return (
                <tr key={d.id}>
                  <td>{d.projet_nom}</td>
                  <td>{d.message || '—'}</td>
                  <td><span style={{ background: b.bg, color: b.color, padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 600 }}>{b.label}</span></td>
                  <td>{new Date(d.created_at).toLocaleDateString('fr-FR')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ── Section validation (vue admin) ────────────────────────────────────────────
function DemandesAdmin() {
  const [demandes, setDemandes] = useState([]);
  const [loading,  setLoading]  = useState(false);

  const charger = useCallback(async () => {
    const { data } = await api.get('/demandes');
    setDemandes((data?.data || []).filter(d => d.statut === 'en_attente'));
  }, []);

  useEffect(() => {
    let ignore = false;

    (async () => {
      await Promise.resolve(); // defer past the effect's synchronous call stack
      if (!ignore) await charger();
    })();

    return () => {
      ignore = true;
    };
  }, [charger]);

  const traiter = async (id, statut) => {
    setLoading(true);
    try {
      await api.patch(`/demandes/${id}`, { statut });
      await charger();
    } catch (err) {
      alert(err.response?.data?.message || 'Erreur');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ padding: '20px 24px' }}>
      <h4 style={{ marginBottom: 16, color: '#1e2a3a', fontSize: 14 }}>Demandes d'affectation en attente</h4>
      {demandes.length === 0 ? <p style={{ color: '#9aa3b1', fontSize: 13 }}>Aucune demande en attente.</p> : (
        <table className="constats-table">
          <thead><tr><th>Demandeur</th><th>Projet</th><th>Message</th><th>Date</th><th>Actions</th></tr></thead>
          <tbody>
            {demandes.map(d => (
              <tr key={d.id}>
                <td>{d.demandeur_nom || d.demandeur_email}</td>
                <td>{d.projet_nom}</td>
                <td>{d.message || '—'}</td>
                <td>{new Date(d.created_at).toLocaleDateString('fr-FR')}</td>
                <td style={{ display: 'flex', gap: 6 }}>
                  <button className="btn-col-save" style={{ padding: '3px 12px', fontSize: 11 }} disabled={loading} onClick={() => traiter(d.id, 'acceptee')}>Accepter</button>
                  <button className="btn-col-cancel" style={{ padding: '3px 12px', fontSize: 11 }} disabled={loading} onClick={() => traiter(d.id, 'refusee')}>Refuser</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function GestionUtilisateurs({ userRole }) {
  const [onglet,       setOnglet]       = useState(userRole === 'editeur' ? 'utilisateurs' : 'mes-demandes');
  const [utilisateurs, setUtilisateurs] = useState([]);
  const [selectedId,   setSelectedId]   = useState(null);
  const [loading,      setLoading]      = useState(true);
  const [loadError,    setLoadError]    = useState('');
  const [modal,        setModal]        = useState(false); // false | 'masse' | 'modifier'
  const [lignes,       setLignes]       = useState(() => Array.from({ length: MAX_USERS }, EMPTY_LIGNE));
  const [form,         setForm]         = useState(EMPTY_FORM);
  const [editId,       setEditId]       = useState(null);
  const [error,        setError]        = useState('');
  const isAdmin = userRole === 'editeur';

  const charger = useCallback(async () => {
    try {
      const { data } = await api.get('/utilisateurs');
      setUtilisateurs(data.data || []);
      setLoadError('');
    } catch (err) {
      console.error('Erreur chargement utilisateurs:', err);
      setLoadError("Impossible de charger la liste des utilisateurs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;

    (async () => {
      await Promise.resolve(); // defer past the effect's synchronous call stack
      if (!ignore) await charger();
    })();

    return () => {
      ignore = true;
    };
  }, [charger]);

  const ouvrirAjouter = () => {
    const places = MAX_USERS - utilisateurs.filter(u => u.role !== 'superadmin').length;
    setLignes(Array.from({ length: Math.max(places, 1) }, EMPTY_LIGNE));
    setError('');
    setModal('masse');
  };

  const ouvrirModifier = () => {
    const u = utilisateurs.find((u) => u.id === selectedId);
    if (!u) return;
    setForm({ nom: u.nom, email: u.email, telephone: u.telephone || '', role: u.role, actif: u.actif });
    setEditId(u.id);
    setError('');
    setModal('modifier');
  };

  const handleSubmitMasse = async (e) => {
    e.preventDefault();
    setError('');
    const valides = lignes.filter(l => l.nom.trim() && l.email.trim());
    if (!valides.length) return setError('Remplissez au moins une ligne');
    try {
      const { data } = await api.post('/utilisateurs/masse', { utilisateurs: valides });
      const echecs = data.data.filter(r => !r.ok);
      if (echecs.length) setError(echecs.map(r => `${r.email} : ${r.message}`).join(' | '));
      else { setModal(false); }
      await charger();
    } catch (err) {
      setError(err.response?.data?.message || 'Erreur serveur');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editId) {
        await api.patch(`/utilisateurs/${editId}`, form);
      } else {
        await api.post('/utilisateurs', form);
      }
      setModal(false);
      await charger();
    } catch (err) {
      setError(err.response?.data?.message || 'Erreur serveur');
    }
  };

  const handleSupprimer = async () => {
    if (!selectedId) return;
    if (!window.confirm('Supprimer cet utilisateur ?')) return;
    try {
      await api.delete(`/utilisateurs/${selectedId}`);
      setSelectedId(null);
      await charger();
    } catch (err) {
      console.error('Erreur suppression utilisateur:', err);
      alert(err.response?.data?.message || 'Erreur suppression');
    }
  };

  if (loading) return <div className="liste-page">Chargement...</div>;

  return (
    <div className="liste-page">
      {/* Onglets */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 16, borderBottom: '2px solid #e6e9ef', paddingBottom: 0 }}>
        {isAdmin && (
          <button onClick={() => setOnglet('utilisateurs')} style={{ padding: '7px 18px', fontSize: 13, fontWeight: 600, border: 'none', borderBottom: onglet === 'utilisateurs' ? '2px solid #1a1f2e' : '2px solid transparent', background: 'none', cursor: 'pointer', color: onglet === 'utilisateurs' ? '#1a1f2e' : '#6b7280' }}>Utilisateurs</button>
        )}
        {isAdmin && (
          <button onClick={() => setOnglet('demandes-admin')} style={{ padding: '7px 18px', fontSize: 13, fontWeight: 600, border: 'none', borderBottom: onglet === 'demandes-admin' ? '2px solid #1a1f2e' : '2px solid transparent', background: 'none', cursor: 'pointer', color: onglet === 'demandes-admin' ? '#1a1f2e' : '#6b7280' }}>Demandes d'affectation</button>
        )}
        {!isAdmin && (
          <button onClick={() => setOnglet('mes-demandes')} style={{ padding: '7px 18px', fontSize: 13, fontWeight: 600, border: 'none', borderBottom: onglet === 'mes-demandes' ? '2px solid #1a1f2e' : '2px solid transparent', background: 'none', cursor: 'pointer', color: onglet === 'mes-demandes' ? '#1a1f2e' : '#6b7280' }}>Mes demandes</button>
        )}
      </div>

      {onglet === 'mes-demandes' && <MesDemandes />}
      {onglet === 'demandes-admin' && isAdmin && <DemandesAdmin />}

      {onglet === 'utilisateurs' && isAdmin && <>

      {loadError && <p className="modal-error">{loadError}</p>}

      <div className="toolbar">
        <div className="toolbar-left">
          <button className="tbtn tbtn-add" onClick={ouvrirAjouter} disabled={utilisateurs.filter(u => u.role !== 'superadmin').length >= MAX_USERS} title={utilisateurs.filter(u => u.role !== 'superadmin').length >= MAX_USERS ? 'Limite de 10 utilisateurs atteinte' : 'Ajouter'}>
            <Plus size={13} />
          </button>
          <button
            className="tbtn tbtn-del"
            onClick={handleSupprimer}
            disabled={!selectedId}
            title="Supprimer"
          >
            <Trash2 size={13} />
          </button>
          <button
            className="tbtn tbtn-edit"
            onClick={ouvrirModifier}
            disabled={!selectedId}
            title="Modifier"
          >
            <Pencil size={13} />
          </button>
          <span style={{ fontSize: 12, color: utilisateurs.filter(u => u.role !== 'superadmin').length >= MAX_USERS ? '#dc2626' : '#6b7280', marginLeft: 8 }}>
            {utilisateurs.filter(u => u.role !== 'superadmin').length}/{MAX_USERS} utilisateurs
          </span>
        </div>
      </div>

      <div className="constats-table-wrap">
        <table className="constats-table">
          <thead>
            <tr>
              <th>Nom</th>
              <th>Email</th>
              <th>Téléphone</th>
              <th>Rôle</th>
              <th>Projets</th>
              <th>Actif</th>
              <th>Créé le</th>
            </tr>
          </thead>
          <tbody>
            {utilisateurs.length === 0 && (
              <tr>
                <td colSpan={7} className="no-data">
                  Aucun utilisateur
                </td>
              </tr>
            )}
            {utilisateurs.filter(u => u.role !== 'superadmin').map((u) => (
              <tr
                key={u.id}
                className={selectedId === u.id ? 'selected' : ''}
                onClick={() => setSelectedId(u.id)}
              >
                <td>{u.nom}</td>
                <td>{u.email}</td>
                <td>{u.telephone || '—'}</td>
                <td>
                  <span className={`badge badge-role badge-${u.role}`}>
                    {u.role === 'editeur' ? 'Éditeur' : 'Intervenant'}
                  </span>
                </td>
                <td>
                  {u.projets?.length > 0
                    ? u.projets.map(p => (
                        <span key={p.id} style={{ display: 'inline-block', background: '#e0e7ff', color: '#3730a3', borderRadius: 6, fontSize: 11, fontWeight: 600, padding: '2px 7px', marginRight: 4, marginBottom: 2 }}>{p.nom}</span>
                      ))
                    : <span style={{ color: '#9ca3af', fontSize: 12 }}>—</span>
                  }
                </td>
                <td>{u.actif ? '✓' : '✗'}</td>
                <td>{new Date(u.created_at).toLocaleDateString('fr-FR')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal === 'masse' && (
        <div className="modal-overlay" onClick={() => setModal(false)}>
          <div className="modal-box" style={{ maxWidth: 700, width: '95vw' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span>Ajouter des utilisateurs ({utilisateurs.filter(u => u.role !== 'superadmin').length}/{MAX_USERS})</span>
              <button onClick={() => setModal(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSubmitMasse} className="modal-form">
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: '#f8f9fb' }}>
                    <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, color: '#4b5563', borderBottom: '1px solid #e6e9ef' }}>#</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, color: '#4b5563', borderBottom: '1px solid #e6e9ef' }}>Nom</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, color: '#4b5563', borderBottom: '1px solid #e6e9ef' }}>Email</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, color: '#4b5563', borderBottom: '1px solid #e6e9ef' }}>Téléphone</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left', fontWeight: 700, color: '#4b5563', borderBottom: '1px solid #e6e9ef' }}>Rôle</th>
                  </tr>
                </thead>
                <tbody>
                  {lignes.map((l, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '4px 8px', color: '#9ca3af', fontWeight: 600 }}>{i + 1}</td>
                      <td style={{ padding: '4px 6px' }}>
                        <input className="form-inp" style={{ fontSize: 12, padding: '4px 8px' }} value={l.nom}
                          onChange={e => setLignes(prev => prev.map((x, j) => j === i ? { ...x, nom: e.target.value } : x))} />
                      </td>
                      <td style={{ padding: '4px 6px' }}>
                        <input className="form-inp" style={{ fontSize: 12, padding: '4px 8px' }} value={l.email}
                          onChange={e => setLignes(prev => prev.map((x, j) => j === i ? { ...x, email: e.target.value } : x))} />
                      </td>
                      <td style={{ padding: '4px 6px' }}>
                        <input className="form-inp" style={{ fontSize: 12, padding: '4px 8px' }} value={l.telephone || ''}
                          onChange={e => setLignes(prev => prev.map((x, j) => j === i ? { ...x, telephone: e.target.value } : x))} />
                      </td>
                      <td style={{ padding: '4px 6px' }}>
                        <select className="form-sel" style={{ fontSize: 12, padding: '4px 8px' }} value={l.role}
                          onChange={e => setLignes(prev => prev.map((x, j) => j === i ? { ...x, role: e.target.value } : x))}>
                          <option value="intervenant">Intervenant</option>
                          <option value="editeur">Éditeur</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p style={{ fontSize: 11, color: '#9ca3af', marginTop: 8 }}>Les lignes vides seront ignorées. Un email d'invitation sera envoyé à chaque adresse.</p>
              {error && <p className="modal-error">{error}</p>}
              <div className="modal-actions">
                <button type="button" onClick={() => setModal(false)}>Annuler</button>
                <button type="submit" className="btn-primary">Créer les comptes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal === 'modifier' && (
        <div className="modal-overlay" onClick={() => setModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <span>Modifier utilisateur</span>
              <button onClick={() => setModal(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSubmit} className="modal-form">
              <label>Nom
                <input value={form.nom} onChange={(e) => setForm((f) => ({ ...f, nom: e.target.value }))} required />
              </label>
              <label>Email
                <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} required />
              </label>
              <label>Téléphone
                <input value={form.telephone || ''} onChange={(e) => setForm((f) => ({ ...f, telephone: e.target.value }))} placeholder="0692 00 00 00" />
              </label>
              <label>Nouveau mot de passe (laisser vide = inchangé)
                <input type="password" value={form.mot_de_passe || ''} onChange={(e) => setForm((f) => ({ ...f, mot_de_passe: e.target.value }))} />
              </label>
              <label>Rôle
                <select value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}>
                  <option value="intervenant">Intervenant</option>
                  <option value="editeur">Éditeur</option>
                </select>
              </label>
              <label className="modal-checkbox">
                <input type="checkbox" checked={form.actif} onChange={(e) => setForm((f) => ({ ...f, actif: e.target.checked }))} />
                Compte actif
              </label>
              {error && <p className="modal-error">{error}</p>}
              <div className="modal-actions">
                <button type="button" onClick={() => setModal(false)}>Annuler</button>
                <button type="submit" className="btn-primary">Enregistrer</button>
              </div>
            </form>
          </div>
        </div>
      )}
      </> }
    </div>
  );
}

export default GestionUtilisateurs;