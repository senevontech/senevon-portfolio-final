import type { Metadata } from "next";
import { ApplyButton } from "@/components/SiteModals";
import { careers, site, type Role } from "@/lib/content";

export const metadata: Metadata = {
  title: "Careers",
  description: "Remote-friendly roles at Senevon across engineering, design, data science, and growth."
};

// Group roles by team, keeping the order teams first appear in.
function groupByTeam(roles: Role[]) {
  const groups = new Map<string, Role[]>();
  for (const role of roles) {
    groups.set(role.team, [...(groups.get(role.team) ?? []), role]);
  }
  return [...groups.entries()];
}

export default function CareersPage() {
  const teams = groupByTeam(careers);

  return (
    <>
      <section className="hero">
        <div className="container">
          <p className="eyebrow">Careers</p>
          <h1>Join the team building the next Senevon systems.</h1>
          <p className="lead">Remote-friendly roles across engineering, design, data science, and growth.</p>
          <div className="actions">
            <a href="#open-roles" className="button">
              See open roles
            </a>
          </div>
        </div>
      </section>

      <section className="section" id="open-roles" aria-labelledby="roles-title">
        <div className="container">
          <header className="section__head">
            <p className="eyebrow">Open roles · {careers.length}</p>
            <h2 id="roles-title">Focused roles for builders with taste.</h2>
          </header>

          {teams.map(([team, roles]) => (
            <div key={team} style={{ marginTop: "3rem" }}>
              <h3 className="eyebrow" style={{ marginBottom: "1rem" }}>
                {team}
              </h3>
              <ul className="rows">
                {roles.map((role) => (
                  <li key={role.id} id={role.id} className="row">
                    <p className="small muted">
                      {role.type}
                      <br />
                      {role.location}
                      <br />
                      {role.level}
                    </p>
                    <div className="row__body">
                      <h4 className="h3">{role.title}</h4>
                      <p className="muted">{role.description}</p>
                      <ul className="tags mono muted">
                        {role.tags.map((t) => (
                          <li key={t}>{t}</li>
                        ))}
                      </ul>
                      <p>
                        <ApplyButton roleId={role.id}>Apply for this role</ApplyButton>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="apply-title">
        <div className="container stack">
          <p className="eyebrow">How to apply</p>
          <h2 id="apply-title">Send your profile.</h2>
          <p className="lead">
            Send your resume and a few lines about work you are proud of. Don’t see a fit? Send a general application.
          </p>
          <div className="actions" style={{ marginTop: "1.5rem" }}>
            <ApplyButton className="button">Apply now</ApplyButton>
            <a href={`mailto:${site.careersEmail}`}>Or email {site.careersEmail}</a>
          </div>
        </div>
      </section>
    </>
  );
}
