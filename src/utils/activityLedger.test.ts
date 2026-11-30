import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveTransactionMeta,
  resolveTransactionStatus,
  filterTransactions,
  computeLedgerMetrics,
  groupTransactionsByDate,
  buildTransactionsCsv,
} from './activityLedger';
import { Transaction } from '../types';

const NOW = new Date('2026-11-20T15:00:00.000Z').getTime();

function makeTx(overrides: Partial<Transaction>): Transaction {
  return {
    id: 'tx-default',
    userId: 'u-1',
    userEmail: 'user@example.com',
    type: 'deposit_crypto',
    amount: 100,
    status: 'APPROVED',
    createdAt: NOW,
    ...overrides,
  };
}

test('resolveTransactionMeta classifies quantify_profit and package_purchase accurately', () => {
  const profit = resolveTransactionMeta(
    makeTx({ id: 'q1', type: 'quantify_profit' as any, title: 'VIP 2 Daily Quantify', amount: 24 })
  );
  assert.equal(profit.category, 'quantify');
  assert.equal(profit.isCredit, true);
  assert.equal(profit.label, 'VIP 2 Daily Quantify');

  const purchase = resolveTransactionMeta(
    makeTx({ id: 'q2', type: 'package_purchase' as any, title: 'VIP 2 Package Purchase', amount: 100 })
  );
  assert.equal(purchase.category, 'quantify');
  assert.equal(purchase.isCredit, false);
});

test('resolveTransactionStatus detects expired NOWPayments deposits as failed/Expired', () => {
  const expired = resolveTransactionStatus(
    makeTx({
      status: 'PENDING APPROVAL',
      gateway: 'nowpayments',
      expiresAtMs: NOW - 60_000,
    }),
    NOW
  );
  assert.equal(expired.bucket, 'failed');
  assert.equal(expired.label, 'Expired');

  const stillPending = resolveTransactionStatus(
    makeTx({
      status: 'PENDING APPROVAL',
      gateway: 'nowpayments',
      expiresAtMs: NOW + 60_000,
    }),
    NOW
  );
  assert.equal(stillPending.bucket, 'pending');
  assert.equal(stillPending.label, 'Pending');
});

test('computeLedgerMetrics calculates inflow, outflow, net cashflow, and pending totals', () => {
  const txs: Transaction[] = [
    makeTx({ id: '1', type: 'deposit_crypto', amount: 200, status: 'APPROVED' }),
    makeTx({ id: '2', type: 'quantify_profit' as any, amount: 25, status: 'APPROVED' }),
    makeTx({ id: '3', type: 'withdraw_crypto', amount: 75, status: 'APPROVED' }),
    makeTx({ id: '4', type: 'withdraw_crypto', amount: 50, status: 'PENDING APPROVAL' }),
    makeTx({ id: '5', type: 'deposit_crypto', amount: 100, status: 'DECLINED' }),
  ];

  const metrics = computeLedgerMetrics(txs, NOW);
  assert.equal(metrics.totalInflow, 225);
  assert.equal(metrics.totalOutflow, 75);
  assert.equal(metrics.netCashflow, 150);
  assert.equal(metrics.pendingCount, 1);
  assert.equal(metrics.pendingAmount, 50);
  assert.equal(metrics.completedCount, 3);
  assert.equal(metrics.failedCount, 1);
  assert.equal(metrics.inflowSharePercent, 75);
});

test('filterTransactions applies category, status, timeframe, and search query together', () => {
  const tenDaysAgo = NOW - 10 * 24 * 60 * 60 * 1000;
  const twoDaysAgo = NOW - 2 * 24 * 60 * 60 * 1000;

  const txs: Transaction[] = [
    makeTx({ id: 'abc123', type: 'deposit_crypto', network: 'BEP20', amount: 150, status: 'APPROVED', createdAt: twoDaysAgo }),
    makeTx({ id: 'def456', type: 'deposit_crypto', network: 'TRC20', amount: 90, status: 'APPROVED', createdAt: tenDaysAgo }),
    makeTx({ id: 'ghi789', type: 'withdraw_crypto', network: 'BEP20', amount: 40, status: 'PENDING APPROVAL', createdAt: twoDaysAgo }),
  ];

  const recentDeposits = filterTransactions(txs, {
    category: 'deposits',
    status: 'completed',
    timeframe: '7d',
    searchQuery: 'bep20',
    nowMs: NOW,
  });

  assert.equal(recentDeposits.length, 1);
  assert.equal(recentDeposits[0].id, 'abc123');
});

test('groupTransactionsByDate groups into Today, Yesterday, and older dates with daily net deltas', () => {
  const yesterday = NOW - 24 * 60 * 60 * 1000;
  const earlier = NOW - 5 * 24 * 60 * 60 * 1000;

  const txs: Transaction[] = [
    makeTx({ id: 't1', type: 'deposit_crypto', amount: 100, status: 'APPROVED', createdAt: NOW }),
    makeTx({ id: 't2', type: 'withdraw_crypto', amount: 30, status: 'APPROVED', createdAt: NOW - 1000 }),
    makeTx({ id: 'y1', type: 'voucher_reward', amount: 10, status: 'APPROVED', createdAt: yesterday }),
    makeTx({ id: 'e1', type: 'internal_send', amount: 25, status: 'APPROVED', createdAt: earlier }),
  ];

  const groups = groupTransactionsByDate(txs, NOW);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].heading, 'Today');
  assert.equal(groups[0].dailyNet, 70);
  assert.equal(groups[1].heading, 'Yesterday');
  assert.equal(groups[1].dailyNet, 10);
  assert.equal(groups[2].dailyNet, -25);
});

test('buildTransactionsCsv escapes commas and formats statement rows cleanly', () => {
  const csv = buildTransactionsCsv(
    [
      makeTx({
        id: 'tx-csv-1',
        type: 'quantify_profit' as any,
        title: 'VIP 1, Daily Profit',
        amount: 11.5,
        feeAmount: 0,
        network: 'SYSTEM',
        paymentMessage: 'Settled "cleanly"',
      }),
    ],
    NOW
  );
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[1].includes('"VIP 1, Daily Profit"'));
  assert.ok(lines[1].includes('"Settled ""cleanly"""'));
  assert.ok(lines[1].includes('11.50'));
});
