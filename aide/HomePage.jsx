import { Building2, FileCheck2, Users, Wallet } from "lucide-react";
import PublicHero from "../components/PublicHero";


const FEATURES = [
  { icon: Building2, title: "Projets et chantiers", text: "Suivez l'avancement de chaque bâtiment, plan et constat au même endroit." },
  { icon: Users, title: "Équipes", text: "Organisez vos équipes et leurs tâches sur le terrain." },
  { icon: Wallet, title: "Dépenses", text: "Gardez le contrôle du budget et des ressources de chaque projet." },
  { icon: FileCheck2, title: "Procès-verbaux", text: "Générez vos PV de mise en eau et de réception en quelques clics." },
];

export default function HomePage() {
  return (
    <>
      <main>
        <PublicHero />
        <section id="fonctionnalites" className="scroll-mt-20 bg-white py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-3xl font-bold text-[#18304F]">Fonctionnalités</h2>
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map(({ icon: Icon, title, text }) => (
                <div key={title} className="rounded-2xl border border-slate-200 bg-[#EFF6FF] p-6">
                  <Icon className="h-7 w-7 text-[#DC2626]" />
                  <h3 className="mt-4 font-semibold text-[#18304F]">{title}</h3>
                  <p className="mt-2 text-sm text-[#64748B]">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </>
  );
}