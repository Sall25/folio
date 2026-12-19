import { Play } from "src/components/icons";

/** A GIF, or a labelled placeholder until its file exists (src null). The
 *  same markup as a GIF inside an article (gifHtml in help-markdown.ts). */
export function HelpGif({
  src,
  label,
  className,
}: {
  src: string | null;
  label: string;
  className?: string;
}) {
  const cls = `help-gif${src ? "" : " help-gif--empty"}${className ? ` ${className}` : ""}`;
  if (!src) {
    return (
      <figure className={cls} role="img" aria-label={label}>
        <span className="help-gif__label">
          <Play size={14} aria-hidden />
          GIF · {label}
        </span>
      </figure>
    );
  }
  return (
    <figure className={cls}>
      <img src={src} alt={label} loading="lazy" />
    </figure>
  );
}
