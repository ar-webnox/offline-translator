import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-strong disabled:bg-sunken disabled:text-faint",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-sunken disabled:text-faint disabled:hover:bg-surface",
  ghost: "text-ink-2 hover:bg-sunken hover:text-ink disabled:text-faint disabled:hover:bg-transparent",
  danger: "border border-danger/40 bg-surface text-danger hover:bg-danger-soft disabled:text-faint disabled:border-line",
};
const sizes: Record<Size, string> = { sm: "h-8 gap-1.5 px-3 text-[13px]", md: "h-9 gap-2 px-3.5 text-sm", lg: "h-11 gap-2 px-5 text-[15px]" };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: Size }

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = "secondary", size = "md", className, type = "button", ...rest }, ref) {
  return (
    <button ref={ref} type={type} {...rest}
      className={cn("inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-lg font-medium transition-colors duration-100 disabled:cursor-not-allowed", variants[variant], sizes[size], className)} />
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { label: string; size?: "sm" | "md"; active?: boolean }
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton({ label, size = "md", active, className, type = "button", ...rest }, ref) {
  return (
    <button ref={ref} type={type} aria-label={label} {...rest}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors duration-100 hover:bg-sunken hover:text-ink disabled:cursor-not-allowed disabled:text-faint disabled:hover:bg-transparent",
        size === "sm" ? "size-8" : "size-9", active && "bg-accent-soft text-accent hover:bg-accent-soft hover:text-accent", className)} />
  );
});
