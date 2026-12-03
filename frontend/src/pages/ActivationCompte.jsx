import { useState } from 'react';
import '../styles/AuthPages.css';
import { BASE_URL } from '../config';

export default function ActivationCompte() {
  const token = new URLSearchParams(window.location.search).get('token');
  const [mdp,      setMdp]      = useState('');
  const [confirm,  setConfirm]  = useState('');
  // `token` est lu une seule fois depuis l'URL et ne change jamais pendant
  // la vie du composant : c'est un état dérivé au premier rendu, pas une
  // synchronisation avec un système externe → pas besoin d'useEffect,
  // on initialise directement le state avec la bonne valeur.
  const [status,   setStatus]   = useState(token ? 'idle' : 'invalid'); // idle | loading | success | error | invalid
  const [message,  setMessage]  = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (mdp !== confirm) { setMessage('Les mots de passe ne correspondent pas'); return; }
    if (mdp.length < 8)  { setMessage('Minimum 8 caractères'); return; }
    setStatus('loading');
    try {
      const res  = await fetch(`${BASE_URL}/auth/activer-compte`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, mot_de_passe: mdp }),
      });
      const data = await res.json();
      if (data.success) {
        setStatus('success');
        setTimeout(() => {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          window.location.href = '/';
        }, 2000);
      }
      else              { setStatus('error'); setMessage(data.message); }
    } catch {
      setStatus('error');
      setMessage('Erreur de connexion au serveur');
    }
  };

  if (status === 'invalid') return (
    <div className="auth-page">
      <div className="auth-card">
        <h2>Lien invalide</h2>
        <p className="auth-sub">Ce lien d'activation est invalide ou a déjà été utilisé.</p>
      </div>
    </div>
  );

  if (status === 'success') return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-success-icon">✓</div>
        <h2>Compte activé !</h2>
        <p className="auth-sub">Votre mot de passe a été défini. Vous pouvez maintenant vous connecter.</p>
        <a href="/" className="auth-btn">Aller à la connexion</a>
      </div>
    </div>
  );

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h2>Activez votre compte</h2>
        <p className="auth-sub">Choisissez un mot de passe pour accéder à E-Kajy.</p>
        <form onSubmit={handleSubmit} className="auth-form">
          <label>
            <span>MOT DE PASSE</span>
            <input type="password" value={mdp} onChange={e => setMdp(e.target.value)} placeholder="Minimum 8 caractères" required />
          </label>
          <label>
            <span>CONFIRMER</span>
            <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="Répétez le mot de passe" required />
          </label>
          {message && <p className="auth-error">{message}</p>}
          <button type="submit" disabled={status === 'loading'}>
            {status === 'loading' ? 'Activation...' : 'Activer mon compte'}
          </button>
        </form>
      </div>
    </div>
  );
}