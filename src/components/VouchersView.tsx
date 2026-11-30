import React, { useState, useEffect } from 'react';
import { UserAccount, VoucherClaim } from '../types';
import { db } from '../firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { redeemPromoCode, seedDefaultPromoCodesIfEmpty } from '../utils/voucherService';
import {
  getActiveDiscountVouchers,
  getActiveYieldBoost,
  isDepositBonusActive,
} from '../utils/quantifyRewards';
import { useToast } from '../context/ToastContext';
import {
  Gift,
  Tag,
  ArrowLeft,
  Zap,
  Coins,
  Award,
  Sparkles,
  Percent,
  Package,
  TrendingUp,
} from 'lucide-react';

interface VouchersViewProps {
  user: any;
  profile: UserAccount | null;
  onProfileUpdate: (updated: Partial<UserAccount>) => void;
  onBack: () => void;
  isLightTheme?: boolean;
  embedded?: boolean;
}

export default function VouchersView({
  user,
  profile,
  onProfileUpdate,
  onBack,
  embedded = false,
}: VouchersViewProps) {
  const toast = useToast();
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [claimedVouchers, setClaimedVouchers] = useState<VoucherClaim[]>([]);
  const [loadingClaims, setLoadingClaims] = useState(true);

  useEffect(() => {
    seedDefaultPromoCodesIfEmpty(db);
  }, []);

  useEffect(() => {
    if (!user?.uid) return;

    const claimsCol = collection(db, 'user_voucher_claims');
    const q = query(claimsCol, where('userId', '==', user.uid));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const claims: VoucherClaim[] = [];
        snapshot.forEach((docSnap) => {
          claims.push({ id: docSnap.id, ...docSnap.data() } as VoucherClaim);
        });
        claims.sort((a, b) => {
          const timeA = a.claimedAt?.toDate
            ? a.claimedAt.toDate().getTime()
            : a.claimedAt
            ? new Date(a.claimedAt).getTime()
            : 0;
          const timeB = b.claimedAt?.toDate
            ? b.claimedAt.toDate().getTime()
            : b.claimedAt
            ? new Date(b.claimedAt).getTime()
            : 0;
          return timeB - timeA;
        });
        setClaimedVouchers(claims);
        setLoadingClaims(false);
      },
      (err) => {
        console.error('Error listening to voucher claims:', err);
        setLoadingClaims(false);
      }
    );

    return () => unsubscribe();
  }, [user?.uid]);

  const handleRedeem = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!profile) return;

    const code = promoCodeInput.trim().toUpperCase();
    if (!code) {
      toast.error('Please enter a voucher or promo code.', 'Redeem Voucher');
      return;
    }

    setIsRedeeming(true);
    try {
      const res = await redeemPromoCode(code, profile, db);
      if (res.success) {
        toast.success(res.message, 'Voucher Claimed');
        setPromoCodeInput('');

        const updates: Partial<UserAccount> = {};
        if (res.newBalance !== undefined) {
          updates.balance = res.newBalance;
          updates.usdtBalance = res.newBalance;
        }
        if (res.newYieldBoost !== undefined) {
          updates.quantifyYieldBoost = res.newYieldBoost;
        }
        if (res.newActiveDiscountVouchers !== undefined) {
          updates.activeDiscountVouchers = res.newActiveDiscountVouchers;
        }
        if (res.newPendingDepositBonus !== undefined) {
          updates.pendingDepositBonus = res.newPendingDepositBonus;
        }
        onProfileUpdate(updates);
      } else {
        toast.error(res.message, 'Redemption Failed');
      }
    } catch (err: any) {
      toast.error(err.message || 'An unexpected error occurred.', 'Error');
    } finally {
      setIsRedeeming(false);
    }
  };

  const handlePaste = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text) {
          setPromoCodeInput(text.trim().toUpperCase());
          toast.info('Pasted code from clipboard', 'Promo Code');
        }
      }
    } catch (err) {
      console.error('Failed to paste from clipboard:', err);
    }
  };

  const nowMs = Date.now();
  const yieldBoost = getActiveYieldBoost(profile?.quantifyYieldBoost, nowMs);
  const activeDiscounts = getActiveDiscountVouchers(profile?.activeDiscountVouchers, nowMs);
  const depositBonusArmed = isDepositBonusActive(profile?.pendingDepositBonus, nowMs);
  const totalReadyPerks = activeDiscounts.length + (depositBonusArmed ? 1 : 0);

  return (
    <div
      id="vouchers-view-container"
      className={`space-y-4 sm:space-y-6 text-left ${embedded ? 'w-full' : 'max-w-4xl mx-auto'}`}
    >
      {!embedded && (
        <div className="flex items-center gap-3">
          <button
            id="vouchers-back-btn"
            type="button"
            onClick={onBack}
            aria-label="Back to Account Overview"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">
              Vouchers &amp; Rewards
            </h2>
            <p className="text-xs text-slate-500 truncate">
              Redeem Quantify promo codes and manage active perks
            </p>
          </div>
        </div>
      )}

      {/* Compact Dark Hero & Side-by-Side Quantify Perks Strip */}
      <div className="bg-[#131722] text-white rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#ff5963]">Quantify Rewards Vault</p>
          <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
            Vouchers &amp; Promo Codes
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
            Redeem promo codes for Main Wallet cash, Quantify package discounts, daily yield boosts, free trial contracts, or deposit match bonuses.
          </p>
        </div>

        {/* 2-Column Compact Quantify Perks Strip even on 320px screens */}
        <div className="grid grid-cols-2 gap-3 sm:gap-5 pt-4 border-t border-slate-800">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400">
              <TrendingUp
                size={13}
                className={yieldBoost.active ? 'text-emerald-400 shrink-0' : 'text-slate-400 shrink-0'}
              />
              <span className="truncate">Quantify Yield Boost</span>
            </div>
            <p className="text-sm sm:text-lg font-bold font-mono tabular-nums text-white truncate">
              {yieldBoost.active ? `+${yieldBoost.bonusPercent}% Daily` : 'Inactive'}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {yieldBoost.active ? yieldBoost.remainingText : 'No active multiplier'}
            </p>
          </div>

          <div className="space-y-0.5 border-l border-slate-800 pl-3 sm:pl-5 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-400">
              <Tag
                size={13}
                className={totalReadyPerks > 0 ? 'text-[#ff5963] shrink-0' : 'text-slate-400 shrink-0'}
              />
              <span className="truncate">Active Vouchers</span>
            </div>
            <p className="text-sm sm:text-lg font-bold font-mono tabular-nums text-white truncate">
              {totalReadyPerks > 0
                ? `${totalReadyPerks} Ready`
                : '0 Ready'}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {activeDiscounts.length > 0 && depositBonusArmed
                ? `${activeDiscounts.length} package · 1 deposit`
                : activeDiscounts.length > 0
                ? 'Apply at Quantify checkout'
                : depositBonusArmed
                ? `+${profile?.pendingDepositBonus?.bonusPercent}% next deposit`
                : 'Redeem a code below'}
            </p>
          </div>
        </div>
      </div>

      {/* Ready-to-Use Quantify Vouchers & Armed Deposit Bonus */}
      {totalReadyPerks > 0 && (
        <div
          id="active-quantify-vouchers-panel"
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Ready to Use</h3>
            <span className="text-[11px] font-semibold text-emerald-700">
              Auto-applies on checkout / deposit
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {activeDiscounts.map((voucher) => {
              const valueLabel =
                voucher.discountMode === 'fixed'
                  ? `$${Number(voucher.value).toFixed(2)} OFF`
                  : `${Number(voucher.value)}% OFF`;
              return (
                <div
                  key={voucher.id}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#ff444f]/10 text-[#ff444f] flex items-center justify-center shrink-0">
                      <Percent size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                        {voucher.title}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        Code <span className="font-mono font-semibold text-slate-700">{voucher.code}</span>
                        {voucher.minPackagePrice && voucher.minPackagePrice > 0
                          ? ` · Min $${voucher.minPackagePrice}`
                          : ''}
                        {voucher.discountMode === 'percent' && voucher.maxDiscountAmount && voucher.maxDiscountAmount > 0
                          ? ` · Max $${voucher.maxDiscountAmount}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold font-mono text-[#ff444f] shrink-0">
                    {valueLabel}
                  </span>
                </div>
              );
            })}

            {depositBonusArmed && profile?.pendingDepositBonus && (
              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-emerald-600/10 text-emerald-700 flex items-center justify-center shrink-0">
                    <Coins size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {profile.pendingDepositBonus.title}
                    </p>
                    <p className="text-[11px] text-slate-600 truncate">
                      Code{' '}
                      <span className="font-mono font-semibold text-slate-800">
                        {profile.pendingDepositBonus.code}
                      </span>
                      {' · '}Applies on next approved deposit
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold font-mono text-emerald-700 shrink-0">
                  +{profile.pendingDepositBonus.bonusPercent}%
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Redemption Form & Ways to Earn */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-6 items-start">
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Tag size={15} className="text-[#ff444f] shrink-0" />
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Redeem Promo Code
              </h3>
            </div>
            <span className="text-xs font-medium text-emerald-700 shrink-0">Instant</span>
          </div>

          <form onSubmit={handleRedeem} className="space-y-3">
            <div className="relative">
              <label htmlFor="promo-code-input" className="sr-only">
                Promo code
              </label>
              <input
                id="promo-code-input"
                type="text"
                value={promoCodeInput}
                onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter code (e.g. QUANT20, BOOST15, WELCOME10)"
                maxLength={30}
                className="w-full min-h-[44px] py-2.5 pl-3.5 pr-18 rounded-xl text-xs sm:text-sm font-bold font-mono tracking-wider outline-none border bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal focus:bg-white focus:border-[#ff444f] focus:ring-2 focus:ring-[#ff444f]/20"
              />
              <button
                type="button"
                onClick={handlePaste}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[34px] px-2.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
              >
                Paste
              </button>
            </div>

            <button
              id="redeem-code-submit-btn"
              type="submit"
              disabled={isRedeeming || !promoCodeInput.trim()}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#ff444f] hover:bg-[#ea3943] text-white font-semibold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isRedeeming ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Sparkles size={15} />
                  <span>Claim Quantify Reward</span>
                </>
              )}
            </button>
          </form>

          <p className="text-[11px] sm:text-xs text-slate-500">
            Codes are case-insensitive and redeemable once per account.
          </p>
        </div>

        <aside className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-2.5">
          <h3 className="text-xs sm:text-sm font-bold text-slate-900">Quantify Voucher Perks</h3>
          <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
            <li><strong className="text-slate-800">Package Discounts:</strong> Reduce entry capital directly in Quantify checkout.</li>
            <li><strong className="text-slate-800">Daily Yield Boosts:</strong> Multiply every daily Quantify harvest until expiry.</li>
            <li><strong className="text-slate-800">Trial Contracts &amp; Cash:</strong> Activate free daily-earning packages or instant wallet credit.</li>
          </ul>
        </aside>
      </div>

      {/* Redemption History Ledger */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3.5">
        <h3 className="text-sm sm:text-base font-bold text-slate-900">
          Redemption History ({claimedVouchers.length})
        </h3>

        {loadingClaims ? (
          <div className="py-8 text-center text-xs sm:text-sm text-slate-500 flex flex-col items-center gap-2">
            <div className="w-5 h-5 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
            <span>Loading redeemed vouchers...</span>
          </div>
        ) : claimedVouchers.length === 0 ? (
          <div className="py-8 px-4 rounded-xl border border-dashed border-slate-200 text-center space-y-1">
            <Gift size={20} className="text-slate-400 mx-auto" />
            <h4 className="text-sm font-semibold text-slate-800">No vouchers redeemed yet</h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
              Enter a valid promo code above to unlock Quantify discounts, yield boosts, or instant cash bonuses.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {claimedVouchers.map((claim) => {
              const claimDate = claim.claimedAt?.toDate
                ? claim.claimedAt.toDate().toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })
                : claim.claimedAt
                ? new Date(claim.claimedAt).toLocaleDateString()
                : 'Recently';

              const renderClaimIcon = () => {
                if (claim.type === 'PACKAGE_DISCOUNT') return <Percent size={16} />;
                if (claim.type === 'DAILY_YIELD_BOOST' || claim.type === 'EXTRA_SIGNAL_PASS') return <Zap size={16} />;
                if (claim.type === 'TRIAL_PACKAGE') return <Package size={16} />;
                if (claim.type === 'DEPOSIT_BONUS' || claim.type === 'PERCENT_DEPOSIT_BOOST') return <TrendingUp size={16} />;
                if (claim.type === 'TRADE_CAPITAL') return <Coins size={16} />;
                return <Award size={16} />;
              };

              const renderRightValue = () => {
                if (claim.type === 'CASH_BONUS' || claim.type === 'TRADE_CAPITAL') {
                  return <span className="text-emerald-700">+${Number(claim.rewardValue).toFixed(2)}</span>;
                }
                if (claim.type === 'PACKAGE_DISCOUNT') {
                  return (
                    <span className="text-[#ff444f]">
                      {claim.discountMode === 'fixed'
                        ? `$${Number(claim.rewardValue).toFixed(2)} OFF`
                        : `${claim.rewardValue}% OFF`}
                    </span>
                  );
                }
                if (claim.type === 'DAILY_YIELD_BOOST') {
                  return (
                    <span className="text-emerald-700">
                      +{claim.rewardValue}%{claim.durationDays ? ` · ${claim.durationDays}d` : ''}
                    </span>
                  );
                }
                if (claim.type === 'TRIAL_PACKAGE') {
                  return (
                    <span className="text-[#ff444f]">
                      +${Number(claim.rewardValue).toFixed(2)}/d
                    </span>
                  );
                }
                if (claim.type === 'DEPOSIT_BONUS' || claim.type === 'PERCENT_DEPOSIT_BOOST') {
                  return <span className="text-emerald-700">+{claim.rewardValue}% Match</span>;
                }
                if (claim.type === 'EXTRA_SIGNAL_PASS') {
                  return <span className="text-slate-900">+{claim.rewardValue}h Boost</span>;
                }
                return <span className="text-slate-900">Active</span>;
              };

              return (
                <div key={claim.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      {renderClaimIcon()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs sm:text-sm font-bold font-mono text-slate-900 truncate">
                          {claim.code}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-[11px] font-medium text-emerald-700 shrink-0">
                          Redeemed
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 truncate">
                        {claim.rewardText || claim.title} · {claimDate}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 font-mono font-bold tabular-nums text-xs sm:text-sm">
                    {renderRightValue()}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
