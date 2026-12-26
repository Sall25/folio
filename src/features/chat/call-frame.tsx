import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { X } from "src/components/icons";
import { useCurrentPerson } from "src/hooks/use-session";
import { embeddableRoom, JITSI_DOMAIN } from "src/lib/call-link";
import "./call-frame.scss";

type JitsiApi = {
  dispose: () => void;
  addListener: (event: string, listener: () => void) => void;
};
type JitsiConstructor = new (
  domain: string,
  options: Record<string, unknown>,
) => JitsiApi;

declare global {
  interface Window {
    JitsiMeetExternalAPI?: JitsiConstructor;
  }
}

let script: Promise<JitsiConstructor> | null = null;

// Jitsi's embed script comes from the server itself, once per session.
function loadJitsi(): Promise<JitsiConstructor> {
  script ??= new Promise<JitsiConstructor>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = `https://${JITSI_DOMAIN}/external_api.js`;
    el.async = true;
    const fail = () => {
      script = null; // let the next try load it again
      el.remove();
      reject(new Error("Jitsi could not be loaded"));
    };
    el.onload = () =>
      window.JitsiMeetExternalAPI
        ? resolve(window.JitsiMeetExternalAPI)
        : fail();
    el.onerror = fail;
    document.head.appendChild(el);
  });
  return script;
}

/** The meeting, floating over Folio so the chat stays usable. */
export function CallFrame({
  url,
  onLeave,
}: {
  url: string;
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const { person } = useCurrentPerson();
  const holder = useRef<HTMLDivElement>(null);
  const [large, setLarge] = useState(false);
  const [failed, setFailed] = useState(false);
  const room = embeddableRoom(url);
  const name = person?.name;

  useEffect(() => {
    if (!room) return;
    let api: JitsiApi | undefined;
    let cancelled = false;
    loadJitsi()
      .then((Jitsi) => {
        if (cancelled || !holder.current) return;
        api = new Jitsi(JITSI_DOMAIN, {
          roomName: room,
          parentNode: holder.current,
          width: "100%",
          height: "100%",
          userInfo: { displayName: name },
        });
        // Hanging up inside the meeting closes the panel.
        api.addListener("readyToClose", onLeave);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      api?.dispose();
    };
  }, [room, name, onLeave]);

  return createPortal(
    <div className={`call-frame${large ? " call-frame--large" : ""}`}>
      <div className="call-frame__bar">
        <span>{t("call.provider", "Jitsi Meet")}</span>
        <a href={url} target="_blank" rel="noopener noreferrer">
          {t("call.openTab", "Open in a tab")}
        </a>
        <button type="button" onClick={() => setLarge(!large)}>
          {large ? t("call.shrink", "Shrink") : t("call.expand", "Expand")}
        </button>
        <button
          type="button"
          aria-label={t("call.leave", "Leave call")}
          title={t("call.leave", "Leave call")}
          onClick={onLeave}
        >
          <X size={14} />
        </button>
      </div>
      {failed && (
        <p className="call-frame__error">
          {t("call.loadError", "The call couldn't load. Open it in a tab.")}
        </p>
      )}
      <div className="call-frame__meeting" ref={holder} />
    </div>,
    document.body,
  );
}
