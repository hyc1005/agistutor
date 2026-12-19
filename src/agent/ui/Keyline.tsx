import { paths } from './keyline-paths';

export function Keyline({ name, size = 16 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg className="keyline" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
