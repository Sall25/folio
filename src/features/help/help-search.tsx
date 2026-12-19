import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Input } from "src/components/tiptap-ui-primitive/input";
import {
  Card,
  CardBody,
  CardItemGroup,
} from "src/components/tiptap-ui-primitive/card";
import {
  categoryTitle,
  helpHref,
  searchArticles,
  type HelpArticle,
  type HelpLang,
} from "./help-content";
import type { HelpCopy } from "./help-copy";

/** The big search bar: results as you type, arrows to move, Enter to open.
 *  Ctrl+K (or ⌘K) puts the cursor in it. */
export function HelpSearch({
  c,
  lang,
  articles,
}: {
  c: HelpCopy;
  lang: HelpLang;
  articles: HelpArticle[];
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(
    () => searchArticles(articles, query),
    [articles, query],
  );
  const open = query.trim().length > 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openArticle = (a: HelpArticle) => {
    setQuery("");
    window.location.hash = helpHref(a.category, a.slug);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && results[active]) {
      e.preventDefault();
      openArticle(results[active]);
    } else if (e.key === "Escape") {
      setQuery("");
    }
  };

  return (
    <div className="help-search" role="search">
      <label className="help-search__box">
        <Search size={19} className="help-search__icon" aria-hidden />
        <span className="help-visually-hidden">{c.searchLabel}</span>
        <Input
          ref={inputRef}
          type="search"
          className="help-search__input"
          placeholder={c.searchPlaceholder}
          value={query}
          role="combobox"
          aria-expanded={open}
          aria-controls="help-search-results"
          aria-autocomplete="list"
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        <kbd className="help-search__kbd">Ctrl K</kbd>
      </label>
      {open && (
        <Card className="help-search__results">
          <CardBody>
            {results.length === 0 ? (
              <p className="help-search__none">{c.searchNone}</p>
            ) : (
              <CardItemGroup id="help-search-results" role="listbox">
                {results.map((a, i) => (
                  <Button
                    key={a.key}
                    type="button"
                    variant="ghost"
                    role="option"
                    aria-selected={i === active}
                    data-active-state={i === active ? "on" : "off"}
                    className="help-search__result"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => openArticle(a)}
                  >
                    <span className="help-search__title">{a.title}</span>
                    <span className="help-search__where">
                      {categoryTitle(a.category, lang)}
                    </span>
                  </Button>
                ))}
              </CardItemGroup>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
