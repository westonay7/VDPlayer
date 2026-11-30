import React, { useEffect, useRef } from 'react';
import { usePlayer } from '../context/PlayerContext';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

const ADSENSE_CLIENT_ID = (import.meta.env.VITE_ADSENSE_CLIENT_ID || '').trim();
const ADSENSE_SLOT_ID = (import.meta.env.VITE_ADSENSE_SLOT_ID || '').trim();

export function isAdUnitConfigured(): boolean {
  return (
    ADSENSE_CLIENT_ID.startsWith('ca-pub-') &&
    ADSENSE_SLOT_ID.length > 0 &&
    !ADSENSE_CLIENT_ID.includes('MY_')
  );
}

/**
 * Real Google AdSense / AdMob Web Banner Unit.
 * Renders nothing for Pro subscribers or when publisher credentials are not configured.
 * Respects `preferences.personalizedAdsConsent` by setting `data-npa="1"` when opted out.
 */
export const AdBannerSlot: React.FC = () => {
  const { profile, preferences } = usePlayer();
  const initializedRef = useRef(false);

  const configured = isAdUnitConfigured();
  const shouldRender = configured && profile.plan !== 'pro';

  useEffect(() => {
    if (!shouldRender || initializedRef.current) return;
    initializedRef.current = true;

    const scriptId = 'vd-adsbygoogle-script';
    if (!document.getElementById(scriptId)) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
        ADSENSE_CLIENT_ID
      )}`;
      document.head.appendChild(script);
    }

    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // AdSense script will process once loaded
    }
  }, [shouldRender]);

  if (!shouldRender) {
    return null;
  }

  return (
    <aside
      aria-label="Sponsored banner"
      className="mt-8 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-3 overflow-hidden"
    >
      <div className="flex items-center justify-between text-[11px] text-[#6E7080] dark:text-[#A8AAB8] mb-1.5 px-1">
        <span>Advertisement</span>
        <span>{preferences.personalizedAdsConsent ? 'Personalized' : 'Non-personalized'}</span>
      </div>
      <ins
        className="adsbygoogle block w-full min-h-[60px]"
        data-ad-client={ADSENSE_CLIENT_ID}
        data-ad-slot={ADSENSE_SLOT_ID}
        data-ad-format="auto"
        data-full-width-responsive="true"
        data-npa={preferences.personalizedAdsConsent ? undefined : '1'}
      />
    </aside>
  );
};
