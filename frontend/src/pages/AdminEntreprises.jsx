import { useState, useEffect } from 'react';
import api from '../services/api';
import '../styles/AdminEntreprises.css';

const FORM_VIDE = { nom: '', email: '', telephone: '', adresse: '', ville: '', actif: true, admin_nom: '', admin_email: '' };

export default function AdminEntreprises() {
  const [entreprises, setEntreprises] = useState([]);
  const [loading, setLoading]         = useState(true);
  const [modale, setModale]           = useState(null); // null | 'creer' | 'modifier' | 'supprimer'
  const [selection, setSelection]     = useState(null);
  const [form, setForm]               = useState(FORM_VIDE);
  const [erreur, setErreur]           = useState('');
  const [saving, setSaving]           = useState(false);

  const charger = () => {
    setLoading(true);
    api.get('/admin/entreprises')
      .then(r => setEntreprises(r.data.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { charger(); }, []);

  const ouvrirCreer = () => { setForm(FORM_VIDE); setErreur(''); setModale('creer'); };
  const ouvrirModifier = (e) => { setSelection(e); setForm({ nom: e.nom, email: e.email || '', telephone: e.telephone || '', adresse: e.adresse || '', ville: e.ville || '', actif: e.actif }); setErreur(''); setModale('modifier'); };
  const ouvrirSupprimer = (e) => { setSelection(e); setModale('supprimer'); };
  const fermer = () => { setModale(null); setSelection(null); setErreur(''); };

  const handleSave = async () => {
    setErreur('');
    if (!form.nom) return setErreur('Le nom est obligatoire.');
    if (modale === 'creer' && !form.admin_email)
      return setErreur('Email du compte admin obligatoire.');
    setSaving(true);
    try {
      if (modale === 'creer') await api.post('/admin/entreprises', form);
      else await api.put(`/admin/entreprises/${selection.id}`, form);
      charger();
      fermer();
    } catch (err) {
      setErreur(err.response?.data?.message || 'Erreur serveur');
    } finally {
      setSaving(false);
    }
  };

  const handleSupprimer = async () => {
    setSaving(true);
    try {
      await api.delete(`/admin/entreprises/${selection.id}`);
      charger();
      fermer();
    } catch (err) {
      setErreur(err.response?.data?.message || 'Erreur serveur');
    } finally {
      setSaving(false);
    }
  };

  const upd = (k, v) => setForm(p => ({ ...p, [k]: v }));

  return (
    <div className="ae-page">
      <div className="ae-header">
        <div>
          <h1 className="ae-title">Gestion des entreprises</h1>
          <p className="ae-sub">Espace super-administrateur EKAJY</p>
        </div>
        <button className="ae-btn-primary" onClick={ouvrirCreer}>+ Nouvelle entreprise</button>
      </div>

      {loading ? (
        <div className="ae-loading">Chargement…</div>
      ) : (
        <div className="ae-table-wrap">
          <table className="ae-table">
            <thead>
              <tr>
                <th>Entreprise</th>
                <th>Email</th>
                <th>Téléphone</th>
                <th>Utilisateurs</th>
                <th>Projets</th>
                <th>Statut</th>
                <th>Créée le</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {entreprises.length === 0 && (
                <tr><td colSpan={8} className="ae-empty">Aucune entreprise</td></tr>
              )}
              {entreprises.map(e => (
                <tr key={e.id}>
                  <td className="ae-nom">{e.nom}</td>
                  <td>{e.email || '—'}</td>
                  <td>{e.telephone || '—'}</td>
                  <td className="ae-center">{e.nb_utilisateurs}</td>
                  <td className="ae-center">{e.nb_projets}</td>
                  <td><span className={`ae-badge ${e.actif ? 'ae-badge--actif' : 'ae-badge--inactif'}`}>{e.actif ? 'Active' : 'Inactive'}</span></td>
                  <td>{new Date(e.created_at).toLocaleDateString('fr-FR')}</td>
                  <td className="ae-actions">
                    <button className="ae-btn-edit" onClick={() => ouvrirModifier(e)}>Modifier</button>
                    <button className="ae-btn-delete" onClick={() => ouvrirSupprimer(e)}>Supprimer</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modale créer / modifier */}
      {(modale === 'creer' || modale === 'modifier') && (
        <div className="ae-overlay" onClick={fermer}>
          <div className="ae-modale" onClick={e => e.stopPropagation()}>
            <div className="ae-modale-header">
              <span>{modale === 'creer' ? 'Nouvelle entreprise' : `Modifier — ${selection?.nom}`}</span>
              <button className="ae-modale-close" onClick={fermer}>✕</button>
            </div>
            <div className="ae-modale-body">
              <div className="ae-section-title">Informations entreprise</div>
              <div className="ae-grid-2">
                <div className="ae-field">
                  <label>Nom <span className="ae-req">*</span></label>
                  <input value={form.nom} onChange={e => upd('nom', e.target.value)} placeholder="Ex : BTP Réunion Sarl" />
                </div>
                <div className="ae-field">
                  <label>Email</label>
                  <input type="email" value={form.email} onChange={e => upd('email', e.target.value)} placeholder="contact@entreprise.re" />
                </div>
                <div className="ae-field">
                  <label>Téléphone</label>
                  <input value={form.telephone} onChange={e => upd('telephone', e.target.value)} placeholder="0262 00 00 00" />
                </div>
                <div className="ae-field">
                  <label>Ville</label>
                  <input value={form.ville} onChange={e => upd('ville', e.target.value)} placeholder="Saint-Denis" />
                </div>
                <div className="ae-field ae-field--full">
                  <label>Adresse</label>
                  <input value={form.adresse} onChange={e => upd('adresse', e.target.value)} placeholder="12 Rue de la Paix" />
                </div>
                {modale === 'modifier' && (
                  <div className="ae-field">
                    <label>Statut</label>
                    <select value={form.actif} onChange={e => upd('actif', e.target.value === 'true')}>
                      <option value="true">Active</option>
                      <option value="false">Inactive</option>
                    </select>
                  </div>
                )}
              </div>

              {modale === 'creer' && (
                <>
                  <div className="ae-section-title" style={{ marginTop: 16 }}>Compte administrateur <span className="ae-hint-inline">(premier utilisateur éditeur)</span></div>
                  <div className="ae-grid-2">
                    <div className="ae-field">
                      <label>Nom</label>
                      <input value={form.admin_nom} onChange={e => upd('admin_nom', e.target.value)} placeholder="Nom de l'admin" />
                    </div>
                    <div className="ae-field">
                      <label>Email <span className="ae-req">*</span></label>
                      <input type="email" value={form.admin_email} onChange={e => upd('admin_email', e.target.value)} placeholder="admin@entreprise.re" />
                    </div>
                    <p className="ae-hint">Un email d'invitation sera envoyé automatiquement.</p>
                  </div>
                </>
              )}

              {erreur && <div className="ae-erreur">{erreur}</div>}
            </div>
            <div className="ae-modale-footer">
              <button className="ae-btn-ghost" onClick={fermer}>Annuler</button>
              <button className="ae-btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Enregistrement…' : modale === 'creer' ? 'Créer' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale suppression */}
      {modale === 'supprimer' && (
        <div className="ae-overlay" onClick={fermer}>
          <div className="ae-modale ae-modale--sm" onClick={e => e.stopPropagation()}>
            <div className="ae-modale-header">
              <span>Supprimer l'entreprise</span>
              <button className="ae-modale-close" onClick={fermer}>✕</button>
            </div>
            <div className="ae-modale-body">
              <p>Supprimer <strong>{selection?.nom}</strong> ? Cette action supprimera également tous ses projets, constats et utilisateurs.</p>
              {erreur && <div className="ae-erreur">{erreur}</div>}
            </div>
            <div className="ae-modale-footer">
              <button className="ae-btn-ghost" onClick={fermer}>Annuler</button>
              <button className="ae-btn-danger" onClick={handleSupprimer} disabled={saving}>
                {saving ? 'Suppression…' : 'Supprimer définitivement'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
