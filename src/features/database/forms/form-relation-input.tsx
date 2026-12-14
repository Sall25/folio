import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useDebounce } from "use-debounce";
import { Check, Plus, X } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import { Input } from "src/components/tiptap-ui-primitive/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import { getFormRelationOptions } from "src/api/forms";
import type { ID } from "src/types";
import "./form-relation-input.scss";

/** A relation question's answer: the pages picked from the related database,
 *  as chips, and a search to pick more. The list comes from the server
 *  (form_relation_options), so people answering never need access to the
 *  related database itself. The answer is the picked pages' ids. */
export function FormRelationInput({
  sourceId,
  viewId,
  propertyId,
  value,
  onChange,
  maxChoices,
  inputId,
}: {
  sourceId: ID;
  viewId: ID;
  propertyId: ID;
  value: ID[];
  onChange: (value: ID[]) => void;
  maxChoices?: number | null;
  inputId: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debounced] = useDebounce(query.trim(), 250);
  // What the picked pages are called, kept as they are picked (the list
  // changes with the search, the chips must not).
  const [titles, setTitles] = useState<Record<ID, string>>({});

  const options = useQuery({
    queryKey: ["form-relation", sourceId, viewId, propertyId, debounced],
    queryFn: () =>
      getFormRelationOptions(sourceId, viewId, propertyId, debounced),
    enabled: open,
    staleTime: 30_000,
  });

  const picked = Array.isArray(value) ? value : [];
  const full = maxChoices != null && picked.length >= maxChoices;
  const nameOf = (id: ID) =>
    titles[id] || t("database.form.relation.untitled");
  const toggle = (id: ID, title: string) => {
    setTitles((prev) => ({ ...prev, [id]: title }));
    onChange(
      picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id],
    );
  };

  return (
    <div className="form-relation" id={inputId}>
      {picked.map((id) => (
        <span key={id} className="form-relation__chip">
          <span className="form-relation__chip-label">{nameOf(id)}</span>
          <Button
            variant="ghost"
            size="small"
            className="form-relation__chip-remove"
            aria-label={t("database.form.relation.remove", { name: nameOf(id) })}
            onClick={() => onChange(picked.filter((x) => x !== id))}
          >
            <X className="tiptap-button-icon" size={12} />
          </Button>
        </span>
      ))}
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery("");
        }}
      >
        <PopoverTrigger asChild>
          <Button variant="ghost" className="form-relation__add" type="button">
            <Plus className="tiptap-button-icon" size={14} />
            <span className="tiptap-button-text">
              {t("database.form.relation.select")}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="bottom"
          align="start"
          style={{ zIndex: 1300 }}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <Card className="form-relation__panel">
            <CardBody>
              <Input
                autoFocus
                value={query}
                placeholder={t("database.form.relation.search")}
                aria-label={t("database.form.relation.search")}
                onChange={(e) => setQuery(e.target.value)}
                // A form's own keys (Enter submits it) stay out of the search.
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
              />
              <div className="form-relation__list" role="listbox" aria-multiselectable>
                {(options.data ?? []).map((o) => {
                  const on = picked.includes(o.id);
                  return (
                    <Button
                      key={o.id}
                      variant="ghost"
                      type="button"
                      role="option"
                      aria-selected={on}
                      className="form-relation__row"
                      disabled={full && !on}
                      onClick={() => toggle(o.id, o.title)}
                    >
                      <span className="tiptap-button-text">
                        {o.title || t("database.form.relation.untitled")}
                      </span>
                      {on && <Check className="tiptap-button-icon" size={14} />}
                    </Button>
                  );
                })}
                {options.isSuccess && options.data.length === 0 && (
                  <span className="form-relation__empty">
                    {t("database.form.relation.empty")}
                  </span>
                )}
                {options.isLoading && (
                  <span className="form-relation__empty">
                    {t("database.form.relation.loading")}
                  </span>
                )}
              </div>
            </CardBody>
          </Card>
        </PopoverContent>
      </Popover>
    </div>
  );
}
