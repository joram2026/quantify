import { UserAccount } from '../types';

export type ProfileSubPage =
  | 'menu'
  | 'personal'
  | 'referral'
  | 'vouchers'
  | 'pin'
  | 'withdrawal_address'
  | '2fa'
  | 'support'
  | 'mobile_app';

export interface SecurityCheckItem {
  id: 'personal' | 'pin' | 'withdrawal_address' | '2fa';
  label: string;
  description: string;
  completed: boolean;
  actionLabel: string;
  targetSubPage: ProfileSubPage;
}

export interface SecurityReadinessSummary {
  completedCount: number;
  totalCount: number;
  percentage: number;
  statusLabel: 'Protected' | 'Good Standing' | 'Action Needed';
  checks: SecurityCheckItem[];
  nextRecommended: SecurityCheckItem | null;
}

export interface ReferralEarningsSummary {
  milestoneEarnings: number;
  depositCommissionEarnings: number;
  grandTotal: number;
  l1Count: number;
  l2Count: number;
  totalNetworkCount: number;
  activeDepositorsCount: number;
}

export function normalizeProfileSubPage(page: string | null | undefined): ProfileSubPage {
  if (!page) return 'menu';
  if (page === 'referrals' || page === 'referral') return 'referral';
  if (page === 'settings' || page === 'profile') return 'personal';
  const valid: ProfileSubPage[] = [
    'menu',
    'personal',
    'referral',
    'vouchers',
    'pin',
    'withdrawal_address',
    '2fa',
    'support',
    'mobile_app',
  ];
  return valid.includes(page as ProfileSubPage) ? (page as ProfileSubPage) : 'menu';
}

export function validateBep20Address(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(address.trim());
}

export function maskBep20Address(address: string | undefined | null): string {
  if (!address) return '';
  const trimmed = address.trim();
  if (trimmed.length <= 12) return trimmed;
  return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
}

export function validateWalletPin(
  newPin: string,
  confirmPin: string
): { valid: boolean; error?: string } {
  if (!/^\d{4}$/.test(newPin)) {
    return {
      valid: false,
      error: 'PIN must be exactly 4 numerical digits (e.g., 1234).',
    };
  }
  if (newPin !== confirmPin) {
    return {
      valid: false,
      error: 'PIN confirmation does not match.',
    };
  }
  return { valid: true };
}

export function computeSecurityReadiness(
  profile: UserAccount | null,
  fallbackDisplayName = '',
  fallbackPhone = ''
): SecurityReadinessSummary {
  const hasPersonal = Boolean(
    (profile?.displayName || fallbackDisplayName).trim() &&
      (profile?.phone || (profile as any)?.phoneNumber || fallbackPhone).trim()
  );
  const hasPin = Boolean(profile?.walletPassword);
  const hasBep20 = Boolean(profile?.bep20WithdrawalAddress);
  const has2fa = Boolean(profile?.twoFactorEnabled);

  const checks: SecurityCheckItem[] = [
    {
      id: 'personal',
      label: 'Profile & Contact',
      description: 'Display name, phone number, and country',
      completed: hasPersonal,
      actionLabel: 'Complete profile',
      targetSubPage: 'personal',
    },
    {
      id: 'pin',
      label: 'Wallet Security PIN',
      description: '4-digit passcode for withdrawals & transfers',
      completed: hasPin,
      actionLabel: 'Set 4-digit PIN',
      targetSubPage: 'pin',
    },
    {
      id: 'withdrawal_address',
      label: 'BEP20 Payout Wallet',
      description: 'Bound USDT BNB Smart Chain address',
      completed: hasBep20,
      actionLabel: 'Bind BEP20 address',
      targetSubPage: 'withdrawal_address',
    },
    {
      id: '2fa',
      label: 'Google Authenticator',
      description: '6-digit dynamic 2FA code protection',
      completed: has2fa,
      actionLabel: 'Enable 2FA',
      targetSubPage: '2fa',
    },
  ];

  const completedCount = checks.filter((c) => c.completed).length;
  const totalCount = checks.length;
  const percentage = Math.round((completedCount / totalCount) * 100);
  const statusLabel: SecurityReadinessSummary['statusLabel'] =
    completedCount === totalCount
      ? 'Protected'
      : completedCount >= 2
      ? 'Good Standing'
      : 'Action Needed';

  const nextRecommended = checks.find((c) => !c.completed) || null;

  return {
    completedCount,
    totalCount,
    percentage,
    statusLabel,
    checks,
    nextRecommended,
  };
}

export function computeReferralSummary(
  referredUsers: Array<{ hasMadeFirstDeposit?: boolean }>,
  level2ReferredUsers: Array<{ hasMadeFirstDeposit?: boolean }>,
  firstDepositCommissions: Array<{ amount?: number }>
): ReferralEarningsSummary {
  let milestoneEarnings = 0;
  for (let i = 1; i <= referredUsers.length; i++) {
    if (i >= 40) milestoneEarnings += 0.4;
    else if (i >= 20) milestoneEarnings += 0.3;
    else if (i >= 7) milestoneEarnings += 0.2;
    else milestoneEarnings += 0.1;
  }

  const depositCommissionEarnings = firstDepositCommissions.reduce(
    (sum, tx) => sum + (Number(tx.amount) || 0),
    0
  );

  const l1Count = referredUsers.length;
  const l2Count = level2ReferredUsers.length;
  const activeDepositorsCount =
    referredUsers.filter((u) => u.hasMadeFirstDeposit).length +
    level2ReferredUsers.filter((u) => u.hasMadeFirstDeposit).length;

  return {
    milestoneEarnings: Number(milestoneEarnings.toFixed(2)),
    depositCommissionEarnings: Number(depositCommissionEarnings.toFixed(2)),
    grandTotal: Number((milestoneEarnings + depositCommissionEarnings).toFixed(2)),
    l1Count,
    l2Count,
    totalNetworkCount: l1Count + l2Count,
    activeDepositorsCount,
  };
}
