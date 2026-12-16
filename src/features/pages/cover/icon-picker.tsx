import { useState, useRef, useEffect, useMemo, useDeferredValue } from "react";
import { DEFAULT_ICON_COLOR, type IconName } from "./data/icon-list.js";
import {
  CardBody,
  CardGroupLabel,
  CardItemGroup,
} from "src/components/tiptap-ui-primitive/card";
import { Spacer } from "src/components/tiptap-ui-primitive/spacer/spacer.js";
import { useVirtualizer } from "@tanstack/react-virtual";
import { RecentIconRow } from "src/features/shell/sidebar/recent-icon-row/recent-icon-row.js";
import { useIconRecents } from "src/features/pages/cover/use-icon-recents.js";
import { Input } from "src/components/tiptap-ui-primitive/input/input.js";
import { useTranslation } from "react-i18next";
import { IconColorPopover } from "./icon-color-popover";
import { Button, ButtonGroup } from "src/components/tiptap-ui-primitive/button";
import { useLocalStorage } from "src/hooks/use-local-storage";
import {
  ICON_LOOKS,
  isIconLook,
  withLook,
  type IconLook,
} from "src/components/icons/icon-style";
import type { PhosphorEntry } from "src/components/icons/phosphor-catalog";

// What each look is called in the picker (iconStyle.* in common.json).
const LOOK_LABEL: Record<IconLook, string> = {
  thin: "iconStyle.thin",
  light: "iconStyle.light",
  regular: "iconStyle.regular",
  bold: "iconStyle.bold",
  fill: "iconStyle.filled",
  duotone: "iconStyle.duotone",
};


const ICONS_PER_ROW = 9;
type IconColor = string;

export function IconPicker({
  onSelect,
}: {
  onSelect: (n: IconName, color?: IconColor) => void;
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const deferred = useDeferredValue(query);
  const isStale = query !== deferred;

  const { t } = useTranslation();
  const { recents } = useIconRecents();
  // The look for the icon about to be picked. Each grid icon shows it, and
  // the picked name carries it ("bell;look:duotone").
  const [storedLook, setLook] = useLocalStorage<string>(
    "folio:icon-picker:look",
    "regular",
  );
  const look: IconLook = isIconLook(storedLook) ? storedLook : "regular";

  // Phosphor's catalog is big: it loads here, not with the page.
  const [catalog, setCatalog] = useState<PhosphorEntry[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    void import("src/components/icons/phosphor-catalog").then((m) => {
      if (!cancelled) setCatalog(m.PHOSPHOR_ICONS);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = deferred.trim().toLowerCase().replace(/[\s_]+/g, "-");
    return (catalog ?? [])
      .filter((e) => e.name.includes(q))
      .map((e) => ({ name: e.name, color: DEFAULT_ICON_COLOR.value }));
  }, [catalog, deferred]);

  // Group into rows of 8
  const rows = useMemo(
    () =>
      Array.from(
        { length: Math.ceil(filtered.length / ICONS_PER_ROW) },
        (_, i) => filtered.slice(i * ICONS_PER_ROW, (i + 1) * ICONS_PER_ROW),
      ),
    [filtered],
  );

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 36,
    overscan: 5,
  });

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <CardItemGroup orientation="vertical" style={{ width: "100%" }}>
      <Spacer orientation="vertical" size={8} />
      <CardItemGroup orientation="horizontal">
        <Spacer orientation="horizontal" size={5} />
        <Input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("iconStyle.search")}
        />
        <Spacer orientation="horizontal" size={5} />
      </CardItemGroup>
      <Spacer orientation="vertical" size={6} />
      <CardItemGroup orientation="horizontal" style={{ padding: "0 5px" }}>
        <ButtonGroup orientation="horizontal" style={{ gap: 2, flexWrap: "wrap" }}>
          {ICON_LOOKS.map((l) => (
            <Button
              key={l}
              variant={l === look ? "primary" : "ghost"}
              size="small"
              onClick={() => setLook(l)}
            >
              <span className="tiptap-button-text">{t(LOOK_LABEL[l])}</span>
            </Button>
          ))}
        </ButtonGroup>
      </CardItemGroup>
      <Spacer orientation="vertical" size={6} />
      <CardBody
        ref={scrollRef}
        style={{
          height: 290,
          overflowY: "auto",
          opacity: isStale ? 0.6 : 1,
          transition: "opacity 0.1s",
        }}
      >
        <RecentIconRow target="Icons" recents={recents} onSelect={onSelect} />
        <Spacer orientation="vertical" size={5} />
        <CardGroupLabel>{t("iconStyle.icons")}</CardGroupLabel>
        <Spacer orientation="vertical" size={2} />

        <div>
          {catalog && filtered.length === 0 ? (
            <span
              style={{
                textAlign: "center",
                fontSize: 13,
                color: "var(--tt-text-color)",
                padding: "16px 0",
                display: "block",
              }}
            >
              {t("iconStyle.noResults")}
            </span>
          ) : (
            <div
              style={{
                height: virtualizer.getTotalSize(),
                position: "relative",
              }}
            >
              {virtualizer.getVirtualItems().map((virtualRow) => {
                const row = rows[virtualRow.index];
                return (
                  <div
                    key={virtualRow.key}
                    style={{
                      position: "absolute",
                      top: virtualRow.start,
                      left: 0,
                      right: 0,
                      display: "flex",
                      width: "100%",

                      justifyContent: "space-between",
                    }}
                  >
                    {row.map(({ name, color }) => (
                      <IconColorPopover
                        key={name}
                        name={withLook(name, look)}
                        color={color}
                        onSelect={onSelect}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardBody>
    </CardItemGroup>
  );
}
