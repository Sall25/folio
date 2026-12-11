import { describe, expect, it } from "vitest";
import i18next from "i18next";
import type { Notification } from "src/types";
import { localizeNotification } from "./notification-text";

const resources = {
  en: {
    translation: {
      "notif.someone": "Someone",
      "notif.aPage": "a page",
      "notif.aRoom": "a room",
      "notif.chat.you.page": "{{who}} mentioned you in “{{page}}”",
      "notif.reminder.today.message": "Due on {{dateShort}}",
      "notif.pageAll.message": "Everyone was mentioned in {{page}}.",
    },
  },
  fr: {
    translation: {
      "notif.someone": "Quelqu'un",
      "notif.aPage": "une page",
      "notif.aRoom": "un salon",
      "notif.chat.you.page": "{{who}} vous a mentionné dans « {{page}} »",
      "notif.reminder.today.message": "Pour le {{dateShort}}",
      "notif.pageAll.message": "Tout le monde a été mentionné dans {{page}}.",
    },
  },
};

async function translator(lng: string) {
  const i18n = i18next.createInstance();
  await i18n.init({
    lng,
    resources,
    interpolation: { escapeValue: false },
  });
  return i18n.t.bind(i18n);
}

const base: Notification = {
  id: "n1",
  type: "chat-mention",
  title: "Awa mentioned you in the discussion on “Notes”",
  message: "see you at 5",
  timestamp: new Date(0),
  read: false,
};

describe("localizeNotification", () => {
  it("leaves a notification with no key as it was stored", async () => {
    const t = await translator("fr");
    expect(localizeNotification(base, t, "fr")).toBe(base);
  });

  it("writes the title in the reader's language", async () => {
    const n = {
      ...base,
      i18nKey: "notif.chat.you.page",
      i18nParams: { who: "Awa", page: "Notes" },
    };
    const en = localizeNotification(n, await translator("en"), "en");
    const fr = localizeNotification(n, await translator("fr"), "fr");
    expect(en.title).toBe("Awa mentioned you in “Notes”");
    expect(fr.title).toBe("Awa vous a mentionné dans « Notes »");
  });

  it("keeps what somebody wrote as the message", async () => {
    const n = {
      ...base,
      i18nKey: "notif.chat.you.page",
      i18nParams: { who: "Awa", page: "Notes" },
    };
    expect(localizeNotification(n, await translator("fr"), "fr").message).toBe(
      "see you at 5",
    );
  });

  it("writes the message too when it is ours to write", async () => {
    const n = {
      ...base,
      i18nKey: "notif.chat.you.page",
      message: "Everyone was mentioned in Notes.",
      i18nParams: {
        who: "Awa",
        page: "Notes",
        _message: "notif.pageAll.message",
      },
    };
    expect(localizeNotification(n, await translator("fr"), "fr").message).toBe(
      "Tout le monde a été mentionné dans Notes.",
    );
  });

  it("says who and where in words when the name is missing", async () => {
    const n = {
      ...base,
      i18nKey: "notif.chat.you.page",
      i18nParams: { who: null, page: "" },
    };
    expect(localizeNotification(n, await translator("fr"), "fr").title).toBe(
      "Quelqu'un vous a mentionné dans « une page »",
    );
  });

  it("writes a day the way the reader writes it", async () => {
    const n = {
      ...base,
      i18nKey: "notif.chat.you.page",
      i18nParams: {
        who: "A",
        page: "B",
        iso: "2026-12-04",
        _message: "notif.reminder.today.message",
      },
    };
    expect(localizeNotification(n, await translator("en"), "en").message).toBe(
      "Due on Dec 4",
    );
    expect(localizeNotification(n, await translator("fr"), "fr").message).toBe(
      "Pour le 4 déc.",
    );
  });

  it("falls back to the stored title for a key nobody wrote", async () => {
    const n = { ...base, i18nKey: "notif.nope", i18nParams: {} };
    expect(localizeNotification(n, await translator("fr"), "fr").title).toBe(
      base.title,
    );
  });
});
