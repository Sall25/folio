import { useTranslation } from "react-i18next";
import { Search } from "src/components/icons";
import { useSearch } from "../search/search-context";
import { isMac } from "src/lib/tiptap-utils";
import "./sidebar-search-input.scss";
import { Badge } from "src/components/tiptap-ui-primitive/badge";
import { useIsMobile } from "src/hooks/use-breakpoint";
import { useEditorLayoutActions } from "../context/editor-layout-context";

// The sidebar's search bar, at the top of the navigation. It looks like a
// field but is a button: it opens the search palette, which finds pages by
// title (typos forgiven) and by the text inside them. Ctrl/⌘+P does the same.
export function SidebarSearchInput() {
  const { t } = useTranslation();
  const { onOpenChange: openPalette } = useSearch();
  const paletteKeys = isMac() ? "⌘P" : "Ctrl+P";
  const isMobile = useIsMobile();
  const { onCollapsedChange } = useEditorLayoutActions();
  const open = () => {
    openPalette?.(true);
    // On a phone the palette opens over the page, not over the sidebar.
    if (isMobile) onCollapsedChange(true);
  };

  return (
    <div
      className="sb-search"
      role="button"
      tabIndex={0}
      aria-haspopup="dialog"
      aria-label={t("search.title", "Search")}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        open();
      }}
    >
      <Search className="sb-search__icon" size={18} aria-hidden />

      {/* Only shows the hint; clicks go to the bar, which opens the palette. */}
      <input
        className="sb-search__input"
        readOnly
        tabIndex={-1}
        placeholder={t("find.placeholder", "Search in pages…")}
        aria-hidden
      />

      <Badge>{paletteKeys}</Badge>
    </div>
  );
}
