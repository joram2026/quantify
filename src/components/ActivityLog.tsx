import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db, auth } from '../firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { Transaction } from '../types';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Zap,
  Gift,
  TrendingUp,
  Copy,
  Check,
  X,
  ChevronRight,
  AlertCircle,
  SlidersHorizontal,
  ReceiptText,
  Wallet,
  RotateCcw,
} from 'lucide-react';
import {
  LedgerCategory,
  LedgerStatusFilter,
  getTransactionTimestampMs,
  resolveTransactionMeta,
  resolveTransactionStatus,
  filterTransactions,
  groupTransactionsByDate,
} from '../utils/activityLedger';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
  };
}

function logFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
    },
    operationType,
    path,
  };
  console.error('Firestore Error in ActivityLog:', JSON.stringify(errInfo));
}

interface ActivityLogProps {
  userId: string;
  isLightTheme?: boolean;
  onMakeDeposit?: () => void;
  onExploreQuantify?: () => void;
}

/**
 * Official Tether (USDT) Vector Emblem (preserved export for shared usage)
 */
export function UsdtLogo({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="usdt-grad-main" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#26A17B" />
          <stop offset="100%" stopColor="#145E45" />
        </linearGradient>
        <radialGradient id="usdt-specular" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#145E45" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill="url(#usdt-grad-main)" />
      <circle cx="50" cy="50" r="48" fill="url(#usdt-specular)" />
      <circle cx="50" cy="50" r="44.5" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.25" />
      <path
        d="M31 29 H69 V37 H55 V42 C66.5 42.7 75 45.4 75 48.7 C75 52 66.5 54.7 55 55.4 V72 H45 V55.4 C33.5 54.7 25 52 25 48.7 C25 45.4 33.5 42.7 45 42 V37 H31 V29 Z"
        fill="#FFFFFF"
        fillRule="evenodd"
      />
      <ellipse cx="50" cy="48.7" rx="17" ry="4" fill="url(#usdt-grad-main)" />
    </svg>
  );
}

const CATEGORY_TABS: Array<{ key: LedgerCategory; label: string }> = [
  { key: 'all', label: 'All Activity' },
  { key: 'quantify', label: 'Quantify' },
  { key: 'deposits', label: 'Deposits' },
  { key: 'withdrawals', label: 'Withdrawals' },
  { key: 'transfers', label: 'Transfers' },
  { key: 'rewards', label: 'Rewards' },
  { key: 'trading', label: 'Trading' },
];

const STATUS_TABS: Array<{ key: LedgerStatusFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'completed', label: 'Completed' },
  { key: 'pending', label: 'Pending' },
  { key: 'failed', label: 'Failed' },
];

function formatUsdt(value: number): string {
  return Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatTimeOnly(timestamp: any): string {
  const ms = getTransactionTimestampMs(timestamp);
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatFullDateTime(timestamp: any): string {
  const ms = getTransactionTimestampMs(timestamp);
  if (!ms) return '—';
  return new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function LedgerCategoryIcon({
  category,
  isCredit,
}: {
  category: Exclude<LedgerCategory, 'all'>;
  isCredit: boolean | null;
}) {
  switch (category) {
    case 'quantify':
      return (
        <div className="w-10 h-10 rounded-xl bg-[#ff444f]/10 text-[#ff444f] flex items-center justify-center shrink-0">
          <Zap className="w-[18px] h-[18px]" strokeWidth={2.1} />
        </div>
      );
    case 'deposits':
      return (
        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
          <ArrowDownLeft className="w-[18px] h-[18px]" strokeWidth={2.2} />
        </div>
      );
    case 'withdrawals':
      return (
        <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
          <ArrowUpRight className="w-[18px] h-[18px]" strokeWidth={2.2} />
        </div>
      );
    case 'transfers':
      return (
        <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
          <ArrowLeftRight className="w-[18px] h-[18px]" strokeWidth={2.1} />
        </div>
      );
    case 'rewards':
      return (
        <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
          <Gift className="w-[18px] h-[18px]" strokeWidth={2.1} />
        </div>
      );
    case 'trading':
      return (
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            isCredit ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-700'
          }`}
        >
          <TrendingUp className="w-[18px] h-[18px]" strokeWidth={2.1} />
        </div>
      );
    default:
      return (
        <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
          <ReceiptText className="w-[18px] h-[18px]" strokeWidth={2} />
        </div>
      );
  }
}

export function ActivityLog({
  userId,
  onMakeDeposit,
  onExploreQuantify,
}: ActivityLogProps) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter state
  const [categoryFilter, setCategoryFilter] = useState<LedgerCategory>('all');
  const [statusFilter, setStatusFilter] = useState<LedgerStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Receipt modal & feedback state
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [copiedField, setCopiedField] = useState<'id' | 'address' | 'hash' | null>(null);

  // Track which expired NOWPayments IDs we already triggered mark-failed on
  const syncedExpiredRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const txCol = collection(db, 'transactions');
    const q = query(txCol, where('userId', '==', userId));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        try {
          const list = snapshot.docs.map(
            (doc) =>
              ({
                ...doc.data(),
                id: doc.id,
              }) as Transaction
          );

          list.sort((a, b) => getTransactionTimestampMs(b.createdAt) - getTransactionTimestampMs(a.createdAt));

          // Auto-sync expired NOWPayments pending deposits in background
          list.forEach((tx: any) => {
            if (
              tx.gateway === 'nowpayments' &&
              tx.status === 'PENDING APPROVAL' &&
              tx.nowpaymentsPaymentId &&
              !syncedExpiredRef.current.has(tx.nowpaymentsPaymentId)
            ) {
              const txCreatedMs = getTransactionTimestampMs(tx.createdAt);
              const expiryMs = tx.expiresAtMs || (txCreatedMs ? txCreatedMs + 20 * 60 * 1000 : 0);
              if (expiryMs > 0 && expiryMs < Date.now()) {
                syncedExpiredRef.current.add(tx.nowpaymentsPaymentId);
                fetch('/api/nowpayments/mark-failed', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    paymentId: tx.nowpaymentsPaymentId,
                    reason: 'Payment duration expired with no funds detected.',
                  }),
                }).catch(() => {});
              }
            }
          });

          setTransactions(list);
          setLoading(false);
        } catch (err) {
          logFirestoreError(err, OperationType.GET, 'transactions');
          setError('Unable to parse account statement records.');
          setLoading(false);
        }
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, 'transactions');
        setError(err.message || 'Unable to load transaction history.');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [userId]);

  // Close receipt modal on Escape
  useEffect(() => {
    if (!selectedTx) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedTx(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedTx]);

  // Fully filtered transactions (category + status + search)
  const filteredTransactions = useMemo(
    () =>
      filterTransactions(transactions, {
        category: categoryFilter,
        status: statusFilter,
        timeframe: 'all',
        searchQuery,
      }),
    [transactions, categoryFilter, statusFilter, searchQuery]
  );

  // Category counts across all transactions
  const categoryCounts = useMemo(() => {
    const counts: Record<LedgerCategory, number> = {
      all: transactions.length,
      quantify: 0,
      deposits: 0,
      withdrawals: 0,
      transfers: 0,
      rewards: 0,
      trading: 0,
    };
    transactions.forEach((tx) => {
      const meta = resolveTransactionMeta(tx);
      counts[meta.category] += 1;
    });
    return counts;
  }, [transactions]);

  // Date-grouped rows for the ledger list
  const dateGroups = useMemo(
    () => groupTransactionsByDate(filteredTransactions),
    [filteredTransactions]
  );

  const hasActiveFilters =
    categoryFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim().length > 0;

  const handleResetFilters = () => {
    setCategoryFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  const handleCopy = (value: string, field: 'id' | 'address' | 'hash') => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedField(field);
    setTimeout(() => {
      setCopiedField((prev) => (prev === field ? null : prev));
    }, 1800);
  };

  // Loading Skeleton State
  if (loading) {
    return (
      <section aria-label="Loading transaction ledger" className="space-y-4">
        <div className="rounded-2xl bg-white border border-slate-200/80 p-4 space-y-3 animate-pulse">
          <div className="h-10 w-full rounded-xl bg-slate-100" />
          <div className="flex gap-2">
            <div className="h-8 w-20 rounded-lg bg-slate-100" />
            <div className="h-8 w-20 rounded-lg bg-slate-100" />
            <div className="h-8 w-20 rounded-lg bg-slate-100" />
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/80 divide-y divide-slate-100 animate-pulse">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="px-5 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-slate-100" />
                <div className="space-y-2">
                  <div className="h-4 w-36 rounded bg-slate-100" />
                  <div className="h-3 w-24 rounded bg-slate-100" />
                </div>
              </div>
              <div className="space-y-2 flex flex-col items-end">
                <div className="h-4 w-24 rounded bg-slate-100" />
                <div className="h-3 w-16 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // Error State
  if (error) {
    return (
      <section
        aria-label="Transaction ledger error"
        className="rounded-2xl bg-white border border-rose-200/80 p-6 sm:p-8 text-center space-y-3"
      >
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900">Unable to Load Account Statement</h2>
        <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
          {error}
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Transaction History" className="space-y-4 sm:space-y-5">
      {/* 1. UNIFIED SEARCH & FILTER TOOLBAR */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
        {/* Top Row: Search Input + Status Filter */}
        <div className="p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search reference ID, description, network, or note..."
              aria-label="Search transactions"
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 border border-slate-200/90 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-400 focus:ring-2 focus:ring-slate-900/5 transition-all"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter by status"
            className="grid grid-cols-4 md:inline-flex items-center bg-slate-100/90 p-1 rounded-xl w-full md:w-auto"
          >
            {STATUS_TABS.map((st) => {
              const active = statusFilter === st.key;
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStatusFilter(st.key)}
                  aria-pressed={active}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold text-center whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Row: Horizontal Category Tabs */}
        <div className="border-t border-slate-100 px-3.5 sm:px-4 overflow-x-auto no-scrollbar">
          <div
            role="tablist"
            aria-label="Filter by transaction category"
            className="flex items-center gap-1 sm:gap-2 min-w-max"
          >
            {CATEGORY_TABS.map((cat) => {
              const active = categoryFilter === cat.key;
              const count = categoryCounts[cat.key];
              return (
                <button
                  key={cat.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(cat.key)}
                  className={`relative py-3 px-2.5 text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#ff444f]'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`text-[11px] tabular-nums ${
                      active ? 'text-[#ff444f]/80 font-bold' : 'text-slate-400 font-medium'
                    }`}
                  >
                    {count}
                  </span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-[#ff444f]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. LEDGER RESULTS OR EMPTY STATES */}
      {transactions.length === 0 ? (
        /* TRUE EMPTY STATE: Account has 0 historical records */
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.03)] px-6 py-8 sm:py-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 mx-auto flex items-center justify-center mb-3.5">
            <ReceiptText className="w-6 h-6" strokeWidth={1.75} />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
            No Ledger Activity Yet
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mt-1.5 leading-relaxed">
            Your deposits, daily Quantify yield settlements, transfers, and withdrawals will be
            recorded here with exportable statements.
          </p>
          {(onMakeDeposit || onExploreQuantify) && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              {onMakeDeposit && (
                <button
                  type="button"
                  onClick={onMakeDeposit}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#ff444f] hover:bg-[#e53944] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-xs"
                >
                  <Wallet className="w-4 h-4" />
                  <span>Deposit Funds</span>
                </button>
              )}
              {onExploreQuantify && (
                <button
                  type="button"
                  onClick={onExploreQuantify}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Zap className="w-4 h-4" />
                  <span>Explore Quantify</span>
                </button>
              )}
            </div>
          )}
        </div>
      ) : dateGroups.length === 0 ? (
        /* FILTERED EMPTY STATE */
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.03)] px-6 py-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-600 mx-auto flex items-center justify-center mb-3.5">
            <SlidersHorizontal className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">No Matching Transactions</h2>
          <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mt-1 leading-relaxed">
            No records match your current search or filter criteria. Try widening the timeframe or
            clearing filters.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Filters</span>
            </button>
          )}
        </div>
      ) : (
        /* CHRONOLOGICAL DATE-GROUPED LEDGER */
        <div className="space-y-5">
          {/* Active filter summary line when filtering */}
          {hasActiveFilters && (
            <div className="flex items-center justify-between px-1 text-xs text-slate-500">
              <span className="tabular-nums">
                Showing <strong className="font-semibold text-slate-800">{filteredTransactions.length}</strong>{' '}
                of {transactions.length} records
              </span>
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#ff444f] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Clear filters</span>
              </button>
            </div>
          )}

          {dateGroups.map((group) => {
            const groupSign = group.dailyNet > 0 ? '+' : group.dailyNet < 0 ? '-' : '';
            const groupNetClass =
              group.dailyNet > 0
                ? 'text-emerald-600'
                : group.dailyNet < 0
                  ? 'text-rose-600'
                  : 'text-slate-400';

            return (
              <div key={group.dateKey} className="space-y-2">
                {/* Date Group Header */}
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2 text-xs">
                    <h2 className="font-bold uppercase tracking-wider text-slate-500">
                      {group.heading}
                    </h2>
                    <span className="text-slate-300">·</span>
                    <span className="font-medium text-slate-400 tabular-nums">
                      {group.items.length} {group.items.length === 1 ? 'entry' : 'entries'}
                    </span>
                  </div>
                  <span className={`text-xs font-semibold tabular-nums ${groupNetClass}`}>
                    {group.dailyNet !== 0
                      ? `${groupSign}$${formatUsdt(group.dailyNet)} USDT`
                      : 'Net $0.00'}
                  </span>
                </div>

                {/* Single Ledger Surface (no nested cards) */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.03)] divide-y divide-slate-100 overflow-hidden">
                  {group.items.map((tx) => {
                    const meta = resolveTransactionMeta(tx);
                    const statusInfo = resolveTransactionStatus(tx);
                    const amountVal = Number(tx.amount) || 0;
                    const isFailed = statusInfo.bucket === 'failed';
                    const signPrefix =
                      meta.isCredit === true ? '+' : meta.isCredit === false ? '-' : '';

                    const amountColorClass = isFailed
                      ? 'text-slate-400 line-through'
                      : meta.isCredit === true
                        ? 'text-emerald-600'
                        : 'text-slate-900';

                    const shortRef = tx.id ? tx.id.slice(0, 8).toUpperCase() : '';
                    const secondaryParts = [
                      meta.categoryLabel,
                      formatTimeOnly(tx.createdAt),
                      tx.network || (shortRef ? `#${shortRef}` : null),
                    ].filter(Boolean);

                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => setSelectedTx(tx)}
                        aria-label={`View receipt for ${meta.label}, ${signPrefix}${formatUsdt(amountVal)} ${meta.assetSymbol}, ${statusInfo.label}`}
                        className="group w-full text-left px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 hover:bg-slate-50/90 active:bg-slate-100/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#ff444f]/40 cursor-pointer"
                      >
                        {/* Left: Minimal category icon + Title & unboxed metadata */}
                        <div className="flex items-center gap-3.5 min-w-0">
                          <LedgerCategoryIcon category={meta.category} isCredit={meta.isCredit} />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {meta.label}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5 truncate tabular-nums">
                              {secondaryParts.join(' · ')}
                            </p>
                          </div>
                        </div>

                        {/* Right: Tabular amount + unboxed status + chevron */}
                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <p
                              className={`text-sm sm:text-[15px] font-bold tabular-nums tracking-tight ${amountColorClass}`}
                            >
                              {signPrefix}
                              {formatUsdt(amountVal)}{' '}
                              <span className="text-xs font-semibold text-slate-400">
                                {meta.assetSymbol}
                              </span>
                            </p>
                            <div className="flex items-center justify-end gap-1 mt-0.5 text-[11px] font-semibold">
                              {statusInfo.bucket === 'completed' && (
                                <>
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                  <span className="text-emerald-600">{statusInfo.label}</span>
                                </>
                              )}
                              {statusInfo.bucket === 'pending' && (
                                <>
                                  <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                                  <span className="text-amber-600">{statusInfo.label}</span>
                                </>
                              )}
                              {statusInfo.bucket === 'failed' && (
                                <>
                                  <XCircle className="w-3 h-3 text-rose-600 shrink-0" />
                                  <span className="text-rose-600">{statusInfo.label}</span>
                                </>
                              )}
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-500 group-hover:translate-x-0.5 transition-all hidden sm:block shrink-0" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. INSTITUTIONAL SETTLEMENT RECEIPT MODAL */}
      {selectedTx &&
        (() => {
          const meta = resolveTransactionMeta(selectedTx);
          const statusInfo = resolveTransactionStatus(selectedTx);
          const amountVal = Number(selectedTx.amount) || 0;
          const feeVal = Number(selectedTx.feeAmount) || 0;
          const netVal =
            typeof selectedTx.netAmount === 'number'
              ? selectedTx.netAmount
              : Math.max(0, amountVal - feeVal);
          const signPrefix = meta.isCredit === true ? '+' : meta.isCredit === false ? '-' : '';
          const isFailed = statusInfo.bucket === 'failed';

          return (
            <div
              className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="receipt-modal-title"
              onClick={() => setSelectedTx(null)}
            >
              <div
                className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Dark Executive Header */}
                <div className="bg-gradient-to-br from-[#161c28] to-[#0f141d] px-6 py-5 text-white shrink-0">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                      Settlement Receipt
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedTx(null)}
                      aria-label="Close receipt modal"
                      className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-4">
                    <p
                      className={`text-3xl font-extrabold tabular-nums tracking-tight ${
                        isFailed
                          ? 'text-slate-400 line-through'
                          : meta.isCredit === true
                            ? 'text-emerald-400'
                            : 'text-white'
                      }`}
                    >
                      {signPrefix}
                      {formatUsdt(amountVal)}{' '}
                      <span className="text-base font-semibold text-slate-400">
                        {meta.assetSymbol}
                      </span>
                    </p>

                    <div className="mt-2 flex items-center gap-2 text-xs">
                      {statusInfo.bucket === 'completed' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {statusInfo.label}
                        </span>
                      )}
                      {statusInfo.bucket === 'pending' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                          <Clock className="w-3.5 h-3.5" />
                          {statusInfo.label}
                        </span>
                      )}
                      {statusInfo.bucket === 'failed' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-400">
                          <XCircle className="w-3.5 h-3.5" />
                          {statusInfo.label}
                        </span>
                      )}
                      <span className="text-slate-600">·</span>
                      <h2
                        id="receipt-modal-title"
                        className="font-medium text-slate-300 truncate"
                      >
                        {meta.label}
                      </h2>
                    </div>
                  </div>
                </div>

                {/* Hairline-Separated Key-Value Ledger Details */}
                <div className="px-6 py-2 overflow-y-auto divide-y divide-slate-100 text-sm">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-slate-500">Asset</span>
                    <span className="inline-flex items-center gap-2 font-semibold text-slate-900">
                      <UsdtLogo size={18} />
                      <span>{meta.assetSymbol}</span>
                    </span>
                  </div>

                  <div className="py-3 flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-slate-500">Category</span>
                    <span className="font-semibold text-slate-900">{meta.categoryLabel}</span>
                  </div>

                  <div className="py-3 flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-slate-500">Date & Time</span>
                    <span className="font-medium text-slate-800 tabular-nums text-xs sm:text-sm">
                      {formatFullDateTime(selectedTx.createdAt)}
                    </span>
                  </div>

                  <div className="py-3 flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-slate-500 shrink-0">Reference ID</span>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs text-slate-700 truncate max-w-[165px]">
                        {selectedTx.id}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(selectedTx.id, 'id')}
                        aria-label="Copy reference ID"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                      >
                        {copiedField === 'id' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {selectedTx.network && (
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-xs font-medium text-slate-500">Network</span>
                      <span className="font-semibold text-slate-900">{selectedTx.network}</span>
                    </div>
                  )}

                  {selectedTx.merchantName && (
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-xs font-medium text-slate-500">Counterparty</span>
                      <span className="font-semibold text-slate-900 truncate max-w-[210px]">
                        {selectedTx.merchantName}
                      </span>
                    </div>
                  )}

                  {selectedTx.address && (
                    <div className="py-3 flex items-start justify-between gap-4">
                      <span className="text-xs font-medium text-slate-500 shrink-0 pt-0.5">
                        Wallet Address
                      </span>
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="font-mono text-xs text-slate-700 break-all text-right">
                          {selectedTx.address}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedTx.address || '', 'address')}
                          aria-label="Copy wallet address"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                        >
                          {copiedField === 'address' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {selectedTx.txHash && (
                    <div className="py-3 flex items-start justify-between gap-4">
                      <span className="text-xs font-medium text-slate-500 shrink-0 pt-0.5">
                        Tx Hash
                      </span>
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="font-mono text-xs text-slate-700 break-all text-right">
                          {selectedTx.txHash}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedTx.txHash || '', 'hash')}
                          aria-label="Copy transaction hash"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                        >
                          {copiedField === 'hash' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {feeVal > 0 && (
                    <>
                      <div className="py-3 flex items-center justify-between gap-4">
                        <span className="text-xs font-medium text-slate-500">Network Fee</span>
                        <span className="font-medium text-slate-700 tabular-nums">
                          {formatUsdt(feeVal)} {meta.assetSymbol}
                        </span>
                      </div>
                      <div className="py-3 flex items-center justify-between gap-4">
                        <span className="text-xs font-medium text-slate-500">Net Settlement</span>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {formatUsdt(netVal)} {meta.assetSymbol}
                        </span>
                      </div>
                    </>
                  )}

                  {selectedTx.paymentMessage && (
                    <div className="py-3 space-y-1">
                      <span className="text-xs font-medium text-slate-500 block">Notes</span>
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {selectedTx.paymentMessage}
                      </p>
                    </div>
                  )}
                </div>

                {/* Modal Footer Actions */}
                <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(selectedTx.id, 'id')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    {copiedField === 'id' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied ID</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                        <span>Copy Reference</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTx(null)}
                    className="px-4 py-2 rounded-xl bg-[#111620] hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
    </section>
  );
}

export default ActivityLog;

