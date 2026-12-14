import type {
  DatabaseProperty,
  FormQuestion,
  ID,
  PageCover,
  PropertyType,
  SelectOption,
  FormSubmitColor,
} from "src/types";

import { isMirrorRelation } from "src/lib/relation-ids";

// A form's rules, shared by the builder and the fill page. The server
// (submit_form_response, migration 056) applies the same ones; these are
// for showing them.

/** Property types a form can ask. Person and computed types can't be
 *  answered (a person property set to "Me" records who answered); a relation
 *  only when it stores its links (isAnswerableProperty). */
export const ANSWERABLE_TYPES: PropertyType[] = [
  "title",
  "text",
  "number",
  "select",
  "multi_select",
  "status",
  "checkbox",
  "date",
  "url",
  "email",
  "phone",
  "files",
  "relation",
];

/** What a form calls each type of question (the property keeps its type;
 *  a text property is asked as a "Question", a select as a "Single choice").
 *  The translation key. */
export const formTypeKey = (type: PropertyType) =>
  `database.form.types.${ANSWERABLE_TYPES.includes(type) ? type : "other"}`;

export const isAnswerable = (type: PropertyType) =>
  ANSWERABLE_TYPES.includes(type);

/** Whether a form can ask this property. A relation must point at a
 *  database and be the side that stores its links: the derived side of a
 *  two-way relation, sub-items and dependencies can't be answered. (The
 *  server applies the same rule, form_relation_askable.) */
export function isAnswerableProperty(property: DatabaseProperty): boolean {
  const config = property.config;
  if (config.type !== "relation") return isAnswerable(config.type);
  return (
    !!config.targetSourceId &&
    !config.subItems &&
    !config.dependency &&
    !isMirrorRelation(property)
  );
}

/** Types a "show only if" can follow: those with a fixed set of answers. */
export const isTriggerType = (type: PropertyType) =>
  type === "select" ||
  type === "multi_select" ||
  type === "status" ||
  type === "checkbox";

/** The answers a trigger question can have, for "show only if". */
export function triggerChoices(
  property: DatabaseProperty,
  t: (key: string) => string,
): { value: string; label: string }[] {
  const config = property.config;
  switch (config.type) {
    case "select":
    case "multi_select":
      return config.options.map((o) => ({ value: o.id, label: o.label }));
    case "status":
      return config.groups
        .flatMap((g) => g.items)
        .map((i) => ({ value: i.id, label: i.name }));
    case "checkbox":
      return [
        { value: "true", label: t("database.form.checked") },
        { value: "false", label: t("database.form.unchecked") },
      ];
    default:
      return [];
  }
}

/** Whether an answer counts as given (a required checkbox must be ticked). */
export function isEmptyAnswer(value: unknown, type: PropertyType): boolean {
  if (value == null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  if (type === "checkbox") return value === false;
  return false;
}

/** Whether an answer is one of a "show only if"'s values. */
export function answerMatches(value: unknown, values: string[]): boolean {
  if (value == null) return false;
  if (Array.isArray(value))
    return value.some((v) => values.includes((v as SelectOption)?.id));
  if (typeof value === "object")
    return values.includes((value as SelectOption).id);
  return values.includes(String(value));
}

/** Whether a question shows, given the answers so far. Its trigger must
 *  come before it in the form, and be shown itself. */
export function isQuestionShown(
  question: FormQuestion,
  questions: FormQuestion[],
  answers: Record<ID, unknown>,
): boolean {
  const rule = question.showIf;
  if (!rule) return true;
  const at = questions.indexOf(question);
  const triggerAt = questions.findIndex(
    (q) => q.propertyId === rule.propertyId,
  );
  if (triggerAt < 0 || triggerAt >= at) return false;
  if (!isQuestionShown(questions[triggerAt], questions, answers)) return false;
  return answerMatches(answers[rule.propertyId], rule.values);
}

/** The questions left unanswered among the required ones that show. */
export function missingAnswers(
  questions: FormQuestion[],
  properties: DatabaseProperty[],
  answers: Record<ID, unknown>,
): ID[] {
  const byId = new Map(properties.map((p) => [p.id, p]));
  return questions
    .filter((q) => q.required && isQuestionShown(q, questions, answers))
    .filter((q) => {
      const p = byId.get(q.propertyId);
      // A question the form can't ask (a relation without its database)
      // isn't shown, so it can't hold the answer up.
      return (
        !!p &&
        isAnswerableProperty(p) &&
        isEmptyAnswer(answers[q.propertyId], p.config.type)
      );
    })
    .map((q) => q.propertyId);
}

/** The answers to send: only questions that show. */
export function shownAnswers(
  questions: FormQuestion[],
  answers: Record<ID, unknown>,
): Record<ID, unknown> {
  const out: Record<ID, unknown> = {};
  for (const q of questions) {
    if (!isQuestionShown(q, questions, answers)) continue;
    if (q.propertyId in answers) out[q.propertyId] = answers[q.propertyId];
  }
  return out;
}

/** Whether the form takes answers now. */
export function isFormOpen(view: {
  closed?: boolean;
  closesAt?: number | null;
}): boolean {
  if (view.closed) return false;
  return !(view.closesAt != null && view.closesAt <= Date.now());
}

/** The most choices a multi-select or relation question lets one answer
 *  pick (a positive whole number), or null for no limit. */
export function choiceLimit(
  question: FormQuestion,
  property: DatabaseProperty,
): number | null {
  if (
    property.config.type !== "multi_select" &&
    property.config.type !== "relation"
  )
    return null;
  const n = question.maxChoices;
  return typeof n === "number" && Number.isInteger(n) && n > 0 ? n : null;
}

/** The questions whose answer picks more choices than they allow. */
export function overLimitAnswers(
  questions: FormQuestion[],
  properties: DatabaseProperty[],
  answers: Record<ID, unknown>,
): ID[] {
  const byId = new Map(properties.map((p) => [p.id, p]));
  return questions
    .filter((q) => isQuestionShown(q, questions, answers))
    .filter((q) => {
      const p = byId.get(q.propertyId);
      const limit = p ? choiceLimit(q, p) : null;
      const picked = answers[q.propertyId];
      return (
        limit != null && Array.isArray(picked) && picked.length > limit
      );
    })
    .map((q) => q.propertyId);
}

/** An address a form may send people to after they answer: http or https
 *  only (never a script or data address). Null when it isn't one. */
export function safeRedirect(url: string | null | undefined): string | null {
  const text = url?.trim();
  if (!text) return null;
  try {
    const parsed = new URL(text);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** Answers filled in from a form's address: `?Name=Maya&Level=Beginner`.
 *  A question is named by what it asks (or its property's name), or by its
 *  property's id. Choices are named by their label; several are separated by
 *  commas. Whatever doesn't fit the question is left unanswered. */
export function prefillFromQuery(
  search: string,
  questions: FormQuestion[],
  properties: DatabaseProperty[],
): Record<ID, unknown> {
  const byId = new Map(properties.map((p) => [p.id, p]));
  const params = new URLSearchParams(search);
  const out: Record<ID, unknown> = {};

  for (const q of questions) {
    const property = byId.get(q.propertyId);
    if (!property) continue;
    let raw: string | null = params.get(property.id);
    if (raw == null) {
      for (const [key, value] of params) {
        if (
          (q.label && same(key, q.label)) ||
          same(key, property.name)
        ) {
          raw = value;
          break;
        }
      }
    }
    if (raw == null || raw.trim() === "") continue;
    const value = raw.trim();
    const config = property.config;

    switch (config.type) {
      case "title":
      case "text":
      case "url":
      case "email":
      case "phone":
        out[property.id] = value;
        break;
      case "number": {
        const n = Number(value);
        if (Number.isFinite(n)) out[property.id] = n;
        break;
      }
      case "checkbox":
        out[property.id] = ["true", "1", "yes", "on"].includes(
          value.toLowerCase(),
        );
        break;
      case "date": {
        const day = /^\d{4}-\d{2}-\d{2}$/.test(value);
        const d = new Date(day ? `${value}T00:00:00` : value);
        if (!Number.isNaN(d.getTime())) out[property.id] = d.toISOString();
        break;
      }
      case "select": {
        const o = config.options.find(
          (x) => x.id === value || same(x.label, value),
        );
        if (o) out[property.id] = o;
        break;
      }
      case "multi_select": {
        const wanted = value.split(",").map((x) => x.trim());
        const picked = config.options.filter((o) =>
          wanted.some((w) => o.id === w || same(o.label, w)),
        );
        const limit = choiceLimit(q, property);
        const kept = limit != null ? picked.slice(0, limit) : picked;
        if (kept.length) out[property.id] = kept;
        break;
      }
      case "status": {
        const item = config.groups
          .flatMap((g) => g.items)
          .find((i) => i.id === value || same(i.name, value));
        if (item) out[property.id] = item.id;
        break;
      }
      default:
        break;
    }
  }
  return out;
}

/** The line under a choice question that says how many to pick: a key under
 *  `database.form` and what goes in it. Null when it has nothing to say. */
export function choiceHint(
  question: FormQuestion,
  property: DatabaseProperty,
): { key: "hintOne" | "hintUpTo"; count?: number } | null {
  const type = property.config.type;
  if (type === "select" || type === "status") return { key: "hintOne" };
  const limit = choiceLimit(question, property);
  return limit != null ? { key: "hintUpTo", count: limit } : null;
}

/** Whether a form's cover has a picture or gradient to draw. */
export const hasCover = (cover: PageCover | null | undefined) =>
  !!cover && (!!cover.coverImage || !!cover.gradient);

/** Whether a form's cover has an icon to draw. */
export const hasIcon = (cover: PageCover | null | undefined) =>
  !!cover?.iconName;

/** The colours of the submit button, in the order they are offered. A form
 *  with none uses the theme's own colour. */
export const FORM_SUBMIT_COLORS: { id: FormSubmitColor; value: string }[] = [
  { id: "gray", value: "#6b6b6b" },
  { id: "brown", value: "#8b5e3c" },
  { id: "orange", value: "#d9730d" },
  { id: "yellow", value: "#c18a1f" },
  { id: "green", value: "#2f8f6b" },
  { id: "blue", value: "#2383e2" },
  { id: "purple", value: "#8a52c4" },
  { id: "pink", value: "#c14c8a" },
  { id: "red", value: "#d44c47" },
];

/** The colour a saved button colour stands for (null: the theme's). Unknown
 *  names, as an older or hand-edited form could hold, count as none. */
export const submitColorValue = (
  id: string | null | undefined,
): string | null => FORM_SUBMIT_COLORS.find((c) => c.id === id)?.value ?? null;
