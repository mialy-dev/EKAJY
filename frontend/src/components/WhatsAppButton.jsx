import '../styles/WhatsAppButton.css';

const WHATSAPP_NUMBER = '326771841';
const MESSAGE = encodeURIComponent("Bonjour, j'ai besoin d'aide avec l'application EKAJY.");

const ChatIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" width="28" height="28">
    {/* Grande bulle blanche */}
    <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3h11A2.5 2.5 0 0 1 18 5.5v7A2.5 2.5 0 0 1 15.5 15H9l-4 3v-3H4.5A2.5 2.5 0 0 1 2 12.5v-7z" fill="white"/>
    {/* Petite bulle semi-transparente en bas à droite */}
    <path d="M19 8h.5A2.5 2.5 0 0 1 22 10.5v5A2.5 2.5 0 0 1 19.5 18H19v2.5l-3-2.5h-3A2.5 2.5 0 0 1 10.5 15.5v-.5H15.5A2.5 2.5 0 0 0 18 12.5V8h1z" fill="white" fillOpacity="0.5"/>
  </svg>
);

export default function WhatsAppButton({ currentUser }) {
  const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${MESSAGE}`;

  return (
    <div className="wa-wrapper">
      <span className="wa-tooltip">Bienvenue{currentUser?.nom ? `, ${currentUser.nom}` : ''}&nbsp;! Notre équipe est disponible.</span>
      <a href={url} target="_blank" rel="noopener noreferrer" className="wa-fab" aria-label="Contacter le support">
        <ChatIcon />
      </a>
    </div>
  );
}
