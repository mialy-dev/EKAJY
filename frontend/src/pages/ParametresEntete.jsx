import { useState } from 'react';
import { useEntete, ENTETE_DEFAUT } from '../hooks/useEntete';
import '../styles/ParametresEntete.css';

export default function ParametresEntete() {
  const { entete, sauvegarder, loading } = useEntete();
  const [form, setForm]   = useState({ ...ENTETE_DEFAUT });
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [init, setInit]   = useState(false);

  if (!init && !loading) {
    setForm({ ...entete });
    setInit(true);
  }

  const update = (key, val) => { setSaved(false); setForm(p => ({ ...p, [key]: val })); };

  const handleLogo = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => update('logo', ev.target.result);
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    setSaving(true);
    await sauvegarder(form);
    setSaved(true);
    setSaving(false);
  };

  if (loading) return <div className="pe-page"><div className="pe-loading">Chargement…</div></div>;

  return (
    <div className="pe-page">
      <div className="pe-card">

        <div className="pe-card-header">
          <div className="pe-card-title">Paramètres entreprise</div>
          <p className="pe-card-sub">Ces informations apparaissent sur tous les procès-verbaux générés.</p>
        </div>

        <div className="pe-body">

          {/* Ligne 1 : Logo + Aperçu */}
          <div className="pe-row-logo">
            <div className="pe-logo-zone">
              <span className="pe-label">Logo</span>
              <div className="pe-logo-box">
                {form.logo
                  ? <img src={form.logo} alt="logo" className="pe-logo-img" />
                  : <span className="pe-logo-placeholder">LOGO</span>
                }
              </div>
              <div className="pe-logo-btns">
                <label className="pe-btn-secondary">
                  {form.logo ? 'Changer' : '+ Importer'}
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleLogo} />
                </label>
                {form.logo && (
                  <button type="button" className="pe-btn-danger-sm" onClick={() => update('logo', null)}>✕</button>
                )}
              </div>
              <p className="pe-hint">PNG / JPG recommandé</p>
            </div>

            <div className="pe-preview">
              <span className="pe-label">Aperçu en-tête PV</span>
              <div className="pe-preview-box">
                <div className="pe-preview-logo">
                  {form.logo
                    ? <img src={form.logo} alt="logo" className="pe-preview-img" />
                    : <div className="pe-preview-logo-placeholder">LOGO</div>
                  }
                </div>
                <div className="pe-preview-coords">
                  <strong>{form.nom || '—'}</strong>
                  <span>{form.adresse || '—'}</span>
                  <span>{form.ville || '—'}</span>
                  <span>Tél : {form.tel || '—'}</span>
                  <span>{form.email || '—'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Ligne 2 : Nom + Adresse */}
          <div className="pe-row-2">
            <div className="pe-field">
              <label className="pe-label">Nom de la société <span className="pe-required">*</span></label>
              <input className="pe-input" value={form.nom} onChange={e => update('nom', e.target.value)} placeholder="Ex : E.T.C. Sarl" />
            </div>
            <div className="pe-field">
              <label className="pe-label">Adresse</label>
              <input className="pe-input" value={form.adresse} onChange={e => update('adresse', e.target.value)} placeholder="Ex : 68a Rue Léopold Rambaud" />
            </div>
          </div>

          {/* Ligne 3 : Ville + Tél + Email */}
          <div className="pe-row-3">
            <div className="pe-field">
              <label className="pe-label">Ville / Code postal</label>
              <input className="pe-input" value={form.ville} onChange={e => update('ville', e.target.value)} placeholder="Ex : 97490 - Sainte-Clotilde" />
            </div>
            <div className="pe-field">
              <label className="pe-label">Téléphone</label>
              <input className="pe-input" value={form.tel} onChange={e => update('tel', e.target.value)} placeholder="Ex : 0262 86 57 65" />
            </div>
            <div className="pe-field">
              <label className="pe-label">Email</label>
              <input className="pe-input" type="email" value={form.email} onChange={e => update('email', e.target.value)} placeholder="Ex : contact@societe.re" />
            </div>
          </div>

        </div>

        <div className="pe-footer">
          <button type="button" className="pe-btn-ghost" onClick={() => { setForm({ ...ENTETE_DEFAUT }); setSaved(false); }}>
            Réinitialiser
          </button>
          <button type="button" className="pe-btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Enregistrement…' : saved ? '✓ Enregistré' : 'Enregistrer'}
          </button>
        </div>

      </div>
    </div>
  );
}
