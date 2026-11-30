import React from 'react';
import {
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Users,
  UserPlus,
  Share2,
} from 'lucide-react';
import { computeReferralSummary } from '../../utils/profileSecurity';

interface ProfileReferralSectionProps {
  uniqueCode: string;
  referredUsers: any[];
  level2ReferredUsers: any[];
  firstDepositCommissions: any[];
  loadingReferred: boolean;
  loadingLevel2: boolean;
  referralLevelTab: 'l1' | 'l2';
  onSetReferralLevelTab: (tab: 'l1' | 'l2') => void;
  showEarningsBreakdown: boolean;
  onToggleEarningsBreakdown: () => void;
  copiedReferral: boolean;
  onCopyReferral: () => void;
}

export default function ProfileReferralSection({
  uniqueCode,
  referredUsers,
  level2ReferredUsers,
  firstDepositCommissions,
  loadingReferred,
  loadingLevel2,
  referralLevelTab,
  onSetReferralLevelTab,
  showEarningsBreakdown,
  onToggleEarningsBreakdown,
  copiedReferral,
  onCopyReferral,
}: ProfileReferralSectionProps) {
  const summary = computeReferralSummary(
    referredUsers,
    level2ReferredUsers,
    firstDepositCommissions
  );

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://www.longpay.app';
  const referralLink = `${origin}/#/signup?ref=${uniqueCode || ''}`;

  return (
    <div id="referral-program-section" className="space-y-4 sm:space-y-6 text-left">
      {/* Compact Performance Hero */}
      <div className="bg-[#131722] text-white rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <p className="text-xs font-semibold text-[#ff5963]">Partner Network</p>
              {uniqueCode && (
                <span className="sm:hidden text-[11px] font-mono text-slate-300">
                  Code: <strong className="text-white">{uniqueCode}</strong>
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
              Referral Program & Earnings
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              Earn sign-up milestones and first-deposit commissions across two referral levels.
            </p>
          </div>
          {uniqueCode && (
            <div className="hidden sm:block text-xs text-slate-300 font-mono shrink-0">
              Invite Code: <span className="text-white font-bold">{uniqueCode}</span>
            </div>
          )}
        </div>

        {/* Space-Saving KPI Grid: 2-column compact row under Total Earned on mobile, 3-column on sm+ */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 pt-4 border-t border-slate-800">
          <div className="col-span-2 sm:col-span-1 space-y-0.5 pb-3 sm:pb-0 border-b border-slate-800 sm:border-b-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-400 font-medium">Total Earned</span>
              <button
                type="button"
                onClick={onToggleEarningsBreakdown}
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>{showEarningsBreakdown ? 'Hide' : 'Breakdown'}</span>
                {showEarningsBreakdown ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-400">
                ${summary.grandTotal.toFixed(2)}
              </span>
              <span className="text-xs text-slate-400 font-medium">USDT</span>
            </div>
          </div>

          <div className="space-y-0.5 sm:border-l sm:border-slate-800 sm:pl-5">
            <span className="text-xs text-slate-400 font-medium block">Total Network</span>
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-xl sm:text-3xl font-bold font-mono tabular-nums text-white">
                {summary.totalNetworkCount}
              </span>
              <span className="text-[11px] sm:text-xs text-slate-400 whitespace-nowrap">
                L1: {summary.l1Count} · L2: {summary.l2Count}
              </span>
            </div>
          </div>

          <div className="space-y-0.5 border-l border-slate-800 pl-3 sm:pl-5">
            <span className="text-xs text-slate-400 font-medium block">Funded</span>
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-xl sm:text-3xl font-bold font-mono tabular-nums text-white">
                {summary.activeDepositorsCount}
              </span>
              <span className="text-[11px] sm:text-xs text-slate-400 whitespace-nowrap">
                1st deposit
              </span>
            </div>
          </div>
        </div>

        {/* Expandable Earnings Breakdown */}
        {showEarningsBreakdown && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">Sign-up Milestones</span>
                <span className="font-mono font-bold tabular-nums text-white">
                  ${summary.milestoneEarnings.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between sm:border-l sm:border-slate-800 sm:pl-4">
                <span className="text-slate-300">Deposit Commissions</span>
                <span className="font-mono font-bold tabular-nums text-emerald-400">
                  ${summary.depositCommissionEarnings.toFixed(2)}
                </span>
              </div>
            </div>

            {firstDepositCommissions.length > 0 && (
              <div className="pt-2.5 border-t border-slate-800 space-y-1 max-h-32 overflow-y-auto">
                <p className="text-[11px] font-semibold text-slate-400">Recent Credits</p>
                {firstDepositCommissions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between py-1 border-b border-slate-800/60 last:border-b-0 text-slate-200 gap-2"
                  >
                    <span className="truncate">
                      {tx.paymentMessage?.replace('Referral First Deposit Bonus', 'Deposit Bonus') ||
                        'Deposit Bonus'}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-emerald-400 shrink-0">
                      +${Number(tx.amount || 0).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Shareable Referral Link Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-2.5 sm:space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Share2 size={15} className="text-[#ff444f] shrink-0" />
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
              Your Personal Invite Link
            </h3>
          </div>
          {copiedReferral && (
            <span className="text-xs font-semibold text-emerald-700 shrink-0">Copied</span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
          <div className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 font-mono text-xs text-slate-800 truncate select-all">
            {referralLink}
          </div>
          <button
            type="button"
            onClick={onCopyReferral}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
              copiedReferral
                ? 'bg-[#131722] text-white'
                : 'bg-[#ff444f] hover:bg-[#ea3943] text-white'
            }`}
          >
            {copiedReferral ? (
              <>
                <Check size={15} />
                <span>Link Copied</span>
              </>
            ) : (
              <>
                <Copy size={15} />
                <span>Copy Invite Link</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Network Directory */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">Referred Members</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Registration dates and deposit status across L1 & L2 invites.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Referral network level"
            className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={referralLevelTab === 'l1'}
              onClick={() => onSetReferralLevelTab('l1')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                referralLevelTab === 'l1'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users size={13} />
              <span>Level 1 ({referredUsers.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={referralLevelTab === 'l2'}
              onClick={() => onSetReferralLevelTab('l2')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                referralLevelTab === 'l2'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus size={13} />
              <span>Level 2 ({level2ReferredUsers.length})</span>
            </button>
          </div>
        </div>

        {/* Level 1 List */}
        {referralLevelTab === 'l1' && (
          <div>
            {loadingReferred ? (
              <div className="py-8 text-center text-xs sm:text-sm text-slate-500">
                <div className="w-5 h-5 border-2 border-slate-900 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                Loading Level 1 members...
              </div>
            ) : referredUsers.length === 0 ? (
              <div className="py-8 px-4 text-center border border-dashed border-slate-200 rounded-xl space-y-1">
                <p className="text-sm font-semibold text-slate-800">No direct referrals yet</p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Share your invite link above to start tracking Level 1 members here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {referredUsers.map((refUser) => {
                  const userCodeUpper = (refUser.uniqueCode || '').toUpperCase();
                  const l2Count = userCodeUpper
                    ? level2ReferredUsers.filter(
                        (u) => (u.referredByCode || '').toUpperCase() === userCodeUpper
                      ).length
                    : 0;

                  return (
                    <div
                      key={refUser.uid}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {refUser.displayName}
                          </span>
                          <span className="text-xs text-slate-400">·</span>
                          <span className="text-xs font-mono text-slate-500">L1</span>
                          {l2Count > 0 && (
                            <>
                              <span className="text-xs text-slate-400">·</span>
                              <button
                                type="button"
                                onClick={() => onSetReferralLevelTab('l2')}
                                className="text-xs font-semibold text-[#ff444f] hover:underline cursor-pointer"
                              >
                                {l2Count} L2
                              </button>
                            </>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 font-mono truncate">
                          {refUser.phone ? refUser.phone : refUser.email || 'No contact info'}
                        </p>
                      </div>

                      <div className="flex items-center sm:flex-col sm:items-end justify-between gap-1 shrink-0">
                        <span
                          className={`text-xs font-semibold ${
                            refUser.hasMadeFirstDeposit ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {refUser.hasMadeFirstDeposit ? '1st Deposit Done' : 'Pending Deposit'}
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {refUser.createdAt.toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Level 2 List */}
        {referralLevelTab === 'l2' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 leading-relaxed">
              Level 2 members are invited by your direct Level 1 referrals.
            </p>

            {loadingLevel2 ? (
              <div className="py-8 text-center text-xs sm:text-sm text-slate-500">
                <div className="w-5 h-5 border-2 border-slate-900 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                Loading Level 2 members...
              </div>
            ) : level2ReferredUsers.length === 0 ? (
              <div className="py-8 px-4 text-center border border-dashed border-slate-200 rounded-xl space-y-1">
                <p className="text-sm font-semibold text-slate-800">No Level 2 members yet</p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Friends invited by your Level 1 referrals will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {level2ReferredUsers.map((refUser) => (
                  <div
                    key={refUser.uid}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 truncate">
                          {refUser.displayName}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-slate-500 truncate">
                          via <strong className="text-slate-700">{refUser.referredByName}</strong>
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 font-mono truncate">
                        {refUser.phone ? refUser.phone : refUser.email || 'No contact info'}
                      </p>
                    </div>

                    <div className="flex items-center sm:flex-col sm:items-end justify-between gap-1 shrink-0">
                      <span
                        className={`text-xs font-semibold ${
                          refUser.hasMadeFirstDeposit ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {refUser.hasMadeFirstDeposit ? '1st Deposit Done' : 'Pending Deposit'}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                        {refUser.createdAt.toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
