import React, { useState } from 'react';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  className = '',
}) => {
  const { canInstall, isInstalled, isIOS, triggerInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!canInstall && !isIOS)) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (canInstall) {
            void triggerInstall();
          } else if (isIOS) {
            setShowIOSGuide(true);
          }
        }}
        title="Install VDPlayer App"
        aria-label="Install VDPlayer App"
        className={
          compact
            ? `min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${className}`
            : `min-h-[40px] px-4 py-2 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${className}`
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install VDPlayer on iOS"
        >
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-[#1E1E22] border border-black/10 dark:border-white/10 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#191A23] dark:text-white">
                Install VDPlayer
              </h2>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#6E7080] dark:text-[#A8AAB8] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-[#6E7080] dark:text-[#A8AAB8] leading-relaxed">
              <p className="flex items-center gap-2.5">
                <Share className="w-4 h-4 text-[#5145E5] shrink-0" />
                <span>
                  1. Tap the <strong className="text-[#191A23] dark:text-white">Share</strong> button in Safari.
                </span>
              </p>
              <p className="flex items-center gap-2.5">
                <PlusSquare className="w-4 h-4 text-[#5145E5] shrink-0" />
                <span>
                  2. Scroll down and tap{' '}
                  <strong className="text-[#191A23] dark:text-white">Add to Home Screen</strong>.
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[40px] rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
