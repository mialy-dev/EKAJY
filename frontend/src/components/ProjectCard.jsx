import "../styles/ProjectCard.css";

function ProjectCard({ title, icon, onClick }) {
  return (
    <div className="project-card" onClick={onClick}>
      <div className="card-icon">{icon}</div>
      <h3 className="card-title">{title}</h3>
    </div>
  );
}

export default ProjectCard;