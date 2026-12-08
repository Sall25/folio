import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { lazy, Suspense } from "react";
import { AppLoading, AuthGate, GateLoading } from "../features/auth/auth-gate";
import {
  QUERY_CACHE_BUSTER,
  QUERY_CACHE_MAX_AGE,
  queryPersister,
  resumeQueuedWrites,
  shouldPersistQuery,
} from "../lib/query-persistence";
import { setPageWriteDefaults } from "src/lib/page-writes";
import { DesktopTitleBar } from "src/features/desktop";

// The signed-in app (providers, router, sidebar, pages) is its own chunk,
// downloaded only after sign-in; see signed-in-app.tsx.
const SignedInApp = lazy(() => import("./signed-in-app"));

// /p/<id>: a published page — public, for signed-in people and visitors
// alike, so it skips the sign-in gate and the signed-in app entirely.
const PublishedPage = lazy(() => import("../features/publish/published-page"));
const isPublishedPath = window.location.pathname.startsWith("/p/");

// /form/<source>/<view>: a database form. Opened from outside the app (a
// link), it skips the sign-in gate too: a form open to anyone with the link
// works signed out, and the others ask you to sign in (form-page.tsx).
const FormPage = lazy(() =>
  import("../features/database/forms/form-page").then((m) => ({
    default: m.FormPage,
  })),
);
const isFormPath = window.location.pathname.startsWith("/form/");

// gcTime must be at least the persisted maxAge, or restored queries would be
// garbage-collected (and dropped from disk) before anything uses them.
const client = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: QUERY_CACHE_MAX_AGE,
    },
  },
});
// Page writes queued offline and restored after a reload get their
// functions back (page-writes.ts).
setPageWriteDefaults(client);

function App() {
  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{
        persister: queryPersister,
        maxAge: QUERY_CACHE_MAX_AGE,
        buster: QUERY_CACHE_BUSTER,
        dehydrateOptions: {
          shouldDehydrateQuery: shouldPersistQuery,

          shouldDehydrateMutation: (m) =>
            m.state.isPaused && m.options.mutationKey?.[0] === "pages",
        },
      }}
      // Anything queued while restoring goes out once the cache is back.
      // Started, not waited for: the provider holds the app on its loading
      // ring until this returns (resumeQueuedWrites says the rest).
      onSuccess={() => resumeQueuedWrites(client)}
    >
      {/* Desktop app only: its own title bar (tabs once signed in). */}
      <DesktopTitleBar />
      {isPublishedPath ? (
        <Suspense fallback={<GateLoading />}>
          <PublishedPage />
        </Suspense>
      ) : isFormPath ? (
        <Suspense fallback={<GateLoading />}>
          <FormPage />
        </Suspense>
      ) : (
        <AuthGate>
          <Suspense fallback={<AppLoading />}>
            <SignedInApp />
          </Suspense>
        </AuthGate>
      )}
    </PersistQueryClientProvider>
  );
}

export default App;
