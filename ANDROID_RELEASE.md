# VD Player — Android Release APK, App Bundle (.aab) & Google Play Publishing Guide

VD Player is built as a React + TypeScript + Express + PWA web application in this workspace. Because this cloud container does not include the Android SDK, Gradle, a release signing keystore, or connected Android hardware, follow this guide on your local workstation (with Android Studio / JDK 17+ / Node.js) to package, sign, test on real Android devices, and publish to Google Play.

---

## 1. Environment & Publisher Configuration

Before building the production web bundle, configure optional environment variables (never commit secrets):

- `VITE_CAST_RECEIVER_APP_ID`: Custom Google Cast Receiver App ID (defaults to `CC1AD845`).
- `VITE_ADSENSE_CLIENT_ID` / `VITE_ADSENSE_SLOT_ID`: Publisher IDs for Free-tier Google AdSense / AdMob web banner units (automatically disabled for Pro subscribers; respects `personalizedAdsConsent`).
- `VITE_PLAY_BILLING_MONTHLY_SKU`, `VITE_PLAY_BILLING_YEARLY_SKU`, `VITE_PLAY_BILLING_LIFETIME_SKU`: Play Console SKU IDs (default: `vd_player_pro_monthly`, `vd_player_pro_yearly`, `vd_player_pro_lifetime`).

Build the production web output:

```bash
npm ci
npm run build
```

---

## 2. Wrapping for Android (Trusted Web Activity with Bubblewrap + Play Billing)

VD Player integrates the **W3C Digital Goods API (`https://play.google.com/billing`)** and **Payment Request API** (`src/utils/playBilling.ts`), which work natively inside a Google Play **Trusted Web Activity (TWA)** built with `@bubblewrap/cli`:

1. Install Bubblewrap globally:
   ```bash
   npm install -g @bubblewrap/cli
   ```
2. Initialize the Android project pointing at your deployed HTTPS PWA manifest URL (ensure `public/manifest.webmanifest` or `vite-plugin-pwa` manifest is served at your production origin):
   ```bash
   bubblewrap init --manifest https://<your-production-domain>/manifest.webmanifest
   ```
3. Enable **Play Billing / Digital Goods API** in `twa-manifest.json`:
   ```json
   "features": {
     "playBilling": {
       "enabled": true
     }
   }
   ```
4. If integrating native AdMob SDK banners inside a Capacitor/native wrapper instead of `AdBannerSlot` web units, add your AdMob App ID inside `app/src/main/AndroidManifest.xml`:
   ```xml
   <meta-data
       android:name="com.google.android.gms.ads.APPLICATION_ID"
       android:value="ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY" />
   ```

---

## 3. Generating Release Keystore & Digital Asset Links

Create a dedicated upload/release keystore (store the `.jks` file and passwords securely outside git):

```bash
keytool -genkeypair -v \
  -keystore vdplayer-release.jks \
  -alias vdplayer \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

Extract your SHA-256 fingerprint for Digital Asset Links:

```bash
keytool -list -v -keystore vdplayer-release.jks -alias vdplayer
```

Publish `https://<your-production-domain>/.well-known/assetlinks.json` containing your package name (`com.vdplayer.app`) and SHA-256 fingerprint so Chrome launches the TWA full-screen without an address bar and enables Google Play Digital Goods Billing.

---

## 4. Building Signed Release APK & Android App Bundle (.aab)

From the generated Android project directory (`cd android` or your Bubblewrap output folder):

```bash
# Build signed Release APK (for direct device sideloading & QA)
./gradlew assembleRelease

# Build signed Android App Bundle (required for Google Play Store upload)
./gradlew bundleRelease
```

Or with Bubblewrap directly:

```bash
bubblewrap build
```

Output artifacts:
- Signed APK: `app/build/outputs/apk/release/app-release.apk`
- Signed App Bundle (Play Store): `app/build/outputs/bundle/release/app-release.aab`

*(If using Android Studio directly: **Build > Generate Signed Bundle / APK**, choose **Android App Bundle** or **APK**, select `vdplayer-release.jks`, and choose **release** build variant.)*

---

## 5. Testing on Real Android Devices

1. Enable **Developer options** and **USB debugging** on your physical Android phone or tablet.
2. Verify ADB connection:
   ```bash
   adb devices
   ```
3. Install the signed release APK on the connected device:
   ```bash
   adb install -r app/build/outputs/apk/release/app-release.apk
   ```
4. Verify end-to-end on hardware:
   - Storage access & local video listing (`Device Videos` / File System Access API)
   - Gesture seek/brightness/volume, PiP, floating mini-player, lock-screen `MediaSession` controls
   - Chromecast discovery & HLS/DASH streaming on local Wi-Fi
   - License-tester purchase flow on Internal Testing track (`vd_player_pro_monthly`, `vd_player_pro_yearly`, `vd_player_pro_lifetime`)
   - Remote DevTools debugging via desktop Chrome at `chrome://inspect`.

---

## 6. Google Play Console Publishing Checklist

1. Create app in **Google Play Console** (`App name: VD Player`).
2. Under **Monetize > Products > Subscriptions & In-app products**, create matching active SKUs:
   - `vd_player_pro_monthly` (Subscription)
   - `vd_player_pro_yearly` (Subscription)
   - `vd_player_pro_lifetime` (Managed In-App Product)
3. Upload `app-release.aab` to **Internal testing** first to validate Play Billing with License Testers and Digital Asset Links verification.
4. Complete Store Listing, Data Safety (Firebase Auth, local IndexedDB storage, AdMob disclosure if `VITE_ADSENSE_*` enabled), Content Rating, and roll out `app-release.aab` to **Production**.
