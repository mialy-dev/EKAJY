// Login.jsx
import { useState } from 'react';
import { Globe } from 'lucide-react';
import "../styles/Login.css";
import loginLogo from "../assets/loginlogo.png";
import svg from "../assets/svg.png";
import essaiGratuit from "../assets/essaiGratuit.png";

function FacebookIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" width={16} height={16} {...props}>
      <path d="M22 12a10 10 0 10-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.4h-1.2c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.4v7A10 10 0 0022 12z" />
    </svg>
  );
}

function Login({ onLogin, onMotDePasseOublie }) {
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(false);


const handleSubmit = async (e) => {
  e.preventDefault();

  setError('');
  setLoading(true);

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        mot_de_passe: password
      })
    });

    const data = await res.json();

    if (!res.ok || !data.success) {
      setError(data.message || 'Identifiants incorrects');
      return;
    }

    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));

    onLogin(data.user);

  } catch (error) {
    console.error('Erreur de connexion :', error);
    setError('Impossible de contacter le serveur.');

  } finally {
    setLoading(false);
  }
};


  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-body">

          {/* Colonne gauche : branding */}
          <section className="login-left">
            <div className="login-dots" aria-hidden="true" />

            <img src={svg} alt="" className="login-scribble" aria-hidden="true" />

            <div className="login-brand">
              <img src={loginLogo} alt="Logo" className="login-brand-logo" />
            </div>

            <div className="login-left-content">
              <h1>
                Gérez vos<br />
                <span className="accent">chantiers</span> en<br />
                toute maîtrise
              </h1>
              <div className="login-rules">
                <span className="login-rule login-rule-red" />
                <span className="login-rule login-rule-black" />
              </div>
              {/* <p className="login-quote">
                « Un ERP Bâtiment conçu par un professionnel du terrain,
                pour les vrais besoins du chantier. »
              </p>

              <svg className="login-squiggle" width="46" height="16" viewBox="0 0 46 16" fill="none" aria-hidden="true">
                <path d="M1 8c3-7 6-7 9 0s6 7 9 0 6-7 9 0 6 7 9 0 6-7 8 0"
                      stroke="#9a9da5" strokeWidth="1.6" strokeLinecap="round" />
              </svg> */}
              <div className="login-quote-row">
  <p className="login-quote">
    « Un ERP Bâtiment conçu par un professionnel du terrain,
    pour les vrais besoins du chantier. »
  </p>

  <svg className="login-squiggle" width="46" height="16" viewBox="0 0 46 16" fill="none" aria-hidden="true">
    <path d="M1 8c3-7 6-7 9 0s6 7 9 0 6-7 9 0 6 7 9 0 6-7 8 0"
          stroke="#9a9da5" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
</div>
            </div>
          </section>

          {/* Connecteur : image "Essai gratuit" */}
          <div className="login-connector" aria-hidden="true">
            <img src={essaiGratuit} alt="" className="connector-image" />
          </div>

          {/* Colonne droite : formulaire de connexion */}
          <section className="login-right">
            <div className="login-right-topcircle" aria-hidden="true" />
            <div className="login-brand-dots" aria-hidden="true" />

            <div className="login-right-content">
              <h2>Connexion à <span>votre espace</span></h2>

              <form className="login-form" onSubmit={handleSubmit}>
                <label>
                  <span>EMAIL</span>
                  <input
                    type="email"
                    placeholder="Entrez votre adresse email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                  />
                </label>

                <label>
                  <span>MOT DE PASSE</span>
                  <input
                    type="password"
                    placeholder="**********"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                  />
                </label>

                {error && <p className="login-error">{error}</p>}

                <button type="submit" disabled={loading}>
                  {loading ? 'Connexion...' : 'Se connecter'}
                </button>

                <button type="button" className="login-forgot" onClick={onMotDePasseOublie}>
                  Mot de passe oublié ?
                </button>
              </form>
            </div>
          </section>
        </div>

        {/* Bouton retour landing */}
        <button
          type="button"
          onClick={() => { localStorage.removeItem('licence'); window.location.reload(); }}
          style={{ position: 'absolute', top: 14, right: 16, background: 'none', border: 'none', color: '#9aa3b1', fontSize: 11, fontWeight: 600, cursor: 'pointer', letterSpacing: '.04em', zIndex: 10 }}
        >
          ← Voir la landing
        </button>

        {/* Bandeau bas */}
        <footer className="login-footer">
          <div className="login-footer-social">
            <a href="#" className="login-footer-link">
              <FacebookIcon />
              E-kajy
            </a>
            <a href="#" className="login-footer-link">
              <Globe size={16} strokeWidth={2.2} />
              bmconcept.re
            </a>
          </div>

          <div className="login-footer-contact">
            <strong>Contactez-nous à :</strong>
            <span>etude@bmconcept.re</span>
          </div>
        </footer>
      </div>
    </div>
  );
}


export default Login;