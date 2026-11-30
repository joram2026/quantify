import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeProfileSubPage,
  validateBep20Address,
  maskBep20Address,
  validateWalletPin,
  computeSecurityReadiness,
  computeReferralSummary,
} from './profileSecurity';

test('normalizeProfileSubPage maps legacy aliases and falls back to menu', () => {
  assert.equal(normalizeProfileSubPage('referrals'), 'referral');
  assert.equal(normalizeProfileSubPage('settings'), 'personal');
  assert.equal(normalizeProfileSubPage('profile'), 'personal');
  assert.equal(normalizeProfileSubPage('withdrawal_address'), 'withdrawal_address');
  assert.equal(normalizeProfileSubPage('unknown_page'), 'menu');
  assert.equal(normalizeProfileSubPage(null), 'menu');
});

test('validateBep20Address and maskBep20Address validate strict 42-char hex addresses', () => {
  const validAddr = '0x71C7656EC7ab88b098defB751B7401B5f6d8976F';
  assert.equal(validateBep20Address(validAddr), true);
  assert.equal(validateBep20Address('0x12345'), false);
  assert.equal(validateBep20Address('T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb'), false);
  assert.equal(maskBep20Address(validAddr), '0x71C7...976F');
});

test('validateWalletPin enforces 4 numeric digits and confirmation match', () => {
  assert.deepEqual(validateWalletPin('1234', '1234'), { valid: true });
  assert.equal(validateWalletPin('123', '123').valid, false);
  assert.equal(validateWalletPin('12ab', '12ab').valid, false);
  assert.equal(validateWalletPin('1234', '5678').valid, false);
});

test('computeSecurityReadiness tracks real protections and recommends next incomplete step', () => {
  const partial = computeSecurityReadiness({
    uid: 'u1',
    email: 'trader@example.com',
    displayName: 'John Trader',
    phone: '+254700111222',
    role: 'user',
    balance: 100,
    withdrawalEnabled: true,
    walletPassword: '1234',
  } as any);

  assert.equal(partial.completedCount, 2);
  assert.equal(partial.totalCount, 4);
  assert.equal(partial.percentage, 50);
  assert.equal(partial.statusLabel, 'Good Standing');
  assert.equal(partial.nextRecommended?.id, 'withdrawal_address');

  const full = computeSecurityReadiness({
    uid: 'u1',
    email: 'trader@example.com',
    displayName: 'John Trader',
    phone: '+254700111222',
    role: 'user',
    balance: 100,
    withdrawalEnabled: true,
    walletPassword: '1234',
    bep20WithdrawalAddress: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
    twoFactorEnabled: true,
  } as any);

  assert.equal(full.completedCount, 4);
  assert.equal(full.percentage, 100);
  assert.equal(full.statusLabel, 'Protected');
  assert.equal(full.nextRecommended, null);
});

test('computeReferralSummary computes tiered milestone earnings and deposit commissions accurately', () => {
  // 8 direct referrals: 1..6 @ 0.10 = 0.60, 7..8 @ 0.20 = 0.40 => 1.00
  const l1 = Array.from({ length: 8 }, (_, idx) => ({
    hasMadeFirstDeposit: idx < 3,
  }));
  const l2 = [{ hasMadeFirstDeposit: true }, { hasMadeFirstDeposit: false }];
  const commissions = [{ amount: 5.5 }, { amount: 2.25 }];

  const summary = computeReferralSummary(l1, l2, commissions);
  assert.equal(summary.milestoneEarnings, 1.0);
  assert.equal(summary.depositCommissionEarnings, 7.75);
  assert.equal(summary.grandTotal, 8.75);
  assert.equal(summary.l1Count, 8);
  assert.equal(summary.l2Count, 2);
  assert.equal(summary.totalNetworkCount, 10);
  assert.equal(summary.activeDepositorsCount, 4);
});
