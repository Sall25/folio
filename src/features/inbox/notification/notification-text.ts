import type { TFunction } from "i18next";
import type { Notification } from "src/types";

// A notification keeps what its title is made of — a translation key and what
// goes in it — next to the sentence it was stored as, and the sentence is put
// together again here, in the language of whoever is reading. Stored as a
// sentence it was in the language of whoever caused it, or in English when
// the database wrote it, whatever the reader had chosen.
//
// i18nParams may carry two more things than the words' values:
//   _message   the key of the message, when the message is ours to write
//              (a reminder's) rather than something somebody wrote (a quote
//              of the comment): without it the stored message is kept
//   iso        a day, "2026-12-04", written out as dateLong / dateShort in the
//              reader's own format

const blank = (v: unknown) => v == null || v === "";

function isoDay(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  // The calendar day, not an instant: no shift by the reader's timezone.
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function localizeNotification(
  n: Notification,
  t: TFunction,
  language?: string,
): Notification {
  if (!n.i18nKey) return n;

  const { _message, ...given } = n.i18nParams ?? {};
  const params: Record<string, unknown> = { ...given };

  // Whoever or whatever is not known by name reads as such, in this language.
  if (blank(params.who)) params.who = t("notif.someone");
  if (blank(params.page)) params.page = t("notif.aPage");
  if (blank(params.room)) params.room = t("notif.aRoom");
  if (blank(params.title)) params.title = t("page.untitled");

  if (typeof params.iso === "string") {
    const day = isoDay(params.iso);
    if (day) {
      params.dateLong = day.toLocaleDateString(language, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      params.dateShort = day.toLocaleDateString(language, {
        month: "short",
        day: "numeric",
      });
    }
  }

  const title = t(n.i18nKey, { ...params, defaultValue: n.title });
  const message =
    typeof _message === "string"
      ? t(_message, { ...params, defaultValue: n.message })
      : n.message;

  return { ...n, title, message };
}
