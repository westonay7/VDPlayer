// Real Google Play Billing integration via the W3C Digital Goods API & Payment Request API
// Active when running inside an Android Trusted Web Activity (TWA) distributed via Google Play.

export interface PlayBillingItemDetails {
  itemId: string;
  title: string;
  description: string;
  price: {
    currency: string;
    value: string;
  };
  type?: 'subscription' | 'inapp';
  subscriptionPeriod?: string;
}

export interface PlayPurchaseRecord {
  itemId: string;
  purchaseToken: string;
}

interface DigitalGoodsService {
  getDetails: (itemIds: string[]) => Promise<PlayBillingItemDetails[]>;
  listPurchases: () => Promise<PlayPurchaseRecord[]>;
  consume?: (purchaseToken: string) => Promise<void>;
}

declare global {
  interface Window {
    getDigitalGoodsService?: (serviceProvider: string) => Promise<DigitalGoodsService>;
  }
}

export const PLAY_BILLING_SKUS = {
  monthly: import.meta.env.VITE_PLAY_BILLING_MONTHLY_SKU || 'vd_player_pro_monthly',
  yearly: import.meta.env.VITE_PLAY_BILLING_YEARLY_SKU || 'vd_player_pro_yearly',
  lifetime: import.meta.env.VITE_PLAY_BILLING_LIFETIME_SKU || 'vd_player_pro_lifetime',
} as const;

const PLAY_BILLING_METHOD = 'https://play.google.com/billing';

export function isPlayBillingAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.getDigitalGoodsService === 'function';
}

async function getPlayService(): Promise<DigitalGoodsService | null> {
  if (!isPlayBillingAvailable() || !window.getDigitalGoodsService) return null;
  try {
    return await window.getDigitalGoodsService(PLAY_BILLING_METHOD);
  } catch {
    return null;
  }
}

export async function fetchPlayCatalogDetails(): Promise<{
  supported: boolean;
  items: PlayBillingItemDetails[];
}> {
  const service = await getPlayService();
  if (!service) {
    return { supported: false, items: [] };
  }
  try {
    const skus = [
      PLAY_BILLING_SKUS.monthly,
      PLAY_BILLING_SKUS.yearly,
      PLAY_BILLING_SKUS.lifetime,
    ];
    const items = await service.getDetails(skus);
    return { supported: true, items: Array.isArray(items) ? items : [] };
  } catch {
    return { supported: true, items: [] };
  }
}

export async function listActivePlayPurchases(): Promise<{
  supported: boolean;
  purchases: PlayPurchaseRecord[];
}> {
  const service = await getPlayService();
  if (!service) {
    return { supported: false, purchases: [] };
  }
  try {
    const purchases = await service.listPurchases();
    return { supported: true, purchases: Array.isArray(purchases) ? purchases : [] };
  } catch {
    return { supported: true, purchases: [] };
  }
}

export async function purchasePlayBillingSku(
  sku: string,
  label: string
): Promise<{ ok: boolean; purchaseToken?: string; error?: string }> {
  if (!isPlayBillingAvailable() || typeof PaymentRequest === 'undefined') {
    return {
      ok: false,
      error:
        'Google Play Billing requires the Android Google Play TWA app build with Digital Goods API enabled.',
    };
  }

  try {
    const service = await getPlayService();
    if (!service) {
      return {
        ok: false,
        error: 'Google Play Digital Goods service is unavailable in this browser session.',
      };
    }

    const request = new PaymentRequest(
      [
        {
          supportedMethods: PLAY_BILLING_METHOD,
          data: { sku },
        },
      ],
      {
        total: {
          label,
          amount: { currency: 'USD', value: '0.00' },
        },
      }
    );

    const canPay = await request.canMakePayment();
    if (!canPay) {
      return {
        ok: false,
        error: 'Google Play Billing is not ready on this device. Verify your Play Store account.',
      };
    }

    const response = await request.show();
    const details = response.details as { purchaseToken?: string } | undefined;
    await response.complete('success');

    return {
      ok: true,
      purchaseToken: details?.purchaseToken,
    };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Purchase was cancelled or could not be completed.';
    return { ok: false, error: msg };
  }
}
