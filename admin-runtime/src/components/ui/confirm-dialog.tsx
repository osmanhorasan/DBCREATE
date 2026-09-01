import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Dialog } from "./dialog";
import { Button } from "./button";

type ConfirmRequest = {
  title: string;
  description?: string;
  confirmLabel?: string;
  onConfirm: () => void;
};

const ConfirmContext = createContext<(req: ConfirmRequest) => void>(() => {});

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const ask = useCallback((req: ConfirmRequest) => setRequest(req), []);
  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <Dialog
        open={!!request}
        onOpenChange={(open) => {
          if (!open) setRequest(null);
        }}
        title={request?.title ?? ""}
        description={request?.description}
      >
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setRequest(null)}>
            Vazgeç
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              request?.onConfirm();
              setRequest(null);
            }}
          >
            {request?.confirmLabel ?? "Sil"}
          </Button>
        </div>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export function useAskConfirm() {
  return useContext(ConfirmContext);
}
