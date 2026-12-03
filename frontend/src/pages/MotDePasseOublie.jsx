import { useState } from 'react';
import '../styles/AuthPages.css';
import { API_URL } from '../services/api';

export default function MotDePasseOublie({ onRetour }) {
  const [email,   setEmail]   = useState('');
  const [status,  setStatus]  = useState('idle'); // idle | loading | sent
  const [message, setMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus('loading');
    try {
      const res  = await fetch(`${API_URL}/auth/mot-de-passe-oublie`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (data.success) setStatus('sent');
      else { setStatus('idle'); setMessage(data.message); }
    } catch {
      setStatus('idle');
      setMessage('Erreur de connexion au serveur');
    }
  };

  if (status === 'sent') return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-success-icon">✉</div>
        <h2>Email envoyé</h2>
        <p className="auth-sub">Si cet email est associé à un compte, vous recevrez un lien de réinitialisation dans quelques minutes.</p>
        <button type="button" className="auth-btn-link" onClick={onRetour}>← Retour à la connexion</button>
      </div>
    </div>
  );

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h2>Mot de passe oublié</h2>
        <p className="auth-sub">Entrez votre adresse email pour recevoir un lien de réinitialisation.</p>
        <form onSubmit={handleSubmit} className="auth-form">
          <label>
            <span>EMAIL</span>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="votre@email.com" required />
          </label>
          {message && <p className="auth-error">{message}</p>}
          <button type="submit" disabled={status === 'loading'}>
            {status === 'loading' ? 'Envoi...' : 'Envoyer le lien'}
          </button>
        </form>
        <button type="button" className="auth-btn-link" onClick={onRetour}>← Retour à la connexion</button>
      </div>
    </div>
  );
}
