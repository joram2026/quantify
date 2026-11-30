import { Transaction } from '../types';

export type LedgerCategory =
  | 'all'
  | 'quantify'
  | 'deposits'
  | 'withdrawals'
  | 'transfers'
  | 'rewards'
  | 'trading';

export type LedgerStatusFilter = 'all' | 'completed' | 'pending' | 'failed';
export type LedgerTimeframe = '7d' | '30d' | 'all';

export interface ResolvedTxMeta {
  label: string;
  category: Exclude<LedgerCategory, 'all'>;
  categoryLabel: string;
  isCredit: boolean | null;
  assetSymbol: string;
}

export interface ResolvedTxStatus {
  bucket: Exclude<LedgerStatusFilter, 'all'>;
  label: string;
}

export interface LedgerMetrics {
  totalInflow: number;
  totalOutflow: number;
  netCashflow: number;
  pendingCount: number;
  pendingAmount: number;
  completedCount: number;
  failedCount: number;
  inflowSharePercent: number;
}

export interface LedgerDateGroup {
  dateKey: string;
  heading: string;
  items: Transaction[];
  dailyNet: number;
}

/**
 * Normalizes Firestore Timestamp, Date, ISO string, or epoch ms/seconds into epoch milliseconds.
 */
export function getTransactionTimestampMs(timestamp: any): number {
  if (!timestamp) return 0;
  if (typeof timestamp === 'number') {
    return timestamp < 1e12 ? timestamp * 1000 : timestamp;
  }
  if (typeof timestamp?.toMillis === 'function') {
    return timestamp.toMillis();
  }
  if (typeof timestamp?.seconds === 'number') {
    return timestamp.seconds * 1000 + Math.floor((timestamp.nanoseconds || 0) / 1e6);
  }
  if (timestamp instanceof Date) {
    return timestamp.getTime();
  }
  const parsed = Date.parse(String(timestamp));
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Classifies any Akuna Capital transaction into a clean display label, category, and credit/debit direction.
 */
export function resolveTransactionMeta(tx: Transaction): ResolvedTxMeta {
  const type = String(tx.type || '').trim();
  const lowerType = type.toLowerCase();
  const title = (tx.title || '').toLowerCase();
  const notes = (tx.paymentMessage || '').toLowerCase();
  const assetSymbol = (tx.coinSymbol || 'USDT').toUpperCase();

  // 1. Quantify Package Purchases & Daily Yield Settlements
  if (lowerType === 'quantify_profit' || title.includes('quantify yield') || title.includes('daily quantify')) {
    return {
      label: tx.title || 'Daily Quantify Yield',
      category: 'quantify',
      categoryLabel: 'Quantify',
      isCredit: true,
      assetSymbol,
    };
  }

  if (lowerType === 'package_purchase' || title.includes('package purchase') || title.includes('vip package')) {
    return {
      label: tx.title || 'Quantify Package Subscription',
      category: 'quantify',
      categoryLabel: 'Quantify',
      isCredit: false,
      assetSymbol,
    };
  }

  // 2. Auto Bot Trades (also grouped under Quantify/Algo)
  if (
    type === 'Auto Bot trade' ||
    lowerType === 'bot_harvest' ||
    lowerType === 'bot_trade' ||
    lowerType === 'bot' ||
    lowerType.includes('bot') ||
    title.includes('bot')
  ) {
    const isCredit =
      tx.isCredit !== undefined && tx.isCredit !== null
        ? tx.isCredit
        : (tx as any)?.isWin !== undefined
          ? Boolean((tx as any).isWin)
          : String(tx.status || '').toUpperCase() === 'WIN' ||
            notes.includes('profit') ||
            notes.includes('harvest') ||
            notes.includes('stopped') ||
            notes.includes('returned');

    return {
      label: tx.title || (isCredit ? 'Algo Yield Harvest' : 'Algo Capital Allocation'),
      category: 'quantify',
      categoryLabel: 'Quantify',
      isCredit: Boolean(isCredit),
      assetSymbol,
    };
  }

  // 3. Vouchers, Welcome & Referral Rewards
  if (
    lowerType === 'voucher_reward' ||
    lowerType === 'voucher' ||
    lowerType === 'promo_voucher' ||
    lowerType.includes('voucher') ||
    title.includes('voucher') ||
    lowerType === 'welcome_bonus' ||
    lowerType === 'referral_reward' ||
    lowerType === 'first_deposit_commission'
  ) {
    const fallbackLabel =
      lowerType === 'welcome_bonus'
        ? 'Welcome Bonus'
        : lowerType === 'referral_reward' || lowerType === 'first_deposit_commission'
          ? 'Referral Commission'
          : 'Promo Voucher Credit';

    return {
      label: tx.title || fallbackLabel,
      category: 'rewards',
      categoryLabel: 'Rewards',
      isCredit: true,
      assetSymbol,
    };
  }

  // 4. Deposits
  if (lowerType.startsWith('deposit')) {
    const isP2P = lowerType === 'deposit_p2p';
    return {
      label: tx.title || (isP2P ? 'P2P Local Deposit' : tx.network ? `${assetSymbol} Deposit (${tx.network})` : `${assetSymbol} Deposit`),
      category: 'deposits',
      categoryLabel: isP2P ? 'P2P Deposit' : 'Deposit',
      isCredit: true,
      assetSymbol,
    };
  }

  // 5. Withdrawals
  if (lowerType.startsWith('withdraw')) {
    const isP2P = lowerType === 'withdraw_p2p';
    return {
      label: tx.title || (isP2P ? 'P2P Withdrawal' : tx.network ? `${assetSymbol} Withdrawal (${tx.network})` : `${assetSymbol} Withdrawal`),
      category: 'withdrawals',
      categoryLabel: isP2P ? 'P2P Withdrawal' : 'Withdrawal',
      isCredit: false,
      assetSymbol,
    };
  }

  // 6. Internal & Trade Account Transfers
  const isTradeTransferIn =
    lowerType === 'trade_balance_transfer_in' ||
    lowerType === 'trade_transfer_in' ||
    lowerType === 'transfer_in' ||
    notes.includes('wallet balance to trade balance') ||
    notes.includes('into your trade balance') ||
    (lowerType.includes('transfer') && lowerType.includes('in') && !lowerType.includes('internal'));

  const isTradeTransferOut =
    lowerType === 'trade_balance_transfer_out' ||
    lowerType === 'trade_transfer_out' ||
    lowerType === 'transfer_out' ||
    notes.includes('trade balance to wallet balance') ||
    notes.includes('trade balance back to wallet') ||
    (lowerType.includes('transfer') && lowerType.includes('out') && !lowerType.includes('internal'));

  if (isTradeTransferIn) {
    const cleanTitle =
      tx.title &&
      !title.includes('signal') &&
      !title.includes('copy trade transfer') &&
      !title.includes('bot')
        ? tx.title
        : 'Transfer to Trade Account';
    return {
      label: cleanTitle,
      category: 'transfers',
      categoryLabel: 'Transfer',
      isCredit: true,
      assetSymbol,
    };
  }

  if (isTradeTransferOut) {
    const cleanTitle =
      tx.title &&
      !title.includes('signal') &&
      !title.includes('copy trade transfer') &&
      !title.includes('bot')
        ? tx.title
        : 'Transfer to Main Wallet';
    return {
      label: cleanTitle,
      category: 'transfers',
      categoryLabel: 'Transfer',
      isCredit: false,
      assetSymbol,
    };
  }

  if (lowerType === 'internal_send') {
    return {
      label: tx.title || 'Internal Transfer Sent',
      category: 'transfers',
      categoryLabel: 'Transfer',
      isCredit: false,
      assetSymbol,
    };
  }

  if (lowerType === 'internal_receive') {
    return {
      label: tx.title || 'Internal Transfer Received',
      category: 'transfers',
      categoryLabel: 'Transfer',
      isCredit: true,
      assetSymbol,
    };
  }

  // 7. Swaps, Spot Trades, Signals & Copy Trades
  if (lowerType === 'swap_crypto') {
    return {
      label: tx.title || 'Asset Swap & Convert',
      category: 'trading',
      categoryLabel: 'Swap',
      isCredit: null,
      assetSymbol,
    };
  }

  if (lowerType === 'buy_crypto') {
    return {
      label: tx.title || `Buy ${assetSymbol}`,
      category: 'trading',
      categoryLabel: 'Spot Buy',
      isCredit: false,
      assetSymbol,
    };
  }

  if (lowerType === 'sell_crypto') {
    return {
      label: tx.title || `Sell ${assetSymbol}`,
      category: 'trading',
      categoryLabel: 'Spot Sell',
      isCredit: true,
      assetSymbol,
    };
  }

  if (
    lowerType === 'copy_trade_upgrade' ||
    title.includes('upgrade') ||
    title.includes('rollover') ||
    notes.includes('upgraded copy')
  ) {
    return {
      label: tx.title || 'Contract Upgrade',
      category: 'trading',
      categoryLabel: 'Copy Trade',
      isCredit: null,
      assetSymbol,
    };
  }

  if (
    lowerType === 'invested' ||
    lowerType === 'investment_earning' ||
    lowerType === 'copy_trade_payout' ||
    lowerType.includes('copy_trade')
  ) {
    const isEarning = lowerType === 'investment_earning' || lowerType === 'copy_trade_payout';
    return {
      label: tx.title || (isEarning ? 'Signal Profit Payout' : 'Signal Trade Allocation'),
      category: 'trading',
      categoryLabel: 'Signal Trade',
      isCredit: isEarning,
      assetSymbol,
    };
  }

  // 8. Generic Fallback
  const fallbackCredit =
    tx.isCredit === true || lowerType.startsWith('deposit') || lowerType.includes('reward');
  return {
    label: tx.title || (fallbackCredit ? 'Account Credit' : 'Account Debit'),
    category: fallbackCredit ? 'deposits' : 'withdrawals',
    categoryLabel: fallbackCredit ? 'Credit' : 'Debit',
    isCredit: fallbackCredit,
    assetSymbol,
  };
}

/**
 * Resolves the normalized status bucket and human-readable label for a transaction.
 */
export function resolveTransactionStatus(tx: Transaction, nowMs: number = Date.now()): ResolvedTxStatus {
  const raw = String(tx.status || '').toUpperCase().trim();
  const isNowpaymentsExpired =
    tx.gateway === 'nowpayments' &&
    raw === 'PENDING APPROVAL' &&
    (tx.gatewayStatus === 'expired' ||
      tx.gatewayStatus === 'failed' ||
      (typeof tx.expiresAtMs === 'number' && tx.expiresAtMs > 0 && tx.expiresAtMs < nowMs));

  if (raw === 'APPROVED' || raw === 'COMPLETED' || raw === 'SUCCESS' || raw === 'WIN') {
    return { bucket: 'completed', label: 'Completed' };
  }

  if (
    raw === 'FAILED' ||
    raw === 'DECLINED' ||
    raw === 'REJECTED' ||
    raw === 'EXPIRED' ||
    raw === 'CANCELLED' ||
    raw === 'LOSS' ||
    isNowpaymentsExpired
  ) {
    let label = 'Failed';
    if (raw === 'DECLINED' || raw === 'REJECTED') label = 'Declined';
    else if (raw === 'EXPIRED' || isNowpaymentsExpired) label = 'Expired';
    else if (raw === 'CANCELLED') label = 'Cancelled';
    return { bucket: 'failed', label };
  }

  return { bucket: 'pending', label: 'Pending' };
}

/**
 * Filters transactions by timeframe, category, status, and free-text query.
 */
export function filterTransactions(
  transactions: Transaction[],
  options: {
    category: LedgerCategory;
    status: LedgerStatusFilter;
    timeframe: LedgerTimeframe;
    searchQuery: string;
    nowMs?: number;
  }
): Transaction[] {
  const nowMs = options.nowMs ?? Date.now();
  const q = options.searchQuery.trim().toLowerCase();

  let cutoffMs = 0;
  if (options.timeframe === '7d') {
    cutoffMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  } else if (options.timeframe === '30d') {
    cutoffMs = nowMs - 30 * 24 * 60 * 60 * 1000;
  }

  return transactions.filter((tx) => {
    if (cutoffMs > 0) {
      const txMs = getTransactionTimestampMs(tx.createdAt);
      if (txMs > 0 && txMs < cutoffMs) return false;
    }

    const meta = resolveTransactionMeta(tx);
    if (options.category !== 'all' && meta.category !== options.category) {
      return false;
    }

    const statusInfo = resolveTransactionStatus(tx, nowMs);
    if (options.status !== 'all' && statusInfo.bucket !== options.status) {
      return false;
    }

    if (q) {
      const haystack = [
        tx.id,
        meta.label,
        meta.categoryLabel,
        tx.network,
        tx.address,
        tx.merchantName,
        tx.paymentMessage,
        tx.txHash,
        statusInfo.label,
        String(tx.amount ?? ''),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

/**
 * Computes inflow, outflow, net cashflow, pending totals, and proportion bar share.
 */
export function computeLedgerMetrics(
  transactions: Transaction[],
  nowMs: number = Date.now()
): LedgerMetrics {
  let totalInflow = 0;
  let totalOutflow = 0;
  let pendingCount = 0;
  let pendingAmount = 0;
  let completedCount = 0;
  let failedCount = 0;

  transactions.forEach((tx) => {
    const meta = resolveTransactionMeta(tx);
    const statusInfo = resolveTransactionStatus(tx, nowMs);
    const amt = Number(tx.amount) || 0;

    if (statusInfo.bucket === 'completed') {
      completedCount += 1;
      if (meta.isCredit === true) {
        totalInflow += amt;
      } else if (meta.isCredit === false) {
        totalOutflow += amt;
      }
    } else if (statusInfo.bucket === 'pending') {
      pendingCount += 1;
      pendingAmount += amt;
    } else {
      failedCount += 1;
    }
  });

  const grossFlow = totalInflow + totalOutflow;
  const inflowSharePercent = grossFlow > 0 ? Math.round((totalInflow / grossFlow) * 100) : 50;

  return {
    totalInflow,
    totalOutflow,
    netCashflow: totalInflow - totalOutflow,
    pendingCount,
    pendingAmount,
    completedCount,
    failedCount,
    inflowSharePercent,
  };
}

/**
 * Groups sorted transactions into calendar-day buckets (Today, Yesterday, or formatted date)
 * along with each day's net settled delta.
 */
export function groupTransactionsByDate(
  transactions: Transaction[],
  nowMs: number = Date.now()
): LedgerDateGroup[] {
  const nowDate = new Date(nowMs);
  const todayKey = toLocalDateKey(nowDate);
  const yesterdayDate = new Date(nowMs - 24 * 60 * 60 * 1000);
  const yesterdayKey = toLocalDateKey(yesterdayDate);

  const map = new Map<string, LedgerDateGroup>();

  transactions.forEach((tx) => {
    const ms = getTransactionTimestampMs(tx.createdAt);
    const d = ms > 0 ? new Date(ms) : nowDate;
    const key = toLocalDateKey(d);

    let heading: string;
    if (key === todayKey) {
      heading = 'Today';
    } else if (key === yesterdayKey) {
      heading = 'Yesterday';
    } else {
      heading = d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }

    if (!map.has(key)) {
      map.set(key, {
        dateKey: key,
        heading,
        items: [],
        dailyNet: 0,
      });
    }

    const group = map.get(key)!;
    group.items.push(tx);

    const meta = resolveTransactionMeta(tx);
    const statusInfo = resolveTransactionStatus(tx, nowMs);
    if (statusInfo.bucket === 'completed') {
      const amt = Number(tx.amount) || 0;
      if (meta.isCredit === true) group.dailyNet += amt;
      else if (meta.isCredit === false) group.dailyNet -= amt;
    }
  });

  return Array.from(map.values());
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Escapes CSV values safely and produces a clean downloadable account statement CSV.
 */
export function buildTransactionsCsv(transactions: Transaction[], nowMs: number = Date.now()): string {
  const escapeCsv = (val: unknown) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const headers = [
    'Date',
    'Reference ID',
    'Description',
    'Category',
    'Direction',
    'Amount (USDT)',
    'Fee (USDT)',
    'Status',
    'Network',
    'Notes',
  ];

  const rows = transactions.map((tx) => {
    const meta = resolveTransactionMeta(tx);
    const statusInfo = resolveTransactionStatus(tx, nowMs);
    const ms = getTransactionTimestampMs(tx.createdAt);
    const isoDate = ms > 0 ? new Date(ms).toISOString() : '';
    const direction = meta.isCredit === true ? 'Credit' : meta.isCredit === false ? 'Debit' : 'Neutral';

    return [
      isoDate,
      tx.id,
      meta.label,
      meta.categoryLabel,
      direction,
      (Number(tx.amount) || 0).toFixed(2),
      (Number(tx.feeAmount) || 0).toFixed(2),
      statusInfo.label,
      tx.network || '',
      tx.paymentMessage || '',
    ]
      .map(escapeCsv)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}
