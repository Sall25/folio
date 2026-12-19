import { useTranslation } from "react-i18next";
import { Check, ChevronDown, PencilLine } from "src/components/icons";
import { Button, ButtonGroup } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "src/components/tiptap-ui-primitive/dropdown-menu";
import { usePageCapabilities } from "src/hooks/use-page-role";
import type { ID } from "src/types";
import { setSuggestModeChosen, useSuggestModeChosen } from "../suggest-mode";
import "./suggestions.scss";

/**
 * The toolbar's Editing / Suggesting switch. Someone who can edit picks
 * whether their changes apply or wait as suggestions; someone with Can
 * suggest always suggests, so they see the label alone. Hidden for people
 * who can only view or comment.
 */
export function SuggestModeButton({ pageId }: { pageId: ID | null }) {
  const { t } = useTranslation();
  const { canSuggest, canEditContent } = usePageCapabilities(pageId);
  const chosen = useSuggestModeChosen(pageId);
  if (!pageId || !canSuggest) return null;

  const suggesting = !canEditContent || chosen;
  const label = suggesting
    ? t("suggestions.mode.suggesting", "Suggesting")
    : t("suggestions.mode.editing", "Editing");

  if (!canEditContent) {
    return (
      <Button
        type="button"
        variant="ghost"
        className="suggest-mode is-on"
        tooltip={t(
          "suggestions.mode.only",
          "You can suggest on this page: your edits wait for someone to accept them",
        )}
      >
        <PencilLine className="tiptap-button-icon" />
        <span className="tiptap-button-text">{label}</span>
      </Button>
    );
  }

  const options = [
    {
      on: false,
      title: t("suggestions.mode.editing", "Editing"),
      hint: t("suggestions.mode.editingHint", "Edit the page directly"),
    },
    {
      on: true,
      title: t("suggestions.mode.suggesting", "Suggesting"),
      hint: t(
        "suggestions.mode.suggestingHint",
        "Your edits become suggestions others accept",
      ),
    },
  ];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className={`suggest-mode${suggesting ? " is-on" : ""}`}
          aria-label={t("suggestions.mode.label", "Editing mode")}
        >
          <PencilLine className="tiptap-button-icon" />
          <span className="tiptap-button-text">{label}</span>
          <ChevronDown className="tiptap-button-icon-sub" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} portal>
        <Card className="suggest-mode-menu">
          <CardBody>
            <ButtonGroup>
              {options.map((o) => (
                <DropdownMenuItem key={String(o.on)} asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    className="suggest-mode-menu__item"
                    onClick={() => setSuggestModeChosen(pageId, o.on)}
                  >
                    <span className="suggest-mode-menu__check">
                      {suggesting === o.on && <Check size={15} />}
                    </span>
                    <span className="suggest-mode-menu__text">
                      <span className="suggest-mode-menu__title">
                        {o.title}
                      </span>
                      <span className="suggest-mode-menu__hint">{o.hint}</span>
                    </span>
                  </Button>
                </DropdownMenuItem>
              ))}
            </ButtonGroup>
          </CardBody>
        </Card>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
