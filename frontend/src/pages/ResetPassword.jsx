import { useState, useEffect } from 'react';
import '../styles/AuthPages.css';
import { API_URL } from '../services/api';

export default function ResetPassword() {
  const token = new URLSearchParams(window.location.search).get('token');
  const [mdp,     setMdp]     = useState('');
  const [confirm, setConfirm] = useState('');
  const [status,  setStatus]  = useState('idle');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) setStatus('invalid');
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mdp !== confirm) { setMessage('Les mots de passe ne correspondent pas'); return; }
    if (mdp.length < 8)  { setMessage('Minimum 8 caractères'); return; }
    setStatus('loading');
    try {
      const res  = await fetch(`${API_URL}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, mot_de_passe: mdp }),
      });
      const data = await res.json();
      if (data.success) setStatus('success');
      else { setStatus('idle'); setMessage(data.message); }
    } catch {
      setStatus('idle');
      setMessage('Erreur de connexion au serveur');
    }
  };

  if (status === 'invalid') return (
    <div className="auth-page">
      <div className="auth-card">
        <h2>Lien invalide</h2>
        <p className="auth-sub">Ce lien est invalide ou a expiré. Faites une nouvelle demande.</p>
        <a href="/" className="auth-btn">Retour</a>
      </div>
    </div>
  );

  if (status === 'success') return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-success-icon">✓</div>
        <h2>Mot de passe mis à jour</h2>
        <p className="auth-sub">Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.</p>
        <a href="/" className="auth-btn">Aller à la connexion</a>
      </div>
    </div>
  );

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h2>Nouveau mot de passe</h2>
        <p className="auth-sub">Choisissez un nouveau mot de passe pour votre compte.</p>
        <form onSubmit={handleSubmit} className="auth-form">
          <label>
            <span>NOUVEAU MOT DE PASSE</span>
            <input type="password" value={mdp} onChange={e => setMdp(e.target.value)} placeholder="Minimum 8 caractères" required />
          </label>
          <label>
            <span>CONFIRMER</span>
            <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="Répétez le mot de passe" required />
          </label>
          {message && <p className="auth-error">{message}</p>}
          <button type="submit" disabled={status === 'loading'}>
            {status === 'loading' ? 'Enregistrement...' : 'Enregistrer'}
          </button>
        </form>
      </div>
    </div>
  );
}
