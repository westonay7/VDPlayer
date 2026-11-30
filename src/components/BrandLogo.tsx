import React from 'react';

interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 34,
  showWordmark = true,
  subtitle,
}) => {
  return (
    <div className="inline-flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="vdPrismGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#5145E5" />
            <stop offset="100%" stopColor="#766AF2" />
          </linearGradient>
        </defs>
        <rect width="40" height="40" rx="11" fill="url(#vdPrismGrad)" />
        <path
          d="M15.2 12.6C15.2 11.75 16.14 11.24 16.85 11.7L28.4 19.1C29.06 19.52 29.06 20.48 28.4 20.9L16.85 28.3C16.14 28.76 15.2 28.25 15.2 27.4V12.6Z"
          fill="#FFFFFF"
        />
        <rect x="11" y="13.5" width="2.4" height="13" rx="1.2" fill="rgba(255,255,255,0.65)" />
      </svg>
      {showWordmark && (
        <div className="flex flex-col leading-none min-w-0">
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-[#191A23] dark:text-white whitespace-nowrap">
            VD Player
          </span>
          {subtitle && (
            <span className="hidden sm:block text-[11px] font-medium text-[#6E7080] dark:text-[#A8AAB8] mt-0.5 whitespace-nowrap">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
