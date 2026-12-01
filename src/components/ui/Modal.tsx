import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { IconButton } from "./Button";

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  /** On small screens the dialog docks to the bottom as a sheet. */
  sheet?: boolean;
  closeLabel?: string;
}

export function Modal({ open, onOpenChange, title, description, children, footer, sheet, closeLabel = "Close" }: ModalProps) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="anim-fade fixed inset-0 z-[60] bg-ink/40" />
        <D.Content
          className={cn("fixed z-[70] flex max-h-[88dvh] w-full flex-col bg-surface shadow-pop outline-none",
            sheet ? "anim-sheet inset-x-0 bottom-0 rounded-t-2xl border-t border-line sm:anim-pop sm:inset-auto sm:start-1/2 sm:top-1/2 sm:max-w-md sm:-translate-y-1/2 sm:rounded-2xl sm:border ltr:sm:-translate-x-1/2 rtl:sm:translate-x-1/2"
              : "anim-pop start-1/2 top-1/2 max-w-md -translate-y-1/2 rounded-2xl border border-line ltr:-translate-x-1/2 rtl:translate-x-1/2 max-sm:w-[calc(100%-2rem)]")}>
          <div className="flex items-start gap-3 px-5 pt-5">
            <div className="min-w-0 flex-1">
              <D.Title className="display text-xl font-medium">{title}</D.Title>
              {description ? <D.Description className="mt-1 text-sm text-ink-3">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
            </div>
            <D.Close asChild><IconButton label={closeLabel} size="sm"><X size={17} /></IconButton></D.Close>
          </div>
          {children ? <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div> : <div className="h-3" />}
          {footer ? <div className="safe-bottom flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</div> : null}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
