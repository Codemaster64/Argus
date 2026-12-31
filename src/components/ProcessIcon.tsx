import type { ProcessRecord } from '../types/argus';

interface ProcessIconProps {
  iconKey: ProcessRecord['iconKey'];
  hasWindow?: boolean;
  size?: number;
}

export function ProcessIcon({ iconKey, hasWindow = false, size = 18 }: ProcessIconProps) {
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
        {iconKey === 'edge' && (
          <>
            <circle cx="8" cy="8" r="7" fill="#1c9a8f" />
            <ellipse cx="8" cy="8" rx="3" ry="6.8" fill="none" stroke="#fff" strokeWidth="1" opacity="0.88" />
            <path d="M1.5 8h13" stroke="#fff" strokeWidth="1" opacity="0.88" />
          </>
        )}
        {iconKey === 'vscode' && (
          <>
            <rect width="16" height="16" rx="3.5" fill="#2f7fd8" />
            <path
              d="M6.3 5.2 3.6 8l2.7 2.8M9.7 5.2 12.4 8 9.7 10.8"
              fill="none"
              stroke="#fff"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
        {iconKey === 'excel' && (
          <>
            <rect width="16" height="16" rx="3.5" fill="#1f8f4e" />
            <path d="M4 5h8M4 8h8M4 11h8M8 4v8" stroke="#fff" strokeWidth="1.15" opacity="0.92" />
          </>
        )}
        {iconKey === 'handbrake' && (
          <>
            <rect width="16" height="16" rx="3.5" fill="#d9682f" />
            <path d="M6.2 4.7v6.6L11.5 8z" fill="#fff" />
          </>
        )}
        {iconKey === 'explorer' && (
          <>
            <path
              d="M1 4.5A1.5 1.5 0 0 1 2.5 3h3.8l1.6 1.6h5.6A1.5 1.5 0 0 1 15 6.1v6.4a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 12.5z"
              fill="#e8b33a"
            />
            <path
              d="M1 6.5h14v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 12.5z"
              fill="#f6cd5b"
            />
          </>
        )}
        {iconKey === 'node' && (
          <>
            <path d="M8 1 14.2 4.5v7L8 15 1.8 11.5v-7z" fill="#3c873a" />
            <text x="8" y="11" fontSize="8" fontWeight="700" fill="#fff" textAnchor="middle">
              n
            </text>
          </>
        )}
        {iconKey === 'onedrive' && (
          <>
            <rect width="16" height="16" rx="3.5" fill="#2a6fd6" />
            <path
              d="M4.8 11.5h6.5a2.1 2.1 0 0 0 .2-4.2 2.9 2.9 0 0 0-5.5-.6A2.4 2.4 0 0 0 4.8 11.5z"
              fill="#fff"
            />
          </>
        )}
        {iconKey === 'terminal' && (
          <>
            <rect width="16" height="16" rx="3.5" fill="#3c404c" />
            <path
              d="M4 5.5 6.6 8 4 10.5M8.2 11h3.8"
              fill="none"
              stroke="#fff"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
        {iconKey === 'java' && (
          <>
            <rect width="16" height="16" rx="3.5" fill="#c9473d" />
            <text x="8" y="11.6" fontSize="9.5" fontWeight="700" fill="#fff" textAnchor="middle">
              J
            </text>
          </>
        )}
        {iconKey === 'curl' && (
          <>
            <rect width="16" height="16" rx="3.5" fill="#245fb8" />
            <text x="8" y="11.5" fontSize="9.5" fontWeight="700" fill="#fff" textAnchor="middle">
              c
            </text>
          </>
        )}
        {iconKey === 'docker' && (
          <>
            <rect width="16" height="16" rx="3.5" fill="#1d74d6" />
            <rect x="3.5" y="7" width="2.5" height="2" rx="0.4" fill="#fff" />
            <rect x="6.7" y="7" width="2.5" height="2" rx="0.4" fill="#fff" />
            <rect x="9.9" y="7" width="2.5" height="2" rx="0.4" fill="#fff" />
            <rect x="6.7" y="4.5" width="2.5" height="2" rx="0.4" fill="#fff" />
            <path d="M3 10.2h10.2c-.4 1.6-1.9 2.6-4.5 2.6H5.6C4 12.8 3.2 11.8 3 10.2z" fill="#fff" opacity="0.9" />
          </>
        )}
        {iconKey === 'spotify' && (
          <>
            <rect width="16" height="16" rx="3.5" fill="#1b2838" />
            <circle cx="9.8" cy="6.2" r="2.3" fill="none" stroke="#66c0f4" strokeWidth="1.4" />
            <path d="M3.5 10.8 7.6 8.3" stroke="#66c0f4" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="4.8" cy="11.2" r="1.4" fill="#66c0f4" />
          </>
        )}
        {iconKey === 'system' && (
          <>
            <rect width="16" height="16" rx="3.5" fill="#4b5563" />
            <rect x="3.5" y="4.2" width="9" height="2.8" rx="0.9" fill="#fff" opacity="0.92" />
            <rect x="3.5" y="9" width="9" height="2.8" rx="0.9" fill="#fff" opacity="0.62" />
          </>
        )}
        {iconKey === 'default' && (
          <>
            <rect width="16" height="16" rx="3.5" fill="#e87d0d" />
            <circle cx="8" cy="8" r="3.4" fill="none" stroke="#fff" strokeWidth="1.4" />
            <circle cx="8" cy="8" r="1.2" fill="#fff" />
          </>
        )}
      </svg>
      {hasWindow && (
        <span
          aria-hidden="true"
          className="absolute -bottom-1 left-1/2 h-[2px] w-2.5 -translate-x-1/2 rounded-full bg-[#0067c0] dark:bg-[#4cc2ff]"
        />
      )}
    </span>
  );
}
