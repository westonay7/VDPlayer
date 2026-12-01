import React, { useRef, useState } from 'react';
import {
  Check,
  Fingerprint,
  FolderInput,
  KeyRound,
  Lock,
  Pencil,
  Play,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { formatBytes, formatDuration } from '../utils/formatters';
import { ConfirmModal } from './ActionModals';

export const PrivateVaultView: React.FC = () => {
  const {
    vaultConfig,
    vaultUnlocked,
    privateVideos,
    videos,
    setupVaultPin,
    unlockVaultWithPin,
    unlockVaultWithRecovery,
    changeVaultPin,
    lockVault,
    enableBiometricVault,
    disableBiometricVault,
    unlockVaultWithBiometric,
    updateVaultAutoLock,
    moveVideoToPrivate,
    importFilesToPrivate,
    restorePrivateVideo,
    renamePrivateVideo,
    deletePrivateVideo,
    wipePrivateVault,
    playPrivateVideo,
    showToast,
  } = usePlayer();

  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [generatedRecovery, setGeneratedRecovery] = useState<string | null>(null);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [newPinAfterRecovery, setNewPinAfterRecovery] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [showImportFromLibrary, setShowImportFromLibrary] = useState(false);
  const [showChangePin, setShowChangePin] = useState(false);
  const [curPin, setCurPin] = useState('');
  const [nextPin, setNextPin] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Setup Flow
  if (!vaultConfig.isConfigured) {
    const handleCreatePin = async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorMsg('');
      if (pinInput.length < 4) {
        setErrorMsg('PIN must be at least 4 digits');
        return;
      }
      if (pinInput !== confirmPinInput) {
        setErrorMsg('PINs do not match');
        return;
      }
      const { recoveryKey } = await setupVaultPin(pinInput);
      setGeneratedRecovery(recoveryKey);
      setPinInput('');
      setConfirmPinInput('');
    };

    return (
      <div className="max-w-lg mx-auto py-4 sm:py-8">
        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 p-5 sm:p-8">
          <div className="w-12 h-12 rounded-2xl bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2] flex items-center justify-center mb-4">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold">Configure Private Folder</h1>
          <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] mt-2 leading-relaxed">
            Private videos are encrypted at rest with AES-GCM 256-bit keys derived from your PIN
            using PBKDF2. They are hidden from the public library.
          </p>

          <form onSubmit={handleCreatePin} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Create PIN (4–8 digits)</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter numeric PIN"
                className="w-full h-11 px-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 font-mono-nums text-base outline-none focus:border-[#5145E5]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Confirm PIN</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={confirmPinInput}
                onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Re-enter PIN"
                className="w-full h-11 px-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 font-mono-nums text-base outline-none focus:border-[#5145E5]"
              />
            </div>

            {errorMsg && <p className="text-xs text-rose-500 font-medium">{errorMsg}</p>}

            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-sm font-semibold"
            >
              Create Encrypted Vault
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Locked Screen
  if (!vaultUnlocked) {
    const handleUnlock = async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorMsg('');
      const ok = await unlockVaultWithPin(pinInput);
      if (!ok) {
        setErrorMsg('Incorrect PIN. Please try again.');
      } else {
        setPinInput('');
      }
    };

    const handleRecover = async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorMsg('');
      if (newPinAfterRecovery.length < 4) {
        setErrorMsg('New PIN must be at least 4 digits');
        return;
      }
      const ok = await unlockVaultWithRecovery(recoveryKeyInput, newPinAfterRecovery);
      if (!ok) {
        setErrorMsg('Invalid recovery key');
      } else {
        setRecoveryMode(false);
        setRecoveryKeyInput('');
        setNewPinAfterRecovery('');
        showToast('Vault unlocked & PIN updated', 'success');
      }
    };

    return (
      <div className="max-w-md mx-auto py-4 sm:py-8">
        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 p-5 sm:p-8 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2] flex items-center justify-center mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold">Private Folder Locked</h1>
          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-1 font-mono-nums">
            {privateVideos.length} encrypted video{privateVideos.length === 1 ? '' : 's'} protected
          </p>

          {!recoveryMode ? (
            <form onSubmit={handleUnlock} className="mt-6 space-y-4 text-left">
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter Vault PIN"
                autoFocus
                className="w-full h-12 px-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-center font-mono-nums text-lg tracking-widest outline-none focus:border-[#5145E5]"
              />
              {errorMsg && <p className="text-xs text-rose-500 text-center">{errorMsg}</p>}
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-sm font-semibold"
              >
                Unlock Private Folder
              </button>

              {vaultConfig.biometricEnabled && vaultConfig.biometricWrappedKey && (
                <button
                  type="button"
                  onClick={async () => {
                    setErrorMsg('');
                    const verified = await unlockVaultWithBiometric();
                    if (verified) {
                      showToast('Private Folder unlocked with Biometric Passkey', 'success');
                    } else {
                      setErrorMsg('Biometric verification failed or cancelled. Enter PIN instead.');
                    }
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-[#5145E5]/35 bg-[#5145E5]/8 hover:bg-[#5145E5]/15 text-xs font-semibold inline-flex items-center justify-center gap-2"
                >
                  <Fingerprint className="w-4 h-4 text-[#5145E5] dark:text-[#766AF2]" />
                  Unlock with Biometric Passkey
                </button>
              )}

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryMode(true);
                    setErrorMsg('');
                  }}
                  className="text-xs text-[#5145E5] dark:text-[#766AF2] font-medium hover:underline"
                >
                  Forgot PIN? Use Recovery Key
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRecover} className="mt-6 space-y-3 text-left">
              <input
                value={recoveryKeyInput}
                onChange={(e) => setRecoveryKeyInput(e.target.value.toUpperCase())}
                placeholder="XXXX-XXXX-XXXX-XXXX"
                className="w-full h-11 px-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 font-mono-nums text-sm uppercase outline-none"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                value={newPinAfterRecovery}
                onChange={(e) => setNewPinAfterRecovery(e.target.value.replace(/\D/g, ''))}
                placeholder="New 4–8 digit PIN"
                className="w-full h-11 px-4 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 font-mono-nums text-sm outline-none"
              />
              {errorMsg && <p className="text-xs text-rose-500">{errorMsg}</p>}
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-[#5145E5] text-white text-sm font-semibold"
              >
                Recover & Set New PIN
              </button>
              <button
                type="button"
                onClick={() => setRecoveryMode(false)}
                className="w-full text-xs text-[#6E7080] py-1"
              >
                Back to PIN entry
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // Unlocked Private Vault Dashboard
  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,.mkv,.avi,.mov,.flv,.wmv,.webm,.m4v,.3gp,.ts,.mpeg,.mpg"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) importFilesToPrivate(e.target.files);
          e.target.value = '';
        }}
      />

      {generatedRecovery && (
        <div className="p-5 rounded-2xl bg-[#5145E5]/10 border border-[#5145E5]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-[#5145E5] dark:text-[#766AF2]">
              Save Your Vault Recovery Key
            </p>
            <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
              Store this key safely. It is the only way to decrypt your Private Folder if you forget
              your PIN.
            </p>
            <p className="mt-2 font-mono-nums text-base font-bold tracking-wider">
              {generatedRecovery}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                navigator.clipboard.writeText(generatedRecovery);
                showToast('Recovery key copied', 'success');
              }}
              className="px-4 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold"
            >
              Copy Key
            </button>
            <button
              onClick={() => setGeneratedRecovery(null)}
              className="px-3 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" /> Saved
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Private Folder</h1>
          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
            AES-GCM 256-bit encrypted storage · Auto-locks after {vaultConfig.autoLockMinutes}m idle
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Encrypt File to Vault
          </button>
          <button
            onClick={() => setShowImportFromLibrary(true)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <FolderInput className="w-3.5 h-3.5" /> Move from Library
          </button>
          <button
            onClick={() => setShowChangePin((s) => !s)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <KeyRound className="w-3.5 h-3.5" /> Change PIN
          </button>
          <button
            onClick={() => {
              if (vaultConfig.biometricEnabled) {
                disableBiometricVault();
              } else {
                enableBiometricVault();
              }
            }}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
              vaultConfig.biometricEnabled
                ? 'border-[#5145E5]/40 bg-[#5145E5]/10 text-[#5145E5] dark:text-[#766AF2]'
                : 'border-black/10 dark:border-white/10'
            }`}
          >
            <Fingerprint className="w-3.5 h-3.5" />
            {vaultConfig.biometricEnabled ? 'Biometric Linked (Unlink)' : 'Link Biometric'}
          </button>
          <select
            value={vaultConfig.autoLockMinutes}
            onChange={(e) => updateVaultAutoLock(Number(e.target.value))}
            aria-label="Private folder auto-lock timeout"
            className="min-h-[40px] px-2.5 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 text-xs font-semibold outline-none"
          >
            <option value={1}>Auto-Lock: 1m</option>
            <option value={5}>Auto-Lock: 5m</option>
            <option value={15}>Auto-Lock: 15m</option>
            <option value={30}>Auto-Lock: 30m</option>
          </select>
          <button
            onClick={lockVault}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Lock className="w-3.5 h-3.5" /> Lock Now
          </button>
        </div>
      </div>

      {showChangePin && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (nextPin.length < 4) {
              showToast('New PIN must be at least 4 digits', 'error');
              return;
            }
            const ok = await changeVaultPin(curPin, nextPin);
            if (ok) {
              showToast('Vault PIN updated', 'success');
              setShowChangePin(false);
              setCurPin('');
              setNextPin('');
            } else {
              showToast('Current PIN is incorrect', 'error');
            }
          }}
          className="p-4 rounded-2xl bg-white dark:bg-[#1B1D26] border border-[#5145E5] flex flex-wrap items-center gap-2.5 sm:gap-3"
        >
          <input
            type="password"
            inputMode="numeric"
            value={curPin}
            onChange={(e) => setCurPin(e.target.value.replace(/\D/g, ''))}
            placeholder="Current PIN"
            className="w-full sm:w-auto sm:flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-sm"
          />
          <input
            type="password"
            inputMode="numeric"
            value={nextPin}
            onChange={(e) => setNextPin(e.target.value.replace(/\D/g, ''))}
            placeholder="New PIN (4–8 digits)"
            className="w-full sm:w-auto sm:flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-sm"
          />
          <button
            type="submit"
            className="w-full sm:w-auto h-10 px-4 rounded-xl bg-[#5145E5] text-white text-xs font-semibold"
          >
            Update PIN
          </button>
        </form>
      )}

      {privateVideos.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-8 sm:p-10 text-center">
          <Lock className="w-10 h-10 mx-auto text-[#6E7080] mb-3" />
          <h2 className="font-display text-lg font-bold">Private Folder is Empty</h2>
          <p className="text-sm text-[#6E7080] dark:text-[#A8AAB8] mt-1">
            Import files directly or move videos from your library to encrypt them with AES-GCM.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {privateVideos.map((pv) => (
            <div
              key={pv.id}
              className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 overflow-hidden"
            >
              <button
                onClick={() => playPrivateVideo(pv)}
                className="relative aspect-video w-full bg-[#111218] block group"
              >
                {pv.thumbnailDataUrl && (
                  <img
                    src={pv.thumbnailDataUrl}
                    alt={pv.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-center justify-center">
                  <span className="w-11 h-11 rounded-full bg-[#5145E5]/90 text-white flex items-center justify-center">
                    <Play className="w-5 h-5 fill-white ml-0.5" />
                  </span>
                </div>
                <span className="absolute bottom-2 right-2.5 font-mono-nums text-xs text-white font-semibold">
                  {formatDuration(pv.duration)}
                </span>
              </button>

              <div className="p-4">
                {renamingId === pv.id ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await renamePrivateVideo(pv.id, draftTitle);
                      setRenamingId(null);
                    }}
                    className="flex gap-2"
                  >
                    <input
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      autoFocus
                      className="flex-1 px-2 py-1 text-xs rounded-lg bg-[#F7F7FC] dark:bg-[#111218] border border-[#5145E5]"
                    />
                    <button type="submit" className="text-xs font-semibold text-[#5145E5]">
                      Save
                    </button>
                  </form>
                ) : (
                  <p className="font-semibold text-sm truncate">{pv.title}</p>
                )}
                <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] font-mono-nums mt-0.5">
                  AES-GCM · {formatBytes(pv.sizeBytes)} · {pv.extension}
                </p>

                <div className="mt-3 pt-3 border-t border-black/6 dark:border-white/6 flex items-center justify-between">
                  <button
                    onClick={() => restorePrivateVideo(pv.id)}
                    className="text-xs font-semibold text-[#5145E5] dark:text-[#766AF2] inline-flex items-center gap-1"
                  >
                    <Unlock className="w-3.5 h-3.5" /> Restore to Public
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setRenamingId(pv.id);
                        setDraftTitle(pv.title);
                      }}
                      className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#6E7080]"
                      title="Rename"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deletePrivateVideo(pv.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500"
                      title="Delete permanently"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="pt-4 border-t border-black/8 dark:border-white/8 flex justify-end">
        <button
          onClick={() => setConfirmWipeOpen(true)}
          className="text-xs font-semibold text-rose-500 hover:underline"
        >
          Erase All Private Folder Data
        </button>
      </div>

      <ConfirmModal
        open={confirmWipeOpen}
        title="Erase Private Folder?"
        description="Permanently delete all encrypted Private Folder videos and reset your PIN, recovery key, and biometric passkey? This cannot be undone."
        confirmLabel="Erase All Data"
        onConfirm={async () => {
          setConfirmWipeOpen(false);
          await wipePrivateVault();
        }}
        onCancel={() => setConfirmWipeOpen(false)}
      />

      {showImportFromLibrary && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-lg w-full max-h-[85dvh] flex flex-col bg-white dark:bg-[#1B1D26] rounded-2xl border border-black/10 dark:border-white/10 p-4 sm:p-6">
            <h3 className="font-display text-lg font-bold mb-1">Encrypt & Move from Library</h3>
            <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mb-4">
              Selected videos will be encrypted with AES-GCM and removed from the public library.
            </p>
            <div className="flex-1 overflow-y-auto space-y-2">
              {videos
                .filter((v) => v.sourceType !== 'stream')
                .map((v) => (
                  <button
                    key={v.id}
                    onClick={async () => {
                      await moveVideoToPrivate(v.id);
                    }}
                    className="w-full p-2.5 rounded-xl border border-black/6 dark:border-white/6 hover:border-[#5145E5] flex items-center justify-between text-left"
                  >
                    <span className="text-sm font-medium truncate">{v.title}</span>
                    <span className="text-xs font-semibold text-[#5145E5] shrink-0">Encrypt</span>
                  </button>
                ))}
            </div>
            <div className="mt-4 flex justify-end">
              <button
                onClick={() => setShowImportFromLibrary(false)}
                className="px-5 py-2 rounded-xl bg-[#5145E5] text-white text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
