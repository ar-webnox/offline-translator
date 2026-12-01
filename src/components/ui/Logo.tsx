import { brand } from "@/config/brand";

/** Mark: two lines of text, offset – a source line and its rendering. Colour follows the accent token. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <rect width="64" height="64" rx="15" fill="var(--accent)" />
      <rect x="14" y="19" width="30" height="6" rx="3" fill="var(--on-accent)" />
      <rect x="20" y="31" width="30" height="6" rx="3" fill="var(--on-accent)" opacity=".72" />
      <circle cx="47" cy="46" r="3.5" fill="var(--on-accent)" />
    </svg>
  );
}
export const Wordmark = () => <span className="display truncate text-[19px] font-medium leading-none">{brand.name}</span>;
