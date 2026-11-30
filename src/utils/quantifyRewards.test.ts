import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getActiveYieldBoost,
  mergeYieldBoost,
  calculateBoostedDailyProfit,
  calculateVoucherDiscount,
  getUsableDiscountVouchersForPackage,
  calculateDepositBonusAmount,
  getActiveQuantifySummary,
} from './quantifyRewards';
import { ActiveDiscountVoucher, ActiveYieldBoost, UserInvestmentPackage } from '../types';

test('getActiveYieldBoost and mergeYieldBoost stack duration and retain highest boost percent', () => {
  const now = Date.UTC(2026, 10, 24, 12, 0, 0);
  const first = mergeYieldBoost(null, 15, 7, 'BOOST15', '+15% Daily Yield Boost', now);
  const status1 = getActiveYieldBoost(first, now);

  assert.equal(status1.active, true);
  assert.equal(status1.bonusPercent, 15);
  assert.equal(status1.remainingText, '7d 0h left');

  // Stack a smaller % boost for 3 more days -> should extend to 10 days and keep 15%
  const stacked = mergeYieldBoost(first, 10, 3, 'BOOST10', '+10% Boost', now);
  const status2 = getActiveYieldBoost(stacked, now);
  assert.equal(status2.active, true);
  assert.equal(status2.bonusPercent, 15);
  assert.equal(status2.remainingText, '10d 0h left');

  // Expired check
  const afterExpiry = now + 11 * 24 * 60 * 60 * 1000;
  assert.equal(getActiveYieldBoost(stacked, afterExpiry).active, false);
});

test('calculateBoostedDailyProfit applies active boost with exact 2-decimal precision', () => {
  const now = Date.UTC(2026, 10, 24, 12, 0, 0);
  const boost: ActiveYieldBoost = {
    bonusPercent: 15,
    expiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
    sourceCode: 'BOOST15',
  };

  const boosted = calculateBoostedDailyProfit(4.0, boost, now);
  assert.equal(boosted.isBoosted, true);
  assert.equal(boosted.baseProfit, 4.0);
  assert.equal(boosted.bonusAmount, 0.6);
  assert.equal(boosted.totalProfit, 4.6);

  const expired = calculateBoostedDailyProfit(4.0, boost, now + 48 * 60 * 60 * 1000);
  assert.equal(expired.isBoosted, false);
  assert.equal(expired.totalProfit, 4.0);
});

test('calculateVoucherDiscount handles percent mode, cap, fixed mode, min package price, and clamping', () => {
  const now = Date.UTC(2026, 10, 24, 12, 0, 0);

  const pctVoucher: ActiveDiscountVoucher = {
    id: 'v1',
    code: 'QUANT20',
    title: '20% Off Package',
    discountMode: 'percent',
    value: 20,
    minPackagePrice: 50,
    maxDiscountAmount: 25,
  };

  // Below minPackagePrice
  const ineligible = calculateVoucherDiscount(25, pctVoucher, now);
  assert.equal(ineligible.discountAmount, 0);
  assert.equal(ineligible.finalPrice, 25);
  assert.equal(ineligible.appliedVoucher, null);

  // Within range, uncapped
  const normal = calculateVoucherDiscount(100, pctVoucher, now);
  assert.equal(normal.discountAmount, 20);
  assert.equal(normal.finalPrice, 80);

  // Capped at maxDiscountAmount ($25)
  const capped = calculateVoucherDiscount(300, pctVoucher, now);
  assert.equal(capped.discountAmount, 25);
  assert.equal(capped.finalPrice, 275);

  // Fixed voucher clamped at package price
  const fixedVoucher: ActiveDiscountVoucher = {
    id: 'v2',
    code: 'SAVE30',
    title: '$30 Off Package',
    discountMode: 'fixed',
    value: 30,
  };
  const clamped = calculateVoucherDiscount(20, fixedVoucher, now);
  assert.equal(clamped.discountAmount, 20);
  assert.equal(clamped.finalPrice, 0);
});

test('getUsableDiscountVouchersForPackage filters expired vouchers and sorts by largest savings', () => {
  const now = Date.UTC(2026, 10, 24, 12, 0, 0);
  const vouchers: ActiveDiscountVoucher[] = [
    { id: '1', code: 'SMALL5', title: '$5 Off', discountMode: 'fixed', value: 5 },
    {
      id: '2',
      code: 'EXPIRED50',
      title: '50% Off',
      discountMode: 'percent',
      value: 50,
      expiresAt: new Date(now - 1000).toISOString(),
    },
    { id: '3', code: 'BIG20', title: '20% Off', discountMode: 'percent', value: 20 },
  ];

  const usable = getUsableDiscountVouchersForPackage(vouchers, 100, now);
  assert.equal(usable.length, 2);
  assert.equal(usable[0].voucher.code, 'BIG20');
  assert.equal(usable[0].discountAmount, 20);
  assert.equal(usable[1].voucher.code, 'SMALL5');
});

test('calculateDepositBonusAmount honors minimum deposit threshold and max cap', () => {
  const now = Date.UTC(2026, 10, 24, 12, 0, 0);
  const bonus = {
    id: 'db1',
    code: 'MATCH25',
    title: '25% Deposit Match',
    bonusPercent: 25,
    minDepositAmount: 50,
    maxBonusAmount: 40,
  };

  assert.equal(calculateDepositBonusAmount(20, bonus, now).eligible, false);
  const ok = calculateDepositBonusAmount(100, bonus, now);
  assert.equal(ok.eligible, true);
  assert.equal(ok.bonusAmount, 25);

  const capped = calculateDepositBonusAmount(500, bonus, now);
  assert.equal(capped.bonusAmount, 40);
});

test('getActiveQuantifySummary sums active contract capital and boosted daily yield accurately', () => {
  const now = Date.UTC(2026, 10, 24, 12, 0, 0);
  const pkgs: UserInvestmentPackage[] = [
    {
      id: 'p1',
      userId: 'u1',
      userEmail: 'a@b.com',
      packageId: 'starter',
      packageName: 'Starter',
      price: 50,
      dailyProfit: 2.5,
      durationDays: 30,
      daysQuantified: 5,
      totalProfitClaimed: 12.5,
      status: 'ACTIVE',
    },
    {
      id: 'p2',
      userId: 'u1',
      userEmail: 'a@b.com',
      packageId: 'trial',
      packageName: '5-Day Trial',
      price: 0,
      dailyProfit: 1.5,
      durationDays: 5,
      daysQuantified: 1,
      totalProfitClaimed: 1.5,
      isTrial: true,
      status: 'ACTIVE',
    },
    {
      id: 'p3',
      userId: 'u1',
      userEmail: 'a@b.com',
      packageId: 'done',
      packageName: 'Done',
      price: 100,
      dailyProfit: 5,
      durationDays: 10,
      daysQuantified: 10,
      totalProfitClaimed: 50,
      status: 'COMPLETED',
    },
  ];
  const boost: ActiveYieldBoost = {
    bonusPercent: 10,
    expiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
  };

  const summary = getActiveQuantifySummary(pkgs, boost, now);
  assert.equal(summary.activeCount, 2);
  assert.equal(summary.activeCapital, 50);
  assert.equal(summary.dailyBaseYield, 4);
  assert.equal(summary.dailyBoostedYield, 4.4);
  assert.equal(summary.bonusPercent, 10);
});
