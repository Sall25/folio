import { useQuery } from "@tanstack/react-query";
import { fetchDataSources } from "src/api/data-sources";
import { queryKeys } from "src/lib/queryKeys";

// Every database, the ones a "/" block made (no page of their own) too:
// useDataSources leaves those out, and a template's count has to include them.
export function useAllSources() {
  return useQuery({
    queryKey: queryKeys.dataSources.lists(),
    queryFn: fetchDataSources,
  });
}
