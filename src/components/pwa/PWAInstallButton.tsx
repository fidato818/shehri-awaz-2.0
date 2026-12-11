import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../../lib/offline/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 rounded-xl bg-[#14b8a6] text-[#062321] px-3 py-2 text-xs font-bold whitespace-nowrap shrink-0 hover:bg-[#2dd4bf] transition-colors min-h-[40px]"
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#dce4e2] dark:border-[#1e3d39] px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 hover:bg-black/5 dark:hover:bg-white/5 transition-colors min-h-[40px]"
        >
          <Download className="w-3.5 h-3.5" />
          Install iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0f201e] p-6 shadow-xl border border-[#dce4e2] dark:border-[#1e3d39]">
              <h3 className="text-lg font-extrabold">Install Shehri Awaz</h3>
              <p className="mt-2 text-sm text-[#5b6e6b] dark:text-[#93aba7]">
                1. Tap the <strong>Share</strong> button in Safari.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl bg-[#0d1b1a] dark:bg-[#14b8a6] py-2.5 text-sm font-bold text-white dark:text-[#062321]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
