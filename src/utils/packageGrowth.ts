import { InvestmentPackage, QuantifySettings } from '../types';

export interface EffectivePackagePricing {
  originalPrice: number;
  effectivePrice: number;
  hasPriceDiscount: boolean;
  savingsAmount: number;
  savingsPercent: number;
  baseDailyProfit: number;
  effectiveDailyProfit: number;
  promoBonusDailyProfit: number;
  hasProfitBonus: boolean;
  durationDays: number;
  totalReturn: number;
  baseTotalReturn: number;
  dailyRoiPercent: number;
  totalRoiPercent: number;
  isPromoActive: boolean;
  promoLabel: string;
  promoEndsAtMs: number | null;
  promoRemainingText: string | null;
}

export interface PackageSlotStatus {
  hasCap: boolean;
  maxSlots: number;
  slotsClaimed: number;
  remainingSlots: number;
  fillPercent: number;
  isSoldOut: boolean;
  isLowStock: boolean;
}

export interface UpsellComparison {
  target: InvestmentPackage;
  targetPricing: EffectivePackagePricing;
  extraCapital: number;
  extraDailyProfit: number;
  extraTotalHarvest: number;
  pitch: string;
}

/**
 * Parses an ISO date string, epoch ms, or Firestore Timestamp into epoch milliseconds.
 */
export function parseExpiryMs(value: any): number | null {
  if (!value) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value?.toMillis === 'function') {
    const ms = value.toMillis();
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  }
  if (typeof value?.seconds === 'number') {
    return value.seconds * 1000;
  }
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Formats a real remaining duration into a concise, scannable countdown string.
 * Returns null if the target time has already passed.
 */
export function formatRemainingCountdown(targetMs: number | null, nowMs: number = Date.now()): string | null {
  if (!targetMs || targetMs <= nowMs) return null;
  const totalSeconds = Math.floor((targetMs - nowMs) / 1000);
  if (totalSeconds <= 0) return null;

  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days >= 1) {
    return `${days}d ${String(hours).padStart(2, '0')}h`;
  }
  if (hours >= 1) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  }
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
}

/**
 * Evaluates real, ethical promo pricing and return metrics for a Quantify package.
 * Promos automatically deactivate once `promoEndsAt` has passed (never reset).
 */
export function getEffectivePackagePricing(
  pkg: InvestmentPackage,
  nowMs: number = Date.now()
): EffectivePackagePricing {
  const originalPrice = Math.max(0, Number(pkg.price) || 0);
  const baseDailyProfit = Math.max(0, Number(pkg.dailyProfit) || 0);
  const durationDays = Math.max(1, Number(pkg.durationDays) || 30);

  const promoEndsAtMs = parseExpiryMs(pkg.promoEndsAt);
  const hasUnexpiredWindow = promoEndsAtMs === null || promoEndsAtMs > nowMs;

  const candidatePromoPrice =
    pkg.promoPrice !== undefined && pkg.promoPrice !== null && Number(pkg.promoPrice) > 0
      ? Number(pkg.promoPrice)
      : null;
  const candidateBonusProfit =
    pkg.promoBonusDailyProfit !== undefined &&
    pkg.promoBonusDailyProfit !== null &&
    Number(pkg.promoBonusDailyProfit) > 0
      ? Number(pkg.promoBonusDailyProfit)
      : 0;

  const hasAnyBenefit =
    (candidatePromoPrice !== null && candidatePromoPrice < originalPrice) ||
    candidateBonusProfit > 0 ||
    Boolean(pkg.promoLabel && pkg.promoLabel.trim().length > 0);

  const isPromoActive = Boolean(pkg.promoEnabled) && hasUnexpiredWindow && hasAnyBenefit;

  const hasPriceDiscount =
    isPromoActive && candidatePromoPrice !== null && candidatePromoPrice < originalPrice;
  const effectivePrice = hasPriceDiscount ? candidatePromoPrice! : originalPrice;
  const savingsAmount = hasPriceDiscount ? Number((originalPrice - effectivePrice).toFixed(2)) : 0;
  const savingsPercent =
    hasPriceDiscount && originalPrice > 0
      ? Math.round((savingsAmount / originalPrice) * 100)
      : 0;

  const promoBonusDailyProfit = isPromoActive ? candidateBonusProfit : 0;
  const hasProfitBonus = promoBonusDailyProfit > 0;
  const effectiveDailyProfit = Number((baseDailyProfit + promoBonusDailyProfit).toFixed(2));

  const baseTotalReturn = Number((baseDailyProfit * durationDays).toFixed(2));
  const totalReturn = Number((effectiveDailyProfit * durationDays).toFixed(2));
  const dailyRoiPercent =
    effectivePrice > 0 ? Number(((effectiveDailyProfit / effectivePrice) * 100).toFixed(1)) : 0;
  const totalRoiPercent =
    effectivePrice > 0 ? Math.round((totalReturn / effectivePrice) * 100) : 0;

  return {
    originalPrice,
    effectivePrice,
    hasPriceDiscount,
    savingsAmount,
    savingsPercent,
    baseDailyProfit,
    effectiveDailyProfit,
    promoBonusDailyProfit,
    hasProfitBonus,
    durationDays,
    totalReturn,
    baseTotalReturn,
    dailyRoiPercent,
    totalRoiPercent,
    isPromoActive,
    promoLabel: (pkg.promoLabel || 'Limited Offer').trim(),
    promoEndsAtMs: isPromoActive ? promoEndsAtMs : null,
    promoRemainingText: isPromoActive ? formatRemainingCountdown(promoEndsAtMs, nowMs) : null,
  };
}

/**
 * Evaluates real Firestore-backed allocation slot status.
 */
export function getPackageSlotStatus(pkg: InvestmentPackage): PackageSlotStatus {
  const maxSlots = Math.max(0, Math.floor(Number(pkg.maxSlots) || 0));
  const slotsClaimed = Math.max(0, Math.floor(Number(pkg.slotsClaimed) || 0));

  if (maxSlots <= 0) {
    return {
      hasCap: false,
      maxSlots: 0,
      slotsClaimed,
      remainingSlots: Infinity,
      fillPercent: 0,
      isSoldOut: false,
      isLowStock: false,
    };
  }

  const remainingSlots = Math.max(0, maxSlots - slotsClaimed);
  const fillPercent = Math.min(100, Math.round((slotsClaimed / maxSlots) * 100));
  const isSoldOut = remainingSlots === 0;
  const isLowStock = !isSoldOut && (remainingSlots <= 5 || remainingSlots / maxSlots <= 0.25);

  return {
    hasCap: true,
    maxSlots,
    slotsClaimed,
    remainingSlots,
    fillPercent,
    isSoldOut,
    isLowStock,
  };
}

/**
 * Builds an ethical, math-transparent next-tier upsell comparison for the purchase confirmation modal.
 * Only triggers when the Admin configured an `upsellPackageId` (or falls back to the immediate next higher
 * available tier only if explicitly requested via allowAutoNextTier).
 */
export function buildUpsellComparison(
  selectedPkg: InvestmentPackage,
  allPackages: InvestmentPackage[],
  nowMs: number = Date.now(),
  allowAutoNextTier: boolean = false
): UpsellComparison | null {
  const selectedPricing = getEffectivePackagePricing(selectedPkg, nowMs);
  let target: InvestmentPackage | undefined;

  if (selectedPkg.upsellPackageId) {
    target = allPackages.find(
      (p) => p.id === selectedPkg.upsellPackageId && p.id !== selectedPkg.id
    );
  } else if (allowAutoNextTier) {
    const sorted = [...allPackages].sort(
      (a, b) => getEffectivePackagePricing(a, nowMs).effectivePrice - getEffectivePackagePricing(b, nowMs).effectivePrice
    );
    target = sorted.find((p) => {
      if (p.id === selectedPkg.id) return false;
      const pPrice = getEffectivePackagePricing(p, nowMs).effectivePrice;
      const pSlot = getPackageSlotStatus(p);
      return pPrice > selectedPricing.effectivePrice && !pSlot.isSoldOut;
    });
  }

  if (!target) return null;

  const targetSlot = getPackageSlotStatus(target);
  if (targetSlot.isSoldOut) return null;

  const targetPricing = getEffectivePackagePricing(target, nowMs);
  const extraCapital = Number((targetPricing.effectivePrice - selectedPricing.effectivePrice).toFixed(2));
  const extraDailyProfit = Number(
    (targetPricing.effectiveDailyProfit - selectedPricing.effectiveDailyProfit).toFixed(2)
  );
  const extraTotalHarvest = Number((targetPricing.totalReturn - selectedPricing.totalReturn).toFixed(2));

  // Ethical guardrail: only suggest an upsell if it genuinely delivers higher daily profit & total harvest
  if (extraDailyProfit <= 0 || extraTotalHarvest <= 0) {
    return null;
  }

  const defaultPitch =
    extraCapital > 0
      ? `Add $${extraCapital.toFixed(0)} more to earn +$${extraDailyProfit.toFixed(2)} extra/day (+$${extraTotalHarvest.toFixed(0)} over ${targetPricing.durationDays} days).`
      : `Earn +$${extraDailyProfit.toFixed(2)} extra/day (+$${extraTotalHarvest.toFixed(0)} over ${targetPricing.durationDays} days).`;

  return {
    target,
    targetPricing,
    extraCapital,
    extraDailyProfit,
    extraTotalHarvest,
    pitch: selectedPkg.upsellPitch?.trim() || defaultPitch,
  };
}

/**
 * Resolves an admin-configured companion cross-sell package if available and not sold out.
 */
export function resolveCrossSellCompanion(
  sourcePkg: InvestmentPackage,
  allPackages: InvestmentPackage[],
  nowMs: number = Date.now()
): { companion: InvestmentPackage; pricing: EffectivePackagePricing; pitch: string } | null {
  if (!sourcePkg.crossSellPackageId) return null;
  const companion = allPackages.find(
    (p) => p.id === sourcePkg.crossSellPackageId && p.id !== sourcePkg.id
  );
  if (!companion) return null;

  const slotStatus = getPackageSlotStatus(companion);
  if (slotStatus.isSoldOut) return null;

  const pricing = getEffectivePackagePricing(companion, nowMs);
  const pitch =
    sourcePkg.crossSellPitch?.trim() ||
    `Pair with ${companion.name} for +$${pricing.effectiveDailyProfit.toFixed(2)}/day additional daily harvest.`;

  return { companion, pricing, pitch };
}

/**
 * Resolves whether the global admin campaign announcement is active and unexpired.
 */
export function getActiveCampaignAnnouncement(
  settings: QuantifySettings,
  nowMs: number = Date.now()
): { message: string; remainingText: string | null } | null {
  const message = settings?.campaignAnnouncement?.trim();
  if (!message) return null;
  const endsAtMs = parseExpiryMs(settings.campaignEndsAt);
  if (endsAtMs !== null && endsAtMs <= nowMs) return null;
  return {
    message,
    remainingText: formatRemainingCountdown(endsAtMs, nowMs),
  };
}
