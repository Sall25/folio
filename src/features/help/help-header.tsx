import { useEffect, useState } from "react";
import { SiDiscord, SiGithub } from "react-icons/si";
import { Menu, Moon, Sun, X } from "src/components/icons";
import { FolioMark } from "src/components/brand/folio-mark";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import type { HelpLang } from "./help-content";
import type { HelpCopy } from "./help-copy";
import { DISCORD_URL, GITHUB_URL } from "src/features/landing/landing-links";

const go = (href: string) => {
  window.location.hash = href;
};

export interface HelpHeaderProps {
  c: HelpCopy;
  lang: HelpLang;
  onLang: (lang: HelpLang) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  themeLabel: string;
  languageLabel: string;
  /** null hides Log in (already signed in). */
  signIn: string | null;
  cta: string;
  onSignIn: () => void;
  onGetStarted: () => void;
}

/** The public pages' header, in three groups spaced around each other: the
 *  links (Help, Download, GitHub, Discord), Folio in the middle, and the
 *  language, theme, Sign in and Try Folio free. On phones the links and
 *  settings fold into a menu and Folio moves to the left. */
export function HelpHeader({
  c,
  lang,
  onLang,
  theme,
  onToggleTheme,
  themeLabel,
  languageLabel,
  signIn,
  cta,
  onSignIn,
  onGetStarted,
}: HelpHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const navigate = (href: string) => {
    setMenuOpen(false);
    go(href);
  };

  const links = (
    <>
      <Button type="button" variant="ghost" onClick={() => navigate("#/")}>
        <span className="tiptap-button-text">{c.nav.help}</span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        onClick={() => navigate("#/download")}
      >
        <span className="tiptap-button-text">{c.nav.download}</span>
      </Button>
      <a
        className="tiptap-button help-header__link"
        data-style="ghost"
        href={GITHUB_URL}
        target="_blank"
        rel="noreferrer"
      >
        <SiGithub className="tiptap-button-icon" />
        <span className="tiptap-button-text">GitHub</span>
      </a>
      {DISCORD_URL && (
        <a
          className="tiptap-button help-header__link"
          data-style="ghost"
          href={DISCORD_URL}
          target="_blank"
          rel="noreferrer"
        >
          <SiDiscord className="tiptap-button-icon" />
          <span className="tiptap-button-text">Discord</span>
        </a>
      )}
    </>
  );

  const langSwitch = (
    <div className="help-header__lang" role="group" aria-label={languageLabel}>
      {(["fr", "en"] as const).map((l) => (
        <Button
          key={l}
          type="button"
          variant="ghost"
          size="small"
          aria-pressed={lang === l}
          data-active-state={lang === l ? "on" : "off"}
          onClick={() => onLang(l)}
        >
          <span className="tiptap-button-text">{l.toUpperCase()}</span>
        </Button>
      ))}
    </div>
  );

  const themeButton = (
    <Button
      type="button"
      variant="ghost"
      onClick={onToggleTheme}
      aria-label={themeLabel}
      tooltip={themeLabel}
    >
      {theme === "dark" ? (
        <Sun className="tiptap-button-icon" />
      ) : (
        <Moon className="tiptap-button-icon" />
      )}
    </Button>
  );

  return (
    <header className="help-header">
      <a href="#/" className="help-header__logo">
        <FolioMark size={30} title="" />
        Folio
      </a>
      <nav className="help-header__nav" aria-label={c.nav.label}>
        {links}
      </nav>
      <div className="help-header__end">
        <div className="help-header__wide">
          {langSwitch}
          {themeButton}
          {signIn && (
            <Button type="button" variant="ghost" onClick={onSignIn}>
              <span className="tiptap-button-text">{signIn}</span>
            </Button>
          )}
        </div>
        <Button
          type="button"
          variant="primary"
          className="help-header__cta"
          onClick={onGetStarted}
        >
          <span className="tiptap-button-text">{cta}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="help-header__menu-btn"
          aria-expanded={menuOpen}
          aria-controls="help-menu"
          aria-label={menuOpen ? c.nav.close : c.nav.menu}
          onClick={() => setMenuOpen((v) => !v)}
        >
          {menuOpen ? (
            <X className="tiptap-button-icon" />
          ) : (
            <Menu className="tiptap-button-icon" />
          )}
        </Button>
      </div>

      {menuOpen && (
        <Card id="help-menu" className="help-header__menu">
          <CardBody className="help-header__menu-body">
            {links}
            <div className="help-header__menu-row">
              {langSwitch}
              {themeButton}
            </div>
            {signIn && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setMenuOpen(false);
                  onSignIn();
                }}
              >
                <span className="tiptap-button-text">{signIn}</span>
              </Button>
            )}
          </CardBody>
        </Card>
      )}
    </header>
  );
}

export function HelpFooter({ c, lang }: { c: HelpCopy; lang: HelpLang }) {
  return (
    <footer className="help-footer">
      <span className="help-footer__brand">
        <FolioMark size={18} title="" />
        Folio
      </span>
      <span>{c.footer}</span>
      <span className="help-header__spacer" />
      <a href={GITHUB_URL} target="_blank" rel="noreferrer">
        GitHub
      </a>
      {DISCORD_URL && (
        <a href={DISCORD_URL} target="_blank" rel="noreferrer">
          Discord
        </a>
      )}
      <a href="#/download">{lang === "fr" ? "Télécharger" : "Download"}</a>
    </footer>
  );
}
