import { useState, useEffect, lazy, Suspense } from "react";
import api from "./services/api";
import Header from "./components/Header";
import WhatsAppButton from "./components/WhatsAppButton";
import "./App.css";
// Préchargement CSS des pages lazy pour éviter le flash de styles cassés
import "./styles/ListeProjets.css";
import "./styles/Avancements.css";
import "./styles/ListeReserves.css";
import "./styles/ListeConstats.css";
import "./styles/ProjetTable.css";

// Pages publiques
const Landing          = lazy(() => import("./pages/Landing"));
const Login            = lazy(() => import("./pages/Login"));
const ActivationCompte = lazy(() => import("./pages/ActivationCompte"));
const ResetPassword    = lazy(() => import("./pages/ResetPassword"));
const MotDePasseOublie = lazy(() => import("./pages/MotDePasseOublie"));

// Pages app (chargées à la demande)
const Home                = lazy(() => import("./pages/Home"));
const ListeProjets        = lazy(() => import("./pages/ListeProjets"));
const CreerProjet         = lazy(() => import("./pages/CreerProjet"));
const CreerConstat        = lazy(() => import("./pages/CreerConstat"));
const ListeConstats       = lazy(() => import("./pages/listeConstat"));
const ListeRemarques      = lazy(() => import("./pages/ListeRemarques"));
const ListeReserves       = lazy(() => import("./pages/ListeReserves"));
const Avancements         = lazy(() => import("./pages/Avancements"));
const GestionUtilisateurs = lazy(() => import("./pages/GestionUtilisateurs"));
const ParametresEntete    = lazy(() => import("./pages/ParametresEntete"));
const AdminEntreprises    = lazy(() => import("./pages/AdminEntreprises"));
const Brouillons          = lazy(() => import("./pages/Brouillons"));
const RapportEntretien    = lazy(() => import("./pages/RapportEntretien"));
const SuiviChantier       = lazy(() => import("./pages/SuiviChantier"));
const TempsTache          = lazy(() => import("./pages/TempsTache"));
const HistoriquePanel     = lazy(() => import("./components/HistoriquePanel"));

// Modales tableau de bord (chargées à la demande)
const ModalTableauDeBord = lazy(() =>
  import("./components/TableauDeBord").then(m => ({ default: m.ModalTableauDeBord }))
);
const ModalRelances = lazy(() =>
  import("./components/TableauDeBord").then(m => ({ default: m.ModalRelances }))
);

const Spinner = () => (
  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "#94a3b8", fontSize: 14 }}>
    Chargement…
  </div>
);

function AppInner() {
  const [activePage,        setActivePage]        = useState("home");
  const [licenceOk,         setLicenceOk]         = useState(() => !!localStorage.getItem('licence'));
  const [licenceType,       setLicenceType]       = useState(() => localStorage.getItem('licence_type') || 'demo');
  const [currentUser,       setCurrentUser]       = useState(() => {
    const u = localStorage.getItem('user');
    return u ? JSON.parse(u) : null;
  });
  const [showTDB,           setShowTDB]           = useState(false);
  const [showRelances,      setShowRelances]      = useState(false);
  const [showForgot,        setShowForgot]        = useState(false);
  const [selectedConstatId, setSelectedConstatId] = useState(null);
  const [selectedProjetId,  setSelectedProjetId]  = useState(null);
  const [editConstatId,     setEditConstatId]     = useState(null);
  const [showHistorique,    setShowHistorique]    = useState(false);
  const [nonLues,           setNonLues]           = useState(0);
  const [currentProjetId,   setCurrentProjetId]   = useState(null);
  const [saveCallback,      setSaveCallback]      = useState(null);

  useEffect(() => {
    if (!currentUser) return;
    const fetchBadge = () =>
      api.get('/notifications/non-lues-count')
        .then(r => setNonLues(r.data.count || 0))
        .catch(() => {});
    fetchBadge();
    const interval = setInterval(fetchBadge, 60000);
    return () => clearInterval(interval);
  }, [currentUser?.id]);

  const renderPage = () => {
    switch (activePage) {
      case "home":
        return <Home
          setActivePage={setActivePage}
          mode="projets"
          userRole={licenceType === 'demo' ? 'intervenant' : currentUser?.role}
          onOuvrirProjet={(id) => { setSelectedProjetId(id); setCurrentProjetId(id); setActivePage("creer"); }}
        />;

      case "liste":
        return (
          <ListeProjets
            setActivePage={setActivePage}
            userRole={licenceType === 'demo' ? 'intervenant' : currentUser?.role}
            onEditProjet={(id) => {
              setSelectedProjetId(id);
              setActivePage("creer");
            }}
            onOuvrirConstat={(id) => {
              setSelectedConstatId(id);
              setActivePage("constats");
            }}
          />
        );

      case "creer":
        return (
          <CreerProjet
            setActivePage={setActivePage}
            projetId={selectedProjetId}
            onRetour={() => { setSelectedProjetId(null); setCurrentProjetId(null); setActivePage("liste"); }}
            onProjetOuvert={(id) => setCurrentProjetId(id)}
            onRegisterSave={(fn) => setSaveCallback(() => fn)}
            onOuvrirConstat={(id) => {
              setSelectedConstatId(id);
              setActivePage("constats");
            }}
            onCreerConstat={() => {
              setActivePage("creer-constat");
            }}
          />
        );

      case "constats":
        return (
          <Home
            setActivePage={setActivePage}
            mode="constats"
            selectedConstatId={selectedConstatId}
            onRetour={() => { setSelectedConstatId(null); setActivePage("constats"); }}
            onOuvrirConstat={(id) => { setSelectedConstatId(id); setActivePage("constats"); }}
          />
        );

      case "brouillons":
        return (
          <Brouillons
            setActivePage={setActivePage}
            userRole={licenceType === 'demo' ? 'intervenant' : currentUser?.role}
            onOuvrirConstat={(id) => {
              setSelectedConstatId(id);
              setActivePage("constats");
            }}
          />
        );

      case "liste-constats":
        return (
          <ListeConstats
            setActivePage={setActivePage}
            userRole={licenceType === 'demo' ? 'intervenant' : currentUser?.role}
            onSelectConstat={(id) => {
              setSelectedConstatId(id);
              setActivePage("constats");
            }}
            onEditConstat={(id) => {
              setEditConstatId(id);
              setActivePage("editer-constat");
            }}
          />
        );

      case "editer-constat":
        return <CreerConstat key={editConstatId} setActivePage={setActivePage} constatId={editConstatId} />;

      case "creer-constat":
        return <CreerConstat key="nouveau" setActivePage={setActivePage} />;

      case "liste-remarques":
        return <ListeRemarques setActivePage={setActivePage} />;

      case "reserves":
        return <ListeReserves userRole={currentUser?.role} />;

      case "avancements":
        return <Avancements onNavigateToReserves={() => setActivePage('reserves')} />;

      case "suivi":
        return (
          <SuiviChantier
            onOuvrirProjet={(id) => {
              setSelectedProjetId(id);
              setCurrentProjetId(id);
              setActivePage("creer");
            }}
          />
        );

      case "Temps de tâche":
        return (
          <TempsTache
            projetId={currentProjetId}
            onChangerProjet={(id) => setCurrentProjetId(id)}
          />
        );

      case "utilisateurs":
        return <GestionUtilisateurs userRole={licenceType === 'demo' ? 'intervenant' : currentUser?.role} />;

      case "parametres-entete":
        return <ParametresEntete />;

      case "admin-entreprises":
        return <AdminEntreprises />;

      case "Rapport d'entretien":
        return <RapportEntretien />;

      default:
        return <Home setActivePage={setActivePage} />;
    }
  };

  const handleTabChange = (tab) => {
    switch (tab) {
      case "Projets":
        setActivePage("liste");
        setSelectedConstatId(null);
        setSelectedProjetId(null);
        setCurrentProjetId(null);
        break;
      case "Constats":
        setActivePage("liste-constats");
        setSelectedConstatId(null);
        break;
      case "Réserves":
        setActivePage("reserves");
        break;
      case "États des projets":
        setActivePage("avancements");
        break;
      case "Suivi":
        setActivePage("suivi");
        break;
      case "Remarques":
        setActivePage("liste-remarques");
        break;
      case "Gestion utilisateurs":
      case "utilisateurs":
      case "mes-demandes":
        setActivePage("utilisateurs");
        break;
      case "Rapport d'entretien":
        setActivePage("Rapport d'entretien");
        break;
      case "Temps de tâche":
        setActivePage("Temps de tâche");
        break;
      case "parametres-entete":
        setActivePage("parametres-entete");
        break;
      default:
        break;
    }
  };

  const handleFileMenuAction = (action) => {
    switch (action) {
      case "liste":
        setActivePage("liste");
        break;
      case "ouvrir":
        break;
      case "ouvrir-projet":
        break;
      case "enregistrer":
        if (saveCallback) saveCallback();
        break;
      default:
        break;
    }
  };

  const PAGES_PROJETS      = ["home", "liste", "creer"];
  const PAGES_CONSTATS     = ["constats", "liste-constats", "creer-constat", "voir-constat"];
  const PAGES_RESERVES     = ["reserves"];
  const PAGES_AVANCEMENTS  = ["avancements"];
  const PAGES_SUIVI        = ["suivi"];
  const PAGES_REMARQUES    = ["liste-remarques"];
  const PAGES_UTILISATEURS = ["utilisateurs"];
  const PAGES_TEMPS_TACHE  = ["Temps de tâche"];

  const activeHeaderTab =
    PAGES_PROJETS.includes(activePage)      ? "Projets"              :
    PAGES_CONSTATS.includes(activePage)     ? "Constats"             :
    PAGES_RESERVES.includes(activePage)     ? "Réserves"             :
    PAGES_AVANCEMENTS.includes(activePage)  ? "États des projets"    :
    PAGES_SUIVI.includes(activePage)        ? "Suivi"                :
    PAGES_REMARQUES.includes(activePage)    ? "Remarques"            :
    PAGES_UTILISATEURS.includes(activePage) ? "Gestion utilisateurs" :
    PAGES_TEMPS_TACHE.includes(activePage)  ? "Temps de tâche"          : "Projets";

  if (!licenceOk) {
    return (
      <Suspense fallback={<Spinner />}>
        <Landing onAcceder={(type, user) => {
          setLicenceType(type);
          setLicenceOk(true);
          setCurrentUser(user ?? null);
        }} />
      </Suspense>
    );
  }

  if (showForgot) return (
    <Suspense fallback={<Spinner />}>
      <MotDePasseOublie onRetour={() => setShowForgot(false)} />
    </Suspense>
  );

  if (!currentUser) {
    return (
      <Suspense fallback={<Spinner />}>
        <Login
          onLogin={(user) => setCurrentUser(user)}
          onMotDePasseOublie={() => setShowForgot(true)}
        />
      </Suspense>
    );
  }

  // Superadmin EKAJY → interface dédiée
  if (currentUser.role === 'superadmin') {
    return (
      <div className="app">
        <div style={{ padding: '10px 20px', background: '#0f172a', color: '#94a3b8', fontSize: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: '#f1f5f9', fontWeight: 700 }}>EKAJY — Super Administration</span>
          <button onClick={() => { localStorage.removeItem('token'); localStorage.removeItem('user'); window.location.reload(); }} style={{ background: 'none', border: '1px solid #334155', color: '#94a3b8', borderRadius: 5, padding: '4px 12px', cursor: 'pointer', fontSize: 12 }}>Déconnexion</button>
        </div>
        <Suspense fallback={<Spinner />}>
          <AdminEntreprises />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="app">
      <WhatsAppButton currentUser={currentUser} />
      <Suspense fallback={null}>
        {showTDB      && <ModalTableauDeBord onClose={() => setShowTDB(false)} />}
        {showRelances && <ModalRelances      onClose={() => setShowRelances(false)} />}
      </Suspense>
      <Header
        onTabChange={handleTabChange}
        activeTab={activeHeaderTab}
        onOpenTableauDeBord={() => setShowTDB(true)}
        onOpenRelances={() => setShowRelances(true)}
        onLogout={() => {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          setCurrentUser(null);
        }}
        licenceType={licenceType}
        showHistorique={showHistorique}
        onToggleHistorique={() => setShowHistorique(p => !p)}
        nonLues={nonLues}
        currentUser={currentUser}
        currentProjetId={currentProjetId}
        onFileMenuAction={handleFileMenuAction}
        onOuvrirProjet={(id) => {
          setSelectedProjetId(id);
          setCurrentProjetId(id);
          setActivePage("creer");
        }}
      >
        <div style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
          <div style={{ flex: 1, minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <Suspense fallback={<Spinner />} style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
              {renderPage()}
            </Suspense>
          </div>
          {showHistorique && (
            <Suspense fallback={null}>
              <HistoriquePanel onBadgeChange={setNonLues} />
            </Suspense>
          )}
        </div>
      </Header>
    </div>
  );
}

function App() {
  const path = window.location.pathname;
  if (path === '/invitation')     return <Suspense fallback={<Spinner />}><ActivationCompte /></Suspense>;
  if (path === '/reset-password') return <Suspense fallback={<Spinner />}><ResetPassword /></Suspense>;
  return <AppInner />;
}

export default App;