import React from 'react';
import {
  Headphones,
  MessageSquare,
  Send,
  Copy,
  Check,
  ExternalLink,
  ShieldAlert,
  Users,
} from 'lucide-react';

interface ProfileSupportSectionProps {
  copiedZangi: boolean;
  onCopyZangi: (e?: React.MouseEvent) => void;
}

export default function ProfileSupportSection({
  copiedZangi,
  onCopyZangi,
}: ProfileSupportSectionProps) {
  return (
    <div className="space-y-4 sm:space-y-6 text-left">
      {/* Compact Hero */}
      <div className="bg-[#131722] text-white rounded-2xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-4">
          <div className="space-y-1 max-w-xl">
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <p className="text-xs font-semibold text-[#ff5963]">Support & Community</p>
              <span className="sm:hidden text-[11px] font-medium text-emerald-400">24/7 Official</span>
            </div>
            <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
              Direct Desk & Trader Community
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Reach official support on Zangi for 1-on-1 account, deposit, or withdrawal help, or join the Telegram group for announcements.
            </p>
          </div>
          <div className="hidden sm:block text-xs text-slate-300 shrink-0 font-medium">
            24/7 Official Channels
          </div>
        </div>
      </div>

      {/* Support Channels Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-5">
        {/* Channel 1: Zangi Official Support */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3 sm:space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#131722] text-white flex items-center justify-center shrink-0">
                <Headphones size={18} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">Official Support</h3>
                <p className="text-xs text-slate-500 truncate">Zangi Messenger · Dedicated Desk</p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Private encrypted chat for account recovery, deposit tracking, withdrawal verification, and tier help.
            </p>

            <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 sm:p-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[11px] font-medium text-slate-500 block">
                  Official Zangi Number
                </span>
                <span className="font-mono text-base sm:text-lg font-bold text-slate-900 tracking-wide select-all tabular-nums">
                  2126299843
                </span>
              </div>
              <span className="text-xs font-semibold text-emerald-700 shrink-0">Verified</span>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                id="copy-zangi-number-btn"
                onClick={onCopyZangi}
                className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs sm:text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedZangi ? (
                  <>
                    <Check size={15} className="text-emerald-600 shrink-0" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={15} className="text-slate-500 shrink-0" />
                    <span>Copy ID</span>
                  </>
                )}
              </button>

              <a
                id="open-zangi-link"
                href="https://services.zangi.com/dl/conversation/2126299843"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-3 py-2 bg-[#ff444f] hover:bg-[#ea3943] text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer no-underline whitespace-nowrap"
              >
                <MessageSquare size={15} className="shrink-0" />
                <span>Chat Now</span>
                <ExternalLink size={13} className="opacity-80 shrink-0" />
              </a>
            </div>
          </div>
        </section>

        {/* Channel 2: Telegram Community Group */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3 sm:space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                <Send size={18} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">Telegram Community</h3>
                <p className="text-xs text-slate-500 truncate">Official Group · Live Updates</p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Connect with fellow traders, receive flash voucher announcements, and stay informed on Quantify schedules.
            </p>

            <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 sm:p-4 space-y-0.5">
              <span className="text-[11px] font-medium text-slate-500 block">
                Official Invite Link
              </span>
              <span className="font-mono text-xs sm:text-sm font-semibold text-sky-700 break-all select-all block">
                https://t.me/+x6f3Dz6eySkwOTNk
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <a
              id="telegram-official-group-link"
              href="https://t.me/+x6f3Dz6eySkwOTNk"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[44px] px-4 py-2 bg-[#131722] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer no-underline whitespace-nowrap"
            >
              <Users size={15} className="shrink-0" />
              <span>Join Telegram Group</span>
              <ExternalLink size={13} className="opacity-80 shrink-0" />
            </a>
          </div>
        </section>
      </div>

      {/* Security Notice */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3">
        <ShieldAlert size={18} className="text-[#ff444f] shrink-0 mt-0.5" />
        <div className="space-y-0.5 min-w-0">
          <h4 className="text-xs sm:text-sm font-bold text-slate-900">Account Protection Reminder</h4>
          <p className="text-xs text-slate-600 leading-relaxed">
            Support agents will never ask for your 2FA secret, login password, or 4-digit wallet PIN. Keep these strictly private.
          </p>
        </div>
      </div>
    </div>
  );
}
