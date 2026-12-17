import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import type { Page, ID } from "src/types";
import {
  Database,
  Ellipsis,
  FileText,
  Plus,
  Star,
  X,
} from "src/components/icons";
import { Badge } from "src/components/tiptap-ui-primitive/badge";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Input } from "src/components/tiptap-ui-primitive/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import { Card, CardItemGroup } from "src/components/tiptap-ui-primitive/card";
import { TabItem, TabList } from "src/components/tiptap-ui-primitive/tabs";
import { PageItemIcon } from "../../page-item/page-item-icon";
import { useActivePageActions } from "../../context/active-page-context";
import { makePage } from "src/utils/make-page";
import { useCreatePage } from "src/hooks/use-create-page";
import { useCurrentPerson } from "src/hooks/use-session";
import { useIsMobile } from "src/hooks/use-breakpoint";
import { useCurrentWorkspace } from "src/hooks/use-workspaces";
import { useCurrentSpace } from "src/hooks/use-current-space";
import { usePagesBase } from "src/hooks/use-pages";
import { usePatchPage } from "src/hooks/use-patch-page";
import { patchPage } from "src/api/pages";
import { patchDataSource } from "src/api/data-sources";
import { queryKeys } from "src/lib/queryKeys";
import { describeTree } from "../copy-page-tree";
import { useAllSources } from "../use-all-sources";
import "./template-gallery.scss";

// ── People metadata (display contract) ──────────────────────────────────────
// Page carries no author data, so the parent supplies it from the People
// domain. Minimal display shape — not a domain type.
export interface TemplatePerson {
  id?: string;
  name: string;
  avatarUrl?: string | null;
}
export interface TemplateMeta {
  createdBy?: TemplatePerson;
}

interface TemplatesGalleryProps {
  open: boolean;
  templates: Page[];
  onClose: () => void;
  /** Who made each template, from your People domain. */
  getTemplateMeta?: (template: Page) => TemplateMeta | undefined;
}

const allPages = (pages: Page[]) => pages;

type Tab = "page" | "row";
type Filter = "all" | "yours" | "others";

// The templates hub: page templates (what "Start with" and Home offer) and,
// under the other tab, the row templates of every database.
export function TemplatesGallery({
  open,
  templates,
  onClose,
  getTemplateMeta,
}: TemplatesGalleryProps) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const [tab, setTab] = useState<Tab>("page");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const { data: pagesList = [] } = usePagesBase(allPages);
  const { data: sources = [] } = useAllSources();
  const { person } = useCurrentPerson();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const q = query.trim().toLowerCase();

  const pageTemplates = useMemo(
    () =>
      templates.filter((tpl) => {
        const mine = tpl.ownerId === person?.id;
        if (filter === "yours" && !mine) return false;
        if (filter === "others" && mine) return false;
        return !q || (tpl.title || "").toLowerCase().includes(q);
      }),
    [templates, filter, q, person?.id],
  );

  if (!open) return null;

  return createPortal(
    <div
      role="presentation"
      className="tpl-hub__backdrop"
      onClick={onClose}
      style={isMobile ? { paddingTop: 0 } : undefined}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("templates.title")}
        className="tpl-hub__dialog"
        data-mobile={isMobile}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tpl-hub__head">
          <h2 className="tpl-hub__title">{t("templates.title")}</h2>
          <Button
            variant="ghost"
            aria-label={t("actions.close")}
            onClick={onClose}
          >
            <X className="tiptap-button-icon" />
          </Button>
        </div>
        <p className="tpl-hub__hint">{t("templates.hubHint")}</p>

        <div className="tpl-hub__tabs">
          <TabList>
            <TabItem
              label={t("templates.pageTemplates")}
              active={tab === "page"}
              onSelect={() => setTab("page")}
            />
            <TabItem
              label={t("templates.rowTemplates")}
              active={tab === "row"}
              onSelect={() => setTab("row")}
            />
          </TabList>
        </div>

        <div className="tpl-hub__bar">
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search.templatePlaceholder")}
            aria-label={t("search.templatePlaceholder")}
          />
          {tab === "page" && (
            <TabList>
              {(["all", "yours", "others"] as const).map((f) => (
                <TabItem
                  key={f}
                  label={t(
                    f === "all"
                      ? "templates.filterAll"
                      : f === "yours"
                        ? "templates.filterYours"
                        : "templates.filterOthers",
                  )}
                  active={filter === f}
                  onSelect={() => setFilter(f)}
                />
              ))}
            </TabList>
          )}
          {tab === "page" && (
            <span className="tpl-hub__count">
              {t("templates.count", { count: pageTemplates.length })}
            </span>
          )}
        </div>

        <div className="tpl-hub__body">
          {tab === "page" ? (
            <PageTemplates
              templates={pageTemplates}
              pages={pagesList}
              sources={sources}
              searching={!!q || filter !== "all"}
              getTemplateMeta={getTemplateMeta}
              onClose={onClose}
            />
          ) : (
            <RowTemplates
              sources={sources}
              pages={pagesList}
              query={q}
              onClose={onClose}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function PageTemplates({
  templates,
  pages,
  sources,
  searching,
  getTemplateMeta,
  onClose,
}: {
  templates: Page[];
  pages: Page[];
  sources: ReturnType<typeof useAllSources>["data"];
  searching: boolean;
  getTemplateMeta?: (template: Page) => TemplateMeta | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const createPage = useCreatePage();
  const { setActivePageId } = useActivePageActions();
  const { person } = useCurrentPerson();
  const { workspaceId } = useCurrentWorkspace();
  const space = useCurrentSpace();
  const patch = usePatchPage(({ id, patch: p }) => patchPage(id, p));

  const open = (id: ID) => {
    setActivePageId(id);
    onClose();
  };

  // Inside a teamspace, a new template belongs to that teamspace: a root
  // Template page carrying its id (the server keeps it for members and pins
  // it to the host workspace). In your workspace, a plain workspace template.
  const createBlankTemplate = () => {
    if (!person || !workspaceId) return;
    const template =
      space.kind === "teamspace"
        ? makePage({
            title: t("templates.newTemplate"),
            parentId: null,
            category: "Template",
            ownerId: person.id,
            workspaceId: space.page?.workspaceId ?? workspaceId,
            teamspaceId: space.id,
          })
        : makePage({
            title: t("templates.newTemplate"),
            parentId: null,
            category: "Template",
            ownerId: person.id,
            workspaceId,
          });
    createPage.mutate(template);
    open(template.id);
  };

  const turnIntoPage = (tpl: Page) => {
    const { templateFromCategory, ...settings } = tpl.settings;
    patch.mutate({
      id: tpl.id,
      patch: { category: templateFromCategory ?? "Private", settings },
    });
  };

  return (
    <>
      <div className="tpl-hub__grid">
        {!searching && (
          <button
            type="button"
            className="tpl-hub__card tpl-hub__new"
            onClick={createBlankTemplate}
          >
            <Plus size={20} />
            <span>{t("templates.blankTemplate")}</span>
          </button>
        )}
        {templates.map((tpl) => {
          const includes = describeTree(pages, sources ?? [], tpl.id);
          const author = getTemplateMeta?.(tpl)?.createdBy;
          const mine = tpl.ownerId === person?.id;
          return (
            <div
              key={tpl.id}
              role="button"
              tabIndex={0}
              className="tpl-hub__card"
              onClick={() => open(tpl.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter") open(tpl.id);
              }}
            >
              <div className="tpl-hub__card-head">
                <PageItemIcon cover={tpl.cover} />
                <span className="tpl-hub__card-title">
                  {tpl.title || t("page.untitled")}
                </span>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="ghost"
                      aria-label={t("templates.more")}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Ellipsis className="tiptap-button-icon" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end">
                    <Card className="tpl-hub__menu">
                      <CardItemGroup>
                        <Button
                          variant="ghost"
                          style={{ justifyContent: "flex-start" }}
                          onClick={(e) => {
                            e.stopPropagation();
                            open(tpl.id);
                          }}
                        >
                          <FileText className="tiptap-button-icon" />
                          <span className="tiptap-button-text">
                            {t("templates.openTemplate")}
                          </span>
                        </Button>
                        <Button
                          variant="ghost"
                          style={{ justifyContent: "flex-start" }}
                          onClick={(e) => {
                            e.stopPropagation();
                            turnIntoPage(tpl);
                          }}
                        >
                          <FileText className="tiptap-button-icon" />
                          <span className="tiptap-button-text">
                            {t("templates.turnIntoPage")}
                          </span>
                        </Button>
                      </CardItemGroup>
                    </Card>
                  </PopoverContent>
                </Popover>
              </div>
              <div className="tpl-hub__card-text">
                {tpl.settings.templateDescription ?? ""}
              </div>
              <div className="tpl-hub__badges">
                <Badge>
                  {mine ? t("templates.filterYours") : t("templates.shared")}
                </Badge>
                {includes.subPages > 0 && (
                  <Badge>
                    {t("templates.subPages", { count: includes.subPages })}
                  </Badge>
                )}
                {includes.databases > 0 && (
                  <Badge>
                    {t("templates.databases", { count: includes.databases })}
                  </Badge>
                )}
              </div>
              <div className="tpl-hub__card-foot">
                {author
                  ? t("templates.by", { name: author.name })
                  : t("templates.unknown")}
              </div>
            </div>
          );
        })}
      </div>
      {templates.length === 0 && !searching && (
        <div className="tpl-hub__empty">{t("templates.emptyHint")}</div>
      )}
      {templates.length === 0 && searching && (
        <div className="tpl-hub__empty">{t("templates.noMatchHere")}</div>
      )}
    </>
  );
}

function RowTemplates({
  sources,
  pages,
  query,
  onClose,
}: {
  sources: ReturnType<typeof useAllSources>["data"];
  pages: Page[];
  query: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { setActivePageId } = useActivePageActions();

  const titleOf = useMemo(() => {
    const m = new Map<ID, string>();
    for (const p of pages) m.set(p.id, p.title);
    return m;
  }, [pages]);

  const groups = (sources ?? [])
    .filter((s) => (s.rowTemplates ?? []).length > 0)
    .map((s) => ({
      source: s,
      rows: (s.rowTemplates ?? [])
        .map((r) => ({
          ...r,
          label:
            (r.pageId ? titleOf.get(r.pageId) : "") ||
            r.name ||
            t("database.toolbar.untitledTemplate"),
        }))
        .filter((r) => !query || r.label.toLowerCase().includes(query)),
    }))
    .filter((g) => g.rows.length > 0);

  const setDefault = async (sourceId: ID, templateId: ID | null) => {
    await patchDataSource(sourceId, { defaultTemplateId: templateId });
    await qc.invalidateQueries({ queryKey: queryKeys.dataSources.all });
  };

  if (groups.length === 0)
    return (
      <div className="tpl-hub__empty">{t("templates.noRowTemplates")}</div>
    );

  return (
    <>
      {groups.map(({ source, rows }) => (
        <div key={source.id} className="tpl-hub__db">
          <div className="tpl-hub__db-head">
            <Database size={16} />
            <span className="tpl-hub__db-name">
              {source.name ||
                (source.pageId ? titleOf.get(source.pageId) : "") ||
                t("page.untitled")}
            </span>
          </div>
          {rows.map((r) => {
            const isDefault = source.defaultTemplateId === r.id;
            return (
              <div key={r.id} className="tpl-hub__row">
                <FileText size={16} />
                <span className="tpl-hub__row-name">{r.label}</span>
                {isDefault ? (
                  <Badge>
                    <Star size={12} />
                    {t("templates.default")}
                  </Badge>
                ) : null}
                <Button
                  variant="ghost"
                  onClick={() =>
                    void setDefault(source.id, isDefault ? null : r.id)
                  }
                >
                  <span className="tiptap-button-text">
                    {isDefault
                      ? t("templates.removeDefault")
                      : t("templates.makeDefault")}
                  </span>
                </Button>
                {r.pageId && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setActivePageId(r.pageId!);
                      onClose();
                    }}
                  >
                    <span className="tiptap-button-text">
                      {t("templates.openTemplate")}
                    </span>
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}
