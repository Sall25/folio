import { useCallback, useMemo, useState, type ReactNode } from "react";
import { TemplatesContext } from "./templates-context";

export function TemplatesProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);

  const onOpenChange = useCallback((o: boolean) => setOpen(o), []);
  const onSaveOpenChange = useCallback((o: boolean) => setSaveOpen(o), []);
  const value = useMemo(
    () => ({ open, onOpenChange, saveOpen, onSaveOpenChange }),
    [open, onOpenChange, saveOpen, onSaveOpenChange],
  );
  return (
    <TemplatesContext.Provider value={value}>
      {children}
    </TemplatesContext.Provider>
  );
}
