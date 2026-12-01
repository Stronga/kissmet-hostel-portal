export function PageHeader({ title, description, eyebrow }: { title: string; description?: string; eyebrow?: string }) {
  return (
    <div className="km-page-head">
      {eyebrow ? <p className="km-page-head__eyebrow">{eyebrow}</p> : null}
      <h1>{title}</h1>
      {description ? <p className="km-page-head__description">{description}</p> : null}
    </div>
  );
}
