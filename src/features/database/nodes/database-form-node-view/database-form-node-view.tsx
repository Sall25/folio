import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import type { DragStorage } from "src/features/database/extensions/board-drag";
import { Fragment, type Node as PMNode } from "@tiptap/pm/model";
import { NodeViewContent, useEditorState } from "@tiptap/react";
import { useTranslation } from "react-i18next";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Image as ImageIcon,
  Lock,
  Plus,
  SmilePlus,
  Trash2,
} from "src/components/icons";
import type { JSONContent } from "@tiptap/react";
import {
  DEFAULT_CONFIGS,
  PROPERTY_TYPE_META,
  type DatabaseProperty,
  type FormQuestion,
  type FormView,
  type ID,
  type PageCover,
  type PropertyType,
} from "src/types";
import type { SelectOption } from "src/types";
import { HIGHLIGHT_COLORS } from "src/components/tiptap-ui/color-highlight-button";
import { PROPERTY_TYPE_ICONS } from "src/types/property-type-meta";
import { DynamicIcon } from "src/features/pages/cover/dynamic-icon";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardItemGroup } from "src/components/tiptap-ui-primitive/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import { useCurrentWorkspace } from "src/hooks/use-workspaces";
import { useDatabaseContext } from "../../context/database-context";
import { FormSettings } from "./form-settings";
import { FormOptionsPopover } from "./form-options-popover";
import { onNewQuestionRequest } from "./new-question-event";
import {
  getQuestionSlot,
  questionSlotsVersion,
  subscribeQuestionSlots,
} from "../database-form-question-node/form-question-slots";
import {
  endQuestionDrag,
  questionDrag,
} from "../database-form-question-node/form-question-drag";
import { onQuestionAction } from "../database-form-question-node/form-question-events";
import { useDataSource } from "../../hooks/use-data-source";
import { FormQuestionInput } from "../../forms/form-question-input";
import { FormCoverBand, FormIcon } from "../../forms/form-cover";
import { IconPickerPopover } from "src/features/pages/cover/icon-picker-popover";
import { CoverPickerCard } from "src/features/pages/cover/cover-picker-card";
import { FormDescription } from "../../forms/form-description";
import { hasDescription } from "../../forms/form-description-doc";
import {
  ANSWERABLE_TYPES,
  choiceHint,
  choiceLimit,
  hasCover,
  hasIcon,
  isAnswerable,
  isTriggerType,
  triggerChoices,
} from "../../forms/form-logic";
import "../../forms/form.scss";
import "./database-form-node-view.scss";

const NEW_TYPES = ANSWERABLE_TYPES.filter((t) => t !== "title");

// Fields inside the database block: keep the editor from taking their keys
// and clicks (the same as the database title's field). Captured, so the
// editor never sees them.
const stop = (e: React.SyntheticEvent) => e.stopPropagation();
const keepKeys = { onKeyDownCapture: stop, onMouseDown: stop };

interface QuestionNodeInfo {
  id: ID;
  pos: number;
  end: number;
}

// This database's block in the document.
function findDatabase(editor: Editor, databaseId: ID) {
  let found: { node: PMNode; pos: number } | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (found) return false;
    if (node.type.name === "database" && node.attrs.id === databaseId) {
      found = { node, pos };
      return false;
    }
    return true;
  });
  return found as { node: PMNode; pos: number } | null;
}

// The question nodes of one form view, in order.
function questionNodes(
  info: { node: PMNode; pos: number },
  viewId: ID,
): QuestionNodeInfo[] {
  const out: QuestionNodeInfo[] = [];
  let pos = info.pos + 1;
  info.node.forEach((c) => {
    if (c.type.name === "formQuestion" && c.attrs.viewId === viewId) {
      out.push({ id: c.attrs.questionId as ID, pos, end: pos + c.nodeSize });
    }
    pos += c.nodeSize;
  });
  return out;
}

const NO_COVER: PageCover = {
  iconName: null,
  coverImage: null,
  target: null,
  color: null,
  gradient: null,
  positionY: null,
};

// A form view: build the form here (its questions are the database's
// properties); people fill it in at /form/<source>/<view>, and each answer
// becomes a row. Preview and Share form are on the toolbar (form-share),
// its settings in View options.
function DatabaseFormNodeViewImpl() {
  const { t } = useTranslation();
  const { db, source, title: dbTitle, attrs, editor } = useDatabaseContext();
  const { updatePropertiesAsync } = useDataSource(source?.id);
  const [addOpen, setAddOpen] = useState(false);
  const [audienceOpen, setAudienceOpen] = useState(false);
  const { workspace } = useCurrentWorkspace();

  const view = db.activeView as FormView;
  const locked = !!attrs.locked;
  const properties = useMemo(() => source?.properties ?? [], [source]);
  const byId = useMemo(
    () => new Map(properties.map((p) => [p.id, p])),
    [properties],
  );
  const questions = useMemo(
    () => (view.questions ?? []).filter((q) => byId.has(q.propertyId)),
    [view.questions, byId],
  );
  // The view with edits not rendered yet (a field's blur patches right
  // before Preview or Share form is used), so patches build on the latest.
  const latest = useRef(view);
  useEffect(() => {
    latest.current = view;
  }, [view]);
  const patch = (next: Partial<FormView>) => {
    latest.current = { ...latest.current, ...next };
    db.updateView(view.id, next);
  };
  // The description saves a moment after typing stops.
  const descTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveDescription = (doc: JSONContent) => {
    if (descTimer.current) clearTimeout(descTimer.current);
    latest.current = { ...latest.current, formDescription: doc };
    descTimer.current = setTimeout(
      () => patch({ formDescription: hasDescription(doc) ? doc : undefined }),
      600,
    );
  };
  useEffect(
    () => () => {
      if (descTimer.current) clearTimeout(descTimer.current);
    },
    [],
  );
  // "New question" in View options opens the question menu.
  useEffect(
    () => onNewQuestionRequest(view.id, () => setAddOpen(true)),
    [view.id],
  );
  const setQuestions = (next: FormQuestion[]) => patch({ questions: next });
  const updateQuestion = (propertyId: ID, next: Partial<FormQuestion>) =>
    setQuestions(
      questions.map((q) => (q.propertyId === propertyId ? { ...q, ...next } : q)),
    );
  // A "show only if" can only follow an earlier question.
  const sanitize = (list: FormQuestion[]) =>
    list.map((x, i) =>
      x.showIf &&
      list.findIndex((y) => y.propertyId === x.showIf!.propertyId) >= i
        ? { ...x, showIf: null }
        : x,
    );

  // ── The questions are nodes of the document ───────────────────────────
  // Each question is a formQuestion node in the database block, so the
  // editor's grip, its + and drag and drop work on it. Their order and
  // presence are the truth; view.questions follows them (the server builds
  // the page people fill in from view.questions).
  const slotsVersion = useSyncExternalStore(
    subscribeQuestionSlots,
    questionSlotsVersion,
  );
  void slotsVersion;
  const nodeKey = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const info = findDatabase(e, attrs.id);
      return info ? questionNodes(info, view.id).map((n) => n.id).join("|") : "";
    },
  });
  const nodeIds = useMemo(
    () => [...new Set(nodeKey ? nodeKey.split("|") : [])],
    [nodeKey],
  );
  const editable = editor.isEditable && !locked;
  const asNodes = !!view.questionNodes && editable;

  // The nodes of this form, as positions in the document.
  const nodesNow = () => {
    const info = findDatabase(editor, attrs.id);
    return info ? questionNodes(info, view.id) : [];
  };
  const insertQuestionNodes = (ids: ID[], at?: number) => {
    const info = findDatabase(editor, attrs.id);
    if (!info) return;
    // Never a second node for a question that has one.
    const have = new Set(questionNodes(info, view.id).map((n) => n.id));
    ids = ids.filter((id) => !have.has(id));
    if (ids.length === 0) return;
    const pos = at ?? info.pos + info.node.nodeSize - 1;
    const nodes = ids.map((questionId) =>
      editor.schema.nodes.formQuestion.create({ viewId: view.id, questionId }),
    );
    editor.view.dispatch(editor.state.tr.insert(pos, Fragment.from(nodes)));
  };
  // A new question goes after (or before) another, or at the end.
  const insertNear = (questionId: ID, near?: { id: ID; above: boolean }) => {
    const target = near ? nodesNow().find((n) => n.id === near.id) : undefined;
    const at = target ? (near!.above ? target.pos : target.end) : undefined;
    insertQuestionNodes([questionId], at);
  };

  // First time (or a copy that lost its nodes): one node per question.
  useEffect(() => {
    if (!editable) return;
    if (view.questionNodes && nodeIds.length > 0) return;
    if (questions.length === 0) {
      if (!view.questionNodes) patch({ questionNodes: true });
      return;
    }
    if (nodeIds.length > 0) return;
    insertQuestionNodes(questions.map((q) => q.propertyId));
    if (!view.questionNodes) patch({ questionNodes: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable, view.questionNodes, nodeIds.length, questions.length]);

  // The nodes changed (a drag, a delete, an undo, someone else's edit):
  // view.questions follows their order.
  useEffect(() => {
    if (!asNodes || nodeIds.length === 0) return;
    const known = nodeIds.filter((id) => byId.has(id));
    const current = latest.current.questions ?? [];
    if (
      known.length === current.length &&
      known.every((id, i) => current[i]?.propertyId === id)
    )
      return;
    const byQ = new Map(current.map((q) => [q.propertyId, q]));
    patch({
      questions: sanitize(known.map((id) => byQ.get(id) ?? { propertyId: id })),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asNodes, nodeKey, byId]);

  // Copies of a question's node (a double insert, a drop that copied it)
  // are removed, last first.
  useEffect(() => {
    if (!asNodes) return;
    const nodes = nodesNow();
    const seen = new Set<ID>();
    const extra = nodes.filter((n) => (seen.has(n.id) ? true : !seen.add(n.id)));
    if (extra.length === 0) return;
    const tr = editor.state.tr;
    extra.reverse().forEach((n) => tr.delete(n.pos, n.end));
    editor.view.dispatch(tr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asNodes, nodeKey]);

  // A question dragged by the editor's grip drops where the pointer is
  // among the cards.
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!asNodes) return;
    const cards = () => {
      const root = rootRef.current;
      if (!root || questionDrag.viewId !== view.id) return null;
      const dragged = questionDrag.questionId;
      return [...root.querySelectorAll<HTMLElement>(".db-form__slot")]
        .filter((el) => el.dataset.questionId !== dragged)
        .map((el) => ({ el, id: el.dataset.questionId as ID }));
    };
    const target = (y: number) => {
      const list = cards();
      if (!list) return null;
      const next = list.find(({ el }) => {
        const r = el.getBoundingClientRect();
        return y < r.top + r.height / 2;
      });
      return { list, beforeId: next?.id ?? null };
    };
    const clear = () =>
      rootRef.current
        ?.querySelectorAll(".is-drop-before, .is-drop-after")
        .forEach((el) => el.classList.remove("is-drop-before", "is-drop-after"));
    const over = (e: DragEvent) => {
      const t = target(e.clientY);
      if (!t) return;
      e.preventDefault();
      clear();
      const at = t.list.find((c) => c.id === t.beforeId);
      if (at) at.el.classList.add("is-drop-before");
      else t.list[t.list.length - 1]?.el.classList.add("is-drop-after");
    };
    const end = () => {
      clear();
      endQuestionDrag();
    };
    window.addEventListener("dragover", over, true);
    window.addEventListener("dragend", end, true);
    return () => {
      window.removeEventListener("dragover", over, true);
        window.removeEventListener("dragend", end, true);
    };
  }, [asNodes, view.id, attrs.id]);

  // The drop of a question dragged by the grip: BoardDrag (board-drag.ts)
  // hands it here, as it hands a row's drop to its database.
  useEffect(() => {
    if (!asNodes) return;
    const storage = editor.storage.boardDrag as DragStorage;
    const drop = (id: ID, clientY: number) => {
      endQuestionDrag();
      rootRef.current
        ?.querySelectorAll(".is-drop-before, .is-drop-after")
        .forEach((el) => el.classList.remove("is-drop-before", "is-drop-after"));
      const nodes = nodesNow();
      const moved = nodes.find((n) => n.id === id);
      const node = moved ? editor.state.doc.nodeAt(moved.pos) : null;
      if (!moved || !node) return;
      const next = nodes.find((n) => {
        if (n.id === id) return false;
        const el = getQuestionSlot(view.id, n.id);
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return clientY < r.top + r.height / 2;
      });
      const at = next ? next.pos : nodes[nodes.length - 1].end;
      if (at === moved.pos || at === moved.end) return;
      const tr = editor.state.tr;
      if (at > moved.pos) tr.insert(at, node).delete(moved.pos, moved.end);
      else tr.delete(moved.pos, moved.end).insert(at, node);
      editor.view.dispatch(tr);
    };
    storage.forms.set(view.id, drop);
    return () => {
      if (storage.forms.get(view.id) === drop) storage.forms.delete(view.id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asNodes, view.id, attrs.id]);

  const move = (index: number, by: -1 | 1) => {
    if (!asNodes) {
      const next = [...questions];
      const [q] = next.splice(index, 1);
      next.splice(index + by, 0, q);
      setQuestions(sanitize(next));
      return;
    }
    const nodes = nodesNow();
    const a = nodes[index];
    const b = nodes[index + by];
    if (!a || !b) return;
    const tr = editor.state.tr;
    const moved = editor.state.doc.nodeAt(a.pos);
    if (!moved) return;
    if (by === 1) {
      tr.insert(b.end, moved).delete(a.pos, a.end);
    } else {
      tr.delete(a.pos, a.end).insert(b.pos, moved);
    }
    editor.view.dispatch(tr);
  };
  // A copy of the question, with a property of its own right after it.
  const duplicate = async (index: number) => {
    const q = questions[index];
    const property = byId.get(q.propertyId);
    if (!property) return;
    const copy: DatabaseProperty = {
      ...structuredClone(property),
      id: crypto.randomUUID(),
      name: `${property.name} ${t("database.form.copySuffix")}`,
    };
    await updatePropertiesAsync([...properties, copy]);
    const next = [...questions];
    next.splice(index + 1, 0, { ...structuredClone(q), propertyId: copy.id });
    setQuestions(next);
    if (asNodes) insertNear(copy.id, { id: q.propertyId, above: false });
  };
  const remove = (propertyId: ID) => {
    setQuestions(
      questions
        .filter((q) => q.propertyId !== propertyId)
        .map((q) =>
          q.showIf?.propertyId === propertyId ? { ...q, showIf: null } : q,
        ),
    );
    const node = nodesNow().find((n) => n.id === propertyId);
    if (node) editor.view.dispatch(editor.state.tr.delete(node.pos, node.end));
  };

  const addExisting = (propertyId: ID) => {
    setQuestions([...questions, { propertyId }]);
    if (asNodes) insertNear(propertyId);
    setAddOpen(false);
  };
  const addNew = async (
    type: PropertyType,
    near?: { id: ID; above: boolean },
  ) => {
    setAddOpen(false);
    const property: DatabaseProperty = {
      id: crypto.randomUUID(),
      name: PROPERTY_TYPE_META.find((m) => m.type === type)?.label ?? type,
      config: DEFAULT_CONFIGS[type],
      width: 160,
    };
    await updatePropertiesAsync([...properties, property]);
    const list = [...(latest.current.questions ?? [])];
    const at = near ? list.findIndex((q) => q.propertyId === near.id) : -1;
    list.splice(at < 0 ? list.length : at + (near!.above ? 0 : 1), 0, {
      propertyId: property.id,
    });
    patch({ questions: list });
    if (asNodes) insertNear(property.id, near);
  };

  // The grip's menu and the + beside it, which live outside this tree.
  const actionRef = useRef<(a: Parameters<Parameters<typeof onQuestionAction>[1]>[0]) => void>(
    () => {},
  );
  useEffect(() => {
    actionRef.current = (a) => {
    const index = questions.findIndex((q) => q.propertyId === a.questionId);
    if (a.kind === "duplicate" && index >= 0) void duplicate(index);
    else if (a.kind === "delete") remove(a.questionId);
    else if (a.kind === "insert")
      void addNew("text", { id: a.questionId, above: a.above });
  };
  });

  useEffect(
    () => onQuestionAction(view.id, (a) => actionRef.current(a)),
    [view.id],
  );

  const cover = view.cover ?? NO_COVER;
  const setCover = (next: Partial<PageCover>) =>
    patch({ cover: { ...cover, ...next } });
  const [coverY, setCoverY] = useState<number | null>(null);

  // "Add option" under a select question's choices.
  const addOption = (property: DatabaseProperty) => {
    const config = property.config;
    if (config.type !== "select" && config.type !== "multi_select") return;
    const option: SelectOption = {
      id: crypto.randomUUID(),
      label: `Option ${config.options.length + 1}`,
      color:
        HIGHLIGHT_COLORS[config.options.length % HIGHLIGHT_COLORS.length].value,
    };
    void updatePropertiesAsync(
      properties.map((p) =>
        p.id === property.id
          ? { ...p, config: { ...config, options: [...config.options, option] } }
          : p,
      ),
    );
  };

  const unasked = properties.filter(
    (p) =>
      isAnswerable(p.config.type) &&
      !questions.some((q) => q.propertyId === p.id),
  );

  return (
    <div
      className="db-form"
      contentEditable={false}
      ref={rootRef}
      data-form-view={view.id}
    >
      <div className="db-form__main">
        <div className="db-form__head">
          {hasCover(view.cover) && (
            <div className="db-form__cover">
              <FormCoverBand
                cover={
                  coverY == null ? view.cover : { ...cover, positionY: coverY }
                }
              />
              {!locked && (
                <span className="db-form__cover-actions">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="ghost" size="small">
                        <span className="tiptap-button-text">
                          {t("database.form.changeCover")}
                        </span>
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent
                      side="bottom"
                      align="end"
                      className="db-panel"
                    >
                      <CoverPickerCard
                        coverImage={cover.coverImage}
                        positionY={coverY ?? cover.positionY ?? 50}
                        onCoverImageChange={(url) =>
                          setCover({ coverImage: url, gradient: null })
                        }
                        onGradientChange={(gradient) =>
                          setCover({ gradient, coverImage: null })
                        }
                        onPositionChange={setCoverY}
                        handlePositionDragEndAsync={async () => {
                          if (coverY != null) setCover({ positionY: coverY });
                          setCoverY(null);
                        }}
                      />
                    </PopoverContent>
                  </Popover>
                  <Button
                    variant="ghost"
                    size="small"
                    onClick={() =>
                      setCover({
                        coverImage: null,
                        gradient: null,
                        positionY: null,
                      })
                    }
                  >
                    <span className="tiptap-button-text">
                      {t("database.form.removeCover")}
                    </span>
                  </Button>
                </span>
              )}
            </div>
          )}

          {!locked && (!hasIcon(view.cover) || !hasCover(view.cover)) && (
            <div className="db-form__head-tools">
              {!hasIcon(view.cover) && (
                <IconPickerPopover
                  onSelect={(name, color, target) =>
                    setCover({
                      iconName: name,
                      color: color ?? null,
                      target: target ?? "Emoji",
                    })
                  }
                >
                  <Button variant="ghost" size="small">
                    <SmilePlus className="tiptap-button-icon" size={14} />
                    <span className="tiptap-button-text">
                      {t("database.form.addIcon")}
                    </span>
                  </Button>
                </IconPickerPopover>
              )}
              {!hasCover(view.cover) && (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" size="small">
                      <ImageIcon className="tiptap-button-icon" size={14} />
                      <span className="tiptap-button-text">
                        {t("database.form.addCover")}
                      </span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    side="bottom"
                    align="start"
                    className="db-panel"
                  >
                    <CoverPickerCard
                      coverImage={cover.coverImage}
                      positionY={cover.positionY ?? 50}
                      onCoverImageChange={(url) =>
                        setCover({ coverImage: url, gradient: null })
                      }
                      onGradientChange={(gradient) =>
                        setCover({ gradient, coverImage: null })
                      }
                      onPositionChange={() => {}}
                    />
                  </PopoverContent>
                </Popover>
              )}
            </div>
          )}

          {hasIcon(view.cover) &&
            (locked ? (
              <FormIcon cover={view.cover} size={40} />
            ) : (
              <IconPickerPopover
                onSelect={(name, color, target) =>
                  setCover({
                    iconName: name,
                    color: color ?? null,
                    target: target ?? "Emoji",
                  })
                }
                onRemove={() =>
                  setCover({ iconName: null, target: null, color: null })
                }
              >
                <button
                  type="button"
                  className="db-form__icon-button"
                  aria-label={t("database.form.changeIcon")}
                >
                  <FormIcon cover={view.cover} size={40} />
                </button>
              </IconPickerPopover>
            ))}

          <input
            key={`title-${view.id}`}
            className="db-form__title"
            defaultValue={view.formTitle ?? ""}
            placeholder={dbTitle || t("database.form.formTitle")}
            aria-label={t("database.form.formTitle")}
            {...keepKeys}
            disabled={locked}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v !== (view.formTitle ?? "")) patch({ formTitle: v || undefined });
            }}
          />
          <div className="db-form__description">
            <FormDescription
              key={`desc-${view.id}`}
              value={view.formDescription}
              editable={!locked}
              onChange={saveDescription}
            />
          </div>
        </div>

        {/* Who can fill the form in: the sentence, and where to change it. */}
        <div className="db-form__audience">
          <Lock size={16} aria-hidden />
          <span className="db-form__audience-text">
            {view.audience?.kind === "link"
              ? t("database.form.audienceLink")
              : view.audience?.kind === "groups"
                ? t("database.form.audienceGroups")
                : t("database.form.audienceWorkspace", {
                    name: workspace?.name ?? "",
                  })}
          </span>
          {!locked && (
            <Popover open={audienceOpen} onOpenChange={setAudienceOpen}>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="small">
                  <span className="tiptap-button-text">
                    {t("database.form.change")}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent side="bottom" align="end" className="db-panel">
                <Card style={{ padding: 8, width: "min(320px, 92vw)" }}>
                  <FormSettings view={view} db={db} section="who" />
                </Card>
              </PopoverContent>
            </Popover>
          )}
        </div>

        {/* The question nodes, whose slots the cards below are drawn into. */}
        <NodeViewContent as="div" className="db-form__questions" />
        {(() => {
          return (
            <>
            {questions.map((q, index) => {
              const property = byId.get(q.propertyId)!;
              const triggers = questions
                .slice(0, index)
                .map((x) => byId.get(x.propertyId))
                .filter(
                  (p): p is DatabaseProperty =>
                    !!p && isTriggerType(p.config.type),
                );
              const trigger = q.showIf
                ? byId.get(q.showIf.propertyId)
                : undefined;
              const hint = choiceHint(q, property);
              const card = (
                <div
                  key={q.propertyId}
                  className="db-form__card db-form__question"
                  tabIndex={-1}
                >
                  {(
                    <>
                      <div className="db-form__question-top">
                        <input
                          key={`label-${property.id}`}
                          className="db-form__question-name"
                          defaultValue={q.label ?? ""}
                          placeholder={property.name}
                          aria-label={t("database.form.question")}
                          disabled={locked}
                          {...keepKeys}
                          onBlur={(e) => {
                            const v = e.target.value.trim();
                            if (v !== (q.label ?? ""))
                              updateQuestion(q.propertyId, {
                                label: v || undefined,
                              });
                          }}
                        />
                        <span className="db-form__type">
                          <DynamicIcon
                            name={PROPERTY_TYPE_ICONS[property.config.type]}
                            size={16}
                          />
                          {PROPERTY_TYPE_META.find(
                            (m) => m.type === property.config.type,
                          )?.label ?? property.config.type}
                        </span>
                        {!locked && (
                          <span className="db-form__question-actions">
                            <Button
                              variant="ghost"
                              size="small"
                              aria-label={t("database.form.moveUp")}
                              tooltip={t("database.form.moveUp")}
                              disabled={index === 0}
                              onClick={() => move(index, -1)}
                            >
                              <ArrowUp
                                className="tiptap-button-icon"
                                size={14}
                              />
                            </Button>
                            <Button
                              variant="ghost"
                              size="small"
                              aria-label={t("database.form.moveDown")}
                              tooltip={t("database.form.moveDown")}
                              disabled={index === questions.length - 1}
                              onClick={() => move(index, 1)}
                            >
                              <ArrowDown
                                className="tiptap-button-icon"
                                size={14}
                              />
                            </Button>
                            {property.config.type !== "title" && (
                              <Button
                                variant="ghost"
                                size="small"
                                aria-label={t("database.form.duplicate")}
                                tooltip={t("database.form.duplicate")}
                                onClick={() => void duplicate(index)}
                              >
                                <Copy
                                  className="tiptap-button-icon"
                                  size={14}
                                />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="small"
                              aria-label={t("database.form.removeQuestion")}
                              tooltip={t("database.form.removeQuestion")}
                              onClick={() => remove(q.propertyId)}
                            >
                              <Trash2
                                className="tiptap-button-icon"
                                size={14}
                              />
                            </Button>
                          </span>
                        )}
                      </div>

                      <input
                        key={`help-${property.id}`}
                        className="db-form__help"
                        defaultValue={q.description ?? ""}
                        placeholder={t("database.form.addHelp")}
                        aria-label={t("database.form.help")}
                        {...keepKeys}
                        disabled={locked}
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (v !== (q.description ?? ""))
                            updateQuestion(q.propertyId, {
                              description: v || undefined,
                            });
                        }}
                      />

                      {hint && (
                        <p className="db-form__hint">
                          {t(`database.form.${hint.key}`, {
                            count: hint.count,
                          })}
                        </p>
                      )}
                      {/* What people answer in: a preview, not a field to fill. */}
                      <div
                        className="db-form__preview"
                        title={t("database.form.previewHint")}
                      >
                        <FormQuestionInput
                          property={property}
                          value={undefined}
                          onChange={() => {}}
                          disabled
                          inputId={`db-form-${view.id}-${property.id}`}
                          maxChoices={choiceLimit(q, property)}
                        />
                      </div>
                      {!locked &&
                        (property.config.type === "select" ||
                          property.config.type === "multi_select") && (
                          <button
                            type="button"
                            className="db-form__add-option"
                            {...keepKeys}
                            onClick={() => addOption(property)}
                          >
                            <Plus size={16} aria-hidden />
                            {t("database.form.addOption")}
                          </button>
                        )}

                      {!locked && (
                        <div className="db-form__question-bottom">
                          <label className="db-form__check">
                            <input
                              type="checkbox"
                              checked={!!q.required}
                              onChange={(e) =>
                                updateQuestion(q.propertyId, {
                                  required: e.target.checked,
                                })
                              }
                            />
                            {t("database.form.required")}
                          </label>

                          <FormOptionsPopover
                            property={property}
                            onChange={(next) =>
                              void updatePropertiesAsync(
                                properties.map((p) =>
                                  p.id === next.id ? next : p,
                                ),
                              )
                            }
                          />

                          {property.config.type === "multi_select" && (
                            <label className="db-form__rule">
                              <span>{t("database.form.limit")}</span>
                              <input
                                key={`limit-${property.id}`}
                                className="db-form__select db-form__limit"
                                type="number"
                                min={1}
                                step={1}
                                defaultValue={q.maxChoices ?? ""}
                                placeholder={t("database.form.noLimit")}
                                {...keepKeys}
                                onBlur={(e) => {
                                  const n = Math.floor(Number(e.target.value));
                                  const next =
                                    e.target.value !== "" && n > 0 ? n : null;
                                  if (next !== (q.maxChoices ?? null))
                                    updateQuestion(q.propertyId, {
                                      maxChoices: next,
                                    });
                                  if (next == null) e.target.value = "";
                                }}
                              />
                            </label>
                          )}

                          {triggers.length > 0 && (
                            <span className="db-form__rule">
                              <label htmlFor={`rule-${view.id}-${property.id}`}>
                                {t("database.form.showIf")}
                              </label>
                              <select
                                id={`rule-${view.id}-${property.id}`}
                                className="db-form__select"
                                {...keepKeys}
                                value={q.showIf?.propertyId ?? ""}
                                onChange={(e) =>
                                  updateQuestion(q.propertyId, {
                                    showIf: e.target.value
                                      ? {
                                          propertyId: e.target.value,
                                          values: [],
                                        }
                                      : null,
                                  })
                                }
                              >
                                <option value="">
                                  {t("database.form.always")}
                                </option>
                                {triggers.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              </select>
                            </span>
                          )}
                        </div>
                      )}

                      {!locked && q.showIf && trigger && (
                        <div className="db-form__rule-values">
                          <span>{t("database.form.isOneOf")}</span>
                          {triggerChoices(trigger, t).map((c) => {
                            const on = q.showIf!.values.includes(c.value);
                            return (
                              <label key={c.value} className="db-form__chip">
                                <input
                                  type="checkbox"
                                  checked={on}
                                  onChange={() =>
                                    updateQuestion(q.propertyId, {
                                      showIf: {
                                        propertyId: q.showIf!.propertyId,
                                        values: on
                                          ? q.showIf!.values.filter(
                                              (v) => v !== c.value,
                                            )
                                          : [...q.showIf!.values, c.value],
                                      },
                                    })
                                  }
                                />
                                {c.label}
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
              if (!asNodes) return card;
              const slot = getQuestionSlot(view.id, q.propertyId);
              return slot ? createPortal(card, slot, q.propertyId) : null;
            })}
            </>
          );
        })()}

        {!locked && (
          <Popover open={addOpen} onOpenChange={setAddOpen}>
            <PopoverTrigger asChild>
              <button type="button" className="db-form__add">
                <Plus size={16} aria-hidden />
                {t("database.form.addQuestion")}
              </button>
            </PopoverTrigger>
            <PopoverContent side="bottom" align="start" className="db-panel">
              <Card style={{ padding: "6px", minWidth: 240, maxHeight: 420, overflowY: "auto" }}>
                {unasked.length > 0 && (
                  <CardItemGroup>
                    <span className="db-form__menu-label">
                      {t("database.form.fromProperties")}
                    </span>
                    {unasked.map((p) => (
                      <Button
                        key={p.id}
                        variant="ghost"
                        className="db-form__menu-item"
                        onClick={() => addExisting(p.id)}
                      >
                        <DynamicIcon
                          name={PROPERTY_TYPE_ICONS[p.config.type]}
                          size={16}
                          className="tiptap-button-icon"
                        />
                        <span className="tiptap-button-text">{p.name}</span>
                      </Button>
                    ))}
                  </CardItemGroup>
                )}
                <CardItemGroup>
                  <span className="db-form__menu-label">
                    {t("database.form.newQuestion")}
                  </span>
                  {NEW_TYPES.map((type) => (
                    <Button
                      key={type}
                      variant="ghost"
                      className="db-form__menu-item"
                      onClick={() => void addNew(type)}
                    >
                      <DynamicIcon
                        name={PROPERTY_TYPE_ICONS[type]}
                        size={16}
                        className="tiptap-button-icon"
                      />
                      <span className="tiptap-button-text">
                        {PROPERTY_TYPE_META.find((m) => m.type === type)?.label ??
                          type}
                      </span>
                    </Button>
                  ))}
                </CardItemGroup>
              </Card>
            </PopoverContent>
          </Popover>
        )}
      </div>


    </div>
  );
}

export const DatabaseFormNodeView = memo(DatabaseFormNodeViewImpl);
