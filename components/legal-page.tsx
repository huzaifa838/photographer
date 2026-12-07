import type { ReactNode } from "react";

export function LegalPage({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <section className="page-shell">
      <header className="page-heading">
        <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{intro}</p></div>
      </header>
      <div className="legal-copy">
        <p>Effective date: November 28, 2026</p>
        {children}
      </div>
    </section>
  );
}
