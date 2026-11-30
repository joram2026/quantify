import React from 'react';
import {
  Smartphone,
  Download,
  CheckCircle2,
  ShieldCheck,
  Laptop,
  Share2,
  Plus,
  RefreshCw,
  Zap,
  Lock,
  Globe,
  ExternalLink,
} from 'lucide-react';

interface ProfileMobileAppSectionProps {
  deferredPrompt: any;
  installProgress: number | null;
  installStatusText: string;
  installSuccess: boolean;
  pwaLoading: boolean;
  showPwaInstructions: boolean;
  deviceTab: 'android' | 'ios' | 'desktop';
  onSetDeviceTab: (tab: 'android' | 'ios' | 'desktop') => void;
  onSetShowPwaInstructions: (show: boolean) => void;
  onInstallClick: () => void;
  onStartApkDownload: () => void;
  onResetInstallState: () => void;
  onOpenApp: () => void;
}

export default function ProfileMobileAppSection({
  deferredPrompt,
  installProgress,
  installStatusText,
  installSuccess,
  pwaLoading,
  showPwaInstructions,
  deviceTab,
  onSetDeviceTab,
  onSetShowPwaInstructions,
  onInstallClick,
  onStartApkDownload,
  onResetInstallState,
  onOpenApp,
}: ProfileMobileAppSectionProps) {
  return (
    <div className="space-y-4 sm:space-y-6 text-left">
      {/* Compact Dark Hero */}
      <div className="bg-[#131722] text-white rounded-2xl p-4 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
          <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
            <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl bg-slate-900 border border-slate-700/80 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src="/icon.svg"
                alt="LONGPAY app icon"
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-semibold text-[#ff5963]">Mobile & Desktop App</p>
              <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
                Install LONGPAY
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-lg">
                Launch in full-screen standalone mode from your home screen across Android, iOS, and Desktop.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full md:w-auto">
            {installSuccess ? (
              <>
                <button
                  type="button"
                  onClick={onOpenApp}
                  className="flex-1 md:flex-none min-h-[44px] px-4 py-2 bg-[#ff444f] hover:bg-[#ea3943] text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ExternalLink size={15} />
                  <span>Open Guide</span>
                </button>
                <button
                  id="playstore-uninstall-btn"
                  type="button"
                  onClick={onResetInstallState}
                  className="flex-1 md:flex-none min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw size={14} />
                  <span>Reinstall</span>
                </button>
              </>
            ) : (
              <button
                id="playstore-install-btn"
                type="button"
                onClick={onInstallClick}
                disabled={pwaLoading || installProgress !== null}
                className="w-full md:w-auto min-h-[44px] px-5 py-2.5 bg-[#ff444f] hover:bg-[#ea3943] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                {pwaLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Installing...</span>
                  </>
                ) : (
                  <>
                    <Download size={16} />
                    <span>Install App</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Highlights row - compact on mobile */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4 mt-4 sm:mt-5 pt-3.5 sm:pt-4 border-t border-slate-800 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <Zap size={14} className="text-[#ff5963] shrink-0" />
            <span>Instant home-screen launch</span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck size={14} className="text-emerald-400 shrink-0" />
            <span>Verified HTTPS · Auto-updating</span>
          </div>
          <div className="flex items-center gap-2">
            <Lock size={14} className="text-slate-300 shrink-0" />
            <span>Encrypted session & 2FA</span>
          </div>
        </div>
      </div>

      {/* Live APK Download Progress */}
      {installProgress !== null && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-slate-900">
            <span className="truncate">{installStatusText}</span>
            <span className="font-mono tabular-nums text-slate-700 shrink-0">{installProgress}%</span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#ff444f] rounded-full transition-all duration-150"
              style={{ width: `${installProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Install Completed Confirmation */}
      {installSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3">
          <CheckCircle2 size={18} className="text-emerald-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <h3 className="text-xs sm:text-sm font-bold text-emerald-950">App Ready on Your Device</h3>
            <p className="text-xs text-emerald-800 leading-relaxed">
              Locate the LONGPAY icon on your home screen or app drawer to launch in full-screen mode.
            </p>
          </div>
        </div>
      )}

      {/* Platform Installation Guide */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">Platform Setup Guide</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {showPwaInstructions
                ? 'Follow the steps below for your device.'
                : 'Choose your device for installation steps.'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Select device platform"
            className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto shrink-0"
          >
            {(['android', 'ios', 'desktop'] as const).map((tab) => {
              const active = deviceTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    onSetDeviceTab(tab);
                    onSetShowPwaInstructions(true);
                  }}
                  className={`min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'android' ? (
                    'Android'
                  ) : tab === 'ios' ? (
                    <>
                      <span className="sm:hidden">iOS</span>
                      <span className="hidden sm:inline">iPhone / iPad</span>
                    </>
                  ) : (
                    'Desktop'
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Android Tab */}
        {deviceTab === 'android' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Smartphone size={16} className="text-slate-700" />
                <h4 className="text-xs sm:text-sm font-bold text-slate-900">Chrome 1-Click Install</h4>
              </div>
              <ol className="space-y-2 text-xs text-slate-600 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="font-mono font-bold text-slate-900 shrink-0">01.</span>
                  <span>
                    Tap <strong className="text-slate-900">Install App</strong> above to launch Chrome&apos;s native prompt.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono font-bold text-slate-900 shrink-0">02.</span>
                  <span>
                    If you recently uninstalled the app, reload once to restore the prompt.
                  </span>
                </li>
              </ol>

              {!deferredPrompt && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="min-h-[40px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={13} />
                  <span>Reload to Restore Prompt</span>
                </button>
              )}
            </div>

            <div className="bg-slate-900 text-white rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3.5">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-emerald-400">Direct Standalone Package</p>
                <h4 className="text-sm sm:text-base font-bold text-white">Android APK (3.44 MB)</h4>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Download the direct Android installer package and open it to install.
                </p>
              </div>
              <button
                type="button"
                onClick={onStartApkDownload}
                disabled={installProgress !== null}
                className="w-full min-h-[44px] px-4 py-2 bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 text-xs sm:text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download size={15} />
                <span>Download Android APK</span>
              </button>
            </div>
          </div>
        )}

        {/* iOS Tab */}
        {deviceTab === 'ios' && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <Globe size={16} className="text-slate-700" />
              <h4 className="text-xs sm:text-sm font-bold text-slate-900">Install on iPhone & iPad via Safari</h4>
            </div>
            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3.5 text-xs text-slate-600">
              <li className="p-3 sm:p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
                <span className="font-mono font-bold text-[#ff444f]">01. Open in Safari</span>
                <p className="leading-relaxed">View this page in Apple Safari on your iPhone or iPad.</p>
              </li>
              <li className="p-3 sm:p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
                <span className="font-mono font-bold text-[#ff444f] inline-flex items-center gap-1.5">
                  02. Tap Share <Share2 size={12} />
                </span>
                <p className="leading-relaxed">Tap the Share icon on Safari&apos;s bottom toolbar.</p>
              </li>
              <li className="p-3 sm:p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
                <span className="font-mono font-bold text-[#ff444f] inline-flex items-center gap-1.5">
                  03. Add to Home Screen <Plus size={12} />
                </span>
                <p className="leading-relaxed">Scroll the share sheet and select &ldquo;Add to Home Screen&rdquo;.</p>
              </li>
              <li className="p-3 sm:p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
                <span className="font-mono font-bold text-emerald-700">04. Tap Add</span>
                <p className="leading-relaxed">Confirm in the top-right to place the standalone app icon.</p>
              </li>
            </ol>
          </div>
        )}

        {/* Desktop Tab */}
        {deviceTab === 'desktop' && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <Laptop size={16} className="text-slate-700" />
              <h4 className="text-xs sm:text-sm font-bold text-slate-900">Desktop & Laptop Installation</h4>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
              In Chrome, Brave, or Edge, click the <strong className="text-slate-900">Install App</strong> icon in the address bar, or open the browser menu and choose <strong className="text-slate-900">Install LONGPAY</strong>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
