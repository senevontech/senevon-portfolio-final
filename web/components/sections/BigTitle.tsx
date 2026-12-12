import type { CSSProperties, ElementType } from "react";

/*
 * Oversized section title: Onest, full orange, tight letter spacing (-0.045em). Each word sits
 * in a mask and rises in, one after another, when the title scrolls into view (ScrollFX
 * adds .is-in). The words stay in the text with their spaces, so it reads as one heading.
 */
export function BigTitle({
  text,
  id,
  as: Tag = "h2",
  className = ""
}: {
  text: string;
  id?: string;
  as?: ElementType;
  className?: string;
}) {
  const words = text.split(" ");
  return (
    <Tag id={id} className={`sx-title ${className}`} data-reveal>
      {words.map((w, i) => (
        <span key={i}>
          <span className="sx-word">
            <span style={{ "--i": i } as CSSProperties}>{w}</span>
          </span>
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </Tag>
  );
}
