import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Avatar } from "src/components/tiptap-ui-primitive/avatar/avatar";
import type { ChatCallApi } from "src/hooks/use-chat-call";
import { roomLive } from "src/lib/call-link";
import type { ChatPerson } from "src/types";
import "./room-panel.scss";

/** The room's right column: what's happening now, and who's here. */
export function RoomPanel({
  members,
  onlineIds,
  peopleById,
  calls,
  callOpen,
  studyIds,
  canPost,
  children,
}: {
  members: { personId: string; role: string }[];
  onlineIds: string[];
  peopleById: Map<string, ChatPerson>;
  calls: ChatCallApi;
  callOpen: boolean;
  /** Who's in the running study session; empty when there is none. */
  studyIds: string[];
  canPost: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const call = callOpen ? calls.call : null;
  const live = call ? roomLive(call.url) : null;

  const [online, offline] = useMemo(() => {
    const here = new Set(onlineIds);
    const sorted = [...members].sort((a, b) =>
      (peopleById.get(a.personId)?.name ?? "").localeCompare(
        peopleById.get(b.personId)?.name ?? "",
      ),
    );
    return [
      sorted.filter((m) => here.has(m.personId)),
      sorted.filter((m) => !here.has(m.personId)),
    ];
  }, [members, onlineIds, peopleById]);

  const faces = (ids: string[]) => (
    <div className="room-panel__faces">
      {ids.slice(0, 6).map((id) => (
        <Avatar
          key={id}
          size="xs"
          name={peopleById.get(id)?.name}
          src={peopleById.get(id)?.avatarUrl ?? undefined}
        />
      ))}
      {ids.length > 6 && <span>+{ids.length - 6}</span>}
    </div>
  );

  const group = (label: string, list: typeof members, isOnline: boolean) =>
    list.length > 0 && (
      <section>
        <h3>
          {label} · {list.length}
        </h3>
        <ul>
          {list.map((m) => {
            const person = peopleById.get(m.personId);
            return (
              <li key={m.personId} className={isOnline ? "" : "is-offline"}>
                <Avatar
                  size="xs"
                  name={person?.name}
                  src={person?.avatarUrl ?? undefined}
                />
                <span>{person?.name ?? "…"}</span>
                {m.role === "owner" && <small>{t("roomPanel.owner")}</small>}
              </li>
            );
          })}
        </ul>
      </section>
    );

  return (
    <aside className="room-panel" aria-label={t("roomPanel.toggle")}>
      {(call || studyIds.length > 0) && (
        <section>
          <h3>{t("roomPanel.now")}</h3>
          {call && (
            <div className="room-panel__card">
              <strong>{t(live ? "roomPanel.live" : "roomPanel.call")}</strong>
              {faces(calls.joins)}
              {canPost && (
                <button
                  type="button"
                  disabled={calls.join.isPending}
                  onClick={() =>
                    calls.join.mutate({ id: call.id, url: call.url })
                  }
                >
                  {t(live ? "roomPanel.watch" : "roomPanel.join")}
                </button>
              )}
            </div>
          )}
          {studyIds.length > 0 && (
            <div className="room-panel__card">
              <strong>{t("roomPanel.study")}</strong>
              {faces(studyIds)}
            </div>
          )}
        </section>
      )}
      {group(t("roomPanel.online"), online, true)}
      {group(t("roomPanel.offline"), offline, false)}
      {children}
    </aside>
  );
}
