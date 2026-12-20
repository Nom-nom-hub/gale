import { useId } from 'react';

type GaleMarkProps = {
  size?: number;
  className?: string;
  /** Adds the soft glass disc behind the mark. */
  orb?: boolean;
};

/**
 * Gale's own mark: an open "G" ring with a gust cutting through it.
 */
export function GaleMark({ size = 36, className = '', orb = true }: GaleMarkProps) {
  const id = useId().replace(/:/g, '');
  const gradientId = `gale-gradient-${id}`;

  return (
    <span
      className={`gale-mark ${orb ? 'gale-mark--orb' : ''} ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 48 48" width={size} height={size} fill="none">
        <defs>
          <linearGradient id={gradientId} x1="9" y1="8" x2="41" y2="42" gradientUnits="userSpaceOnUse">
            <stop stopColor="#D4FF78" />
            <stop offset="0.5" stopColor="#72EFD6" />
            <stop offset="1" stopColor="#77B9FF" />
          </linearGradient>
        </defs>
        <path
          d="M35.2 13.6A16 16 0 1 0 38 27.2H25.4"
          stroke={`url(#${gradientId})`}
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14.5 22.8H25.5"
          stroke={`url(#${gradientId})`}
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity="0.55"
        />
        <circle cx="35.8" cy="13.2" r="2.4" fill={`url(#${gradientId})`} />
      </svg>
    </span>
  );
}
