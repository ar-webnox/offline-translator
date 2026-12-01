import * as T from "@radix-ui/react-tooltip";
import type { ReactNode } from "react";

export const TooltipProvider = ({ children }: { children: ReactNode }) => <T.Provider delayDuration={350} skipDelayDuration={200}>{children}</T.Provider>;

/** Wraps any focusable element. For disabled controls, wrap a span so the reason stays discoverable. */
export function Tip({ label, children, side = "top" }: { label: ReactNode; children: ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content side={side} sideOffset={6} collisionPadding={8}
          className="anim-pop z-[80] max-w-64 rounded-md bg-ink px-2.5 py-1.5 text-xs leading-snug text-bg shadow-pop">
          {label}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
