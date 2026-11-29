import { memo } from "react";
import { IconByName } from "src/components/icons";
import { resolveIconName } from "./icon-name";
import "./dynamic-icon.scss";

// A page or property icon by name. The name is resolved in ./icon-name,
// which also carries names saved while Folio drew Material Symbols; an
// unknown one falls back to the default page icon.
//
// Weight, fill and variant are gone with the glyph font: Lucide draws one
// stroke, so an icon's look is its colour and its size.
function DynamicIconImpl({
  name,
  size = 16,
  className,
  style,
}: {
  name?: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <IconByName
      name={resolveIconName(name)}
      size={size}
      className={["dynamic-icon", className].filter(Boolean).join(" ")}
      style={style}
    />
  );
}

export const DynamicIcon = memo(DynamicIconImpl);
