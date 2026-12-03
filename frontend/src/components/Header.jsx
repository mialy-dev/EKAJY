import { useState } from "react";
import { Wrench, History, Moon, Sun, Bell} from "lucide-react";
import logo     from "../assets/logo2.png";
import logoDark from "../assets/logo1.png";
import FileMenu from "./FileMenu";
import { useTheme } from "../context/ThemeContext";
import "../styles/Header.css";

const MAIN_TABS = ["Fichier", "Projets", "Constats"];

const OUTILS_ITEMS = [
  { key: "Réserves",             editorOnly: false },
  { key: "Remarques",            editorOnly: false },
  { key: "États des projets",    editorOnly: false },
  { key: "Suivi",                editorOnly: false, label: "Suivi de chantier" },
  { key: "Gestion utilisateurs", editorOnly: true  },
  { key: "mes-demandes",         editorOnly: false, intervenantOnly: true, label: "Mes demandes" },
  { key: "Rapport d'entretien",    editorOnly: false, label: "Rapport d'entretien" },
  { key: "Temps de tâche",          editorOnly: false, label: "Temps de tâche" },
];

export default function Header({
  title = "Gestion suivie de chantier",
  defaultActiveTab = "Projets",
  activeTab,
  onTabChange,
  onFileMenuAction,
  onLogout,
  showHistorique,
  onToggleHistorique,
  nonLues = 0,
  currentUser,
  currentProjetId,
  onOuvrirProjet,
  licenceType,
  children,
}) {
  const [internalTab,       setInternalTab]       = useState(defaultActiveTab);
  const [showFileMenu,         setShowFileMenu]         = useState(false);
  const [showOutils,           setShowOutils]           = useState(false);
  const [pinnedTabs,           setPinnedTabs]           = useState(["Réserves", "États des projets"]);
  const [mobileMenuOpen,       setMobileMenuOpen]       = useState(false);

  const currentTab = activeTab || internalTab;

  const handleTabClick = (tab) => {
    setMobileMenuOpen(false);
    if (tab === "Fichier") {
      setShowFileMenu((prev) => !prev);
      return;
    }
    setShowFileMenu(false);
    setShowOutils(false);
    setInternalTab(tab);
    onTabChange?.(tab);
  };

  const togglePin = (key) => {                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  
    setPinnedTabs(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const handleFileMenuItemClick = (action) => {
    switch (action) {
      case "fermer":
        setShowFileMenu(false);
        break;
      case "quitter":
        onLogout?.();
        setShowFileMenu(false);
        break;
      default:
        onFileMenuAction?.(action);
        setShowFileMenu(false);
        break;
    }
  };

  const isActive = (tab) =>
    currentTab === tab || (tab === "Fichier" && showFileMenu);

  const isDemo = licenceType === 'demo';
  const { dark, toggle } = useTheme();

  return (
    <div className="app-shell">
      {isDemo && (
        <div className="demo-banner">
          <Bell size={13} />
          Mode démo — Fonctionnalités limitées.
          <a href="#" onClick={(e) => {
            e.preventDefault();
            localStorage.removeItem('licence');
            localStorage.removeItem('licence_type');
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.reload();
          }}>
            Activer une licence complète →
          </a>
        </div>
      )}
      <header className="app-header">
        <div className="app-header__container">

          {/* Hamburger */}
          <button
            type="button"
            className={`app-header__hamburger${mobileMenuOpen ? " open" : ""}`}
            onClick={() => setMobileMenuOpen(prev => !prev)}
            aria-label="Menu"
          >
            <span /><span /><span />
          </button>

          {/* Partie gauche */}
          <div className="app-header__left-section">
            <div className="app-header__top">
              <div className="app-header__left">
                <img src={dark ? logoDark : logo} alt="Logo" className="app-header__logo" />
              </div>
              <div className="app-header__title">{title}</div>
            </div>

            <nav className="app-header__tabs">
              {MAIN_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => handleTabClick(tab)}
                  className={`app-header__tab ${isActive(tab) ? "app-header__tab--active" : ""}`}
                >
                  {tab}
                </button>
              ))}

              <div className="app-header__chantier-tabs">
                {pinnedTabs.length === 0 ? (
                  <span className="app-header__chantier-title">{title}</span>
                ) : (
                  pinnedTabs.map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => handleTabClick(tab)}
                      className={`app-header__tab ${isActive(tab) ? "app-header__tab--active" : ""}`}
                    >
                      {tab}
                    </button>
                  ))
                )}
              </div>
            </nav>

            {mobileMenuOpen && (
              <nav className="app-header__mobile-menu">
                {[...MAIN_TABS, ...pinnedTabs].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => handleTabClick(tab)}
                    className={`app-header__tab ${isActive(tab) ? "app-header__tab--active" : ""}`}
                  >
                    {tab}
                  </button>
                ))}
              </nav>
            )}

            {showFileMenu && (
              <FileMenu
                activeItem="liste"
                onMenuItemClick={handleFileMenuItemClick}
                onClose={() => setShowFileMenu(false)}
                currentProjetId={currentProjetId}
                currentUser={currentUser}
                onTabChange={(tab) => { setShowFileMenu(false); onTabChange?.(tab); }}
                onOuvrirProjet={(id) => {
                  setShowFileMenu(false);
                  onOuvrirProjet?.(id);
                }}
              />
            )}
          </div>

          {/* Partie droite */}
          <div className="app-header__right">
            <button
              type="button"
              className="app-header__theme-btn"
              title={dark ? 'Mode clair' : 'Mode sombre'}
              onClick={toggle}
            >
              {dark ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            <button
              type="button"
              className="app-header__outils-btn"
              title="Outils"
              onClick={() => setShowOutils((prev) => !prev)}
            >
              <Wrench size={15} />
              <span>Outils</span>
            </button>

            {showOutils && (
              <div className="app-header__outils-dropdown">
                <p className="outils-title">Outils</p>
                <ul>
                  {OUTILS_ITEMS.filter(i => {
                    if (i.editorOnly && currentUser?.role !== 'editeur') return false;
                    if (i.intervenantOnly && currentUser?.role === 'editeur') return false;
                    return true;
                  }).map(item => {
                    const pinned = pinnedTabs.includes(item.key);
                    return (
                      <li key={item.key}>
                        <button
                          type="button"
                          className={pinned ? 'outils-item--pinned' : ''}
                          onClick={() => {
                            togglePin(item.key);
                            if (!pinned) { setShowOutils(false); onTabChange?.(item.key); }
                          }}
                        >
                          <span className="outils-pin-dot">{pinned ? '●' : '○'}</span>
                          {item.label || item.key}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <button
              type="button"
              className={`app-header__histo-btn${showHistorique ? " active" : ""}`}
              title="Historique"
              onClick={onToggleHistorique}
            >
              <History size={15} />
              <span>Historique</span>
              {nonLues > 0 && <span className="notif-badge">{nonLues}</span>}
            </button>

            {currentUser && (
              <div className="app-header__user">
                <span className="app-header__user-name">{currentUser.nom}</span>
                {/* <span className="app-header__user-role">{currentUser.role}</span> */}
              </div>
            )}

          </div>
        </div>
      </header>

      <main className="app-content">
        {children}
      </main>
    </div>
  );
}