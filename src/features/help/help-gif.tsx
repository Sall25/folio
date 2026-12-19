import { Play } from "src/components/icons";

/** A GIF or a screenshot, or a labelled placeholder until its file exists
 *  (src null). A GIF placeholder looks like one inside an article (gifHtml
 *  in help-markdown.ts). */
export function HelpGif({
  src,
  label,
  kind = "gif",
  className,
}: {
  src: string | null;
  label: string;
  kind?: "gif" | "screenshot";
  className?: string;
}) {
  const cls = `help-gif help-gif--${kind}${src ? "" : " help-gif--empty"}${className ? ` ${className}` : ""}`;
  if (!src) {
    return (
      <figure className={cls} role="img" aria-label={label}>
        <span className="help-gif__label">
          {kind === "gif" && <Play size={14} aria-hidden />}
          {kind === "gif" ? "GIF" : "Screenshot"} · {label}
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
