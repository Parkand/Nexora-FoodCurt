export default function PageTitle({
  title,
  tag,
  description,
}: {
  title: string;
  tag: string;
  description?: string;
}) {
  return (
    <div className="page-title">
      <small className="eyebrow">{tag}</small>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
  );
}
