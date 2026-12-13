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
      <div className="page-title-heading">
        <small className="eyebrow" lang="en"><bdi dir="ltr">{tag}</bdi></small>
        <h1>{title}</h1>
      </div>
      {description && <p title={description}>{description}</p>}
    </div>
  );
}
