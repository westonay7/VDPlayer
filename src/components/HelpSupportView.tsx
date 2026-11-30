import React, { useState } from 'react';
import { ChevronDown, HelpCircle, Mail, Send, Share2 } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';

const FAQS = [
  {
    q: 'How does VD Player list videos from my device?',
    a: 'Click "Device Videos" in the top bar or link your device Video/Movies/Downloads folder once. VD Player uses the File System Access API to automatically scan and list videos on your phone, tablet, laptop, or PC without copying files.',
  },
  {
    q: 'How do I play videos and use gesture controls?',
    a: 'Tap any video card to open the VD Player playback screen. Double-tap the left or right third of the screen to rewind/fast-forward, swipe vertically on the left for brightness or on the right for volume, swipe horizontally to seek, and long-press for temporary 2.0x speed.',
  },
  {
    q: 'How do I load external subtitles and adjust sync timing?',
    a: 'Open the CC menu inside the video player, then click "Load .SRT / .VTT / .ASS". Use the -0.5s / +0.5s buttons to shift subtitle timing earlier or later, and adjust font size, color, and position live.',
  },
  {
    q: 'How do I change playback speed?',
    a: 'Tap the speed button (1x) in the bottom-right player toolbar to switch immediately between 0.25x and 4.0x.',
  },
  {
    q: 'How does the Private Folder protect my videos?',
    a: 'The Private Folder derives a 256-bit AES-GCM encryption key from your PIN using PBKDF2 (100,000 SHA-256 iterations). Videos moved into the Private Folder are encrypted before storage and removed from the public library.',
  },
  {
    q: 'How do I cast videos to Chromecast or a TV?',
    a: 'Tap the Cast icon in the player top bar. VD Player integrates the Google Cast Web Sender SDK (Default Receiver CC1AD845 or your custom Receiver ID in Settings) plus the W3C Remote Playback API to discover receivers and control TV playback, volume, and seeking.',
  },
  {
    q: 'How do Picture-in-Picture, Floating Player, and Background Playback work?',
    a: 'Use the PiP icon in the player top bar for native browser/Android Picture-in-Picture, or tap Minimize for the draggable Floating Mini-Player. With Background Playback enabled in Settings, audio and MediaSession lock-screen notification controls remain active when switching tabs or locking your screen.',
  },
  {
    q: 'How do Dark, Light, and System themes work?',
    a: 'Use the Moon/Sun toggle in the top header or visit Settings > Appearance to switch between Dark, Light, and System themes, as well as customize your accent color.',
  },
  {
    q: 'What does Optional Account Sync back up?',
    a: 'Signing in with verified email or Google lets you back up and restore playlists, favorite video markers, playback history, bookmarks, stream history, and player preferences. Private Folder encrypted media always stays strictly local on your device.',
  },
  {
    q: 'How do VD Player Pro subscriptions and Google Play Billing work?',
    a: 'All core playback, EQ, subtitle sync, casting, and Private Folder encryption are free. When installed as an Android Trusted Web Activity (TWA) from Google Play, the Premium & Pro screen connects directly to Google Play Billing via the Digital Goods API and lets you manage subscriptions on Google Play.',
  },
  {
    q: 'How do I manage playlists and reorder videos?',
    a: 'Open the Playlists tab to create a playlist, add videos from your library, and use the up/down arrows inside any playlist to change playback order.',
  },
  {
    q: 'How do I restore deleted videos from Trash?',
    a: 'Videos moved to Trash are retained for 30 days. Open the Trash tab to restore individual items or restore all videos back to their original folders.',
  },
  {
    q: 'Which network stream protocols and error recovery features are supported?',
    a: 'VD Player supports HTTP/HTTPS progressive streams, adaptive HLS (.m3u8 via hls.js), and MPEG-DASH (.mpd via dash.js) with manual ABR quality switching and automatic network interruption reconnection when connectivity returns. Remote streams must allow CORS headers.',
  },
];

export const HelpSupportView: React.FC = () => {
  const { showToast } = usePlayer();
  const [search, setSearch] = useState('');
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const [issueTopic, setIssueTopic] = useState('Playback Issue');
  const [issueNotes, setIssueNotes] = useState('');

  const filteredFaqs = FAQS.filter(
    (f) =>
      f.q.toLowerCase().includes(search.toLowerCase()) ||
      f.a.toLowerCase().includes(search.toLowerCase())
  );

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueNotes.trim()) {
      showToast('Please describe your feedback or issue first', 'error');
      return;
    }
    const mailto = `mailto:support@vdplayer.app?subject=${encodeURIComponent(
      `[VD Player] ${issueTopic}`
    )}&body=${encodeURIComponent(issueNotes)}`;
    window.location.href = mailto;
    setIssueNotes('');
    showToast('Prepared support draft in your mail client', 'success');
  };

  const handleShareApp = async () => {
    const shareData = {
      title: 'VD Player — Premium Video Player',
      text: 'Check out VD Player for local & HLS video playback, 5-band EQ, and encrypted Private Vault.',
      url: window.location.href,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        // fallback
      }
    }
    await navigator.clipboard.writeText(window.location.href);
    showToast('Application link copied to clipboard', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Help & Support</h1>
          <p className="text-xs text-[#6E7080] dark:text-[#A8AAB8] mt-0.5">
            Frequently asked questions, troubleshooting, and feedback.
          </p>
        </div>
        <button
          onClick={handleShareApp}
          className="min-h-[40px] px-4 py-2 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Share2 className="w-3.5 h-3.5" /> Share VD Player
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-6 items-start">
        <div className="md:col-span-7 space-y-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search help topics..."
            className="w-full h-11 px-4 rounded-xl bg-white dark:bg-[#1B1D26] border border-black/10 dark:border-white/10 text-sm outline-none focus:border-[#5145E5]"
          />

          <div className="space-y-2">
            {filteredFaqs.map((item, idx) => {
              const isOpen = openIdx === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 overflow-hidden"
                >
                  <button
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                    className="w-full px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 text-left"
                  >
                    <span className="font-semibold text-sm flex items-center gap-2.5">
                      <HelpCircle className="w-4 h-4 text-[#5145E5] shrink-0" />
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#6E7080] transition-transform shrink-0 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 sm:px-5 pb-4 text-xs sm:text-sm text-[#6E7080] dark:text-[#A8AAB8] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={handleReportSubmit}
          className="md:col-span-5 rounded-2xl bg-white dark:bg-[#1B1D26] border border-black/8 dark:border-white/8 p-4 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-[#5145E5]" />
            <h2 className="font-display text-lg font-bold">Contact & Report a Problem</h2>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Topic</label>
            <select
              value={issueTopic}
              onChange={(e) => setIssueTopic(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs"
            >
              <option value="Playback Issue">Playback Issue</option>
              <option value="Subtitle Sync">Subtitle Sync</option>
              <option value="Private Folder">Private Folder</option>
              <option value="Feature Feedback">Feature Feedback</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Details</label>
            <textarea
              rows={4}
              value={issueNotes}
              onChange={(e) => setIssueNotes(e.target.value)}
              placeholder="Describe what happened or suggest an improvement..."
              className="w-full p-3 rounded-xl bg-[#F7F7FC] dark:bg-[#111218] border border-black/10 dark:border-white/10 text-xs outline-none focus:border-[#5145E5]"
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[42px] rounded-xl bg-[#5145E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
          >
            <Send className="w-3.5 h-3.5" /> Send Feedback
          </button>
        </form>
      </div>
    </div>
  );
};
