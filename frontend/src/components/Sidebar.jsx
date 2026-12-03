import { FolderKanban, ClipboardList, Settings, Power } from "lucide-react";
import "../styles/Sidebar.css";
import logo from "../assets/logo.png";

function Sidebar({ activePage, setActivePage }) {
  const items = [
    { key: "home", icon: <FolderKanban size={22} />, label: "PROJETS" },
    { key: "constats", icon: <ClipboardList size={22} />, label: "CONSTATS" },
    { key: "params", icon: <Settings size={22} />, label: "PARAMS" },
  ];

  const projectPages = ["home", "liste", "creer"];
  const constatPages = ["constats", "liste-constats", "creer-constat"];

  const isActive = (key) => {
    if (key === "home") return projectPages.includes(activePage);
    if (key === "constats") return constatPages.includes(activePage);
    return activePage === key;
  };

  return (
    <header className="topbar">
      

      <img src={logo} alt="logo" className="app-logo" />

      {items.map((item) => (
        <div
          key={item.key}
          className={`nav-item ${isActive(item.key) ? "active" : ""}`}
          onClick={() => setActivePage(item.key)}
        >
          {item.icon}
          <span>{item.label}</span>
        </div>
      ))}
      <div className="nav-item power-btn">
        <Power size={22} />
      </div>
    </header>
  );
}

export default Sidebar;