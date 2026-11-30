import test from 'node:test';
import assert from 'node:assert/strict';
import { InvestmentPackage, QuantifySettings } from '../types';
import {
  getEffectivePackagePricing,
  getPackageSlotStatus,
  buildUpsellComparison,
  resolveCrossSellCompanion,
  getActiveCampaignAnnouncement,
  formatRemainingCountdown,
} from './packageGrowth';

const NOW = Date.UTC(2026, 10, 20, 12, 0, 0); // 2026-11-20T12:00:00Z

function makePkg(overrides: Partial<InvestmentPackage> = {}): InvestmentPackage {
  return {
    id: 'pkg-kal',
    name: 'KAL',
    price: 10,
    dailyProfit: 2,
    durationDays: 30,
    ...overrides,
  };
}

test('getEffectivePackagePricing activates promo when enabled and unexpired, and expires cleanly after promoEndsAt', () => {
  const futureIso = new Date(NOW + 5 * 3600 * 1000 + 30 * 60 * 1000).toISOString();
  const pastIso = new Date(NOW - 60 * 1000).toISOString();

  const activePromoPkg = makePkg({
    price: 100,
    dailyProfit: 10,
    durationDays: 30,
    promoEnabled: true,
    promoLabel: 'Weekend Tranche',
    promoPrice: 80,
    promoBonusDailyProfit: 2,
    promoEndsAt: futureIso,
  });

  const active = getEffectivePackagePricing(activePromoPkg, NOW);
  assert.equal(active.isPromoActive, true);
  assert.equal(active.effectivePrice, 80);
  assert.equal(active.hasPriceDiscount, true);
  assert.equal(active.savingsAmount, 20);
  assert.equal(active.savingsPercent, 20);
  assert.equal(active.effectiveDailyProfit, 12);
  assert.equal(active.totalReturn, 360);
  assert.equal(active.promoRemainingText, '5h 30m');

  const expiredPromoPkg = makePkg({
    ...activePromoPkg,
    promoEndsAt: pastIso,
  });
  const expired = getEffectivePackagePricing(expiredPromoPkg, NOW);
  assert.equal(expired.isPromoActive, false);
  assert.equal(expired.effectivePrice, 100);
  assert.equal(expired.hasPriceDiscount, false);
  assert.equal(expired.effectiveDailyProfit, 10);
  assert.equal(expired.promoRemainingText, null);
});

test('getPackageSlotStatus tracks real remaining capacity, low stock threshold, and sold-out lock', () => {
  const unlimited = getPackageSlotStatus(makePkg({ maxSlots: 0, slotsClaimed: 12 }));
  assert.equal(unlimited.hasCap, false);
  assert.equal(unlimited.isSoldOut, false);

  const open = getPackageSlotStatus(makePkg({ maxSlots: 50, slotsClaimed: 10 }));
  assert.equal(open.hasCap, true);
  assert.equal(open.remainingSlots, 40);
  assert.equal(open.fillPercent, 20);
  assert.equal(open.isLowStock, false);
  assert.equal(open.isSoldOut, false);

  const low = getPackageSlotStatus(makePkg({ maxSlots: 20, slotsClaimed: 17 }));
  assert.equal(low.remainingSlots, 3);
  assert.equal(low.isLowStock, true);
  assert.equal(low.isSoldOut, false);

  const full = getPackageSlotStatus(makePkg({ maxSlots: 20, slotsClaimed: 20 }));
  assert.equal(full.remainingSlots, 0);
  assert.equal(full.isSoldOut, true);
  assert.equal(full.isLowStock, false);
});

test('buildUpsellComparison calculates transparent extra capital and extra harvest, and respects sold-out targets', () => {
  const starter = makePkg({ id: 'kal', name: 'KAL', price: 10, dailyProfit: 2, durationDays: 30, upsellPackageId: 'vip1' });
  const vip1 = makePkg({ id: 'vip1', name: 'VIP 1', price: 50, dailyProfit: 10, durationDays: 30, maxSlots: 50, slotsClaimed: 10 });
  const soldOutVip = makePkg({ id: 'vip2', name: 'VIP 2', price: 100, dailyProfit: 25, durationDays: 30, maxSlots: 10, slotsClaimed: 10 });

  const comparison = buildUpsellComparison(starter, [starter, vip1, soldOutVip], NOW);
  assert.ok(comparison);
  assert.equal(comparison.target.id, 'vip1');
  assert.equal(comparison.extraCapital, 40);
  assert.equal(comparison.extraDailyProfit, 8);
  assert.equal(comparison.extraTotalHarvest, 240);

  // If upsell target is sold out, return null ethically
  const starterToSoldOut = makePkg({ ...starter, upsellPackageId: 'vip2' });
  assert.equal(buildUpsellComparison(starterToSoldOut, [starterToSoldOut, vip1, soldOutVip], NOW), null);
});

test('resolveCrossSellCompanion returns configured available companion package', () => {
  const kal = makePkg({ id: 'kal', name: 'KAL', price: 10, dailyProfit: 2, crossSellPackageId: 'vip1' });
  const vip1 = makePkg({ id: 'vip1', name: 'VIP 1', price: 50, dailyProfit: 10 });

  const companion = resolveCrossSellCompanion(kal, [kal, vip1], NOW);
  assert.ok(companion);
  assert.equal(companion.companion.name, 'VIP 1');
  assert.match(companion.pitch, /VIP 1/);
});

test('getActiveCampaignAnnouncement honors real expiry and formatRemainingCountdown handles days/hours/minutes', () => {
  assert.equal(formatRemainingCountdown(NOW + 2 * 86400 * 1000 + 4 * 3600 * 1000, NOW), '2d 04h');
  assert.equal(formatRemainingCountdown(NOW + 14 * 60 * 1000 + 9 * 1000, NOW), '14m 09s');
  assert.equal(formatRemainingCountdown(NOW - 1000, NOW), null);

  const activeSettings: QuantifySettings = {
    unlockHour: 14,
    unlockMinute: 0,
    timezone: 'Africa/Nairobi',
    timezoneLabel: 'EAT',
    campaignAnnouncement: 'Q4 Allocation Bonus Open',
    campaignEndsAt: new Date(NOW + 3600 * 1000).toISOString(),
  };
  const announcement = getActiveCampaignAnnouncement(activeSettings, NOW);
  assert.ok(announcement);
  assert.equal(announcement.message, 'Q4 Allocation Bonus Open');
  assert.equal(announcement.remainingText, '1h 00m');

  const expiredAnnouncement = getActiveCampaignAnnouncement(
    { ...activeSettings, campaignEndsAt: new Date(NOW - 5000).toISOString() },
    NOW
  );
  assert.equal(expiredAnnouncement, null);
});
