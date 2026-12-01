import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CloudUpload,
  Crown,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  MailCheck,
  Pencil,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { FIREBASE_PROJECT_ID } from '../services/googleAuth';
import { formatDateShort, formatRelativeDate } from '../utils/formatters';

interface AuthAccountViewProps {
  initialTab?: 'signin' | 'signup' | 'reset';
  compactModal?: boolean;
  allowGuestContinue?: boolean;
  onSuccessClose?: () => void;
}

const GoogleIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);

export const AuthAccountView: React.FC<AuthAccountViewProps> = ({
  initialTab = 'signin',
  compactModal = false,
  allowGuestContinue = true,
  onSuccessClose,
}) => {
  const {
    profile,
    videos,
    playlists,
    bookmarks,
    history,
    authBusy,
    pendingVerificationEmail,
    gmailAuthorizedNotice,
    dismissGmailAuthorizedNotice,
    signUp,
    resendVerificationEmail,
    checkEmailVerificationStatus,
    cancelPendingVerification,
    signIn,
    signInWithGoogle,
    sendPasswordReset,
    changeAccountPassword,
    updateAccountName,
    signOut,
    syncAccountData,
    restoreAccountData,
    deleteAccount,
    setRoute,
    currentDeviceInfo,
    accountDevices,
    runAutomaticDeviceDiscovery,
  } = usePlayer();

  const [tab, setTab] = useState<'signin' | 'signup' | 'reset'>(initialTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [providerDisabledError, setProviderDisabledError] = useState(false);
  const [infoMsg, setInfoMsg] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // Profile management state
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [showChangePw, setShowChangePw] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePw, setDeletePw] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  useEffect(() => {
    if (pendingVerificationEmail) {
      setErrorMsg('');
      setProviderDisabledError(false);
      setInfoMsg('');
    }
  }, [pendingVerificationEmail]);

  useEffect(() => {
    if (gmailAuthorizedNotice?.ok && !profile.signedIn) {
      setTab('signin');
      if (gmailAuthorizedNotice.email) {
        setEmail(gmailAuthorizedNotice.email);
      }
    }
  }, [gmailAuthorizedNotice, profile.signedIn]);

  // Dedicated "Gmail Authorized" confirmation screen once Firebase confirms verification
  if (gmailAuthorizedNotice?.ok && gmailAuthorizedNotice.accountReady) {
    return (
      <div className={compactModal ? '' : 'max-w-md mx-auto py-6'}>
        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-emerald-500/35 p-6 sm:p-8 shadow-sm space-y-5 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold tracking-wider text-emerald-600 dark:text-emerald-400">
              GMAIL VERIFIED
            </p>
            <h1 className="font-display text-2xl font-bold">Gmail Authorized</h1>
            <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] leading-relaxed">
              {gmailAuthorizedNotice.email ? (
                <>
                  <span className="font-semibold text-[#191A23] dark:text-white">
                    {gmailAuthorizedNotice.email}
                  </span>{' '}
                  has been verified. Your VD Player account is authorized and synced to Cloud
                  Firestore.
                </>
              ) : (
                'Your Gmail address has been verified. Your VD Player account is authorized and ready.'
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              void runAutomaticDeviceDiscovery({ fromUserGesture: true, requestPermissions: true });
              dismissGmailAuthorizedNotice();
              onSuccessClose?.();
            }}
            className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            Continue to VD Player Dashboard
          </button>
        </div>
      </div>
    );
  }

  // Dedicated "Verification Sent" Screen immediately after registration or unverified sign-in
  if (pendingVerificationEmail) {
    return (
      <div className={compactModal ? '' : 'max-w-md mx-auto py-6'}>
        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-[#5145E5]/30 p-6 sm:p-8 shadow-sm space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2] flex items-center justify-center">
            <MailCheck className="w-6 h-6" />
          </div>

          <div>
            <h1 className="font-display text-2xl font-bold">Verification Email Sent</h1>
            <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] mt-1.5 leading-relaxed">
              We sent a verification link to{' '}
              <span className="font-semibold text-[#191A23] dark:text-white">
                {pendingVerificationEmail}
              </span>
              . Open the link in your Gmail inbox—this screen automatically detects verification
              and authorizes your account.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/8 dark:border-white/8 text-xs text-[#6E7080] dark:text-[#A8AAB8] space-y-1.5 leading-relaxed">
            <p className="font-semibold text-[#191A23] dark:text-white">
              Didn&apos;t see the email yet?
            </p>
            <p>
              Check your Gmail Promotions or Spam folder, then click Resend below if needed. After
              clicking the link in Gmail, return here or tap &ldquo;I&apos;ve Verified My Email&rdquo;.
            </p>
          </div>

          {errorMsg && <p className="text-xs text-rose-500 font-medium">{errorMsg}</p>}
          {infoMsg && <p className="text-xs text-emerald-500 font-medium">{infoMsg}</p>}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={authBusy}
              onClick={async () => {
                setErrorMsg('');
                setInfoMsg('');
                const res = await checkEmailVerificationStatus();
                if (!res.ok) {
                  setErrorMsg(res.error || 'Could not verify status.');
                } else if (!res.verified) {
                  setErrorMsg(
                    res.error ||
                      'Email not verified yet. Click the link in your inbox, then try again.'
                  );
                }
              }}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {authBusy ? 'Checking Verification...' : "I've Verified My Email"}
            </button>

            <button
              type="button"
              disabled={authBusy || resendCooldown > 0}
              onClick={async () => {
                setErrorMsg('');
                setInfoMsg('');
                const res = await resendVerificationEmail();
                if (!res.ok) {
                  setErrorMsg(res.error || 'Failed to resend verification email.');
                } else {
                  setInfoMsg(`Verification email re-sent to ${pendingVerificationEmail}.`);
                  setResendCooldown(30);
                }
              }}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 hover:border-[#5145E5] text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {resendCooldown > 0
                ? `Resend Available in ${resendCooldown}s`
                : 'Resend Verification Email'}
            </button>

            <button
              type="button"
              disabled={authBusy}
              onClick={async () => {
                setErrorMsg('');
                setInfoMsg('');
                await cancelPendingVerification();
                setTab('signin');
              }}
              className="w-full min-h-[40px] px-4 py-2 text-xs font-medium text-[#6E7080] dark:text-[#A8AAB8] hover:text-[#191A23] dark:hover:text-white inline-flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Signed-in Profile & Cloud Sync Dashboard
  if (profile.signedIn && !compactModal) {
    const initials = profile.name
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold">Account & Profile</h1>
          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
            Manage your VD Player account, password, and optional playlist synchronization.
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-[#5145E5] text-white font-display text-lg font-bold flex items-center justify-center shrink-0">
              {initials || 'VD'}
            </div>
            <div className="min-w-0">
              {editingName ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setErrorMsg('');
                    const res = await updateAccountName(draftName);
                    if (!res.ok) {
                      setErrorMsg(res.error || 'Could not update display name.');
                    } else {
                      setEditingName(false);
                    }
                  }}
                  className="flex flex-wrap items-center gap-2 mb-1"
                >
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    minLength={2}
                    maxLength={80}
                    autoFocus
                    className="h-9 px-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-[#5145E5] text-sm outline-none"
                  />
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="h-9 px-3 rounded-xl bg-[#5145E5] text-white text-xs font-semibold"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingName(false)}
                    className="h-9 px-2.5 text-xs text-[#6E7080]"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-bold truncate">{profile.name}</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(profile.name);
                      setEditingName(true);
                    }}
                    aria-label="Edit display name"
                    className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#6E7080] dark:text-[#A8AAB8]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs text-emerald-500 font-semibold inline-flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" /> Active
                  </span>
                  {profile.gmailVerified && (
                    <span className="text-xs text-[#5145E5] dark:text-[#766AF2] font-semibold inline-flex items-center gap-1">
                      <MailCheck className="w-3.5 h-3.5" /> Verified Email
                    </span>
                  )}
                </div>
              )}
              <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] truncate">{profile.email}</p>
              <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums mt-1">
                {profile.createdAt ? `Member since ${formatDateShort(profile.createdAt)}` : 'Signed in'}
                {profile.lastSyncedAt ? ` · Last synced ${formatRelativeDate(profile.lastSyncedAt)}` : ''}
              </p>
            </div>
          </div>

          <button
            onClick={signOut}
            disabled={authBusy}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 hover:border-rose-500/40 text-xs font-semibold inline-flex items-center gap-2 shrink-0"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>

        {/* Subscription Tier */}
        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Crown className="w-5 h-5 text-[#5145E5] dark:text-[#766AF2] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-base font-bold">
                {profile.plan === 'pro' ? 'VD Player Pro Subscription' : 'Free Edition'}
              </h3>
              <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
                {profile.plan === 'pro'
                  ? `Active Play Store SKU: ${profile.activeSubscriptionSku || 'pro'}`
                  : 'Upgrade via Google Play Billing inside Android TWA builds or review Pro features.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRoute('premium')}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-[#5145E5]/30 text-[#5145E5] dark:text-[#766AF2] hover:bg-[#5145E5]/10 text-xs font-semibold shrink-0"
          >
            {profile.plan === 'pro' ? 'Manage Subscription' : 'View Pro Plans'}
          </button>
        </div>

        {/* Registered Account Devices */}
        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-4 sm:p-6 space-y-3">
          <div className="flex items-start gap-3">
            <Smartphone className="w-5 h-5 text-[#5145E5] dark:text-[#766AF2] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-base font-bold">Registered Account Devices</h3>
              <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
                Videos from devices used to create or sign into your account are automatically
                discovered and listed.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
            {(accountDevices.length > 0
              ? accountDevices
              : [
                  {
                    deviceId: currentDeviceInfo.deviceId,
                    deviceName: currentDeviceInfo.deviceName,
                    platform: currentDeviceInfo.platform,
                    isCreationDevice: currentDeviceInfo.isCreationDevice,
                    lastScannedAt: Date.now(),
                    videoCount: videos.filter((v) => v.sourceType !== 'remote-device').length,
                  },
                ]
            ).map((dev) => {
              const isCurrent = dev.deviceId === currentDeviceInfo.deviceId;
              return (
                <div
                  key={dev.deviceId}
                  className="p-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/6 dark:border-white/6 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">
                      {dev.deviceName}
                      {isCurrent ? ' · This Device' : ''}
                    </p>
                    <p className="text-[11px] text-[#6E7080] dark:text-[#A8AAB8]">
                      {dev.platform}
                      {dev.isCreationDevice ? ' · Creation Device' : ''}
                    </p>
                  </div>
                  <span className="font-mono-nums text-xs font-semibold text-[#5145E5] dark:text-[#766AF2] shrink-0">
                    {dev.videoCount} videos
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Optional Cloud Sync */}
        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-4 sm:p-6 space-y-4">
          <div>
            <h3 className="font-display text-base font-bold">Optional Account Sync</h3>
            <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-1 leading-relaxed">
              Back up your playlists, favorite markers, playback history, bookmarks, stream URLs, and
              player preferences to your account. Encrypted Private Folder videos always stay strictly
              on your device.
            </p>
            <p className="text-xs font-mono-nums text-[#191A23] dark:text-white mt-2">
              {playlists.length} playlists · {videos.filter((v) => v.isFavorite).length} favorites ·{' '}
              {bookmarks.length} bookmarks · {history.length} history entries
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={syncAccountData}
              disabled={authBusy}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            >
              {authBusy ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
              Sync Playlists &amp; Preferences
            </button>
            <button
              onClick={restoreAccountData}
              disabled={authBusy}
              className="min-h-[42px] px-5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Download className="w-4 h-4" /> Restore From Account
            </button>
          </div>
        </div>

        {/* Security & Password */}
        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold">Account Security</h3>
              <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8]">
                Update your password or permanently remove your account.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  setShowChangePw((s) => !s);
                  setErrorMsg('');
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" /> Change Password
              </button>
              <button
                onClick={() => {
                  setShowDeleteConfirm((s) => !s);
                  setErrorMsg('');
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-rose-500/30 text-rose-500 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Account
              </button>
            </div>
          </div>

          {showChangePw && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setErrorMsg('');
                if (nextPw.length < 8) {
                  setErrorMsg('New password must be at least 8 characters.');
                  return;
                }
                const res = await changeAccountPassword(curPw, nextPw);
                if (!res.ok) {
                  setErrorMsg(res.error || 'Could not change password.');
                } else {
                  setCurPw('');
                  setNextPw('');
                  setShowChangePw(false);
                }
              }}
              className="pt-3 border-t border-black/6 dark:border-white/6 grid sm:grid-cols-3 gap-3"
            >
              <input
                type="password"
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                placeholder="Current password"
                className="h-10 px-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs"
              />
              <input
                type="password"
                value={nextPw}
                onChange={(e) => setNextPw(e.target.value)}
                placeholder="New password (8+ chars)"
                className="h-10 px-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs"
              />
              <button
                type="submit"
                disabled={authBusy}
                className="h-10 px-4 rounded-xl bg-[#5145E5] text-white text-xs font-semibold"
              >
                Update Password
              </button>
            </form>
          )}

          {showDeleteConfirm && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setErrorMsg('');
                const res = await deleteAccount(deletePw);
                if (!res.ok) {
                  setErrorMsg(res.error || 'Could not delete account.');
                } else {
                  setDeletePw('');
                  setShowDeleteConfirm(false);
                }
              }}
              className="pt-3 border-t border-rose-500/20 flex flex-wrap items-center gap-3"
            >
              <input
                type="password"
                value={deletePw}
                onChange={(e) => setDeletePw(e.target.value)}
                placeholder="Confirm password to permanently delete account"
                className="w-full sm:w-auto sm:flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-rose-500/30 text-xs"
              />
              <button
                type="submit"
                disabled={authBusy}
                className="w-full sm:w-auto h-10 px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold"
              >
                Confirm Permanent Delete
              </button>
            </form>
          )}

          {errorMsg && <p className="text-xs text-rose-500 font-medium">{errorMsg}</p>}
        </div>
      </div>
    );
  }

  // Handlers for Sign In / Sign Up / Reset Password
  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setProviderDisabledError(false);
    setInfoMsg('');
    const res = await signInWithGoogle();
    if (res.ok) {
      setPassword('');
      onSuccessClose?.();
    } else {
      setErrorMsg(res.error || 'Could not sign in with Google.');
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setProviderDisabledError(false);
    setInfoMsg('');
    if (!email.trim() || !password) {
      setErrorMsg('Please enter your email and password.');
      return;
    }
    const res = await signIn(email, password);
    if (!res.ok) {
      if (!res.verificationRequired) {
        setErrorMsg(res.error || 'Invalid credentials.');
        setProviderDisabledError(res.errorCode === 'auth/operation-not-allowed');
      }
      setPassword('');
    } else {
      setPassword('');
      onSuccessClose?.();
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setProviderDisabledError(false);
    setInfoMsg('');
    if (name.trim().length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!email.includes('@')) {
      setErrorMsg('Please enter a valid email or Gmail address.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    const res = await signUp(name, email, password);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to create account.');
      setProviderDisabledError(res.errorCode === 'auth/operation-not-allowed');
    } else {
      setPassword('');
      setConfirmPassword('');
      setResendCooldown(30);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setProviderDisabledError(false);
    setInfoMsg('');
    if (!email.includes('@')) {
      setErrorMsg('Enter the email address for your account.');
      return;
    }
    const res = await sendPasswordReset(email);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not send password reset email.');
    } else {
      setInfoMsg(`Password reset email sent to ${email.trim()}.`);
    }
  };

  const firebaseProvidersUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`;

  return (
    <div className={compactModal ? '' : 'max-w-md mx-auto py-4 sm:py-6'}>
      <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 p-5 sm:p-8 shadow-sm">
        {gmailAuthorizedNotice && (
          <div
            className={`mb-5 p-3.5 rounded-xl border text-xs space-y-1.5 ${
              gmailAuthorizedNotice.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                {gmailAuthorizedNotice.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold">
                    {gmailAuthorizedNotice.ok
                      ? 'Gmail Authorized'
                      : 'Verification Link Issue'}
                  </p>
                  <p className="mt-0.5 leading-relaxed">
                    {gmailAuthorizedNotice.ok
                      ? `${gmailAuthorizedNotice.email ? `${gmailAuthorizedNotice.email} is verified. ` : ''}Your VD Player account is authorized—sign in below to open your dashboard.`
                      : gmailAuthorizedNotice.error}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissGmailAuthorizedNotice}
                className="text-[11px] font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div className="mb-6">
          <h1 className="font-display text-2xl font-bold">
            {tab === 'signin'
              ? 'Sign In to VD Player'
              : tab === 'signup'
                ? 'Create VD Player Account'
                : 'Reset Account Password'}
          </h1>
          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-1">
            {tab === 'signin'
              ? 'Sync your playlists, favorites, and player preferences across sessions.'
              : tab === 'signup'
                ? "We'll send a verification email to confirm your address right after registration."
                : 'Enter your email address to receive a Firebase password reset link.'}
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] mb-6 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setTab('signin');
              setErrorMsg('');
              setInfoMsg('');
            }}
            className={`py-2 rounded-lg transition-colors ${
              tab === 'signin'
                ? 'bg-white dark:bg-[#1B1D26] shadow-sm text-[#5145E5] dark:text-white'
                : 'text-[#6E7080]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('signup');
              setErrorMsg('');
              setInfoMsg('');
            }}
            className={`py-2 rounded-lg transition-colors ${
              tab === 'signup'
                ? 'bg-white dark:bg-[#1B1D26] shadow-sm text-[#5145E5] dark:text-white'
                : 'text-[#6E7080]'
            }`}
          >
            Sign Up
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('reset');
              setErrorMsg('');
              setInfoMsg('');
            }}
            className={`py-2 rounded-lg transition-colors ${
              tab === 'reset'
                ? 'bg-white dark:bg-[#1B1D26] shadow-sm text-[#5145E5] dark:text-white'
                : 'text-[#6E7080]'
            }`}
          >
            Reset
          </button>
        </div>

        {tab === 'signin' && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={authBusy}
              className="gsi-material-button w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white dark:bg-[#13141B] border border-[#747775]/35 dark:border-white/15 hover:bg-[#F8F9FA] dark:hover:bg-[#1D1F2A] text-[#1F1F1F] dark:text-white text-sm font-medium inline-flex items-center justify-center gap-3 transition-colors disabled:opacity-50"
            >
              <GoogleIcon className="w-[18px] h-[18px] shrink-0" />
              <span>Sign in with Google</span>
            </button>

            <div className="flex items-center gap-3 text-[11px] text-[#6E7080] dark:text-[#A8AAB8]">
              <div className="h-px flex-1 bg-black/8 dark:bg-white/8" />
              <span>or sign in with email</span>
              <div className="h-px flex-1 bg-black/8 dark:bg-white/8" />
            </div>

            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Email / Gmail Address</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-sm outline-none focus:border-[#5145E5]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('reset');
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className="text-xs text-[#5145E5] dark:text-[#766AF2] font-medium hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-sm outline-none focus:border-[#5145E5]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E7080]"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="font-medium leading-relaxed">{errorMsg}</span>
                  </div>
                  {providerDisabledError && (
                    <a
                      href={firebaseProvidersUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#5145E5] dark:text-[#766AF2] hover:underline"
                    >
                      Enable Email/Password in Firebase Console
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[46px] rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <LogIn className="w-4 h-4" />
                {authBusy ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          </div>
        )}

        {tab === 'signup' && (
          <div className="space-y-4">
            <form onSubmit={handleSignUp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-sm outline-none focus:border-[#5145E5]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Gmail / Email Address</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-sm outline-none focus:border-[#5145E5]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Password (8+ characters)
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-sm outline-none focus:border-[#5145E5]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E7080]"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Confirm Password</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-sm outline-none focus:border-[#5145E5]"
                />
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="font-medium leading-relaxed">{errorMsg}</span>
                  </div>
                  {providerDisabledError && (
                    <div className="pt-1 space-y-1.5 text-[11px] text-[#191A23] dark:text-[#E2E4EC]">
                      <p>
                        Open Firebase Console → <strong>Authentication → Sign-in method</strong>,
                        enable <strong>Email/Password</strong>, then click Create Account again (or
                        use <strong>Sign in with Google</strong> below).
                      </p>
                      <a
                        href={firebaseProvidersUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-semibold text-[#5145E5] dark:text-[#766AF2] hover:underline"
                      >
                        Open Firebase Sign-in Providers
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[46px] rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" />
                {authBusy ? 'Creating Account...' : 'Create Account & Send Verification'}
              </button>
            </form>

            <div className="flex items-center gap-3 text-[11px] text-[#6E7080] dark:text-[#A8AAB8]">
              <div className="h-px flex-1 bg-black/8 dark:bg-white/8" />
              <span>or continue instantly with Google</span>
              <div className="h-px flex-1 bg-black/8 dark:bg-white/8" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={authBusy}
              className="gsi-material-button w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white dark:bg-[#13141B] border border-[#747775]/35 dark:border-white/15 hover:bg-[#F8F9FA] dark:hover:bg-[#1D1F2A] text-[#1F1F1F] dark:text-white text-sm font-medium inline-flex items-center justify-center gap-3 transition-colors disabled:opacity-50"
            >
              <GoogleIcon className="w-[18px] h-[18px] shrink-0" />
              <span>Sign in with Google</span>
            </button>
          </div>
        )}

        {tab === 'reset' && (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Email / Gmail Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="w-full h-11 px-3.5 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-sm outline-none focus:border-[#5145E5]"
              />
            </div>

            {errorMsg && <p className="text-xs text-rose-500 font-medium">{errorMsg}</p>}
            {infoMsg && <p className="text-xs text-emerald-500 font-medium">{infoMsg}</p>}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full min-h-[46px] rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-sm font-semibold disabled:opacity-50"
            >
              {authBusy ? 'Sending Reset Email...' : 'Send Password Reset Email'}
            </button>
          </form>
        )}

        {!compactModal && allowGuestContinue && (
          <div className="mt-5 pt-4 border-t border-black/6 dark:border-white/6 text-center">
            <button
              type="button"
              onClick={() => setRoute('home')}
              className="text-xs font-medium text-[#6E7080] dark:text-[#A8AAB8] hover:text-[#191A23] dark:hover:text-white"
            >
              Continue as Guest without an account
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
