import {
  ActiveDepositBonus,
  ActiveDiscountVoucher,
  ActiveYieldBoost,
  UserInvestmentPackage,
} from '../types';

export interface YieldBoostStatus {
  active: boolean;
  bonusPercent: number;
  expiresAtMs: number | null;
  remainingText: string;
  sourceCode?: string;
  title?: string;
}

export interface BoostedProfitResult {
  baseProfit: number;
  bonusAmount: number;
  totalProfit: number;
  bonusPercent: number;
  isBoosted: boolean;
}

export interface VoucherDiscountResult {
  originalPrice: number;
  discountAmount: number;
  finalPrice: number;
  appliedVoucher: ActiveDiscountVoucher | null;
}

export interface DepositBonusCalculation {
  eligible: boolean;
  bonusAmount: number;
  bonusPercent: number;
  reason?: string;
}

export interface ActiveQuantifySummary {
  activeCount: number;
  activeCapital: number;
  dailyBaseYield: number;
  dailyBoostedYield: number;
  bonusPercent: number;
}

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function parseDateToMs(value: any): number | null {
  if (!value) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.toDate === 'function') {
    const d = value.toDate();
    return Number.isNaN(d.getTime()) ? null : d.getTime();
  }
  if (typeof value?.seconds === 'number') return value.seconds * 1000;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Evaluates whether a user's Quantify Daily Yield Boost is currently active.
 */
export function getActiveYieldBoost(
  boost: ActiveYieldBoost | null | undefined,
  nowMs: number = Date.now()
): YieldBoostStatus {
  if (!boost || !Number.isFinite(boost.bonusPercent) || boost.bonusPercent <= 0) {
    return { active: false, bonusPercent: 0, expiresAtMs: null, remainingText: 'Inactive' };
  }

  const expiresAtMs = parseDateToMs(boost.expiresAt);
  if (!expiresAtMs || expiresAtMs <= nowMs) {
    return { active: false, bonusPercent: 0, expiresAtMs, remainingText: 'Expired' };
  }

  const diffMs = expiresAtMs - nowMs;
  const totalMinutes = Math.max(1, Math.floor(diffMs / (60 * 1000)));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  let remainingText = '';
  if (days > 0) {
    remainingText = `${days}d ${hours}h left`;
  } else if (hours > 0) {
    remainingText = `${hours}h ${mins}m left`;
  } else {
    remainingText = `${mins}m left`;
  }

  return {
    active: true,
    bonusPercent: boost.bonusPercent,
    expiresAtMs,
    remainingText,
    sourceCode: boost.sourceCode,
    title: boost.title,
  };
}

/**
 * Stacks a newly redeemed Daily Yield Boost onto an existing active boost (extending expiry
 * and keeping the higher bonus percentage so users never lose value).
 */
export function mergeYieldBoost(
  existing: ActiveYieldBoost | null | undefined,
  addedBonusPercent: number,
  addedDays: number,
  sourceCode: string,
  title: string,
  nowMs: number = Date.now()
): ActiveYieldBoost {
  const safePercent = Math.max(1, Number(addedBonusPercent) || 10);
  const safeDays = Math.max(0.25, Number(addedDays) || 1);
  const existingStatus = getActiveYieldBoost(existing, nowMs);

  const baseMs = existingStatus.active && existingStatus.expiresAtMs ? existingStatus.expiresAtMs : nowMs;
  const newExpiresMs = baseMs + Math.round(safeDays * 24 * 60 * 60 * 1000);
  const mergedPercent = existingStatus.active
    ? Math.max(existingStatus.bonusPercent, safePercent)
    : safePercent;

  return {
    bonusPercent: mergedPercent,
    expiresAt: new Date(newExpiresMs).toISOString(),
    sourceCode,
    title,
    activatedAt: new Date(nowMs).toISOString(),
  };
}

/**
 * Calculates daily Quantify harvest including any active Quantify Yield Boost.
 */
export function calculateBoostedDailyProfit(
  baseDailyProfit: number,
  boost: ActiveYieldBoost | null | undefined,
  nowMs: number = Date.now()
): BoostedProfitResult {
  const safeBase = Math.max(0, roundCurrency(Number(baseDailyProfit) || 0));
  const status = getActiveYieldBoost(boost, nowMs);

  if (!status.active || safeBase <= 0) {
    return {
      baseProfit: safeBase,
      bonusAmount: 0,
      totalProfit: safeBase,
      bonusPercent: 0,
      isBoosted: false,
    };
  }

  const bonusAmount = roundCurrency((safeBase * status.bonusPercent) / 100);
  const totalProfit = roundCurrency(safeBase + bonusAmount);

  return {
    baseProfit: safeBase,
    bonusAmount,
    totalProfit,
    bonusPercent: status.bonusPercent,
    isBoosted: bonusAmount > 0,
  };
}

/**
 * Computes the exact dollar discount for a single Quantify Package Discount voucher.
 */
export function calculateVoucherDiscount(
  packagePrice: number,
  voucher: ActiveDiscountVoucher | null | undefined,
  nowMs: number = Date.now()
): VoucherDiscountResult {
  const safePrice = Math.max(0, roundCurrency(Number(packagePrice) || 0));
  if (!voucher || safePrice <= 0) {
    return {
      originalPrice: safePrice,
      discountAmount: 0,
      finalPrice: safePrice,
      appliedVoucher: null,
    };
  }

  const expMs = parseDateToMs(voucher.expiresAt);
  if (expMs !== null && expMs <= nowMs) {
    return {
      originalPrice: safePrice,
      discountAmount: 0,
      finalPrice: safePrice,
      appliedVoucher: null,
    };
  }

  const minPrice = Number(voucher.minPackagePrice) || 0;
  if (minPrice > 0 && safePrice < minPrice) {
    return {
      originalPrice: safePrice,
      discountAmount: 0,
      finalPrice: safePrice,
      appliedVoucher: null,
    };
  }

  let rawDiscount = 0;
  if (voucher.discountMode === 'fixed') {
    rawDiscount = Math.max(0, Number(voucher.value) || 0);
  } else {
    const pct = Math.min(100, Math.max(0, Number(voucher.value) || 0));
    rawDiscount = (safePrice * pct) / 100;
  }

  const cap = Number(voucher.maxDiscountAmount) || 0;
  if (cap > 0) {
    rawDiscount = Math.min(rawDiscount, cap);
  }

  const discountAmount = roundCurrency(Math.min(safePrice, Math.max(0, rawDiscount)));
  const finalPrice = roundCurrency(Math.max(0, safePrice - discountAmount));

  return {
    originalPrice: safePrice,
    discountAmount,
    finalPrice,
    appliedVoucher: discountAmount > 0 ? voucher : null,
  };
}

/**
 * Returns all unexpired discount vouchers (optionally filtered to those eligible for a specific package price),
 * ordered by largest dollar savings first.
 */
export function getActiveDiscountVouchers(
  vouchers: ActiveDiscountVoucher[] | null | undefined,
  nowMs: number = Date.now()
): ActiveDiscountVoucher[] {
  if (!Array.isArray(vouchers) || vouchers.length === 0) return [];
  return vouchers.filter((v) => {
    if (!v || !v.id || !v.code || (Number(v.value) || 0) <= 0) return false;
    const expMs = parseDateToMs(v.expiresAt);
    return expMs === null || expMs > nowMs;
  });
}

export function getUsableDiscountVouchersForPackage(
  vouchers: ActiveDiscountVoucher[] | null | undefined,
  packagePrice: number,
  nowMs: number = Date.now()
): Array<{ voucher: ActiveDiscountVoucher; discountAmount: number; finalPrice: number }> {
  const active = getActiveDiscountVouchers(vouchers, nowMs);
  return active
    .map((voucher) => {
      const calc = calculateVoucherDiscount(packagePrice, voucher, nowMs);
      return {
        voucher,
        discountAmount: calc.discountAmount,
        finalPrice: calc.finalPrice,
      };
    })
    .filter((entry) => entry.discountAmount > 0)
    .sort((a, b) => b.discountAmount - a.discountAmount);
}

/**
 * Checks whether a user's pending next-deposit match bonus is active and calculates the credit amount.
 */
export function isDepositBonusActive(
  pendingBonus: ActiveDepositBonus | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!pendingBonus || (Number(pendingBonus.bonusPercent) || 0) <= 0) return false;
  const expMs = parseDateToMs(pendingBonus.expiresAt);
  return expMs === null || expMs > nowMs;
}

export function calculateDepositBonusAmount(
  depositAmountUSD: number,
  pendingBonus: ActiveDepositBonus | null | undefined,
  nowMs: number = Date.now()
): DepositBonusCalculation {
  const safeDeposit = Math.max(0, roundCurrency(Number(depositAmountUSD) || 0));
  if (!isDepositBonusActive(pendingBonus, nowMs) || !pendingBonus) {
    return { eligible: false, bonusAmount: 0, bonusPercent: 0, reason: 'No active deposit bonus' };
  }

  const minDeposit = Number(pendingBonus.minDepositAmount) || 0;
  if (minDeposit > 0 && safeDeposit < minDeposit) {
    return {
      eligible: false,
      bonusAmount: 0,
      bonusPercent: pendingBonus.bonusPercent,
      reason: `Requires minimum $${minDeposit.toFixed(2)} deposit`,
    };
  }

  const pct = Math.min(200, Math.max(0, Number(pendingBonus.bonusPercent) || 0));
  let bonus = (safeDeposit * pct) / 100;
  const cap = Number(pendingBonus.maxBonusAmount) || 0;
  if (cap > 0) {
    bonus = Math.min(bonus, cap);
  }
  const bonusAmount = roundCurrency(bonus);

  return {
    eligible: bonusAmount > 0,
    bonusAmount,
    bonusPercent: pct,
  };
}

/**
 * Computes real active Quantify capital and daily yield across the user's active contracts.
 */
export function getActiveQuantifySummary(
  userPackages: UserInvestmentPackage[] | null | undefined,
  boost: ActiveYieldBoost | null | undefined,
  nowMs: number = Date.now()
): ActiveQuantifySummary {
  const activePkgs = (userPackages || []).filter(
    (p) => p && p.status === 'ACTIVE' && (p.daysQuantified || 0) < (p.durationDays || 0)
  );

  const activeCapital = roundCurrency(
    activePkgs.reduce((sum, p) => sum + (Number(p.price) || 0), 0)
  );
  const dailyBaseYield = roundCurrency(
    activePkgs.reduce((sum, p) => sum + (Number(p.dailyProfit) || 0), 0)
  );

  const boosted = calculateBoostedDailyProfit(dailyBaseYield, boost, nowMs);

  return {
    activeCount: activePkgs.length,
    activeCapital,
    dailyBaseYield,
    dailyBoostedYield: boosted.totalProfit,
    bonusPercent: boosted.bonusPercent,
  };
}
