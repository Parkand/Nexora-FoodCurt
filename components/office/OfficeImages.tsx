import type {OfficeImage} from "@/domain/office";

export function officeImageUrl(letter: string, image: string) {
  return `/api/office-letters?${new URLSearchParams({letter, image})}`;
}

export function OfficeImagePreview({src, name, size}: {src: string; name: string; size?: number}) {
  return <span className="row" style={{minWidth: 0}}>
    <img src={src} alt="" width={72} height={54} loading="lazy" style={{objectFit: "contain"}}/>
    <span style={{overflowWrap: "anywhere"}}>{name}{size !== undefined && <small> · {(size / 1_000_000).toLocaleString("fa-IR", {maximumFractionDigits: 3, minimumFractionDigits: 0})} مگابایت</small>}</span>
  </span>;
}

export default function OfficeImages({letterId, images}: {letterId: string; images: OfficeImage[]}) {
  if (!images.length) return null;
  return <section className="stack">
    <h3>تصاویر پیوست</h3>
    <ul>{images.map(image => <li key={image.id}>
      <a href={officeImageUrl(letterId, image.id)} target="_blank" rel="noreferrer"><OfficeImagePreview src={officeImageUrl(letterId, image.id)} name={image.name} size={image.size}/></a>
    </li>)}</ul>
  </section>;
}
