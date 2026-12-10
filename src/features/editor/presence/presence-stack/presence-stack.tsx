import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { PresenceUser } from "../../hooks/use-presence";
import "./presence-stack.scss";

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

function Face({ user }: { user: PresenceUser }) {
  const [broken, setBroken] = useState(false);
  const showImg = !!user.avatarUrl && !broken;
  return (
    <span
      className="presence-stack__face"
      title={user.name}
      style={{ background: showImg ? undefined : user.color }}
    >
      {showImg ? (
        <img
          src={user.avatarUrl ?? undefined}
          alt=""
          draggable={false}
          onError={() => setBroken(true)}
        />
      ) : (
        initialsOf(user.name)
      )}
    </span>
  );
}

// Who's here: round faces that overlap, then a "+N" for the rest. No box and
// no text: the names are in the tooltips and the group's label.
export function PresenceStack({
  users,
  max = 2,
}: {
  users: PresenceUser[];
  max?: number;
}) {
  const { t } = useTranslation();
  if (users.length === 0) return null;

  const shown = users.slice(0, max);
  const rest = users.slice(max);

  return (
    <div
      className="presence-stack"
      role="group"
      aria-label={t("presence.hereNow", { count: users.length })}
    >
      {shown.map((u) => (
        <Face key={u.id} user={u} />
      ))}
      {rest.length > 0 && (
        <span
          className="presence-stack__face presence-stack__more"
          title={rest.map((u) => u.name).join(", ")}
        >
          +{rest.length}
        </span>
      )}
    </div>
  );
}
