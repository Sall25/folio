import { useIsMutating } from "@tanstack/react-query";
import { createPageMutationKey } from "src/hooks/use-create-page";

/**
 * A page create is in flight (sidebar "+", or "add page to section").
 * Covers the window where activePageId hasn't moved yet (setActivePageId
 * only fires in .then()) as well as the moment right after it moves but
 * usePage(newId) hasn't resolved.
 */
export function useCreatingPage(): boolean {
  return (
    useIsMutating({
      mutationKey: createPageMutationKey,
      // A page made in place (a link from the slash menu) doesn't leave
      // this one: no skeleton over it.
      predicate: (m) => !m.options.meta?.quiet,
    }) > 0
  );
}
