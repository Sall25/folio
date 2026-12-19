import type { ID } from "src/types";
import { usePageCapabilities } from "src/hooks/use-page-role";
import { useCurrentPerson } from "src/hooks/use-session";

/**
 * Whose copy of the page to open instead of the page itself: yours, when
 * you can only suggest (see src/api/page-copies.ts); null to open the page;
 * undefined while that isn't known yet (the role, or who you are, still
 * loading), so nothing opens twice.
 */
export function useCopyOf(
  pageId: ID | null | undefined,
): ID | null | undefined {
  const { canSuggest, canEditContent, isLoading } = usePageCapabilities(pageId);
  const { person } = useCurrentPerson();
  if (!pageId) return null;
  if (isLoading) return undefined;
  if (!canSuggest || canEditContent) return null;
  return person?.id ?? undefined;
}
