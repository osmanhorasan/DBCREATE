import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/useT";

/* ConfirmProvider also exports useAskConfirm — same file as the dialog host. */
/* eslint-disable react-refresh/only-export-components */

type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  onConfirm: () => void;
};

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
}: ConfirmDialogProps) {
  const t = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
          {t("common.cancel")}
        </Button>
        <Button
          type="button"
          variant="destructive"
          onClick={() => {
            onConfirm();
            onOpenChange(false);
          }}
        >
          {confirmLabel ?? t("common.delete")}
        </Button>
      </div>
    </Dialog>
  );
}

export type ConfirmRequest = {
  title: string;
  description?: string;
  confirmLabel?: string;
  onConfirm: () => void;
};

export function ConfirmHost({
  request,
  onOpenChange,
}: {
  request: ConfirmRequest | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <ConfirmDialog
      open={!!request}
      onOpenChange={onOpenChange}
      title={request?.title ?? ""}
      description={request?.description}
      confirmLabel={request?.confirmLabel}
      onConfirm={() => request?.onConfirm()}
    />
  );
}

const ConfirmContext = createContext<(req: ConfirmRequest) => void>(() => {});

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const ask = useCallback((req: ConfirmRequest) => setRequest(req), []);
  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <ConfirmHost
        request={request}
        onOpenChange={(open) => {
          if (!open) setRequest(null);
        }}
      />
    </ConfirmContext.Provider>
  );
}

export function useAskConfirm() {
  return useContext(ConfirmContext);
}
