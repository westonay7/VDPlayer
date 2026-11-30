import React, { useEffect, useState } from 'react';
import {
  Check,
  Crown,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { isAdUnitConfigured } from './AdBannerSlot';
import {
  PLAY_BILLING_SKUS,
  PlayBillingItemDetails,
  fetchPlayCatalogDetails,
  isPlayBillingAvailable,
  purchasePlayBillingSku,
} from '../utils/playBilling';

interface PlanTier {
  sku: string;
  name: string;
  periodLabel: string;
  fallbackPrice: string;
  highlight?: boolean;
  description: string;
}

const PRO_PLANS: PlanTier[] = [
  {
    sku: PLAY_BILLING_SKUS.monthly,
    name: 'Pro Monthly',
    periodLabel: 'per month',
    fallbackPrice: '$2.99',
    description: 'Flexible monthly Play Store subscription. Cancel anytime on Google Play.',
  },
  {
    sku: PLAY_BILLING_SKUS.yearly,
    name: 'Pro Annual',
    periodLabel: 'per year',
    fallbackPrice: '$19.99',
    highlight: true,
    description: 'Best value annual Play Store subscription with all Pro capabilities unlocked.',
  },
  {
    sku: PLAY_BILLING_SKUS.lifetime,
    name: 'Pro Lifetime',
    periodLabel: 'one-time',
    fallbackPrice: '$39.99',
    description: 'Single Play Store in-app purchase with permanent Pro entitlement.',
  },
];

const FEATURE_ROWS: Array<{ feature: string; free: string; pro: string }> = [
  { feature: 'Local & Device Folder Auto-Listing', free: 'Included', pro: 'Included' },
  { feature: 'HLS (.m3u8), MPEG-DASH (.mpd) & Casting', free: 'Included', pro: 'Included' },
  { feature: '5-Band Audio EQ & Volume Boost (200%)', free: 'Included', pro: 'Included' },
  { feature: 'AES-GCM Private Folder & Biometrics', free: 'Included', pro: 'Included' },
  { feature: 'Subtitles, Bookmarks, A–B Repeat & PiP', free: 'Included', pro: 'Included' },
  { feature: 'Ad-Free Experience (Disables AdMob/AdSense)', free: 'Banner ads if configured', pro: '100% Ad-Free' },
  { feature: 'Priority AI Subtitle Translation Quota', free: 'Standard', pro: 'Priority Tier' },
  { feature: 'Subscription Management', free: '—', pro: 'Google Play Store' },
];

export const PremiumView: React.FC = () => {
  const { profile, preferences, verifyPlayEntitlements, setRoute, showToast } = usePlayer();
  const [billingSupported, setBillingSupported] = useState(false);
  const [catalog, setCatalog] = useState<Record<string, PlayBillingItemDetails>>({});
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [busySku, setBusySku] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  const adsConfigured = isAdUnitConfigured();

  useEffect(() => {
    let active = true;
    (async () => {
      const supported = isPlayBillingAvailable();
      if (!active) return;
      setBillingSupported(supported);
      if (supported) {
        const res = await fetchPlayCatalogDetails();
        if (!active) return;
        const map: Record<string, PlayBillingItemDetails> = {};
        for (const item of res.items) {
          map[item.itemId] = item;
        }
        setCatalog(map);
      }
      setLoadingCatalog(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handlePurchase = async (plan: PlanTier) => {
    setStatusMessage('');
    setBusySku(plan.sku);
    try {
      const res = await purchasePlayBillingSku(plan.sku, `VD Player ${plan.name}`);
      if (!res.ok) {
        setStatusMessage(res.error || 'Purchase did not complete.');
        showToast(res.error || 'Play Billing unavailable in standard browser', 'info');
        return;
      }
      await verifyPlayEntitlements();
      showToast(`Activated ${plan.name} via Google Play Billing`, 'success');
    } finally {
      setBusySku(null);
    }
  };

  const handleRestorePurchases = async () => {
    setStatusMessage('');
    setBusySku('restore');
    try {
      const res = await verifyPlayEntitlements();
      if (!res.supported) {
        const msg =
          'Play purchase restoration requires running inside the Google Play Android TWA package.';
        setStatusMessage(msg);
        showToast(msg, 'info');
      } else if (res.activeSku) {
        setStatusMessage(`Verified active Play Store entitlement: ${res.activeSku}`);
        showToast('Pro subscription restored from Google Play', 'success');
      } else {
        setStatusMessage('No active Google Play purchases were found for this Google account.');
        showToast('No active Google Play purchases found', 'info');
      }
    } finally {
      setBusySku(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">VD Player Pro &amp; Subscriptions</h1>
          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
            Real Google Play Billing (Digital Goods API) &amp; AdMob privacy controls — zero simulated checkouts.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRestorePurchases}
          disabled={busySku !== null}
          className="min-h-[40px] px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#5145E5] disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busySku === 'restore' ? 'animate-spin' : ''}`} />
          Restore Play Purchases
        </button>
      </div>

      {/* Current Subscription Status Card */}
      <section className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
              profile.plan === 'pro'
                ? 'bg-emerald-500/15 text-emerald-500'
                : 'bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2]'
            }`}
          >
            <Crown className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold">
                {profile.plan === 'pro' ? 'VD Player Pro Active' : 'VD Player Free Edition'}
              </h2>
              <span className="font-mono-nums text-xs text-[#6E7080] dark:text-[#A8AAB8]">
                {profile.activeSubscriptionSku
                  ? `SKU: ${profile.activeSubscriptionSku}`
                  : 'All core playback & vault tools unlocked'}
              </span>
            </div>
            <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-1 leading-relaxed">
              {profile.plan === 'pro'
                ? 'Your Play Store entitlement is active. Ad units are disabled across all screens.'
                : adsConfigured
                  ? `AdMob/AdSense banner unit active (${
                      preferences.personalizedAdsConsent ? 'Personalized' : 'Non-personalized'
                    }). Upgrade via Google Play to go ad-free.`
                  : 'AdMob/AdSense publisher keys are unset in this build, so no ad banners are loaded.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setRoute('settings')}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold hover:border-[#5145E5]"
          >
            Ad Privacy Settings
          </button>
          <a
            href="https://play.google.com/store/account/subscriptions"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            Manage on Google Play <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>

      {/* Environment Capability Notice */}
      {!loadingCatalog && !billingSupported && (
        <div className="p-4 rounded-2xl bg-[#5145E5]/8 border border-[#5145E5]/25 flex items-start gap-3 text-xs leading-relaxed">
          <Smartphone className="w-4 h-4 text-[#5145E5] dark:text-[#766AF2] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#191A23] dark:text-white">
              Running in Standard Web Browser (Google Play Digital Goods API Inactive)
            </p>
            <p className="text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
              Purchases use the real W3C Digital Goods API (`https://play.google.com/billing`)
              inside the signed Android Trusted Web Activity (TWA) installed from Google Play. No
              fake checkout dialogs are simulated in browser preview. See{' '}
              <code>ANDROID_RELEASE.md</code> for TWA &amp; Play Console setup.
            </p>
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300 font-medium">
          {statusMessage}
        </div>
      )}

      {/* Plan Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {PRO_PLANS.map((plan) => {
          const liveItem = catalog[plan.sku];
          const displayPrice = liveItem
            ? `${liveItem.price.currency} ${liveItem.price.value}`
            : plan.fallbackPrice;
          const isCurrent = profile.activeSubscriptionSku === plan.sku;

          return (
            <div
              key={plan.sku}
              className={`rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-5 border ${
                plan.highlight
                  ? 'bg-white dark:bg-[#1B1D26] border-[#5145E5]'
                  : 'bg-white dark:bg-[#1B1D26] border-black/8 dark:border-white/8'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold">{liveItem?.title || plan.name}</h3>
                  {plan.highlight && (
                    <span className="text-[11px] font-semibold text-[#5145E5] dark:text-[#766AF2] inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> Popular
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-display text-2xl font-bold font-mono-nums">
                    {displayPrice}
                  </span>
                  <span className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">
                    {plan.periodLabel}
                  </span>
                </div>
                <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-2 leading-relaxed">
                  {liveItem?.description || plan.description}
                </p>
                <p className="text-[11px] font-mono-nums text-[#6E7080] dark:text-[#A8AAB8] mt-3">
                  Play SKU: {plan.sku}
                </p>
              </div>

              <button
                type="button"
                disabled={isCurrent || busySku !== null || !billingSupported}
                onClick={() => handlePurchase(plan)}
                className={`w-full min-h-[42px] rounded-xl text-xs font-semibold transition-colors ${
                  isCurrent
                    ? 'bg-emerald-500/15 text-emerald-500 cursor-default'
                    : billingSupported
                      ? 'bg-[#5145E5] hover:bg-[#4338CA] text-white'
                      : 'bg-black/5 dark:bg-white/5 text-[#6E7080] dark:text-[#A8AAB8] cursor-not-allowed'
                }`}
              >
                {isCurrent
                  ? 'Active Plan'
                  : busySku === plan.sku
                    ? 'Connecting to Play Billing...'
                    : billingSupported
                      ? `Subscribe via Google Play`
                      : 'Requires Android Play TWA'}
              </button>
            </div>
          );
        })}
      </section>

      {/* Feature Matrix */}
      <section className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-black/8 dark:border-white/8 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold">Free vs VD Player Pro Comparison</h2>
          <span className="text-xs text-[#6E7080] dark:text-[#A8AAB8] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#5145E5]" /> Core engine never paywalled
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#F7F7FC] dark:bg-[#111218] text-[#6E7080] dark:text-[#A8AAB8]">
              <tr>
                <th className="py-3 px-3 sm:px-6 font-semibold">Capability</th>
                <th className="py-3 px-3 sm:px-4 font-semibold">Free Edition</th>
                <th className="py-3 px-3 sm:px-6 font-semibold text-[#5145E5] dark:text-[#766AF2]">
                  VD Player Pro
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/6 dark:divide-white/6">
              {FEATURE_ROWS.map((row) => (
                <tr key={row.feature}>
                  <td className="py-3 px-3 sm:px-6 font-medium">{row.feature}</td>
                  <td className="py-3 px-3 sm:px-4 text-[#6E7080] dark:text-[#A8AAB8]">{row.free}</td>
                  <td className="py-3 px-3 sm:px-6 font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      {row.pro}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
