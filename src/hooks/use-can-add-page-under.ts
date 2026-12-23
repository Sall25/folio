import type { ID, Teamspace } from "src/types";
import { useTeamspaces } from "./use-teamspaces";
import { useCurrentPerson } from "./use-session";

/** Whether the signed-in person can add pages in a teamspace. False only when
 *  it's owners-only and they aren't an owner; true outside teamspaces. The
 *  database enforces the same rule (can_add_to_teamspace_top). */
export function useCanAddPageUnder(teamspaceId: ID | null): boolean {
  const { data: teamspaces = [] } = useTeamspaces();
  const { person } = useCurrentPerson();
  const teamspace = (teamspaces as Teamspace[]).find(
    (t) => t.id === teamspaceId,
  );
  return (
    teamspace?.topLevelCreate !== "owners" ||
    (!!person && teamspace.ownerIds.includes(person.id))
  );
}
