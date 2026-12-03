import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { siteInfo } from "../config/siteInfo";

const LIENS = [
  { label: "Accueil", to: "/" },
  { label: "À propos", to: "/about" },
  { label: "Contact", to: "/contact" },
  { label: "Activer ma licence", to: "/activation-licence" },
];

export default function PublicHeader() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [ouvert, setOuvert] = useState(false);

  const classeLien = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? "bg-slate-100 text-[#DC2626]" : "text-[#18304F] hover:bg-slate-50"}`;

  async function seDeconnecter() {
    setOuvert(false);
    await logout();
    navigate("/", { replace: true });
  }

  const boutons = user ? (
    <>
      <Link to="/dashboard" onClick={() => setOuvert(false)} className="rounded-lg px-3 py-2 text-sm font-medium text-[#18304F] hover:bg-slate-50">
        Tableau de bord
      </Link>
      <button type="button" onClick={seDeconnecter} className="rounded-lg border border-[#18304F] px-4 py-2 text-sm font-medium text-[#18304F]">
        Déconnexion
      </button>
    </>
  ) : (
    <Link to="/login" onClick={() => setOuvert(false)} className="rounded-lg bg-[#18304F] px-4 py-2 text-sm font-medium text-white">
      Connexion
    </Link>
  );

  return (
    <header className="sticky top-0 z-40 bg-white shadow-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center">
          {siteInfo.logo
            ? <img src={siteInfo.logo} alt={siteInfo.nom} className="h-9 w-auto" />
            : <span className="text-xl font-bold text-[#18304F]">{siteInfo.nom}</span>}
        </Link>

        <nav aria-label="Navigation principale" className="hidden items-center gap-1 md:flex">
          {LIENS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === "/"} className={classeLien}>{l.label}</NavLink>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">{boutons}</div>

        <button type="button" className="md:hidden"
          aria-label={ouvert ? "Fermer le menu" : "Ouvrir le menu"} onClick={() => setOuvert(!ouvert)}>
          {ouvert ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {ouvert && (
        <div className="space-y-1 border-t border-slate-100 px-4 pb-4 pt-2 md:hidden">
          {LIENS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === "/"} onClick={() => setOuvert(false)}
              className={(s) => `block ${classeLien(s)}`}>
              {l.label}
            </NavLink>
          ))}
          <div className="flex flex-wrap items-center gap-2 pt-2">{boutons}</div>
        </div>
      )}
    </header>
  );
}