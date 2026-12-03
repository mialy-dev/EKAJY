import { LegalPage } from "../components/LegalPage";


export default function AboutPage() {
  return (
    <LegalPage title="À propos d'E-KAJY">
      <div className="space-y-8">

        <section>
          <p className="text-lg font-medium text-gray-800">
            Bienvenue sur E-KAJY, votre plateforme dédiée à la
            gestion et au suivi des bâtiments et des projets de construction.
          </p>
          <p>
            E-KAJY est une solution numérique conçue pour faciliter
            l'organisation, la coordination et le suivi des activités
            liées aux projets de construction.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-primary">
            Notre mission
          </h2>
          <p>
            Notre mission est de simplifier la gestion des projets
            de construction en centralisant les informations,
            les documents et les activités dans un espace de travail unique.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-primary">
            Nos fonctionnalités
          </h2>
          <ul className="list-disc space-y-2 pl-6">
            <li>Gestion et suivi des chantiers.</li>
            <li>Gestion des plans et documents techniques.</li>
            <li>Suivi des équipes et des intervenants.</li>
            <li>Gestion des dépenses et des ressources.</li>
            <li>Création et consultation des procès-verbaux.</li>
            <li>Suivi des constats et annotations.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-bold text-primary">
            Notre vision
          </h2>
          <p>
            Nous souhaitons rendre la gestion des projets de construction
            plus accessible, organisée et efficace grâce aux outils numériques.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-primary">
            Nos valeurs
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border p-4">
              <h3 className="font-semibold">Organisation</h3>
              <p>Centraliser les informations et faciliter le travail quotidien.</p>
            </div>
            <div className="rounded-lg border p-4">
              <h3 className="font-semibold">Transparence</h3>
              <p>Favoriser un meilleur suivi des activités et des projets.</p>
            </div>
            <div className="rounded-lg border p-4">
              <h3 className="font-semibold">Innovation</h3>
              <p>Mettre les technologies numériques au service de la construction.</p>
            </div>
            <div className="rounded-lg border p-4">
              <h3 className="font-semibold">Fiabilité</h3>
              <p>Encourager une gestion rigoureuse des informations.</p>
            </div>
          </div>
        </section>

      </div>
    </LegalPage>
  );
}
