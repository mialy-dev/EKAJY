import React, { useState } from 'react';
import { Globe, CheckCircle, Shield, Zap, Users, FileText, BarChart2, ArrowRight, Moon, Sun, MapPin, Clock, Download, FolderOpen } from 'lucide-react';
import loginLogo     from '../assets/loginlogo.png';
import loginLogoDark from '../assets/logodarkm.png';
import heroImg   from '../assets/couverture.png';
import { useTheme } from '../context/ThemeContext';
import '../styles/Landing.css';
import { API_URL } from '../services/api';

function FacebookIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" width={16} height={16} {...props}>
      <path d="M22 12a10 10 0 10-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.4h-1.2c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.4v7A10 10 0 0022 12z" />
    </svg>
  );
}

const FEATURES = [
  { icon: <FileText size={22} />,    label: 'Gestion des PV & constats',  desc: 'Créez, éditez et archivez vos procès-verbaux en quelques clics. Modèles prêts à l\'emploi.' },
  { icon: <Shield    size={22} />,   label: 'Suivi des réserves',          desc: 'Suivez chaque réserve jusqu\'à sa levée complète avec historique et relances automatiques.' },
  { icon: <BarChart2 size={22} />,   label: 'Tableaux de bord',            desc: 'Visualisez l\'avancement de vos chantiers en temps réel avec des indicateurs clés.' },
  { icon: <Users     size={22} />,   label: 'Multi-utilisateurs',          desc: 'Éditeurs, intervenants et administrateurs avec des droits d\'accès distincts.' },
  { icon: <Download  size={22} />,   label: 'Export PDF automatique',      desc: 'Générez vos rapports PDF professionnels en un clic, prêts à être envoyés.' },
  { icon: <MapPin    size={22} />,   label: 'Annotations sur plans',       desc: 'Placez des annotations directement sur vos plans PDF avec photos et remarques.' },
  { icon: <Clock     size={22} />,   label: 'Traçabilité complète',        desc: 'Historique complet de chaque action : qui a fait quoi et quand sur le chantier.' },
  { icon: <CheckCircle size={22} />, label: 'Levée des réserves',          desc: 'Workflow complet de la réserve à la levée avec notifications aux intervenants.' },
];

const ETAPES = [
  { num: '01', icon: <FolderOpen size={22} />, titre: 'Créez votre projet', desc: 'Importez vos plans PDF, configurez vos bâtiments et invitez votre équipe en quelques minutes.' },
  { num: '02', icon: <MapPin    size={22} />, titre: 'Annotez & constatez', desc: 'Placez des annotations sur vos plans, rédigez vos constats et prenez des photos directement depuis l\'application.' },
  { num: '03', icon: <Download  size={22} />, titre: 'Exportez & partagez', desc: 'Générez vos PV en PDF, suivez les levées de réserves et gardez une traçabilité complète de votre chantier.' },
];

const PLANS = [
  {
    id: 'starter', nom: 'Starter', prix: '49', periode: '/ mois',
    desc: 'Idéal pour les petites équipes',
    features: ['1 projet actif', '3 utilisateurs', 'Export PDF', 'Support email'],
    accent: false,
  },
  {
    id: 'pro', nom: 'Pro', prix: '89', periode: '/ mois',
    desc: 'Pour les chantiers en croissance',
    features: ['Projets illimités', '10 utilisateurs', 'Tout Starter +', 'Tableau de bord avancé', 'Relances automatiques'],
    accent: true, badge: 'Populaire',
  },
  {
    id: 'enterprise', nom: 'Entreprise', prix: 'Sur devis', periode: '',
    desc: 'Pour les grandes structures',
    features: ['Tout Pro +', 'Utilisateurs illimités', 'Intégration sur mesure', 'Support dédié'],
    accent: false,
  },
];

export default function Landing({ onAcceder }) {
  const [licenceKey, setLicenceKey] = useState('');
  const [error,      setError]      = useState('');
  const [loading,    setLoading]    = useState(false);
  const { dark, toggle } = useTheme();
const handleSubmit = async (e) => {
  e.preventDefault();
  setError('');
  const cle = licenceKey.trim().toUpperCase();
  if (!cle) { setError('Entrez votre clé de licence'); return; }
  setLoading(true);

  try {
    const res = await fetch(`${API_URL}/licences/activer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: cle }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.message || 'Clé de licence invalide ou expirée');
      return;
    }

    localStorage.setItem('licence', cle);
    localStorage.setItem('licence_type', data.type);

    if (data.type === 'demo') {
      const r = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'demo@ekajy.fr', mot_de_passe: 'Demo1234!' }),
      });
      const d = await r.json();
      if (!d.success) { setError('Compte démo indisponible'); return; }
      localStorage.setItem('token', d.token);
      localStorage.setItem('user', JSON.stringify(d.user));
      onAcceder('demo', d.user);
    } else {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      onAcceder('pro', null);
    }
  } catch {
    setError('Erreur de connexion au serveur');
  } finally {
    setLoading(false);
  }
};

  return (
    <div className="ld-wrap">

      {/* ── NAV ── */}
      <nav className="ld-nav">
        <img src={dark ? loginLogoDark : loginLogo} alt="E-Kajy" className="ld-nav-logo" />
        <div className="ld-nav-links">
          <a href="#fonctionnalites">Fonctionnalités</a>
          <a href="#tarifs">Tarifs</a>
          <a href="#licence" className="ld-nav-cta">Activer ma licence</a>
          <button className="ld-theme-btn" onClick={toggle} title={dark ? 'Mode clair' : 'Mode sombre'}>
            {dark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </nav>

      {/* ── HERO ── */}
      <section className="ld-hero">
        <div className="ld-hero-inner">
          <div className="ld-hero-badge">
            <Zap size={12} /> ERP Bâtiment nouvelle génération
          </div>
          <h1>
           Gardez le contrôle de vos <span className="ld-accent">chantiers</span>
          </h1>
          <p className="ld-hero-sub">
            Rédaction de PV, suivi des réserves, relances automatiques —
            tout ce dont votre équipe a besoin, dans un seul outil.
          </p>
          <div className="ld-hero-actions">
            <a href="#licence" className="ld-btn-primary">
              Commencer maintenant <ArrowRight size={16} />
            </a>
            <a href="#tarifs" className="ld-btn-ghost">Voir les tarifs</a>
          </div>

          {/* Mockup */}
          <div className="ld-hero-mockup">
            <div className="ld-hero-mockup-bar">
              <span className="ld-mockup-dot" />
              <span className="ld-mockup-dot" />
              <span className="ld-mockup-dot" />
              <div className="ld-mockup-url">app.ekajy.re</div>
            </div>
            <img src={heroImg} alt="Aperçu E-Kajy" />
          </div>
        </div>
      </section>

      {/* ── PROOF ── */}
      <div className="ld-proof">
        <strong>La Réunion</strong>
        <span className="ld-proof-divider" />
        <span>Conçu par des professionnels du terrain</span>
        <span className="ld-proof-divider" />
        <span>Données hébergées en France</span>
        <span className="ld-proof-divider" />
        <strong>Support réactif</strong>
      </div>

      {/* ── FONCTIONNALITÉS ── */}
      <section className="ld-features" id="fonctionnalites">
        <p className="ld-section-label">Fonctionnalités</p>
        <h2 className="ld-section-title">Tout pour piloter vos chantiers</h2>
        <div className="ld-features-grid">
          {FEATURES.map((f) => (
            <div key={f.label} className="ld-feature-card">
              <div className="ld-feature-icon">{f.icon}</div>
              <div className="ld-feature-text">
                <span className="ld-feature-label">{f.label}</span>
                <span className="ld-feature-desc">{f.desc}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── COMMENT ÇA MARCHE ── */}
      <section className="ld-steps">
        <p className="ld-section-label">Comment ça marche</p>
        <h2 className="ld-section-title">Opérationnel en 3 étapes</h2>
        <div className="ld-steps-grid">
          {ETAPES.map((e, i) => (
            <React.Fragment key={e.num}>
              <div key={e.num} className="ld-step">
                <div className="ld-step-num">{e.num}</div>
                <div className="ld-step-icon">{e.icon}</div>
                <h3 className="ld-step-titre">{e.titre}</h3>
                <p className="ld-step-desc">{e.desc}</p>
              </div>
              {i < ETAPES.length - 1 && (
                <div className="ld-step-connector">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14M13 6l6 6-6 6"/>
                  </svg>
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </section>



      {/* ── TARIFS ── */}
      <section className="ld-pricing" id="tarifs">
        <p className="ld-section-label">Tarifs</p>
        <h2 className="ld-section-title">Choisissez votre formule</h2>
        <div className="ld-pricing-grid">
          {PLANS.map(plan => (
            <div key={plan.id} className={`ld-plan${plan.accent ? ' ld-plan--accent' : ''}`}>
              {plan.badge && <span className="ld-plan-badge">{plan.badge}</span>}
              <div className="ld-plan-nom">{plan.nom}</div>
              <div className="ld-plan-prix">
                {plan.periode
                  ? <><strong>{plan.prix}€</strong><span>{plan.periode}</span></>
                  : <strong>{plan.prix}</strong>}
              </div>
              <p className="ld-plan-desc">{plan.desc}</p>
              <div className="ld-plan-sep" />
              <ul className="ld-plan-features">
                {plan.features.map(f => (
                  <li key={f}><CheckCircle size={14} />{f}</li>
                ))}
              </ul>
              <a href="#licence" className={plan.accent ? 'ld-btn-primary' : 'ld-btn-outline'}>
                Choisir {plan.nom}
              </a>
            </div>
          ))}
        </div>
      </section>

      {/* ── LICENCE ── */}
      <section className="ld-licence" id="licence">
        <div className="ld-licence-card">
          <div className="ld-licence-left">
            <div className="ld-licence-dots" aria-hidden="true" />
            <img src={dark ? loginLogoDark : loginLogo} alt="E-Kajy" className="ld-licence-logo" />
            <h2>Vous avez déjà<br />une <span>licence ?</span></h2>
            <p>Entrez votre clé pour accéder à votre espace E-Kajy.</p>
            <div className="ld-licence-hint">
              <Shield size={13} /> Clé de démo : <code>EKAJY-DEMO</code>
            </div>
          </div>

          <div className="ld-licence-right">
            <div className="ld-licence-right-dots" aria-hidden="true" />
            <div className="ld-licence-form-wrap">
              <h3>Activer ma licence</h3>
              <form className="ld-licence-form" onSubmit={handleSubmit}>
                <label>
                  <span>Clé de licence</span>
                  <input
                    type="text"
                    placeholder="EKAJY-XXXX-XXXX-XXXX"
                    value={licenceKey}
                    onChange={e => setLicenceKey(e.target.value)}
                    spellCheck={false}
                    autoComplete="off"
                  />
                </label>
                {error && <p className="ld-error">{error}</p>}
                <button type="submit" disabled={loading}>
                  {loading ? 'Vérification…' : 'Accéder à l\'application'}
                </button>
              </form>
              <p className="ld-licence-contact">
                Pas encore de licence ?{' '}
                <a href="https://wa.me/261326771841" target="_blank" rel="noreferrer">Contactez-nous</a>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="ld-footer">
        <div className="ld-footer-social">
          <a href="#" className="ld-footer-link"><FacebookIcon /> E-kajy</a>
          <a href="https://bmconcept.re/" className="ld-footer-link"><Globe size={15} />bmconcept.re</a>
        </div>
        <div className="ld-footer-contact">
          <strong>Contact :</strong>
          <span>etude@bmconcept.re</span>
        </div>
      </footer>

    </div>
  );
}
