import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion } from 'motion/react';
import { db } from '../firebase';
import { doc, getDoc, onSnapshot, collection, query, where, getDocs, updateDoc, addDoc, setDoc, deleteDoc, serverTimestamp, increment } from 'firebase/firestore';
import { UserAccount, Transaction, TransactionStatus, CryptoPrice, ArbitrageConfig, CopyTraderLead, UserCopyTrade, InvestmentPackage, UserInvestmentPackage, QuantifySettings, ActiveDiscountVoucher } from '../types';
import { DEFAULT_QUANTIFY_SETTINGS, getCurrentEatTime, formatUnlockTime, isQuantifyUnlocked, getTimeUntilNextUnlock } from '../utils/quantifyTime';
import {
  getEffectivePackagePricing,
  getPackageSlotStatus,
  buildUpsellComparison,
  resolveCrossSellCompanion,
  getActiveCampaignAnnouncement
} from '../utils/packageGrowth';
import {
  calculateBoostedDailyProfit,
  calculateVoucherDiscount,
  getActiveQuantifySummary,
  getUsableDiscountVouchersForPackage,
  roundCurrency
} from '../utils/quantifyRewards';
import { DEFAULT_COPY_LEADS, getLeadDailyProfitRange } from '../data/copyTraders';
import { useToast } from '../context/ToastContext';
import NewsCarousel from './NewsCarousel';
import ActivityLog from './ActivityLog';
import { 
  TrendingUp, TrendingDown, ArrowUpRight, ArrowDownLeft, Search, 
  User, LogOut, ArrowRightLeft, ShieldCheck, ShieldAlert, Activity, Wallet, 
  HelpCircle, RefreshCw, Coins, ArrowRight, MessageSquare, AlertCircle,
  History, ArrowLeft, X, ChevronDown, ChevronRight, Check, Lock, Unlock, Eye, EyeOff, Sparkles, BookOpen, Zap, Send,
  Cpu, Crown, Gift, ListFilter, CheckCircle, CheckCircle2, Users, Globe, Clock, Headphones, Share2,
  Copy, Calculator, Percent, Flame, ExternalLink, UserPlus, Tag, Plus, Minus, Bell, BellOff, CheckCheck, AlertTriangle, LineChart, Home, Briefcase, CreditCard, Sliders, Star
} from 'lucide-react';
import { getTradingPairConfig, TradingPairBadge, DEFAULT_BOT_TRADING_PAIRS } from '../utils/pairUtils';
import { syncLiveCryptoPrices } from '../utils/cryptoApi';
import { getUserTimezoneInfo, formatSignalTimeForCountry } from '../utils/timezones';
import { ExpertAvatar } from './ExpertAvatar';
import { preloadTraderImages } from '../utils/imageUtils';
import { UpgradeRolloverModal } from './UpgradeRolloverModal';

interface StandardUserDashboardProps {
  user: any;
  onLogout: () => void;
  onOpenProfile: () => void;
  onOpenDeposit: (coinSymbol?: string) => void;
  onOpenSend: () => void;
  onOpenWithdraw: () => void;
  path: string;
  navigate: (path: string) => void;
}

const STATIC_CRYPTO: CryptoPrice[] = [
  { name: 'Tether', symbol: 'USDT', price: 1.00, change24h: 0.01, investmentRate: 2.5, winRate: 99.2 },
  { name: 'USD Coin', symbol: 'USDC', price: 1.00, change24h: -0.02, investmentRate: 2.5, winRate: 99.1 },
  { name: 'Bitcoin', symbol: 'BTC', price: 94250.30, change24h: 3.45, investmentRate: 3.5, winRate: 97.8 },
  { name: 'Ethereum', symbol: 'ETH', price: 3480.12, change24h: 1.82, investmentRate: 4.0, winRate: 96.5 },
  { name: 'Solana', symbol: 'SOL', price: 184.45, change24h: -2.15, investmentRate: 6.0, winRate: 95.8 },
  { name: 'Binance Coin', symbol: 'BNB', price: 592.20, change24h: 0.95, investmentRate: 4.5, winRate: 96.2 },
  { name: 'XRP', symbol: 'XRP', price: 2.54, change24h: 4.12, investmentRate: 3.0, winRate: 94.5 },
  { name: 'World Coin', symbol: 'WLD', price: 2.80, change24h: -1.25, investmentRate: 5.0, winRate: 93.8 },
  { name: 'Tron', symbol: 'TRX', price: 0.22, change24h: 0.45, investmentRate: 3.5, winRate: 95.2 },
  { name: 'DOGE Coin', symbol: 'DOGE', price: 0.38, change24h: 2.15, investmentRate: 7.0, winRate: 92.4 }
];

export const mergeWithDefaultRates = (rawPrices: CryptoPrice[]): CryptoPrice[] => {
  const defaultRates: Record<string, number> = {
    USDT: 2.5, USDC: 2.5, BTC: 3.5, ETH: 4.0, SOL: 6.0, BNB: 4.5, XRP: 3.0, WLD: 5.0, TRX: 3.5, DOGE: 7.0
  };
  const defaultWinRates: Record<string, number> = {
    USDT: 99.2, USDC: 99.1, BTC: 97.8, ETH: 96.5, SOL: 95.8, BNB: 96.2, XRP: 94.5, WLD: 93.8, TRX: 95.2, DOGE: 92.4
  };
  const order = ['USDT', 'USDC', 'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'WLD', 'TRX', 'DOGE'];

  const map = new Map<string, CryptoPrice>();
  STATIC_CRYPTO.forEach(item => map.set(item.symbol, { ...item }));

  if (Array.isArray(rawPrices) && rawPrices.length > 0) {
    rawPrices.forEach(item => {
      if (item && item.symbol) {
        const existing = map.get(item.symbol) || item;
        map.set(item.symbol, {
          ...existing,
          ...item,
          price: item.price !== undefined && item.price !== 0 ? item.price : (existing.price || 1.0),
          investmentRate: item.investmentRate ?? existing.investmentRate ?? defaultRates[item.symbol] ?? 5.0,
          winRate: item.winRate ?? existing.winRate ?? defaultWinRates[item.symbol] ?? 96.0,
        });
      }
    });
  }

  const result = Array.from(map.values());
  result.sort((a, b) => order.indexOf(a.symbol) - order.indexOf(b.symbol));
  return result;
};

export const getCoinLogoUrl = (symbol: string): string => {
  const sym = symbol.toUpperCase();
  const mapping: Record<string, string> = {
    BTC: 'https://assets.coingecko.com/coins/images/1/large/bitcoin.png',
    ETH: 'https://assets.coingecko.com/coins/images/279/large/ethereum.png',
    USDT: 'https://assets.coingecko.com/coins/images/325/large/tether.png',
    USDC: 'https://assets.coingecko.com/coins/images/6319/large/USD_Coin_icon.png',
    SOL: 'https://assets.coingecko.com/coins/images/4128/large/solana.png',
    BNB: 'https://assets.coingecko.com/coins/images/825/large/bnb-icon2_2x.png',
    XRP: 'https://assets.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png',
    WLD: 'https://assets.coingecko.com/coins/images/31075/large/worldcoin.jpeg',
    TRX: 'https://cryptologos.cc/logos/tron-trx-logo.png',
    DOGE: 'https://cryptologos.cc/logos/dogecoin-doge-logo.png'
  };
  return mapping[sym] || `https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/${sym.toLowerCase()}.png`;
};

interface CoinIconProps {
  symbol: string;
  className?: string;
}

export function CoinIcon({ symbol, className = "w-9 h-9" }: CoinIconProps) {
  const [failed, setFailed] = useState(false);

  if (symbol && symbol.toUpperCase() === 'TRADED') {
    return (
      <div className={`${className} rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white border border-emerald-400/40 shrink-0 shadow-xs`}>
        <Activity size={18} className="text-white" />
      </div>
    );
  }

  const logoUrl = getCoinLogoUrl(symbol);

  if (failed || !logoUrl) {
    return (
      <div className={`${className} rounded-xl bg-slate-950 flex items-center justify-center text-[10px] font-black text-emerald-400 border border-slate-850 uppercase font-mono shrink-0`}>
        {symbol.slice(0, 3)}
      </div>
    );
  }

  return (
    <div className={`${className} rounded-xl overflow-hidden bg-slate-950 border border-slate-850 flex items-center justify-center shrink-0`}>
      <img
        src={logoUrl}
        alt={symbol}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

interface CustomCoinSelectProps {
  value: string;
  onChange: (value: string) => void;
  coins: CryptoPrice[];
  isLightTheme?: boolean;
}

function CustomCoinSelect({ value, onChange, coins, isLightTheme = false }: CustomCoinSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedCoin = coins.find(c => c.symbol === value) || coins[0];

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = () => {
      setIsOpen(false);
    };
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, [isOpen]);

  return (
    <div className="relative select-none" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between p-3.5 border rounded-2xl text-xs font-bold cursor-pointer transition-all focus:outline-none ${
          isLightTheme 
            ? 'bg-zinc-50/50 border-zinc-200 text-zinc-800 hover:border-amber-500/50 hover:bg-zinc-100/50 focus:border-amber-500'
            : 'bg-slate-950 border-slate-850 text-white hover:border-emerald-500/50 hover:bg-slate-900/40 focus:border-emerald-500'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <CoinIcon symbol={selectedCoin.symbol} className="w-5 h-5 rounded-md" />
          <div className="flex flex-col items-start leading-none gap-1">
            <span className={`font-extrabold text-xs ${isLightTheme ? 'text-zinc-800' : 'text-zinc-100'}`}>{selectedCoin.symbol}</span>
            <span className="text-[9px] text-zinc-500 font-bold">{selectedCoin.name}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`font-mono text-xs ${isLightTheme ? 'text-zinc-600' : 'text-zinc-400'}`}>
            ${selectedCoin.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
          </span>
          <ChevronDown size={14} className={`text-zinc-500 transition-transform duration-200 ${isOpen ? (isLightTheme ? 'rotate-180 text-amber-500' : 'rotate-180 text-emerald-400') : ''}`} />
        </div>
      </button>

      {isOpen && (
        <div className={`absolute left-0 right-0 mt-1.5 max-h-60 overflow-y-auto border rounded-2xl shadow-2xl z-50 scrollbar-thin scrollbar-track-transparent animate-fade-in ${
          isLightTheme 
            ? 'bg-white border-zinc-200 scrollbar-thumb-zinc-200' 
            : 'bg-slate-950 border-slate-850 scrollbar-thumb-slate-800'
        }`}>
          <div className="p-1.5 space-y-1">
            {coins.map((coin) => {
              const isSelected = coin.symbol === value;
              return (
                <button
                  key={coin.symbol}
                  type="button"
                  onClick={() => {
                    onChange(coin.symbol);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                    isSelected 
                      ? (isLightTheme ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20') 
                      : (isLightTheme ? 'text-zinc-700 hover:bg-zinc-100/80 hover:text-zinc-900' : 'text-zinc-300 hover:bg-slate-900/60 hover:text-white')
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <CoinIcon symbol={coin.symbol} className="w-5 h-5 rounded-md" />
                    <div className="flex flex-col leading-none gap-1">
                      <span className={isSelected ? (isLightTheme ? "text-amber-600 font-extrabold" : "text-emerald-400") : (isLightTheme ? "text-zinc-800" : "text-zinc-200")}>{coin.symbol}</span>
                      <span className="text-[9px] text-zinc-500 font-bold">{coin.name}</span>
                    </div>
                  </div>
                  <span className={`font-mono text-xs ${isLightTheme ? 'text-zinc-500 font-medium' : 'text-zinc-400'}`}>
                    ${coin.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface TradingPairSelectorProps {
  value: string;
  onChange: (value: string) => void;
  pairs: string[];
  isLightTheme?: boolean;
}

function TradingPairSelector({ value, onChange, pairs, isLightTheme = false }: TradingPairSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative select-none">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between pl-3.5 pr-4 py-3.5 rounded-xl border-2 text-xs sm:text-sm font-black font-mono cursor-pointer transition-all ${
          isLightTheme 
            ? 'bg-white hover:bg-zinc-50 border-zinc-300 text-zinc-900 shadow-xs' 
            : 'bg-slate-950 hover:bg-slate-900 border-slate-800 text-white shadow-sm'
        } ${isOpen ? 'ring-4 ring-emerald-500/20 border-emerald-500' : ''}`}
      >
        <div className="flex items-center gap-2.5">
          <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono text-xs font-black shrink-0 ${
            isLightTheme ? 'bg-emerald-600 text-white shadow-xs' : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
          }`}>
            {value.charAt(0)}
          </div>
          <span className="font-mono font-black text-xs sm:text-sm">{value}</span>
        </div>

        <div className="flex items-center gap-2">
          <span className={`text-[10px] font-bold font-mono uppercase tracking-wider px-2 py-0.5 rounded-md ${
            isLightTheme ? 'bg-zinc-100 text-zinc-600' : 'bg-slate-900 text-zinc-400'
          }`}>
            SPOT
          </span>
          <ChevronDown size={18} className={`text-emerald-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {isOpen && (
        <div className={`absolute left-0 right-0 mt-1.5 p-1.5 rounded-xl border-2 shadow-2xl z-50 animate-in fade-in duration-150 ${
          isLightTheme 
            ? 'bg-white border-zinc-200 shadow-zinc-300/50' 
            : 'bg-slate-950 border-slate-800 shadow-black/80'
        }`}>
          <div className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1.5 text-zinc-400 border-b border-zinc-100 dark:border-slate-850 mb-1 flex items-center justify-between">
            <span>Available Markets</span>
            <span>{pairs.length} Pairs</span>
          </div>

          <div className="space-y-1 max-h-52 overflow-y-auto">
            {pairs.map((pair) => {
              const isSelected = pair === value;
              const coinLetter = pair.charAt(0);
              return (
                <button
                  key={pair}
                  type="button"
                  onClick={() => {
                    onChange(pair);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between p-2.5 rounded-lg text-xs font-black font-mono transition-all text-left cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950 shadow-xs font-black'
                      : isLightTheme
                        ? 'text-zinc-800 hover:bg-emerald-50 hover:text-emerald-950'
                        : 'text-zinc-200 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-bold ${
                      isSelected
                        ? 'bg-slate-950 text-emerald-400'
                        : isLightTheme ? 'bg-zinc-100 text-zinc-700' : 'bg-slate-900 text-zinc-400'
                    }`}>
                      {coinLetter}
                    </div>
                    <span>{pair}</span>
                  </div>

                  {isSelected && (
                    <Check size={16} className="text-slate-950 font-black shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

const generateChartPoints = (coinPrice: number, change: number, timeframe: string) => {
  const points = [];
  const isUp = change >= 0;
  const startFactor = isUp ? (1 - change / 100) : (1 + Math.abs(change) / 100);
  const startPrice = coinPrice * startFactor;
  
  let variance = 0.015;
  if (timeframe === '1H') variance = 0.003;
  if (timeframe === '1W') variance = 0.045;
  if (timeframe === '1M') variance = 0.12;

  for (let i = 0; i < 12; i++) {
    const progress = i / 11;
    const wave = Math.sin(progress * Math.PI * 1.8) * variance * startPrice * 0.4;
    const randomNoise = (Math.random() - 0.5) * variance * startPrice * 0.15;
    const priceAtPoint = (startPrice + (coinPrice - startPrice) * progress) + wave + randomNoise;
    points.push(Math.max(0.0001, priceAtPoint));
  }
  return points;
};

interface Candle {
  open: number;
  high: number;
  low: number;
  close: number;
  timestamp: number;
  volume?: number;
}

const TIMEFRAME_DURATIONS: Record<string, number> = {
  '1m': 60000,
  '5m': 300000,
  '1h': 3600000,
  '4h': 14400000
};

const generateCandleData = (coinPrice: number, change: number, timeframe: string): Candle[] => {
  const count = 24;
  const candles: Candle[] = [];
  const duration = TIMEFRAME_DURATIONS[timeframe] || 300000;
  const currentPeriodStart = Math.floor(Date.now() / duration) * duration;
  
  const isUp = change >= 0;
  const startFactor = isUp ? (1 - change / 100) : (1 + Math.abs(change) / 100);
  const startPrice = coinPrice * startFactor;
  
  let variance = 0.015;
  if (timeframe === '1m') variance = 0.002;
  if (timeframe === '5m') variance = 0.006;
  if (timeframe === '1h') variance = 0.02;
  if (timeframe === '4h') variance = 0.045;

  let currentPrice = startPrice;
  
  for (let i = 0; i < count; i++) {
    const progress = i / (count - 1);
    const wave = Math.sin(progress * Math.PI * 1.5) * variance * startPrice * 0.3;
    const target = (startPrice + (coinPrice - startPrice) * progress) + wave;
    
    const open = currentPrice;
    let close = target + (Math.random() - 0.5) * variance * startPrice * 0.15;
    if (i === count - 1) {
      close = coinPrice;
    }
    
    const safeOpen = Math.max(0.0001, open);
    const safeClose = Math.max(0.0001, close);
    
    const bodyMax = Math.max(safeOpen, safeClose);
    const bodyMin = Math.min(safeOpen, safeClose);
    
    const high = bodyMax + Math.random() * variance * startPrice * 0.2;
    const low = Math.max(0.0001, bodyMin - Math.random() * variance * startPrice * 0.2);
    
    candles.push({
      open: parseFloat(safeOpen.toFixed(4)),
      high: parseFloat(high.toFixed(4)),
      low: parseFloat(low.toFixed(4)),
      close: parseFloat(safeClose.toFixed(4)),
      timestamp: currentPeriodStart - (count - 1 - i) * duration,
      volume: Math.floor(50 + Math.random() * 150)
    });
    
    currentPrice = safeClose;
  }
  
  return candles;
};

const formatCandleTime = (timestamp: number, tf: string): string => {
  const date = new Date(timestamp);
  const pad = (num: number) => num.toString().padStart(2, '0');
  if (tf === '1m' || tf === '5m') {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  } else {
    return `${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
};

export default function StandardUserDashboard({ 
  user, 
  onLogout, 
  onOpenProfile, 
  onOpenDeposit, 
  onOpenSend,
  onOpenWithdraw,
  path,
  navigate
}: StandardUserDashboardProps) {
  
  // Toast Hook
  const toast = useToast();

  // Real-time state
  const [profile, setProfile] = useState<UserAccount | null>(null);
  const [userTransactions, setUserTransactions] = useState<Transaction[]>([]);

  // Crypto MMF Investment states
  const [activeInvestments, setActiveInvestments] = useState<any[]>([]);
  const processingInvestmentsRef = useRef<Set<string>>(new Set());
  const [tradeMode, setTradeMode] = useState<'swap' | 'mmf'>('swap');
  const [tradeSubTab, setTradeSubTab] = useState<'arbitrage' | 'converter'>('arbitrage');
  const [mmfSubView, setMmfSubView] = useState<'main' | 'list' | 'form'>('main');
  const [selectedCoinForInvestment, setSelectedCoinForInvestment] = useState<CryptoPrice | null>(null);
  const [investmentAmount, setInvestmentAmount] = useState<string>('');
  const [investmentDays, setInvestmentDays] = useState<string>('24');
  const [investmentLoading, setInvestmentLoading] = useState<boolean>(false);
  const [investmentErrorState, setInvestmentErrorState] = useState<string | null>(null);
  const [investmentSuccessState, setInvestmentSuccessState] = useState<string | null>(null);

  const setInvestmentError = (msg: string | null) => {
    setInvestmentErrorState(msg);
    if (msg) toast.error(msg, 'Investment Error');
  };
  const setInvestmentSuccess = (msg: string | null) => {
    setInvestmentSuccessState(msg);
    if (msg) toast.success(msg, 'Investment Success');
  };
  const investmentError = investmentErrorState;
  const investmentSuccess = investmentSuccessState;
  
  // Live fluctuating crypto prices state
  const [cryptoPrices, setCryptoPrices] = useState<CryptoPrice[]>(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return STATIC_CRYPTO.map(c => ({ ...c, price: 0, change24h: 0 }));
    }
    return STATIC_CRYPTO;
  });
  
  // Selected coin for high-fidelity interactive modal/chart details
  const [selectedCoin, setSelectedCoin] = useState<CryptoPrice | null>(null);
  const [chartTimeframe, setChartTimeframe] = useState<'1m' | '5m' | '1h' | '4h'>('5m');
  const [hoveredCandle, setHoveredCandle] = useState<Candle | null>(null);
  const [isBalanceBlurred, setIsBalanceBlurred] = useState<boolean>(false);
  const [isEarnBalanceBlurred, setIsEarnBalanceBlurred] = useState<boolean>(false);
  const [earnDisplayMode, setEarnDisplayMode] = useState<'USD' | 'CRYPTO'>('USD');

  // Copy Trading Lead Experts & Active User Copy Trades states
  const [copyLeads, setCopyLeads] = useState<CopyTraderLead[]>([]);
  const [userCopyTrades, setUserCopyTrades] = useState<UserCopyTrade[]>([]);
  const [selectedLeadForCopy, setSelectedLeadForCopy] = useState<CopyTraderLead | null>(null);
  const [selectedContractForDetail, setSelectedContractForDetail] = useState<UserCopyTrade | null>(null);
  const [copyTradeStep, setCopyTradeStep] = useState<1 | 2 | 3>(1);
  const [copyTradePair, setCopyTradePair] = useState<string>('BTC/USDT');
  const [copyTradeAmountInput, setCopyTradeAmountInput] = useState<string>('50');
  const [copySignalCodeInput, setCopySignalCodeInput] = useState<string>('');
  const [isSubmittingCopy, setIsSubmittingCopy] = useState<boolean>(false);
  const [executionAnimStep, setExecutionAnimStep] = useState<number>(0);
  const [copyTradeViewTab, setCopyTradeViewTab] = useState<'contracts' | 'history'>('contracts');
  const [settledTradeReceipt, setSettledTradeReceipt] = useState<{
    leadName: string;
    leadPhotoUrl?: string;
    tradingPair: string;
    signalCode: string;
    tradedCapital: number;
    grossProfit: number;
    commissionCut: number;
    netProfit: number;
    commissionPct: number;
    newBalance: number;
    entryPrice: string;
    exitPrice: string;
    executedAt: string;
    leadObj?: CopyTraderLead;
  } | null>(null);

  // Trade Balance Transfer states (Transfer In / Transfer Out for Copy Signals)
  const [transferModalType, setTransferModalType] = useState<'IN' | 'OUT' | null>(null);
  const [transferAmountInput, setTransferAmountInput] = useState<string>('');
  const [isTransferring, setIsTransferring] = useState<boolean>(false);

  // Upgrade Expert & Principal Rollover State
  const [upgradeModalData, setUpgradeModalData] = useState<{
    oldTrade: UserCopyTrade;
    targetLead: CopyTraderLead;
  } | null>(null);
  const [isSubmittingUpgrade, setIsSubmittingUpgrade] = useState<boolean>(false);

  // Investment Packages & Quantify States
  const [investmentPackages, setInvestmentPackages] = useState<InvestmentPackage[]>([]);
  const [userInvestmentPackages, setUserInvestmentPackages] = useState<UserInvestmentPackage[]>([]);
  const [quantifySettings, setQuantifySettings] = useState<QuantifySettings>(DEFAULT_QUANTIFY_SETTINGS);
  const [quantifyClockTick, setQuantifyClockTick] = useState<number>(Date.now());
  const [selectedPackageForPurchase, setSelectedPackageForPurchase] = useState<InvestmentPackage | null>(null);
  const [selectedDiscountVoucherId, setSelectedDiscountVoucherId] = useState<string | null>(null);
  const [purchasedSuccessInfo, setPurchasedSuccessInfo] = useState<{
    pkg: InvestmentPackage;
    effectivePrice: number;
    effectiveDailyProfit: number;
    durationDays: number;
  } | null>(null);
  const [isPurchasingPackage, setIsPurchasingPackage] = useState<boolean>(false);
  const [quantifyingPackageId, setQuantifyingPackageId] = useState<string | null>(null);
  const [quantifySuccessReceipt, setQuantifySuccessReceipt] = useState<{
    packageName: string;
    profit: number;
    baseProfit?: number;
    boostBonus?: number;
    boostPercent?: number;
    newBalance: number;
  } | null>(null);
  const [showQuantifyContractsView, setShowQuantifyContractsView] = useState<boolean>(false);

  useEffect(() => {
    setSelectedDiscountVoucherId(null);
  }, [selectedPackageForPurchase?.id]);

  useEffect(() => {
    const timer = setInterval(() => {
      setQuantifyClockTick(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Notification Dropdown & Approval Alert states
  const [isNotificationsOpen, setIsNotificationsOpen] = useState<boolean>(false);
  const [notificationFilter, setNotificationFilter] = useState<'all' | 'deposits' | 'withdrawals'>('all');
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem('read_notification_ids');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Track previous transaction statuses to detect live real-time approval transitions
  const prevTxMapRef = useRef<Map<string, TransactionStatus | string>>(new Map());
  const isFirstTxLoadRef = useRef<boolean>(true);

  // Filter relevant notifications (Deposits, Withdrawals, P2P & Transferred Funds)
  const notificationItems = useMemo(() => {
    return userTransactions.filter(tx => 
      tx.type?.includes('deposit') || 
      tx.type?.includes('withdraw') ||
      tx.type === 'internal_receive' ||
      tx.type === 'internal_send'
    );
  }, [userTransactions]);

  // Unread count: items in the latest 3 notifications whose ID is NOT in readNotificationIds AND have status APPROVED or DECLINED
  const unreadNotificationCount = useMemo(() => {
    return notificationItems.slice(0, 3).filter(item => 
      !readNotificationIds.includes(item.id) && 
      (item.status === 'APPROVED' || item.status === 'DECLINED')
    ).length;
  }, [notificationItems, readNotificationIds]);

  // Mark all notifications as read
  const handleMarkAllNotificationsAsRead = () => {
    const allIds = notificationItems.map(item => item.id);
    const updated = Array.from(new Set([...readNotificationIds, ...allIds]));
    setReadNotificationIds(updated);
    try {
      localStorage.setItem('read_notification_ids', JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to save read notifications to localStorage:', e);
    }
  };

  // Mark single notification as read
  const handleMarkNotificationAsRead = (id: string) => {
    if (readNotificationIds.includes(id)) return;
    const updated = [...readNotificationIds, id];
    setReadNotificationIds(updated);
    try {
      localStorage.setItem('read_notification_ids', JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to save read notification to localStorage:', e);
    }
  };

  // Helper to format human-readable relative timestamp for notifications
  const formatNotificationTime = (createdAt: any) => {
    if (!createdAt) return 'Recent';
    const date = createdAt?.toDate 
      ? createdAt.toDate() 
      : new Date(createdAt?.seconds ? createdAt.seconds * 1000 : createdAt);
    if (isNaN(date.getTime())) return 'Recent';
    
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  // Filtered notifications list based on active tab - limited to the latest 3 transactions to avoid a long list
  const filteredNotifications = useMemo(() => {
    let list = notificationItems;
    if (notificationFilter === 'deposits') {
      list = notificationItems.filter(tx => tx.type?.includes('deposit'));
    } else if (notificationFilter === 'withdrawals') {
      list = notificationItems.filter(tx => tx.type?.includes('withdraw'));
    }
    return list.slice(0, 3);
  }, [notificationItems, notificationFilter]);

  // Helper to determine active signal window for expert (1 hour valid duration from start time)
  // Seamlessly handles both regular daily signals and standalone extra signals
  const [signalClockTick, setSignalClockTick] = useState<number>(Date.now());

  useEffect(() => {
    if (!selectedLeadForCopy) return;
    const timer = setInterval(() => {
      setSignalClockTick(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [selectedLeadForCopy]);

  const getActiveSignalForLead = (lead: CopyTraderLead) => {
    const regularSignals = Array.isArray(lead.signals) ? lead.signals.map(s => ({ ...s, isExtra: false })) : [];
    const extraSignals = Array.isArray(lead.extraSignals) ? lead.extraSignals.map(es => ({ ...es, isExtra: true })) : [];
    const allSignals: { id?: string; time: string; code: string; isExtra?: boolean; profitRate?: number; label?: string }[] = [
      ...regularSignals,
      ...extraSignals
    ];
    if (allSignals.length === 0) return null;
    
    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');

    // Get today's date in Kenya (Africa/Nairobi UTC+3)
    let kenyaDateParts: number[];
    try {
      kenyaDateParts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Africa/Nairobi',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
      }).format(now).split('/').map(Number);
    } catch {
      kenyaDateParts = [now.getMonth() + 1, now.getDate(), now.getFullYear()];
    }

    const m = pad(kenyaDateParts[0]);
    const d = pad(kenyaDateParts[1]);
    const y = kenyaDateParts[2];

    for (const sig of allSignals) {
      if (!sig.time) continue;
      const parts = sig.time.split(':');
      if (parts.length < 2) continue;
      const sigHour = parseInt(parts[0], 10);
      const sigMin = parseInt(parts[1], 10);
      if (isNaN(sigHour) || isNaN(sigMin)) continue;

      // ISO string representing signal start time in Kenya Time (UTC+03:00)
      const isoKenya = `${y}-${m}-${d}T${pad(sigHour)}:${pad(sigMin)}:00+03:00`;
      const sigStartMs = new Date(isoKenya).getTime();

      // 1 hour window = 3600000 ms
      if (now.getTime() >= sigStartMs && now.getTime() < sigStartMs + 3600000) {
        return sig;
      }
    }
    return null;
  };

  // Helper for live terminal status countdown & upcoming signal calculation
  const getLeadSignalWindowCountdown = (lead: CopyTraderLead) => {
    const regularSignals = Array.isArray(lead.signals) ? lead.signals.map(s => ({ ...s, isExtra: false })) : [];
    const extraSignals = Array.isArray(lead.extraSignals) ? lead.extraSignals.map(es => ({ ...es, isExtra: true })) : [];
    const allSignals: { id?: string; time: string; code: string; isExtra?: boolean; profitRate?: number; label?: string }[] = [
      ...regularSignals,
      ...extraSignals
    ];
    if (allSignals.length === 0) {
      return { isActive: false, activeSignal: null, nextSignal: null, countdownText: 'No Signals Scheduled', signalTime: '--:--', code: '' };
    }

    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');

    let kenyaDateParts: number[];
    try {
      kenyaDateParts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Africa/Nairobi',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
      }).format(now).split('/').map(Number);
    } catch {
      kenyaDateParts = [now.getMonth() + 1, now.getDate(), now.getFullYear()];
    }

    const m = pad(kenyaDateParts[0]);
    const d = pad(kenyaDateParts[1]);
    const y = kenyaDateParts[2];

    // Check if active right now
    for (const sig of allSignals) {
      if (!sig.time) continue;
      const parts = sig.time.split(':');
      if (parts.length < 2) continue;
      const sigHour = parseInt(parts[0], 10);
      const sigMin = parseInt(parts[1], 10);
      if (isNaN(sigHour) || isNaN(sigMin)) continue;

      const isoKenya = `${y}-${m}-${d}T${pad(sigHour)}:${pad(sigMin)}:00+03:00`;
      const sigStartMs = new Date(isoKenya).getTime();
      const sigEndMs = sigStartMs + 3600000;

      if (now.getTime() >= sigStartMs && now.getTime() < sigEndMs) {
        const diffSecs = Math.max(0, Math.floor((sigEndMs - now.getTime()) / 1000));
        const remMins = Math.floor(diffSecs / 60);
        const remSecs = diffSecs % 60;
        return {
          isActive: true,
          activeSignal: sig,
          nextSignal: null,
          remainingMs: sigEndMs - now.getTime(),
          countdownText: `${remMins}m ${remSecs < 10 ? '0' : ''}${remSecs}s`,
          signalTime: sig.time,
          code: sig.code
        };
      }
    }

    // Find next upcoming signal
    let closestFutureMs = Infinity;
    let closestSig = allSignals[0];

    for (const sig of allSignals) {
      if (!sig.time) continue;
      const parts = sig.time.split(':');
      if (parts.length < 2) continue;
      const sigHour = parseInt(parts[0], 10);
      const sigMin = parseInt(parts[1], 10);
      if (isNaN(sigHour) || isNaN(sigMin)) continue;

      const todayIso = `${y}-${m}-${d}T${pad(sigHour)}:${pad(sigMin)}:00+03:00`;
      const todayMs = new Date(todayIso).getTime();
      if (todayMs > now.getTime() && todayMs < closestFutureMs) {
        closestFutureMs = todayMs;
        closestSig = sig;
      }
    }

    if (closestFutureMs === Infinity) {
      for (const sig of allSignals) {
        if (!sig.time) continue;
        const parts = sig.time.split(':');
        if (parts.length < 2) continue;
        const sigHour = parseInt(parts[0], 10);
        const sigMin = parseInt(parts[1], 10);
        if (isNaN(sigHour) || isNaN(sigMin)) continue;

        const tomorrow = new Date(now.getTime() + 24 * 3600000);
        let tomParts: number[];
        try {
          tomParts = new Intl.DateTimeFormat('en-US', {
            timeZone: 'Africa/Nairobi',
            year: 'numeric',
            month: 'numeric',
            day: 'numeric',
          }).format(tomorrow).split('/').map(Number);
        } catch {
          tomParts = [tomorrow.getMonth() + 1, tomorrow.getDate(), tomorrow.getFullYear()];
        }
        const tomIso = `${tomParts[2]}-${pad(tomParts[0])}-${pad(tomParts[1])}T${pad(sigHour)}:${pad(sigMin)}:00+03:00`;
        const tomMs = new Date(tomIso).getTime();
        if (tomMs < closestFutureMs) {
          closestFutureMs = tomMs;
          closestSig = sig;
        }
      }
    }

    const diffSecs = Math.max(0, Math.floor((closestFutureMs - now.getTime()) / 1000));
    const hours = Math.floor(diffSecs / 3600);
    const mins = Math.floor((diffSecs % 3600) / 60);
    const secs = diffSecs % 60;

    return {
      isActive: false,
      activeSignal: null,
      nextSignal: closestSig,
      remainingMs: closestFutureMs - now.getTime(),
      countdownText: hours > 0 ? `${hours}h ${mins}m ${secs < 10 ? '0' : ''}${secs}s` : `${mins}m ${secs < 10 ? '0' : ''}${secs}s`,
      signalTime: closestSig?.time || '13:00',
      code: closestSig?.code || ''
    };
  };

  const handleCopyReferralLink = () => {
    const code = profile?.uniqueCode || profile?.referralSource || user?.uid?.substring(0, 8) || 'LONGPAY';
    const link = `${window.location.origin}/?ref=${code}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link);
    }
    toast.success('Referral link copied to clipboard! Share with friends to unlock 24h of Extra Signal access on their first deposit.', 'Referral Link Copied');
  };

  // Helper to check if a specific signal code or signal time has already been executed today by the user
  const isSignalExecutedToday = (lead: CopyTraderLead, signal: { time: string; code: string }) => {
    if (!lead || !signal || !userCopyTrades) return false;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    return userCopyTrades.some((trade) => {
      const isSameLead = trade.leadId === lead.id || trade.leadName === lead.name;
      if (!isSameLead) return false;

      const targetCode = (signal.code || '').toUpperCase();

      // Check executedSignals array if available
      if (Array.isArray(trade.executedSignals) && trade.executedSignals.length > 0) {
        const found = trade.executedSignals.some((sigLog: any) => {
          const sigCode = (sigLog.code || '').toUpperCase();
          const isSameCodeOrTime = (targetCode && sigCode === targetCode) || sigLog.time === signal.time;
          if (!isSameCodeOrTime) return false;

          const sigDate = sigLog.executedAt?.seconds
            ? new Date(sigLog.executedAt.seconds * 1000)
            : new Date(sigLog.executedAt || 0);
          return sigDate >= todayStart;
        });
        if (found) return true;
      }

      // Check main trade fields (fallback)
      const tradeCode = (trade.signalCode || '').toUpperCase();
      const isSameSignal = (targetCode && tradeCode === targetCode) || trade.signalTime === signal.time;
      if (!isSameSignal) return false;

      const tradeDate = trade.createdAt?.seconds 
        ? new Date(trade.createdAt.seconds * 1000) 
        : new Date(trade.createdAt || 0);

      const updateDate = trade.updatedAt?.seconds
        ? new Date(trade.updatedAt.seconds * 1000)
        : trade.updatedAt
        ? new Date(trade.updatedAt)
        : tradeDate;

      return (tradeDate >= todayStart || updateDate >= todayStart);
    });
  };

  // Helper to merge active trades per lead expert so cards and modal show 100% identical stats
  const getMergedActiveContracts = (trades: UserCopyTrade[]): UserCopyTrade[] => {
    const activeList = (trades || []).filter(t => t.status === 'ACTIVE');
    const groupedMap: Record<string, UserCopyTrade> = {};

    activeList.forEach((trade) => {
      const key = trade.leadId || trade.leadName || trade.id;
      const sigs = Array.isArray(trade.executedSignals) && trade.executedSignals.length > 0
        ? trade.executedSignals
        : trade.signalCode ? [{ code: trade.signalCode, time: trade.signalTime, executedAt: trade.createdAt || new Date().toISOString() }] : [];

      if (!groupedMap[key]) {
        groupedMap[key] = { 
          ...trade, 
          executedSignals: [...sigs] 
        };
      } else {
        const existing = groupedMap[key];
        existing.netProfit = parseFloat(((existing.netProfit || 0) + (trade.netProfit || 0)).toFixed(2));
        existing.grossProfit = parseFloat(((existing.grossProfit || 0) + (trade.grossProfit || 0)).toFixed(2));
        existing.commissionDeducted = parseFloat(((existing.commissionDeducted || 0) + (trade.commissionDeducted || 0)).toFixed(2));
        existing.contractCapital = Math.max(existing.contractCapital || 0, trade.contractCapital || trade.amount || 0);
        existing.amount = Math.max(existing.amount || 0, trade.amount || trade.contractCapital || 0);
        existing.executedSignals = [...(existing.executedSignals || []), ...sigs];
      }
    });

    return Object.values(groupedMap);
  };

  // Check if routed to view a specific active contract (e.g. from withdrawal workflow)
  useEffect(() => {
    const contractToOpen = localStorage.getItem('view_active_contract_id');
    if (contractToOpen && userCopyTrades && userCopyTrades.length > 0) {
      const activeContracts = getMergedActiveContracts(userCopyTrades);
      let target: UserCopyTrade | undefined;
      if (contractToOpen !== 'any') {
        target = activeContracts.find(t => t.id === contractToOpen || t.leadId === contractToOpen || t.leadName === contractToOpen)
          || userCopyTrades.find(t => t.id === contractToOpen || t.leadId === contractToOpen || t.leadName === contractToOpen);
      }
      const contractToShow = target || activeContracts[0] || userCopyTrades.find(t => (t.status || '').toString().trim().toUpperCase() === 'ACTIVE') || userCopyTrades[0];
      if (contractToShow) {
        setSelectedContractForDetail(contractToShow);
        setActiveTab('trade');
      }
      localStorage.removeItem('view_active_contract_id');
    }
  }, [userCopyTrades, path]);

  // Helper to calculate locked contract capital and free transferrable amount on copy trading
  const getCopyTradeLockedAndFree = () => {
    const tradeBal = profile?.tradeBalance ?? 0;
    const activeContractCapitalByLead: Record<string, number> = {};

    const mergedTrades = getMergedActiveContracts(userCopyTrades);
    mergedTrades.forEach((trade) => {
      const leadKey = trade.leadId || trade.leadName || 'default-lead';
      const capital = trade.contractCapital || trade.amount || 0;
      if (capital > 0) {
        const contract = getContractProgressDetails(trade);
        if (!contract.isUnlocked && trade.status === 'ACTIVE') {
          activeContractCapitalByLead[leadKey] = Math.max(
            activeContractCapitalByLead[leadKey] || 0,
            capital
          );
        }
      }
    });

    const rawLockedCapital = Object.values(activeContractCapitalByLead).reduce((a, b) => a + b, 0);
    const lockedCapital = Math.min(rawLockedCapital, tradeBal);
    const freeTransferrable = Math.max(0, tradeBal - lockedCapital);

    return { lockedCapital, freeTransferrable, activeContractCapitalByLead, rawLockedCapital };
  };

  // Helper to calculate contract progress details for active copy trades
  const getContractProgressDetails = (trade: UserCopyTrade) => {
    const durationDays = trade.contractDurationDays || 30;
    const startDate = trade.contractStartDate?.seconds 
      ? new Date(trade.contractStartDate.seconds * 1000) 
      : trade.createdAt?.seconds 
      ? new Date(trade.createdAt.seconds * 1000) 
      : new Date(trade.createdAt || Date.now());

    const now = new Date();

    // Determine signals per day for this lead trader
    const lead = copyLeads.find(l => l.id === trade.leadId || l.name === trade.leadName) 
      || DEFAULT_COPY_LEADS.find(l => l.id === trade.leadId || l.name === trade.leadName);
    const numSignalsPerDay = Math.max(1, lead?.signals?.length || 2);

    // Get executed signals list
    const executedSignalsList = Array.isArray(trade.executedSignals) && trade.executedSignals.length > 0
      ? trade.executedSignals
      : trade.signalCode
      ? [{ code: trade.signalCode, time: trade.signalTime, executedAt: trade.createdAt || new Date().toISOString() }]
      : [];
    
    const executedCount = executedSignalsList.length;

    // 1 workday is complete when a user has executed the signal codes of that day (numSignalsPerDay signal codes)
    const workdaysElapsed = Math.min(
      durationDays,
      Math.floor(executedCount / numSignalsPerDay)
    );

    const workdaysRemaining = Math.max(0, durationDays - workdaysElapsed);
    const progressPct = Math.min(100, Math.round((workdaysElapsed / durationDays) * 100));
    const isUnlocked = workdaysElapsed >= durationDays;

    // Calculate target completion date (adding durationDays workdays, Monday to Saturday, skipping Sundays)
    let targetEndDate = new Date(startDate);
    let daysAdded = 0;
    while (daysAdded < durationDays) {
      targetEndDate.setDate(targetEndDate.getDate() + 1);
      if (targetEndDate.getDay() !== 0) { // Sunday is 0, Monday-Saturday are 1-6
        daysAdded++;
      }
    }

    // Time remaining calculations
    const diffMs = targetEndDate.getTime() - now.getTime();
    const hoursRemainingTotal = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60)));
    const daysRemainingCalendar = Math.floor(hoursRemainingTotal / 24);
    const hoursRemainingModulo = hoursRemainingTotal % 24;

    return {
      durationDays,
      startDate,
      targetEndDate,
      workdaysElapsed,
      workdaysRemaining,
      progressPct,
      isUnlocked,
      daysRemainingCalendar,
      hoursRemainingModulo
    };
  };

  // Helper to determine if the user is eligible for Extra Signals:
  // 1. New User Welcome Boost: First 3 days (72h) from active contract start
  // 2. Referral First-Deposit Pass: Unlocked for 24h from a referred user's first deposit (extraSignalPassUntil > now)
  const getExtraSignalEligibility = (lead?: CopyTraderLead | null) => {
    const now = Date.now();

    // 1. Check New User Contract Boost (First 3 Days = 72 hours)
    let contractTrade: UserCopyTrade | undefined;
    if (lead) {
      contractTrade = userCopyTrades.find(
        t => (t.leadId === lead.id || t.leadName === lead.name) && t.status === 'ACTIVE'
      );
    }
    if (!contractTrade) {
      contractTrade = userCopyTrades.find(t => t.status === 'ACTIVE');
    }

    if (contractTrade) {
      // Use original welcome boost initial date if this contract was upgraded from an earlier contract
      const rawBoostDate = contractTrade.welcomeBoostInitialDate 
        || contractTrade.originalContractStartDate 
        || contractTrade.contractStartDate 
        || contractTrade.createdAt;

      const startMs = rawBoostDate?.seconds
        ? rawBoostDate.seconds * 1000
        : rawBoostDate?.toMillis
        ? rawBoostDate.toMillis()
        : new Date(rawBoostDate || Date.now()).getTime();

      const elapsedMs = now - startMs;
      const seventyTwoHoursMs = 72 * 60 * 60 * 1000;
      if (elapsedMs >= 0 && elapsedMs < seventyTwoHoursMs) {
        const remainingMs = seventyTwoHoursMs - elapsedMs;
        const hoursLeft = Math.ceil(remainingMs / (1000 * 60 * 60));
        const dayNumber = Math.min(3, Math.floor(elapsedMs / (24 * 60 * 60 * 1000)) + 1);
        return {
          eligible: true,
          reason: 'new_user_boost' as const,
          hoursLeft,
          dayNumber,
          badgeText: `3-Day Welcome Boost (Day ${dayNumber}/3 • ${hoursLeft}h left)`,
          description: 'You are within the 3-day welcome window from your contract start. All high-yield Extra Signals are unlocked!'
        };
      }
    }

    // 2. Check Referral First-Deposit 24h Pass
    const extraPass = (profile as any)?.extraSignalPassUntil;
    if (extraPass) {
      const passExpiryMs = extraPass.seconds
        ? extraPass.seconds * 1000
        : extraPass.toMillis
        ? extraPass.toMillis()
        : new Date(extraPass).getTime();

      if (passExpiryMs > now) {
        const remainingMs = passExpiryMs - now;
        const hoursLeft = Math.ceil(remainingMs / (1000 * 60 * 60));
        return {
          eligible: true,
          reason: 'referral_boost' as const,
          hoursLeft,
          dayNumber: 0,
          badgeText: `24h Referral Boost Active (${hoursLeft}h left)`,
          description: 'Unlocked for 24 hours from your referral completing their first deposit!'
        };
      }
    }

    // 3. Locked
    return {
      eligible: false,
      reason: 'locked' as const,
      hoursLeft: 0,
      dayNumber: 0,
      badgeText: 'Extra Signal Locked',
      description: 'Unlocked for the first 3 days of your contract, or for 24h whenever someone you referred makes their first deposit.'
    };
  };

  const getWalletBalance = (prof?: UserAccount | null): number => {
    if (!prof) return 0;
    if (typeof prof.balance === 'number' && !isNaN(prof.balance)) {
      return prof.balance;
    }
    if (typeof prof.usdtBalance === 'number' && !isNaN(prof.usdtBalance)) {
      return prof.usdtBalance;
    }
    return 0;
  };

  const handleConfirmTransferIn = async () => {
    const amount = parseFloat(transferAmountInput);
    const walletBal = getWalletBalance(profile);
    if (!amount || isNaN(amount) || amount <= 0) {
      toast.error('Please enter a valid transfer amount greater than 0.', 'Invalid Amount');
      return;
    }
    if (amount > walletBal) {
      toast.error(`Insufficient wallet balance. You have $${walletBal.toFixed(2)} available in your system wallet.`, 'Insufficient Funds');
      return;
    }

    setIsTransferring(true);
    try {
      const userRef = doc(db, 'users', user.uid);
      const newWalletBal = Math.max(0, walletBal - amount);
      const currentTradeBal = profile?.tradeBalance ?? 0;
      const newTradeBal = currentTradeBal + amount;

      await updateDoc(userRef, {
        balance: parseFloat(newWalletBal.toFixed(2)),
        usdtBalance: parseFloat(newWalletBal.toFixed(2)),
        tradeBalance: parseFloat(newTradeBal.toFixed(2))
      });

      await addDoc(collection(db, 'transactions'), {
        userId: user.uid,
        userEmail: user.email || '',
        type: 'trade_balance_transfer_in',
        title: 'Transfer In (Trade Account)',
        amount: amount,
        status: 'APPROVED',
        createdAt: new Date(),
        paymentMessage: `Transferred $${amount.toFixed(2)} USD from Wallet Balance to Trade Balance`
      });

      toast.success(`Successfully transferred $${amount.toFixed(2)} USD into your Trade Balance!`, 'Transfer Complete');
      setTransferModalType(null);
      setTransferAmountInput('');
    } catch (err: any) {
      console.error('Transfer in error:', err);
      toast.error(`Failed to complete transfer: ${err.message}`, 'Transfer Error');
    } finally {
      setIsTransferring(false);
    }
  };

  const handleConfirmTransferOut = async () => {
    const amount = parseFloat(transferAmountInput);
    const tradeBal = profile?.tradeBalance ?? 0;
    if (!amount || isNaN(amount) || amount <= 0) {
      toast.error('Please enter a valid transfer amount greater than 0.', 'Invalid Amount');
      return;
    }
    if (amount > tradeBal) {
      toast.error(`Insufficient trade balance. You have $${tradeBal.toFixed(2)} in your trade balance.`, 'Insufficient Funds');
      return;
    }

    const { lockedCapital, freeTransferrable } = getCopyTradeLockedAndFree();

    if (amount > freeTransferrable) {
      toast.error(
        `Cannot transfer out contracted capital ($${lockedCapital.toFixed(2)}) until the contract duration is complete. Maximum movable amount to transfer out is $${freeTransferrable.toFixed(2)}.`,
        'Contracted Capital'
      );
      return;
    }

    setIsTransferring(true);
    try {
      const userRef = doc(db, 'users', user.uid);
      const currentWalletBal = getWalletBalance(profile);
      const newWalletBal = currentWalletBal + amount;
      const newTradeBal = Math.max(0, tradeBal - amount);

      await updateDoc(userRef, {
        balance: parseFloat(newWalletBal.toFixed(2)),
        usdtBalance: parseFloat(newWalletBal.toFixed(2)),
        tradeBalance: parseFloat(newTradeBal.toFixed(2))
      });

      await addDoc(collection(db, 'transactions'), {
        userId: user.uid,
        userEmail: user.email || '',
        type: 'trade_balance_transfer_out',
        title: 'Transfer Out (Main Wallet)',
        amount: amount,
        status: 'APPROVED',
        createdAt: new Date(),
        paymentMessage: `Transferred $${amount.toFixed(2)} USD from Trade Balance to Wallet Balance`
      });

      toast.success(`Successfully transferred $${amount.toFixed(2)} USD from Trade Balance back to Wallet Balance!`, 'Transfer Complete');
      setTransferModalType(null);
      setTransferAmountInput('');
    } catch (err: any) {
      console.error('Transfer out error:', err);
      toast.error(`Failed to complete transfer: ${err.message}`, 'Transfer Error');
    } finally {
      setIsTransferring(false);
    }
  };

  // Active Coin for Dedicated Quick Arbitrage Guide Page
  const [arbitrageGuideCoin, setArbitrageGuideCoin] = useState<{
    symbol: string;
    name: string;
    price: number;
    spreadPct: number;
    extMin: number;
    extMax: number;
    platforms: string[];
  } | null>(null);

  // Live Persistent Candlestick Engine
  const [candlesCache, setCandlesCache] = useState<Record<string, Candle[]>>({});

  // Initialize cache if missing
  useEffect(() => {
    if (!selectedCoin) return;
    const liveCoin = cryptoPrices.find(c => c.symbol === selectedCoin.symbol) || selectedCoin;
    const tf = chartTimeframe;
    const cacheKey = `${liveCoin.symbol}-${tf}`;

    setCandlesCache(prev => {
      if (prev[cacheKey]) return prev;
      const baseCandles = generateCandleData(liveCoin.price, liveCoin.change24h, tf);
      return {
        ...prev,
        [cacheKey]: baseCandles
      };
    });
  }, [selectedCoin?.symbol, chartTimeframe]);

  // Real-time wall-clock precision candlestick tracker and ticker
  useEffect(() => {
    const interval = setInterval(() => {
      if (!selectedCoin) return;
      const liveCoin = cryptoPrices.find(c => c.symbol === selectedCoin.symbol) || selectedCoin;
      const tf = chartTimeframe;
      const cacheKey = `${liveCoin.symbol}-${tf}`;
      const duration = TIMEFRAME_DURATIONS[tf] || 300000;
      const now = Date.now();
      const currentPeriodStart = Math.floor(now / duration) * duration;

      setCandlesCache(prev => {
        const existing = prev[cacheKey];
        if (!existing) {
          const baseCandles = generateCandleData(liveCoin.price, liveCoin.change24h, tf);
          return {
            ...prev,
            [cacheKey]: baseCandles
          };
        }

        const updated = [...existing];
        const lastIdx = updated.length - 1;
        if (lastIdx >= 0) {
          const last = updated[lastIdx];
          
          if (last.timestamp < currentPeriodStart) {
            // Timeframes rule: Once time expires, the active candle closes, and we open a new one
            const prevClose = last.close;
            const newCandle: Candle = {
              open: prevClose,
              high: Math.max(prevClose, liveCoin.price),
              low: Math.min(prevClose, liveCoin.price),
              close: liveCoin.price,
              timestamp: currentPeriodStart,
              volume: Math.floor(50 + Math.random() * 150)
            };
            updated.push(newCandle);
            if (updated.length > 24) {
              updated.shift();
            }
          } else {
            // Live feedback: update high, low, close of the active candle in real-time
            const newClose = liveCoin.price;
            const newHigh = Math.max(last.high, newClose);
            const newLow = Math.min(last.low, newClose);
            updated[lastIdx] = {
              ...last,
              high: parseFloat(newHigh.toFixed(4)),
              low: parseFloat(newLow.toFixed(4)),
              close: parseFloat(newClose.toFixed(4))
            };
          }
        }
        return {
          ...prev,
          [cacheKey]: updated
        };
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [selectedCoin?.symbol, chartTimeframe, cryptoPrices]);
  const [quickTradeType, setQuickTradeType] = useState<'BUY' | 'SELL'>('BUY');
  const [quickTradeAmount, setQuickTradeAmount] = useState<string>('');
  const [tradeMessageState, setTradeMessageState] = useState<{ text: string; isError: boolean } | null>(null);
  const setTradeMessage = (msg: { text: string; isError: boolean } | null) => {
    setTradeMessageState(msg);
    if (msg) {
      if (msg.isError) toast.error(msg.text, 'Trade Error');
      else toast.success(msg.text, 'Trade Executed');
    }
  };
  const tradeMessage = tradeMessageState;
  const [tradeLoading, setTradeLoading] = useState(false);

  // Bottom Sticky Nav Tab
  const [activeTab, setActiveTab] = useState<'home' | 'wallet' | 'trade' | 'history'>('home');
  
  // Sync bottom tab selection with current path
  useEffect(() => {
    if (path === '/wallet') {
      setActiveTab('wallet');
      setShowQuantifyContractsView(false);
    } else if (path === '/trade' || path === '/earn') {
      setActiveTab('trade');
      setShowQuantifyContractsView(false);
    } else if (path === '/history') {
      setActiveTab('history');
      setShowQuantifyContractsView(false);
    } else {
      setActiveTab('home');
      setShowQuantifyContractsView(false);
    }
  }, [path]);

  const handleTabChange = (tabId: 'home' | 'wallet' | 'trade' | 'history') => {
    setActiveTab(tabId);
    setShowQuantifyContractsView(false);
    setArbitrageGuideCoin(null);
    if (tabId === 'home') {
      navigate('/dashboard');
    } else {
      navigate(`/${tabId}`);
    }
  };

  // Investment Package Purchase Handler
  const handlePurchasePackage = async (
    pkg: InvestmentPackage,
    appliedVoucher?: ActiveDiscountVoucher | null
  ) => {
    const nowMs = Date.now();
    const pricing = getEffectivePackagePricing(pkg, nowMs);
    const slotStatus = getPackageSlotStatus(pkg);
    const voucherCalc = calculateVoucherDiscount(pricing.effectivePrice, appliedVoucher, nowMs);
    const finalPrice = voucherCalc.finalPrice;
    const effectiveDailyProfit = pricing.effectiveDailyProfit;
    const durationDays = pricing.durationDays;
    const walletBal = getWalletBalance(profile);

    if (profile?.tradeEnabled === false) {
      toast.error('Trading and investment activities are currently paused for your account. Please contact support.', 'Account Paused');
      return;
    }

    if (slotStatus.isSoldOut) {
      toast.error(`All allocation slots for ${pkg.name} are currently filled. Please select another available tier.`, 'Allocation Filled');
      return;
    }

    if (finalPrice > walletBal) {
      toast.error(
        `Insufficient balance ($${walletBal.toFixed(2)} USD). Package price is $${finalPrice.toFixed(2)} USD. Please deposit funds first.`,
        'Insufficient Balance'
      );
      onOpenDeposit('USDT');
      return;
    }

    setIsPurchasingPackage(true);
    try {
      const newBal = roundCurrency(Math.max(0, walletBal - finalPrice));
      const userRef = doc(db, 'users', user.uid);
      const userUpdate: Record<string, any> = {
        balance: newBal,
        usdtBalance: newBal
      };

      if (voucherCalc.appliedVoucher) {
        userUpdate.activeDiscountVouchers = (profile?.activeDiscountVouchers || []).filter(
          (v) => v.id !== voucherCalc.appliedVoucher!.id
        );
      }

      await updateDoc(userRef, userUpdate);

      // Add user package document with the real effective promo & voucher terms
      await addDoc(collection(db, 'user_packages'), {
        userId: user.uid,
        userEmail: user.email || '',
        packageId: pkg.id,
        packageName: pkg.name,
        price: finalPrice,
        dailyProfit: effectiveDailyProfit,
        durationDays,
        badge: pkg.badge || '',
        voucherCode: voucherCalc.appliedVoucher?.code || '',
        voucherDiscountSaved: voucherCalc.discountAmount,
        daysQuantified: 0,
        totalProfitClaimed: 0,
        lastQuantifiedDate: '',
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      // Atomically increment real slotsClaimed on Firestore package document when present
      const isPersistedPkg = investmentPackages.some((p) => p.id === pkg.id);
      if (isPersistedPkg) {
        try {
          await updateDoc(doc(db, 'investment_packages', pkg.id), {
            slotsClaimed: increment(1),
            updatedAt: serverTimestamp()
          });
        } catch (slotErr) {
          console.warn('Slot counter sync skipped:', slotErr);
        }
      }

      const discountNotes: string[] = [];
      if (pricing.hasPriceDiscount) {
        discountNotes.push(`Promo saved $${pricing.savingsAmount.toFixed(2)}`);
      }
      if (voucherCalc.appliedVoucher && voucherCalc.discountAmount > 0) {
        discountNotes.push(`Voucher ${voucherCalc.appliedVoucher.code} saved $${voucherCalc.discountAmount.toFixed(2)}`);
      }

      // Add transaction log
      await addDoc(collection(db, 'transactions'), {
        userId: user.uid,
        userEmail: user.email || '',
        type: 'package_purchase',
        title: `Quantify Package: ${pkg.name}`,
        amount: finalPrice,
        coinSymbol: 'USDT',
        status: 'APPROVED',
        createdAt: serverTimestamp(),
        paymentMessage: `Activated ${pkg.name} package for $${finalPrice.toFixed(2)} USD${discountNotes.length > 0 ? ` (${discountNotes.join(' · ')})` : ''}. Yields +$${effectiveDailyProfit.toFixed(2)} USD daily for ${durationDays} days.`
      });

      setSelectedPackageForPurchase(null);
      setSelectedDiscountVoucherId(null);
      setPurchasedSuccessInfo({
        pkg,
        effectivePrice: finalPrice,
        effectiveDailyProfit,
        durationDays
      });
    } catch (err: any) {
      console.error('Purchase error:', err);
      toast.error('Failed to complete purchase: ' + err.message, 'Purchase Error');
    } finally {
      setIsPurchasingPackage(false);
    }
  };

  // Quantify Profit Handler
  const handleQuantifyPackage = async (userPkg: UserInvestmentPackage) => {
    if (profile?.tradeEnabled === false) {
      toast.error('Quantify and trading activities are currently paused for your account.', 'Trading Paused');
      return;
    }

    const unlockStatus = isQuantifyUnlocked(quantifySettings);
    if (!unlockStatus.unlocked) {
      toast.info(
        `Quantify is locked. Unlocks today at ${formatUnlockTime(quantifySettings.unlockHour ?? 14, quantifySettings.unlockMinute ?? 0)} EAT (in ${unlockStatus.countdownText}).`,
        'Quantify Locked'
      );
      return;
    }

    const eatTime = getCurrentEatTime();
    if (userPkg.lastQuantifiedDate === eatTime.dateStr) {
      toast.info(
        `You have already claimed today's daily profit for ${userPkg.packageName}! Next unlock is tomorrow at ${formatUnlockTime(quantifySettings.unlockHour ?? 14, quantifySettings.unlockMinute ?? 0)} EAT.`,
        'Already Quantified Today'
      );
      return;
    }

    setQuantifyingPackageId(userPkg.id);

    try {
      // 2.2s execution animation
      await new Promise(resolve => setTimeout(resolve, 2200));

      const boosted = calculateBoostedDailyProfit(
        Number(userPkg.dailyProfit) || 0,
        profile?.quantifyYieldBoost,
        Date.now()
      );
      const dailyProfit = boosted.totalProfit;
      const currentBal = getWalletBalance(profile);
      const newBal = roundCurrency(currentBal + dailyProfit);
      const newDays = (userPkg.daysQuantified || 0) + 1;
      const isCompleted = newDays >= userPkg.durationDays;

      // Update user wallet balance
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        balance: newBal,
        usdtBalance: newBal
      });

      // Update user package
      const userPkgRef = doc(db, 'user_packages', userPkg.id);
      await updateDoc(userPkgRef, {
        lastQuantifiedDate: eatTime.dateStr,
        lastQuantifiedAt: serverTimestamp(),
        daysQuantified: newDays,
        totalProfitClaimed: roundCurrency((userPkg.totalProfitClaimed || 0) + dailyProfit),
        status: isCompleted ? 'COMPLETED' : 'ACTIVE',
        updatedAt: serverTimestamp()
      });

      // Log transaction
      await addDoc(collection(db, 'transactions'), {
        userId: user.uid,
        userEmail: user.email || '',
        type: 'investment_earning',
        title: `Quantify Profit (${userPkg.packageName})`,
        amount: dailyProfit,
        coinSymbol: 'USDT',
        status: 'APPROVED',
        createdAt: serverTimestamp(),
        paymentMessage: boosted.isBoosted
          ? `Daily quantitative return for ${userPkg.packageName} ($${boosted.baseProfit.toFixed(2)} base + $${boosted.bonusAmount.toFixed(2)} from +${boosted.bonusPercent}% Yield Boost) credited to wallet balance.`
          : `Daily quantitative return for ${userPkg.packageName} package credited to wallet balance.`
      });

      setQuantifySuccessReceipt({
        packageName: userPkg.packageName,
        profit: dailyProfit,
        baseProfit: boosted.baseProfit,
        boostBonus: boosted.bonusAmount,
        boostPercent: boosted.bonusPercent,
        newBalance: newBal
      });

      toast.success(
        boosted.isBoosted
          ? `+$${dailyProfit.toFixed(2)} USD daily profit (includes +${boosted.bonusPercent}% Yield Boost) credited to your wallet!`
          : `+$${dailyProfit.toFixed(2)} USD daily profit successfully credited to your wallet balance!`,
        'Daily Profit Credited'
      );
    } catch (err: any) {
      console.error('Quantify error:', err);
      toast.error('Failed to quantify profit: ' + err.message, 'Quantify Error');
    } finally {
      setQuantifyingPackageId(null);
    }
  };
  
  // UI States
  const isLightTheme = true;
  const [searchQuery, setSearchQuery] = useState('');
  const [userLoaded, setUserLoaded] = useState(false);
  const [pricesLoaded, setPricesLoaded] = useState(false);
  const [isUsingFallbackPrices, setIsUsingFallbackPrices] = useState(false);
  const [pricesLoadError, setPricesLoadError] = useState<string | null>(null);
  const [isDraggingSupport, setIsDraggingSupport] = useState(false);
  const dragStartTimeRef = useRef<number>(0);

  const loading = !userLoaded || (!pricesLoaded && !isUsingFallbackPrices);

  // Helper to re-fetch crypto prices from Firestore backend & trigger sync
  const refetchPricesFromBackend = async () => {
    try {
      const pricesCol = collection(db, 'crypto_prices');
      const snap = await getDocs(pricesCol);
      if (!snap.empty) {
        const fetched = snap.docs.map(doc => doc.data() as CryptoPrice);
        setCryptoPrices(mergeWithDefaultRates(fetched));
        setPricesLoaded(true);
        setIsUsingFallbackPrices(false);
        setPricesLoadError(null);
      }
      syncLiveCryptoPrices(db).catch(console.error);
    } catch (err) {
      console.warn("Failed to refetch prices on network recovery:", err);
    }
  };

  // Re-fetch prices when entering trade tab
  useEffect(() => {
    if (activeTab === 'trade') {
      refetchPricesFromBackend();
    }
  }, [activeTab]);

  // Safety timeout to avoid getting stuck if Firestore prices fetch is slow or blocked
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!pricesLoaded) {
        console.warn("Crypto prices fetch timed out. Falling back to default offline prices.");
        setIsUsingFallbackPrices(true);
        setPricesLoadError("Network latency detected. Displaying offline rates.");
        setCryptoPrices(mergeWithDefaultRates(STATIC_CRYPTO));
      }
    }, 10000); // 10 seconds timeout

    return () => clearTimeout(timer);
  }, [pricesLoaded]);

  // Listen to network status (online/offline)
  useEffect(() => {
    let wasOffline = false;

    const handleOnline = () => {
      refetchPricesFromBackend();
      if (wasOffline) {
        toast.success('Connection restored! Re-synced live rates from server.', 'Online');
        wasOffline = false;
      }
    };
    const handleOffline = () => {
      wasOffline = true;
      setIsUsingFallbackPrices(true);
      toast.warning('No internet connection. Offline mode activated.', 'Offline');
      setCryptoPrices(mergeWithDefaultRates(STATIC_CRYPTO));
    };
    const handleFocus = () => {
      // Quietly refresh rates on focus without spamming toasts
      refetchPricesFromBackend();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      window.addEventListener('focus', handleFocus);
      if (!navigator.onLine) {
        handleOffline();
      }
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener('focus', handleFocus);
      }
    };
  }, []);

  // Arbitrage Config State
  const [arbitrageConfig, setArbitrageConfig] = useState<ArbitrageConfig | null>(null);

  // Arbitrage Calculator input states
  const [arbAmount1, setArbAmount1] = useState('0.5');
  const [arbAmount2, setArbAmount2] = useState('5.0');

  // Quick Trade state (simulation in trade tab)
  const [tradeFrom, setTradeFrom] = useState('BTC');
  const [tradeTo, setTradeTo] = useState('USDT');
  const [tradeAmount, setTradeAmount] = useState('');
  const [tradeResult, setTradeResult] = useState<number | null>(null);

  // Real-time listener for Firestore profile, transactions & crypto prices
  useEffect(() => {
    const userRef = doc(db, 'users', user.uid);
    const unsubscribeUser = onSnapshot(userRef, (snapshot) => {
      if (snapshot.exists()) {
        setProfile(snapshot.data() as UserAccount);
      }
      setUserLoaded(true);
    }, (err) => {
      console.error("Error listening to user doc:", err);
      setUserLoaded(true);
    });

    const txCol = collection(db, 'transactions');
    const q = query(txCol, where('userId', '==', user.uid));
    const unsubscribeTx = onSnapshot(q, (snapshot) => {
      const txs = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as Transaction));
      txs.sort((a, b) => {
        const aTime = a.createdAt?.seconds || 0;
        const bTime = b.createdAt?.seconds || 0;
        return bTime - aTime;
      });

      // Detect real-time status transitions (e.g. admin approves deposit or withdrawal)
      if (!isFirstTxLoadRef.current) {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'modified') {
            const modifiedTx = { ...change.doc.data(), id: change.doc.id } as Transaction;
            const prevStatus = prevTxMapRef.current.get(modifiedTx.id);

            if (prevStatus && prevStatus !== modifiedTx.status) {
              const coin = modifiedTx.coinSymbol || 'USDT';
              const isDeposit = modifiedTx.type?.includes('deposit');
              const isWithdraw = modifiedTx.type?.includes('withdraw');

              if (modifiedTx.status === 'APPROVED') {
                if (isDeposit) {
                  toast.success(
                    `Your deposit of $${Number(modifiedTx.amount || 0).toFixed(2)} ${coin} has been approved and credited!`,
                    'Deposit Confirmed'
                  );
                } else if (isWithdraw) {
                  toast.success(
                    `Your withdrawal of $${Number(modifiedTx.amount || 0).toFixed(2)} ${coin} has been approved!`,
                    'Withdrawal Approved'
                  );
                } else {
                  toast.success(
                    `Transaction of $${Number(modifiedTx.amount || 0).toFixed(2)} ${coin} was approved!`,
                    'Transaction Approved'
                  );
                }
              } else if (modifiedTx.status === 'DECLINED') {
                if (isDeposit) {
                  toast.error(
                    `Your deposit of $${Number(modifiedTx.amount || 0).toFixed(2)} ${coin} was declined.`,
                    'Deposit Declined'
                  );
                } else if (isWithdraw) {
                  toast.error(
                    `Your withdrawal of $${Number(modifiedTx.amount || 0).toFixed(2)} ${coin} was declined and returned to balance.`,
                    'Withdrawal Declined'
                  );
                }
              }
            }
          }
        });
      }
      isFirstTxLoadRef.current = false;

      // Update previous status tracking map
      const nextMap = new Map<string, TransactionStatus | string>();
      txs.forEach(t => nextMap.set(t.id, t.status));
      prevTxMapRef.current = nextMap;

      setUserTransactions(txs);
    });

    const pricesCol = collection(db, 'crypto_prices');
    const unsubscribePrices = onSnapshot(pricesCol, (snapshot) => {
      if (!snapshot.empty) {
        const fetched = snapshot.docs.map(doc => doc.data() as CryptoPrice);
        setCryptoPrices(mergeWithDefaultRates(fetched));
        setPricesLoaded(true);
        setIsUsingFallbackPrices(false);
        setPricesLoadError(null);
      } else {
        setIsUsingFallbackPrices(true);
        setPricesLoadError("No live prices found in database. Using default rates.");
        setCryptoPrices(mergeWithDefaultRates(STATIC_CRYPTO));
      }
    }, (err) => {
      console.error("Error listening to crypto prices:", err);
      setIsUsingFallbackPrices(true);
      setPricesLoadError("Failed to fetch live prices from server. Using default rates.");
      setCryptoPrices(mergeWithDefaultRates(STATIC_CRYPTO));
    });

    const invCol = collection(db, 'investments');
    const invQuery = query(invCol, where('userId', '==', user.uid));
    const unsubscribeInvestments = onSnapshot(invQuery, (snapshot) => {
      const invs = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as any));
      // Sort MMF investments by creation date (newest/recently done first)
      invs.sort((a, b) => {
        const aTime = a.createdAt?.seconds 
          ? a.createdAt.seconds * 1000 
          : a.createdAt?.toDate 
            ? a.createdAt.toDate().getTime() 
            : new Date(a.createdAt || 0).getTime();
        const bTime = b.createdAt?.seconds 
          ? b.createdAt.seconds * 1000 
          : b.createdAt?.toDate 
            ? b.createdAt.toDate().getTime() 
            : new Date(b.createdAt || 0).getTime();
        return bTime - aTime;
      });
      setActiveInvestments(invs);
    });

    // Real-time listener for Arbitrage config
    const arbDocRef = doc(db, 'settings', 'arbitrage_config');
    const unsubscribeArbitrage = onSnapshot(arbDocRef, (snapshot) => {
      if (snapshot.exists()) {
        setArbitrageConfig(snapshot.data() as ArbitrageConfig);
      } else {
        setArbitrageConfig({
          coin1Symbol: 'BTC',
          coin1ExternalMin: 91500,
          coin1ExternalMax: 92500,
          coin1UseLiveOffset: true,
          coin1OffsetPercentage: 2.5,
          coin2Symbol: 'ETH',
          coin2ExternalMin: 3350,
          coin2ExternalMax: 3410,
          coin2UseLiveOffset: true,
          coin2OffsetPercentage: 2.8,
          platformsList: ['Binance', 'Bybit', 'OKX', 'Coinbase']
        });
      }
    }, (err) => {
      console.error("Error listening to arbitrage config:", err);
    });

    // Real-time listener for Copy Trader Leads
    const copyLeadsCol = collection(db, 'copy_trader_leads');
    const unsubscribeCopyLeads = onSnapshot(copyLeadsCol, async (snapshot) => {
      let leads = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as CopyTraderLead));
      
      const legacyIds = ['lead-alex-rivers', 'lead-elena-rostova', 'lead-sarah-jenkins'];
      const hasLegacy = leads.some(l => legacyIds.includes(l.id));

      if (leads.length === 0 || hasLegacy || leads.length < DEFAULT_COPY_LEADS.length) {
        for (const legId of legacyIds) {
          try {
            await deleteDoc(doc(db, 'copy_trader_leads', legId));
          } catch (e) {}
        }
        leads = leads.filter(l => !legacyIds.includes(l.id));

        const currentIds = new Set(leads.map(l => l.id));
        for (const dl of DEFAULT_COPY_LEADS) {
          if (!currentIds.has(dl.id)) {
            leads.push(dl);
            try {
              await setDoc(doc(db, 'copy_trader_leads', dl.id), dl);
            } catch (e) {}
          }
        }
      }

      leads.sort((a, b) => {
        const capA = Number(a.minCapital ?? 50);
        const capB = Number(b.minCapital ?? 50);
        if (capA !== capB) return capA - capB;
        return Number(a.dayProfitRate ?? 0) - Number(b.dayProfitRate ?? 0);
      });
      setCopyLeads(leads);
      preloadTraderImages(leads.map(l => l.photoUrl));
    }, (err) => {
      console.error("Error fetching copy trader leads:", err);
      const fallbackLeads = [...DEFAULT_COPY_LEADS].sort((a, b) => {
        const capA = Number(a.minCapital ?? 50);
        const capB = Number(b.minCapital ?? 50);
        if (capA !== capB) return capA - capB;
        return Number(a.dayProfitRate ?? 0) - Number(b.dayProfitRate ?? 0);
      });
      setCopyLeads(fallbackLeads);
      preloadTraderImages(fallbackLeads.map(l => l.photoUrl));
    });

    // Real-time listener for User Copy Trades
    const copyTradesCol = collection(db, 'user_copy_trades');
    const copyTradesQuery = query(copyTradesCol, where('userId', '==', user.uid));
    const unsubscribeCopyTrades = onSnapshot(copyTradesQuery, (snapshot) => {
      const trades = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as UserCopyTrade));
      trades.sort((a, b) => {
        const aTime = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : new Date(a.createdAt || 0).getTime();
        const bTime = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : new Date(b.createdAt || 0).getTime();
        return bTime - aTime;
      });
      setUserCopyTrades(trades);
    }, (err) => {
      console.error("Error fetching user copy trades:", err);
    });

    // Listen to investment_packages
    const pkgCol = collection(db, 'investment_packages');
    const unsubscribePackages = onSnapshot(pkgCol, (snapshot) => {
      if (!snapshot.empty) {
        const pkgs = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as InvestmentPackage));
        pkgs.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
        setInvestmentPackages(pkgs);
      } else {
        setInvestmentPackages([
          {
            id: 'kal-default',
            name: 'KAL',
            price: 10,
            dailyProfit: 2,
            durationDays: 30,
            badge: 'POPULAR',
            description: 'Starter quantitative daily yield package. Daily return credited once per day.',
            color: 'from-rose-500 to-red-600',
            isActive: true
          },
          {
            id: 'vip1-default',
            name: 'VIP 1',
            price: 50,
            dailyProfit: 11,
            durationDays: 30,
            badge: 'HIGH YIELD',
            description: 'High-frequency algorithmic node yielding $11.00 daily automated profit.',
            color: 'from-amber-500 to-orange-600',
            isActive: true
          },
          {
            id: 'vip2-default',
            name: 'VIP 2',
            price: 150,
            dailyProfit: 35,
            durationDays: 45,
            badge: 'PRO ARBITRAGE',
            description: 'Multi-exchange arbitrage package yielding $35.00 daily returns.',
            color: 'from-purple-500 to-pink-600',
            isActive: true
          },
          {
            id: 'inst-default',
            name: 'INSTITUTIONAL',
            price: 500,
            dailyProfit: 125,
            durationDays: 60,
            badge: 'EXCLUSIVE',
            description: 'Institutional grade quantitative allocation yielding $125.00 daily returns.',
            color: 'from-red-600 to-rose-700',
            isActive: true
          }
        ]);
      }
    });

    // Listen to settings/quantify (2:00 PM EAT or admin configured time)
    const quantifyDocRef = doc(db, 'settings', 'quantify');
    const unsubscribeQuantify = onSnapshot(quantifyDocRef, (snapshot) => {
      if (snapshot.exists()) {
        setQuantifySettings(snapshot.data() as QuantifySettings);
      } else {
        setQuantifySettings(DEFAULT_QUANTIFY_SETTINGS);
      }
    });

    // Listen to user_packages for current user
    const userPkgCol = collection(db, 'user_packages');
    const userPkgQuery = query(userPkgCol, where('userId', '==', user.uid));
    const unsubscribeUserPackages = onSnapshot(userPkgQuery, (snapshot) => {
      const uPkgs = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as UserInvestmentPackage));
      uPkgs.sort((a, b) => {
        const aTime = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : new Date(a.createdAt || 0).getTime();
        const bTime = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : new Date(b.createdAt || 0).getTime();
        return bTime - aTime;
      });
      setUserInvestmentPackages(uPkgs);
    });

    return () => {
      unsubscribeUser();
      unsubscribeTx();
      unsubscribePrices();
      unsubscribeInvestments();
      unsubscribeArbitrage();
      unsubscribeCopyLeads();
      unsubscribeCopyTrades();
      unsubscribePackages();
      unsubscribeQuantify();
      unsubscribeUserPackages();
    };
  }, [user.uid]);

  // Fluctuate prices live every 4 seconds to make the app feel real
  useEffect(() => {
    const interval = setInterval(() => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      setCryptoPrices(prev => prev.map(coin => {
        if (coin.price === 0) return coin;
        if (coin.symbol === 'USDT' || coin.symbol === 'USDC') {
          // Keep stablecoins close to 1.00
          const change = (Math.random() - 0.5) * 0.0004;
          const newPrice = Math.max(0.999, Math.min(1.001, coin.price + change));
          return {
            ...coin,
            price: parseFloat(newPrice.toFixed(4)),
            change24h: parseFloat((change * 100).toFixed(2))
          };
        } else {
          // More active, high-fidelity fluctuations for main coins (BTC, ETH, SOL, BNB, etc.)
          const percentageChange = (Math.random() - 0.485) * 0.0035; 
          const newPrice = coin.price * (1 + percentageChange);
          const newChange24h = coin.change24h + percentageChange * 100;
          
          // Dynamically check if the previous price was defined with more than 2 decimal places, 
          // or if the coin is a low-priced asset (under $5) where 4-decimal precision is necessary.
          const priceStr = coin.price.toString();
          const hasMoreThan2Decimals = priceStr.includes('.') && priceStr.split('.')[1].length > 2;
          const decimals = (hasMoreThan2Decimals || coin.price < 5) ? 4 : 2;

          return {
            ...coin,
            price: parseFloat(newPrice.toFixed(decimals)),
            change24h: parseFloat(Math.max(-15, Math.min(15, newChange24h)).toFixed(2))
          };
        }
      }));
    }, 4000);
    return () => clearInterval(interval);
  }, [isUsingFallbackPrices]);

  // Handle live conversion calculation inside the Trade simulation tab using dynamic cryptoPrices
  useEffect(() => {
    if (tradeAmount) {
      const amt = parseFloat(tradeAmount) || 0;
      const fromCoin = cryptoPrices.find(c => c.symbol === tradeFrom);
      const toCoin = cryptoPrices.find(c => c.symbol === tradeTo);
      if (fromCoin && toCoin) {
        const valueInUSD = amt * fromCoin.price;
        const finalValue = valueInUSD / toCoin.price;
        setTradeResult(parseFloat(finalValue.toFixed(5)));
      }
    } else {
      setTradeResult(null);
    }
  }, [tradeAmount, tradeFrom, tradeTo, cryptoPrices]);

  // Filter dynamic crypto prices based on search bar text
  const filteredCrypto = cryptoPrices.filter(coin => {
    const queryStr = searchQuery.trim().toLowerCase();
    return (
      coin.name.toLowerCase().includes(queryStr) || 
      coin.symbol.toLowerCase().includes(queryStr)
    );
  });

  const getTxTypeBadge = (type: string) => {
    switch (type) {
      case 'voucher_reward': return 'Voucher Reward';
      case 'welcome_bonus': return 'Welcome Bonus';
      case 'first_deposit_commission': return 'Referral Commission';
      case 'referral_reward': return 'Referral Reward';
      case 'deposit_crypto': return 'Crypto Deposit';
      case 'deposit_p2p': return 'P2P Purchase';
      case 'withdraw_crypto': return 'Crypto Out';
      case 'withdraw_p2p': return 'P2P Cashout';
      case 'buy_crypto': return 'Buy Crypto';
      case 'sell_crypto': return 'Sell Crypto';
      case 'swap_crypto': return 'Swap / Convert';
      case 'internal_send': return 'Internal Send';
      case 'internal_receive': return 'Internal Receive';
      case 'copy_trade_payout': return 'Copy Trade Payout';
      case 'copy_trade_upgrade': return 'Expert Contract Upgrade';
      case 'trade_balance_transfer_in': return 'Transfer In (Trade Account)';
      case 'trade_balance_transfer_out': return 'Transfer Out (Main Wallet)';
      case 'invested': return 'Trade Signal';
      case 'investment_earning': return 'Signal Earning';
      default: return type;
    }
  };

  const totalBalance = getWalletBalance(profile);

  // Real-time helper for standard user's asset holdings
  const getCoinHolding = (symbol: string): number => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (symbol === 'USDT' || symbol === 'USDC') {
        return 0;
      }
    }
    if (symbol === 'USDT') {
      return getWalletBalance(profile);
    }
    if (profile?.holdings && profile.holdings[symbol] !== undefined) {
      return profile.holdings[symbol];
    }
    return 0;
  };

  const getLockedAmount = (symbol: string): number => {
    return activeInvestments
      .filter(inv => inv.coinSymbol?.toUpperCase() === symbol.toUpperCase() && (inv.status === 'active' || inv.status === 'ACTIVE'))
      .reduce((sum, inv) => sum + (inv.amountUSD || inv.amount || 0), 0);
  };

  const handleInitiateInvestment = async () => {
    if (!selectedCoinForInvestment) return;
    setInvestmentError(null);
    setInvestmentSuccess(null);

    const amountVal = parseFloat(investmentAmount);
    if (isNaN(amountVal) || amountVal <= 0) {
      setInvestmentError("Please enter a valid trade amount.");
      return;
    }

    const daysVal = parseInt(investmentDays);
    if (isNaN(daysVal) || daysVal < 24) {
      setInvestmentError("Minimum signal trade duration is 24 days.");
      return;
    }

    const currentHolding = getCoinHolding(selectedCoinForInvestment.symbol);
    const lockedAmount = getLockedAmount(selectedCoinForInvestment.symbol);
    const unlockedHolding = currentHolding - lockedAmount;

    const minLimit = selectedCoinForInvestment.minInvestment ?? 10.0;
    if (unlockedHolding < minLimit) {
      setInvestmentError(`Your available balance of ${unlockedHolding.toFixed(4)} ${selectedCoinForInvestment.symbol} is below the minimum required trade amount of ${minLimit} ${selectedCoinForInvestment.symbol}. Please go to the deposit page to add deposit.`);
      return;
    }

    if (amountVal < minLimit) {
      setInvestmentError(`The minimum trade amount allowed for ${selectedCoinForInvestment.symbol} is ${minLimit} ${selectedCoinForInvestment.symbol}. Please enter at least ${minLimit} ${selectedCoinForInvestment.symbol}.`);
      return;
    }

    if (unlockedHolding < amountVal) {
      setInvestmentError(`Insufficient available ${selectedCoinForInvestment.symbol} balance. You hold ${currentHolding} but ${lockedAmount} is already allocated to active trades.`);
      return;
    }

    setInvestmentLoading(true);

    try {
      const unlockTime = new Date();
      unlockTime.setDate(unlockTime.getDate() + daysVal);

      // Create investment document with totalDays and daysPaid tracking
      await addDoc(collection(db, 'investments'), {
        userId: user.uid,
        userEmail: user.email,
        coinSymbol: selectedCoinForInvestment.symbol,
        amount: amountVal,
        dailyRate: selectedCoinForInvestment.investmentRate ?? 5.0,
        status: 'active',
        totalDays: daysVal,
        daysPaid: 0,
        createdAt: new Date(),
        unlockAt: unlockTime
      });

      // Create transaction record: invested
      await addDoc(collection(db, 'transactions'), {
        userId: user.uid,
        userEmail: user.email,
        type: 'invested',
        amount: parseFloat((amountVal * selectedCoinForInvestment.price).toFixed(2)),
        coinSymbol: selectedCoinForInvestment.symbol,
        coinAmount: amountVal,
        status: 'APPROVED',
        createdAt: new Date(),
        paymentMessage: `Signal Trade Executed: Allocated ${amountVal} ${selectedCoinForInvestment.symbol} for ${daysVal} days at ${selectedCoinForInvestment.investmentRate ?? 5.0}% daily yield.`
      });

      setInvestmentSuccess(`Successfully executed trading signal for ${amountVal} ${selectedCoinForInvestment.symbol}!`);
      setInvestmentAmount('');
      setInvestmentDays('24');
      setMmfSubView('main');
    } catch (err: any) {
      console.error(err);
      setInvestmentError("Failed to execute trade signal: " + err.message);
    } finally {
      setInvestmentLoading(false);
    }
  };

  // Check and auto-matured active investments in real-time based on real clock passing
  useEffect(() => {
    if (!profile || activeInvestments.length === 0) return;

    const checkMaturity = async () => {
      const now = new Date();

      const getKenyanDaysSinceEpoch = (d: Date): number => {
        // Kenya is UTC+3
        const eatMs = d.getTime() + 3 * 3600 * 1000;
        return Math.floor(eatMs / (1000 * 60 * 60 * 24));
      };

      // Calculates how many weekdays (Mon-Fri) have elapsed between startEpoch and endEpoch (EAT timezone)
      const getKenyanWeekdaysElapsed = (startEpoch: number, endEpoch: number): number => {
        if (endEpoch <= startEpoch) return 0;
        let weekdays = 0;
        for (let d = startEpoch + 1; d <= endEpoch; d++) {
          const dayOfWeek = (d + 4) % 7; // Epoch day 0 was Thursday (4). 0 = Sun, 6 = Sat.
          if (dayOfWeek !== 0 && dayOfWeek !== 6) {
            weekdays++;
          }
        }
        return weekdays;
      };

      const nowDayEpoch = getKenyanDaysSinceEpoch(now);

      // Filter active investments that need payments on weekdays (Mon–Fri) based on EAT calendar day boundary
      const needingPayment = activeInvestments.filter(inv => {
        if (inv.status !== 'active') return false;
        if (processingInvestmentsRef.current.has(inv.id)) return false;

        const created = inv.createdAt?.toDate ? inv.createdAt.toDate() : new Date(inv.createdAt);
        const createdDayEpoch = getKenyanDaysSinceEpoch(created);
        const weekdaysElapsed = getKenyanWeekdaysElapsed(createdDayEpoch, nowDayEpoch);

        const totalDays = inv.totalDays ?? 24;
        const daysPaid = inv.daysPaid ?? 0;

        // We owe payments if more weekdays have elapsed than what we have paid
        return weekdaysElapsed > daysPaid && daysPaid < totalDays;
      });

      if (needingPayment.length === 0) return;

      // Mark as processing instantly to prevent duplicate runs
      needingPayment.forEach(inv => processingInvestmentsRef.current.add(inv.id));

      try {
        let runningBalance = getWalletBalance(profile);
        const runningHoldings = { ...(profile.holdings || {}) };

        for (const inv of needingPayment) {
          const coinInfo = cryptoPrices.find(c => c.symbol === inv.coinSymbol);
          const coinPrice = coinInfo ? coinInfo.price : 0;

          const created = inv.createdAt?.toDate ? inv.createdAt.toDate() : new Date(inv.createdAt);
          const createdDayEpoch = getKenyanDaysSinceEpoch(created);
          const weekdaysElapsed = getKenyanWeekdaysElapsed(createdDayEpoch, nowDayEpoch);

          const totalDays = inv.totalDays ?? 24;
          const daysPaid = inv.daysPaid ?? 0;

          // Number of payouts to apply in this batch (weekdays only)
          const payoutsToApply = Math.min(weekdaysElapsed, totalDays) - daysPaid;
          if (payoutsToApply <= 0) continue;

          // Profit calculation for the payouts in this batch
          const singleDayProfit = inv.amount * (inv.dailyRate / 100);
          const totalProfitInBatch = singleDayProfit * payoutsToApply;

          if (inv.coinSymbol === 'USDT') {
            runningBalance += totalProfitInBatch;
          } else {
            runningHoldings[inv.coinSymbol] = (runningHoldings[inv.coinSymbol] || 0) + totalProfitInBatch;
          }

          const nextDaysPaid = daysPaid + payoutsToApply;
          const isCompleted = nextDaysPaid >= totalDays;

          // 1. Update the investment progress
          const oldInvRef = doc(db, 'investments', inv.id);
          await updateDoc(oldInvRef, {
            daysPaid: nextDaysPaid,
            status: isCompleted ? 'completed' : 'active'
          });

          // 2. Update the user profile with the accumulated running balance & holdings
          const userRef = doc(db, 'users', user.uid);
          await updateDoc(userRef, {
            balance: parseFloat(runningBalance.toFixed(2)),
            usdtBalance: parseFloat(runningBalance.toFixed(2)),
            holdings: runningHoldings
          });

          // 3. Document the earning payouts in transactions
          await addDoc(collection(db, 'transactions'), {
            userId: user.uid,
            userEmail: user.email,
            type: 'investment_earning',
            amount: parseFloat((totalProfitInBatch * coinPrice).toFixed(2)),
            coinSymbol: inv.coinSymbol,
            coinAmount: parseFloat(totalProfitInBatch.toFixed(6)),
            status: 'APPROVED',
            createdAt: new Date(),
            paymentMessage: `Trade Signal Yield: Received +${parseFloat(totalProfitInBatch.toFixed(6))} ${inv.coinSymbol} daily profit yield (Days ${daysPaid + 1} to ${nextDaysPaid}).`
          });
        }
      } catch (err) {
        console.error("Auto maturity execution error:", err);
      } finally {
        // Clean up from the ref after updates are complete
        needingPayment.forEach(inv => processingInvestmentsRef.current.delete(inv.id));
      }
    };

    checkMaturity();
  }, [activeInvestments, profile, cryptoPrices]);

  const ASSET_ALLOCATION_DEFS = [
    { symbol: 'USDT', color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
    { symbol: 'BTC', color: 'bg-amber-500/10 text-amber-500 border-amber-500/20' },
    { symbol: 'ETH', color: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20' },
    { symbol: 'SOL', color: 'bg-purple-500/10 text-purple-400 border-purple-500/20' },
    { symbol: 'BNB', color: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' },
    { symbol: 'USDC', color: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' },
    { symbol: 'XRP', color: 'bg-blue-500/10 text-blue-400 border-blue-500/20' },
    { symbol: 'WLD', color: 'bg-zinc-500/10 text-zinc-300 border-zinc-700/20' },
    { symbol: 'TRX', color: 'bg-red-500/10 text-red-400 border-red-500/20' },
    { symbol: 'DOGE', color: 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20' }
  ];

  // Calculate dynamic userAssets based on getCoinHolding and live price updates
  const userAssets = ASSET_ALLOCATION_DEFS.map(def => {
    const coinInfo = cryptoPrices.find(c => c.symbol === def.symbol);
    const price = coinInfo ? coinInfo.price : 0;
    
    let coinAmount = 0;
    let lockedAmount = 0;
    let unlockedAmount = 0;

    if (def.symbol === 'USDT') {
      const walletBal = getWalletBalance(profile);
      const tradeBal = profile?.tradeBalance ?? 0;
      const activeInvUSDT = getLockedAmount('USDT');
      
      unlockedAmount = walletBal;
      lockedAmount = tradeBal + activeInvUSDT;
      coinAmount = unlockedAmount + lockedAmount;
    } else {
      coinAmount = getCoinHolding(def.symbol);
      lockedAmount = getLockedAmount(def.symbol);
      unlockedAmount = Math.max(0, coinAmount - lockedAmount);
    }

    const usdValue = coinAmount * price; // Amount * Live Price = USDT equivalent!
    return {
      symbol: def.symbol,
      name: coinInfo?.name || def.symbol,
      colorClass: def.color,
      usdValue,
      coinAmount,
      price,
      lockedAmount,
      unlockedAmount
    };
  });

  const totalPortfolioValue = userAssets.reduce((sum, asset) => sum + asset.usdValue, 0);
  // Movable / Available cash balance that matches the unlocked amount shown on the withdraw page
  const movableBalance = Math.max(0, getWalletBalance(profile) - getLockedAmount('USDT'));

  // Calculate portfolio 24-hour change (increase or decrease) based on dynamic holdings & price shifts
  const portfolioDailyChange = useMemo(() => {
    let originalValue = 0;
    let currentValue = 0;

    userAssets.forEach(asset => {
      const coinInfo = cryptoPrices.find(c => c.symbol === asset.symbol);
      const change24h = coinInfo?.change24h || 0;
      const currentPrice = coinInfo ? coinInfo.price : 0;
      
      // price_now = price_then * (1 + change24h/100) => price_then = price_now / (1 + change24h/100)
      const divider = 1 + (change24h / 100);
      const price24hAgo = divider > 0 ? (currentPrice / divider) : currentPrice;
      
      const valNow = asset.coinAmount * currentPrice;
      const valThen = asset.coinAmount * price24hAgo;
      
      currentValue += valNow;
      originalValue += valThen;
    });

    const diffUSD = currentValue - originalValue;
    const pctChange = originalValue > 0 ? (diffUSD / originalValue) * 100 : 0;
    
    return {
      diffUSD,
      pctChange,
      isPositive: diffUSD >= 0
    };
  }, [userAssets, cryptoPrices]);

  // Dynamic buy/sell real transaction execution
  const handleBuySellCrypto = async (symbol: string, type: 'BUY' | 'SELL', amountInput: string) => {
    setTradeMessage(null);
    const amount = parseFloat(amountInput);
    if (!amount || amount <= 0) {
      setTradeMessage({ text: 'Please enter a valid amount greater than 0.', isError: true });
      return;
    }

    const coin = cryptoPrices.find(c => c.symbol === symbol);
    if (!coin) {
      setTradeMessage({ text: 'Invalid token selected.', isError: true });
      return;
    }

    const price = coin.price;
    const cashBalance = getWalletBalance(profile);
    const lockedUSDT = getLockedAmount('USDT');
    const unlockedCashBalance = Math.max(0, cashBalance - lockedUSDT);
    const coinHolding = getCoinHolding(symbol);
    setTradeLoading(true);

    if (type === 'BUY') {
      const totalCost = amount * price;
      if (unlockedCashBalance < totalCost) {
        setTradeMessage({ 
          text: `Insufficient available cash balance. Buying ${amount} ${symbol} requires $${totalCost.toLocaleString(undefined, { minimumFractionDigits: 2 })} but you only have $${unlockedCashBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })} available ($${lockedUSDT.toLocaleString(undefined, { minimumFractionDigits: 2 })} USDT is currently locked in Crypto MMF Investments).`, 
          isError: true 
        });
        setTradeLoading(false);
        return;
      }

      const newCashBalance = cashBalance - totalCost;
      const currentHoldings = profile?.holdings || {};
      const newHoldings = {
        ...currentHoldings,
        [symbol]: (currentHoldings[symbol] || 0) + amount
      };

      try {
        const userRef = doc(db, 'users', user.uid);
        await updateDoc(userRef, {
          balance: parseFloat(newCashBalance.toFixed(2)),
          usdtBalance: parseFloat(newCashBalance.toFixed(2)),
          holdings: newHoldings
        });

        await addDoc(collection(db, 'transactions'), {
          userId: user.uid,
          userEmail: user.email,
          type: 'buy_crypto',
          amount: totalCost,
          status: 'APPROVED',
          createdAt: new Date(),
          paymentMessage: `Crypto Exchange: Purchased ${amount} ${symbol} at $${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
        });

        setTradeMessage({ 
          text: `Successfully bought ${amount} ${symbol} for $${totalCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}!`, 
          isError: false 
        });
        setQuickTradeAmount('');
      } catch (err: any) {
        console.error("Trade error:", err);
        setTradeMessage({ text: `Failed to complete transaction: ${err.message}`, isError: true });
      } finally {
        setTradeLoading(false);
      }
    } else {
      const lockedAmount = getLockedAmount(symbol);
      const unlockedHolding = coinHolding - lockedAmount;
      if (unlockedHolding < amount) {
        setTradeMessage({ 
          text: `Insufficient unlocked ${symbol} balance. You hold ${coinHolding} ${symbol} (${lockedAmount} ${symbol} is currently locked in Crypto MMF Investments) but tried to sell ${amount} ${symbol}.`, 
          isError: true 
        });
        setTradeLoading(false);
        return;
      }

      const totalEarnings = amount * price;
      const newCashBalance = cashBalance + totalEarnings;
      const currentHoldings = profile?.holdings || {};
      const newHoldings = {
        ...currentHoldings,
        [symbol]: Math.max(0, (currentHoldings[symbol] || 0) - amount)
      };

      try {
        const userRef = doc(db, 'users', user.uid);
        await updateDoc(userRef, {
          balance: parseFloat(newCashBalance.toFixed(2)),
          usdtBalance: parseFloat(newCashBalance.toFixed(2)),
          holdings: newHoldings
        });

        await addDoc(collection(db, 'transactions'), {
          userId: user.uid,
          userEmail: user.email,
          type: 'sell_crypto',
          amount: totalEarnings,
          status: 'APPROVED',
          createdAt: new Date(),
          paymentMessage: `Crypto Exchange: Sold ${amount} ${symbol} at $${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
        });

        setTradeMessage({ 
          text: `Successfully sold ${amount} ${symbol} for $${totalEarnings.toLocaleString(undefined, { minimumFractionDigits: 2 })}!`, 
          isError: false 
        });
        setQuickTradeAmount('');
      } catch (err: any) {
        console.error("Trade error:", err);
        setTradeMessage({ text: `Failed to complete transaction: ${err.message}`, isError: true });
      } finally {
        setTradeLoading(false);
      }
    }
  };

  const [swapLoading, setSwapLoading] = useState(false);
  const [swapMessageState, setSwapMessageState] = useState<{ text: string; isError: boolean } | null>(null);
  const setSwapMessage = (msg: { text: string; isError: boolean } | null) => {
    setSwapMessageState(msg);
    if (msg) {
      if (msg.isError) toast.error(msg.text, 'Swap Error');
      else toast.success(msg.text, 'Swap Successful');
    }
  };
  const swapMessage = swapMessageState;

  // Helper to get latest contract or trade amount for a lead trader if user already has one
  const getLatestContractAmountForLead = (lead: CopyTraderLead): number => {
    const leadTrades = (userCopyTrades || []).filter(
      (t) => t.leadId === lead.id || (t.leadName && t.leadName.toLowerCase() === lead.name.toLowerCase())
    );
    if (leadTrades.length > 0) {
      // userCopyTrades is sorted newest first
      const latest = leadTrades[0];
      const cap = latest.contractCapital || latest.amount;
      if (cap && cap > 0) return cap;
    }
    return lead.minCapital ?? 50;
  };

  // Copy Trade Handlers
  const handleOpenCopyModal = (lead: CopyTraderLead) => {
    if (profile && profile.tradeEnabled === false) {
      toast.error('Trading is currently paused for your account by the administrator. Please contact support.', 'Trading Paused');
      return;
    }
    setActiveTab('trade');
    setSelectedLeadForCopy(lead);

    // Always start at Step 1 (Schedule & Parameters) so users see all the process (Time, Capital, and Execution)
    setCopyTradeStep(1);

    const existingActiveContract = userCopyTrades.find(
      t => (t.leadId === lead.id || (t.leadName && t.leadName.toLowerCase() === lead.name.toLowerCase())) && t.status === 'ACTIVE'
    );

    const defaultPair = existingActiveContract?.tradingPair || (lead.tradingPairs && lead.tradingPairs.length > 0 ? lead.tradingPairs[0] : 'BTC/USDT');
    setCopyTradePair(defaultPair);

    const initialAmount = existingActiveContract?.contractCapital || existingActiveContract?.amount || getLatestContractAmountForLead(lead);
    setCopyTradeAmountInput(initialAmount.toString());

    setCopySignalCodeInput('');
    setExecutionAnimStep(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (selectedLeadForCopy) {
      const latestAmt = getLatestContractAmountForLead(selectedLeadForCopy);
      if (latestAmt > 0) {
        setCopyTradeAmountInput(latestAmt.toString());
      }
    }
  }, [selectedLeadForCopy?.id, userCopyTrades.length]);

  const handleExecuteCopyTrade = async () => {
    if (!selectedLeadForCopy) return;

    if (profile && profile.tradeEnabled === false) {
      toast.error('Trading is currently paused for your account by the administrator. Please contact support.', 'Trading Paused');
      return;
    }

    // 1. Time & Signal Window Check
    const activeSignal = getActiveSignalForLead(selectedLeadForCopy);
    if (!activeSignal) {
      toast.error('Trade duration over', 'Signal Expired');
      return;
    }

    // 2. Signal Code Validation
    if (!copySignalCodeInput.trim()) {
      toast.error('Please enter the unique signal code provided by the expert.', 'Signal Code Required');
      return;
    }

    if (copySignalCodeInput.trim().toUpperCase() !== activeSignal.code.toUpperCase()) {
      toast.error('Invalid signal code for current signal window. Please check the active code from expert.', 'Invalid Signal Code');
      return;
    }

    // 2b. One-time Execution Check per Signal per Day
    if (isSignalExecutedToday(selectedLeadForCopy, activeSignal)) {
      toast.error(
        `You have already executed the signal code (${activeSignal.code}) for ${selectedLeadForCopy.name} today. Each signal code can only be used once per day.`,
        'Signal Already Executed'
      );
      return;
    }

    // Check for existing active contract to get locked principal
    const existingActiveContract = userCopyTrades.find(
      t => (t.leadId === selectedLeadForCopy.id || t.leadName === selectedLeadForCopy.name) && t.status === 'ACTIVE'
    );

    const isExtraSignal = Boolean(activeSignal.isExtra);

    // Validate Extra Signal Access Eligibility (First 3 Days of Contract OR 24h Referral Boost)
    if (isExtraSignal) {
      const eligibility = getExtraSignalEligibility(selectedLeadForCopy);
      if (!eligibility.eligible) {
        toast.error(
          'Extra Signals are available for the first 3 days of your contract, or for 24h whenever a user you referred makes their first deposit. Invite a friend to unlock a 24-hour pass!',
          'Extra Signal Locked'
        );
        return;
      }
    }

    const lockedPrincipalCapital = existingActiveContract?.contractCapital || existingActiveContract?.amount || parseFloat(copyTradeAmountInput) || (selectedLeadForCopy.minCapital ?? 50);

    // 3. Amount & Capital Validation
    let amount = parseFloat(copyTradeAmountInput);
    if (isExtraSignal) {
      // Extra signals trade directly on the user's locked principal capital
      amount = lockedPrincipalCapital;
    } else {
      const minCap = selectedLeadForCopy.minCapital ?? 50;
      const maxCap = selectedLeadForCopy.maxCapital ?? 10000;
      const currentContractPrincipal = existingActiveContract?.contractCapital || existingActiveContract?.amount || 0;
      const effectiveMinCap = Math.max(minCap, currentContractPrincipal);

      if (isNaN(amount) || amount < effectiveMinCap) {
        if (currentContractPrincipal > 0) {
          toast.error(
            `Trade amount cannot be lower than your current active contract principal ($${currentContractPrincipal.toFixed(2)} USD). You can trade with your principal or scale up to a higher amount.`,
            'Amount Below Principal'
          );
        } else {
          toast.error(`Trade amount must be at least $${minCap}.`, 'Invalid Trade Amount');
        }
        return;
      }

      if (amount > maxCap) {
        toast.error(`Trade amount cannot exceed $${maxCap}.`, 'Exceeds Maximum');
        return;
      }

      const tradeBal = profile?.tradeBalance ?? 0;
      const { rawLockedCapital, activeContractCapitalByLead } = getCopyTradeLockedAndFree();
      const currentLeadKey = selectedLeadForCopy.id || selectedLeadForCopy.name;
      const currentLeadLockedCap = activeContractCapitalByLead[currentLeadKey] || 0;
      const lockedInOtherExperts = Math.max(0, rawLockedCapital - currentLeadLockedCap);
      const availableForThisLead = Math.max(0, tradeBal - lockedInOtherExperts);

      if (amount > availableForThisLead) {
        if (lockedInOtherExperts > 0) {
          toast.error(
            `Insufficient available balance. You currently have ${lockedInOtherExperts.toFixed(2)} locked in active contracts with other experts. To trade with ${selectedLeadForCopy.name}, please transfer additional funds into your Copy Trade Balance.`,
            'Capital Locked In Other Contract'
          );
        } else {
          toast.error(
            `Insufficient Copy Trade Balance (${tradeBal.toFixed(2)} USD available). Please transfer funds from your Wallet into your Copy Trade Balance.`,
            'Insufficient Trade Balance'
          );
        }
        return;
      }
    }

    setIsSubmittingCopy(true);
    setExecutionAnimStep(1); // Phase 1: Cryptographic validation

    try {
      await new Promise(r => setTimeout(r, 400));
      setExecutionAnimStep(2); // Phase 2: Master node matching & order execution
      await new Promise(r => setTimeout(r, 500));
      setExecutionAnimStep(3); // Phase 3: Instant settlement & balance crediting
      await new Promise(r => setTimeout(r, 400));

      // 4. Calculate Profits and Commissions
      let signalProfitPercent = 0;
      if (isExtraSignal) {
        // Extra signal has its own profit rate, independent of 1-day profit rate and daily signals count
        signalProfitPercent = activeSignal.profitRate ?? 3.5;
      } else {
        // Regular signal: 1-day profit rate divided by regular daily signals count
        const numSignals = selectedLeadForCopy.signals?.length || 1;
        const dayRate = selectedLeadForCopy.dayProfitRate ?? 2.0;
        signalProfitPercent = dayRate / numSignals;
      }

      const grossProfit = amount * (signalProfitPercent / 100);
      const commissionPct = selectedLeadForCopy.analysisCommission ?? 10;
      const commissionDeducted = grossProfit * (commissionPct / 100);
      const netProfit = grossProfit - commissionDeducted;

      // 5. Update User's Trade Balance
      const tradeBal = profile?.tradeBalance ?? 0;
      const userRef = doc(db, 'users', user.uid);
      const newTradeBal = tradeBal + netProfit;
      await updateDoc(userRef, {
        tradeBalance: parseFloat(newTradeBal.toFixed(2))
      });

      // 6. Record or Update Copy Trade Contract
      const entryPriceVal = (67100 + Math.random() * 400).toFixed(2);
      const exitPriceVal = (67800 + Math.random() * 400).toFixed(2);

      const executedSignalEntry = {
        code: copySignalCodeInput.trim().toUpperCase(),
        time: activeSignal.time,
        tradingPair: copyTradePair,
        amount: amount,
        grossProfit: parseFloat(grossProfit.toFixed(2)),
        commissionCut: parseFloat(commissionDeducted.toFixed(2)),
        netProfit: parseFloat(netProfit.toFixed(2)),
        isExtra: isExtraSignal,
        profitRate: signalProfitPercent,
        signalLabel: activeSignal.label || (isExtraSignal ? 'Extra Signal' : 'Regular Signal'),
        entryPrice: entryPriceVal,
        exitPrice: exitPriceVal,
        executedAt: new Date().toISOString()
      };

      if (existingActiveContract) {
        // Continue existing active contract instead of creating a duplicate contract
        const updatedNetProfit = (existingActiveContract.netProfit || 0) + netProfit;
        const updatedGrossProfit = (existingActiveContract.grossProfit || 0) + grossProfit;
        const updatedCommission = (existingActiveContract.commissionDeducted || 0) + commissionDeducted;
        const prevSignals = Array.isArray(existingActiveContract.executedSignals) ? existingActiveContract.executedSignals : [];

        // Dynamically update locked principal if the user traded with a higher amount or scaled up
        const updatedContractCapital = Math.max(
          existingActiveContract.contractCapital || 0,
          existingActiveContract.amount || 0,
          amount
        );

        await updateDoc(doc(db, 'user_copy_trades', existingActiveContract.id), {
          contractCapital: parseFloat(updatedContractCapital.toFixed(2)),
          amount: parseFloat(updatedContractCapital.toFixed(2)),
          netProfit: parseFloat(updatedNetProfit.toFixed(2)),
          grossProfit: parseFloat(updatedGrossProfit.toFixed(2)),
          commissionDeducted: parseFloat(updatedCommission.toFixed(2)),
          signalCode: copySignalCodeInput.trim().toUpperCase(),
          signalTime: activeSignal.time,
          executedSignals: [...prevSignals, executedSignalEntry],
          updatedAt: new Date().toISOString()
        });
      } else {
        // Create initial copy trade contract
        const newTradeId = `copy-${Date.now()}`;
        await addDoc(collection(db, 'user_copy_trades'), {
          id: newTradeId,
          userId: user.uid,
          userEmail: user.email || '',
          leadId: selectedLeadForCopy.id,
          leadName: selectedLeadForCopy.name,
          leadPhotoUrl: selectedLeadForCopy.photoUrl,
          tradingPair: copyTradePair,
          amount: amount,
          signalCode: copySignalCodeInput.trim().toUpperCase(),
          signalTime: activeSignal.time,
          executedSignals: [executedSignalEntry],
          grossProfit: parseFloat(grossProfit.toFixed(2)),
          commissionDeducted: parseFloat(commissionDeducted.toFixed(2)),
          netProfit: parseFloat(netProfit.toFixed(2)),
          status: 'ACTIVE',
          contractCapital: amount,
          contractStartDate: new Date(),
          contractDurationDays: selectedLeadForCopy.contractDurationDays || 30,
          createdAt: new Date().toISOString()
        });
      }

      // 7. Add Transaction record
      await addDoc(collection(db, 'transactions'), {
        userId: user.uid,
        userEmail: user.email || '',
        type: 'copy_trade_payout',
        amount: netProfit,
        status: 'APPROVED',
        createdAt: new Date(),
        paymentMessage: isExtraSignal
          ? `Copy Trade Extra Signal Executed (${copyTradePair}) with ${selectedLeadForCopy.name} [Rate: ${signalProfitPercent.toFixed(2)}% on Locked Principal ${amount.toFixed(2)}]. Profit: +${netProfit.toFixed(2)} USD (Gross ${grossProfit.toFixed(2)} - Analysis Commission ${commissionDeducted.toFixed(2)})`
          : `Copy Trade Signal Executed (${copyTradePair}) with ${selectedLeadForCopy.name}. Profit: +${netProfit.toFixed(2)} USD (Gross ${grossProfit.toFixed(2)} - Analysis Commission ${commissionDeducted.toFixed(2)})`
      });

      // Pop settlement trade ticket slip modal
      setSettledTradeReceipt({
        leadName: selectedLeadForCopy.name,
        leadPhotoUrl: selectedLeadForCopy.photoUrl,
        tradingPair: copyTradePair,
        signalCode: copySignalCodeInput.trim().toUpperCase(),
        tradedCapital: amount,
        grossProfit: parseFloat(grossProfit.toFixed(2)),
        commissionCut: parseFloat(commissionDeducted.toFixed(2)),
        netProfit: parseFloat(netProfit.toFixed(2)),
        commissionPct,
        newBalance: newTradeBal,
        entryPrice: entryPriceVal,
        exitPrice: exitPriceVal,
        executedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        leadObj: selectedLeadForCopy
      });

      setSelectedLeadForCopy(null);
      setCopySignalCodeInput('');
      toast.success(
        isExtraSignal
          ? `Extra Signal executed successfully! +${netProfit.toFixed(2)} USD credited to your Trade Balance.`
          : `Signal trade executed! +${netProfit.toFixed(2)} USD credited to your Trade Balance.`,
        'Trade Executed'
      );
    } catch (err: any) {
      console.error("Copy trade error:", err);
      toast.error(`Failed to execute copy trade: ${err.message}`, 'Trade Execution Error');
    } finally {
      setIsSubmittingCopy(false);
      setExecutionAnimStep(0);
    }
  };

  const handleConfirmExpertUpgrade = async (
    oldContract: UserCopyTrade,
    targetLead: CopyTraderLead,
    newCapital: number,
    tradingPair: string
  ) => {
    if (!user?.uid) return;
    const oldPrincipal = oldContract.contractCapital || oldContract.amount || 0;
    const targetMin = targetLead.minCapital ?? 50;
    const { freeTransferrable } = getCopyTradeLockedAndFree();
    const combinedAvailable = Math.max(0, oldPrincipal + freeTransferrable);

    if (newCapital < targetMin) {
      toast.error(`Minimum capital for ${targetLead.name} is $${targetMin.toFixed(2)} USD.`, 'Invalid Capital');
      return;
    }

    if (newCapital > combinedAvailable) {
      toast.error(`Insufficient combined trade balance. Maximum available is $${combinedAvailable.toFixed(2)} USD.`, 'Insufficient Balance');
      return;
    }

    if (profile && profile.tradeEnabled === false) {
      toast.error('Trading is currently paused for your account by the administrator. Please contact support.', 'Trading Paused');
      return;
    }

    setIsSubmittingUpgrade(true);
    try {
      // 1. Mark previous active contract as UPGRADED
      if (oldContract.id) {
        await updateDoc(doc(db, 'user_copy_trades', oldContract.id), {
          status: 'UPGRADED',
          upgradedToLeadId: targetLead.id,
          upgradedToLeadName: targetLead.name,
          rolledOverCapital: oldPrincipal,
          stoppedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
      }

      // 2. Create the upgraded contract for the target lead
      // Preserve original welcome boost date to prevent resetting 3-day welcome boost on upgrade
      const originalBoostDate = oldContract.welcomeBoostInitialDate 
        || oldContract.originalContractStartDate 
        || oldContract.contractStartDate 
        || oldContract.createdAt 
        || new Date();

      const newTradeId = `copy-${Date.now()}`;
      await addDoc(collection(db, 'user_copy_trades'), {
        id: newTradeId,
        userId: user.uid,
        userEmail: user.email || '',
        leadId: targetLead.id,
        leadName: targetLead.name,
        leadPhotoUrl: targetLead.photoUrl,
        tradingPair: tradingPair || 'BTC/USDT',
        amount: parseFloat(newCapital.toFixed(2)),
        signalCode: '',
        signalTime: '',
        executedSignals: [],
        grossProfit: 0,
        commissionDeducted: 0,
        netProfit: 0,
        status: 'ACTIVE',
        contractCapital: parseFloat(newCapital.toFixed(2)),
        contractStartDate: new Date(),
        originalContractStartDate: originalBoostDate,
        welcomeBoostInitialDate: originalBoostDate,
        contractDurationDays: targetLead.contractDurationDays || 30,
        upgradedFromTradeId: oldContract.id,
        rolledOverCapital: oldPrincipal,
        createdAt: new Date().toISOString()
      });

      // 3. Add an audit transaction record
      const additionalFromFree = Math.max(0, newCapital - oldPrincipal);
      await addDoc(collection(db, 'transactions'), {
        userId: user.uid,
        userEmail: user.email || '',
        type: 'copy_trade_upgrade',
        title: 'Expert Contract Upgrade',
        amount: parseFloat(newCapital.toFixed(2)),
        isCredit: null,
        status: 'APPROVED',
        createdAt: new Date(),
        paymentMessage: `Upgraded Copy Trading Contract from ${oldContract.leadName} to ${targetLead.name}. Rolled over $${oldPrincipal.toFixed(2)} principal${additionalFromFree > 0 ? ` + $${additionalFromFree.toFixed(2)} free trade balance` : ''} (Total Contract Capital: $${newCapital.toFixed(2)}).`
      });

      // 4. Update UI states
      setUpgradeModalData(null);
      setSelectedContractForDetail(null);
      
      toast.success(
        `Successfully upgraded to ${targetLead.name}! $${oldPrincipal.toFixed(2)} principal rolled over.`,
        'Contract Upgraded'
      );

      // Open new lead's copy modal ready for execution
      handleOpenCopyModal(targetLead);
    } catch (err: any) {
      console.error("Error executing expert upgrade:", err);
      toast.error(`Failed to upgrade expert contract: ${err.message}`, 'Upgrade Failed');
    } finally {
      setIsSubmittingUpgrade(false);
    }
  };

  const handleStopCopyTrade = async (trade: UserCopyTrade) => {
    try {
      if (trade.id) {
        await updateDoc(doc(db, 'user_copy_trades', trade.id), {
          status: 'STOPPED',
          stoppedAt: new Date().toISOString()
        });

        // Refund capital + profit
        const tradeAmount = trade.amount || trade.contractCapital || 0;
        const tradeProfit = trade.netProfit || 0;
        const refund = tradeAmount + tradeProfit;
        if (refund > 0) {
          const userRef = doc(db, 'users', user.uid);
          const currentWallet = getWalletBalance(profile);
          const newBal = parseFloat((currentWallet + refund).toFixed(2));
          await updateDoc(userRef, {
            balance: newBal,
            usdtBalance: newBal
          });
        }

        toast.success(`Copy trading for ${trade.leadName} stopped. $${refund.toFixed(2)} returned to your balance.`, 'Copy Trade Stopped');
      }
    } catch (err: any) {
      console.error("Error stopping copy trade:", err);
      toast.error(`Failed to stop copy trade: ${err.message}`, 'Error');
    }
  };

  const handleSwapConvert = async () => {
    setSwapMessage(null);
    const amt = parseFloat(tradeAmount);
    if (!amt || amt <= 0) {
      setSwapMessage({ text: 'Please enter a valid amount to convert.', isError: true });
      return;
    }
    if (tradeResult === null || tradeResult <= 0) {
      setSwapMessage({ text: 'Conversion result is invalid.', isError: true });
      return;
    }
    if (tradeFrom === tradeTo) {
      setSwapMessage({ text: 'Cannot exchange a token with itself.', isError: true });
      return;
    }

    setSwapLoading(true);

    const fromCoin = cryptoPrices.find(c => c.symbol === tradeFrom);
    const toCoin = cryptoPrices.find(c => c.symbol === tradeTo);

    const fromHolding = getCoinHolding(tradeFrom);
    const lockedAmount = getLockedAmount(tradeFrom);
    const unlockedHolding = fromHolding - lockedAmount;

    if (unlockedHolding < amt) {
      setSwapMessage({
        text: `Insufficient unlocked ${tradeFrom} balance. You hold ${fromHolding} ${tradeFrom} (${lockedAmount} ${tradeFrom} is currently locked in Crypto MMF Investments) but tried to swap ${amt} ${tradeFrom}.`,
        isError: true
      });
      setSwapLoading(false);
      return;
    }

    const currentHoldings = profile?.holdings || {};
    const newHoldings = { ...currentHoldings };
    let newBalance = getWalletBalance(profile);

    // Deduct from source
    if (tradeFrom === 'USDT') {
      newBalance = Math.max(0, newBalance - amt);
    } else {
      newHoldings[tradeFrom] = Math.max(0, (currentHoldings[tradeFrom] || 0) - amt);
    }

    // Add to target
    if (tradeTo === 'USDT') {
      newBalance = newBalance + tradeResult;
    } else {
      newHoldings[tradeTo] = (currentHoldings[tradeTo] || 0) + tradeResult;
    }

    try {
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        balance: parseFloat(newBalance.toFixed(2)),
        usdtBalance: parseFloat(newBalance.toFixed(2)),
        holdings: newHoldings
      });

      await addDoc(collection(db, 'transactions'), {
        userId: user.uid,
        userEmail: user.email,
        type: 'swap_crypto', 
        amount: amt * (fromCoin ? fromCoin.price : 0), 
        status: 'APPROVED',
        createdAt: new Date(),
        paymentMessage: `Crypto Exchange Swap: Exchanged ${amt} ${tradeFrom} to ${tradeResult} ${tradeTo}`
      });

      setSwapMessage({
        text: `Successfully swapped ${amt} ${tradeFrom} for ${tradeResult} ${tradeTo}!`,
        isError: false
      });
      setTradeAmount('');
    } catch (err: any) {
      console.error("Swap error:", err);
      setSwapMessage({ text: `Failed to execute swap: ${err.message}`, isError: true });
    } finally {
      setSwapLoading(false);
    }
  };

  if (selectedCoin) {
    const liveCoin = cryptoPrices.find(c => c.symbol === selectedCoin.symbol) || selectedCoin;
    const cacheKey = `${liveCoin.symbol}-${chartTimeframe}`;
    const candles = candlesCache[cacheKey] || generateCandleData(liveCoin.price, liveCoin.change24h, chartTimeframe);
    const highs = candles.map(c => c.high);
    const lows = candles.map(c => c.low);
    const max = Math.max(...highs);
    const min = Math.min(...lows);
    const range = max - min || 1;
    
    // We increase chart SVG height to 200 for a much more premium look and feel
    const getY = (val: number) => {
      return 200 - ((val - min) / range) * 145 - 25; // padding top 25, bottom 25
    };

    const displayedCandle = hoveredCandle || candles[candles.length - 1];
    const holding = getCoinHolding(liveCoin.symbol);
    const usdVal = holding * liveCoin.price;

    // High fidelity financial stats simulation based on the active live price
    const getSimulatedStats = (symbol: string, price: number) => {
      const sym = symbol.toUpperCase();
      let volume = "";
      let mcap = "";
      
      if (sym === 'BTC') {
        volume = "$32.48B";
        mcap = "$1.85T";
      } else if (sym === 'ETH') {
        volume = "$15.82B";
        mcap = "$417.6B";
      } else if (sym === 'SOL') {
        volume = "$4.12B";
        mcap = "$86.3B";
      } else if (sym === 'BNB') {
        volume = "$1.65B";
        mcap = "$88.1B";
      } else if (sym === 'USDT' || sym === 'USDC') {
        volume = "$52.10B";
        mcap = sym === 'USDT' ? "$114.5B" : "$32.2B";
      } else if (sym === 'XRP') {
        volume = "$2.95B";
        mcap = "$144.2B";
      } else if (sym === 'WLD') {
        volume = "$340.5M";
        mcap = "$1.12B";
      } else if (sym === 'TRX') {
        volume = "$210.8M";
        mcap = "$19.4B";
      } else if (sym === 'DOGE') {
        volume = "$1.45B";
        mcap = "$54.8B";
      } else {
        const seed = sym.charCodeAt(0) + sym.charCodeAt(sym.length - 1);
        const volVal = (price * 12000000) * (0.85 + (seed % 10) / 20);
        const mcapVal = (price * 450000000) * (0.9 + (seed % 7) / 15);
        
        if (volVal >= 1e9) volume = `$${(volVal / 1e9).toFixed(2)}B`;
        else if (volVal >= 1e6) volume = `$${(volVal / 1e6).toFixed(2)}M`;
        else volume = `$${volVal.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

        if (mcapVal >= 1e9) mcap = `$${(mcapVal / 1e9).toFixed(2)}B`;
        else if (mcapVal >= 1e6) mcap = `$${(mcapVal / 1e6).toFixed(2)}M`;
        else mcap = `$${mcapVal.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
      }
      return { volume, mcap };
    };

    const { volume: vol24h, mcap: mcap24h } = getSimulatedStats(liveCoin.symbol, liveCoin.price);

    return (
      <div 
        id="coin-detail-page-root" 
        className="min-h-screen font-sans pb-20 bg-[#f8fafc] text-slate-900 animate-fadeIn"
      >
        {/* Top Sticky Header */}
        <header className="px-4 py-3.5 bg-white/90 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button 
              id="coin-detail-back-btn"
              onClick={() => {
                setSelectedCoin(null);
                setHoveredCandle(null);
              }}
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-all cursor-pointer active:scale-95"
              aria-label="Back"
            >
              <ArrowLeft size={17} strokeWidth={2.5} />
            </button>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex items-center justify-center p-1.5">
                <CoinIcon symbol={liveCoin.symbol} className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-1.5">
                  <span>{liveCoin.name}</span>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                    {liveCoin.symbol}
                  </span>
                </h2>
                <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider select-none">Live Trading Pair · USDT</p>
              </div>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-[10px] font-bold font-mono">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Real-Time Feed</span>
          </div>
        </header>

        <main className="max-w-md mx-auto px-4 mt-4 space-y-4">
          {/* Price Display Card */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex justify-between items-center select-none">
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">LAST TRADED PRICE</span>
              <h3 className="text-3xl font-bold tracking-tight text-slate-900 mt-1 flex items-baseline gap-1.5 tabular-nums">
                <span>${liveCoin.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</span>
                <span className="text-xs text-slate-400 font-semibold uppercase">USDT</span>
              </h3>
            </div>
            <div className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold font-mono ${
              liveCoin.change24h >= 0 
                ? 'bg-emerald-50 text-emerald-600 border border-emerald-200' 
                : 'bg-rose-50 text-rose-600 border border-rose-200'
            }`}>
              {liveCoin.change24h >= 0 ? <TrendingUp size={14} strokeWidth={2.5} /> : <TrendingDown size={14} strokeWidth={2.5} />}
              <span>{liveCoin.change24h >= 0 ? '+' : ''}{liveCoin.change24h.toFixed(2)}%</span>
            </div>
          </div>

          {/* Candlestick OHLC Stat Header */}
          <div className="grid grid-cols-4 gap-2 select-none text-center">
            <div className="bg-white rounded-2xl p-2.5 border border-slate-200/80 shadow-xs">
              <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Open</span>
              <span className={`text-[11px] font-mono font-bold block mt-0.5 leading-none ${displayedCandle.close >= displayedCandle.open ? "text-emerald-600" : "text-rose-600"}`}>
                ${displayedCandle.open.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="bg-white rounded-2xl p-2.5 border border-slate-200/80 shadow-xs">
              <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">High</span>
              <span className="text-[11px] font-mono font-bold block mt-0.5 leading-none text-slate-800">
                ${displayedCandle.high.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="bg-white rounded-2xl p-2.5 border border-slate-200/80 shadow-xs">
              <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Low</span>
              <span className="text-[11px] font-mono font-bold block mt-0.5 leading-none text-slate-800">
                ${displayedCandle.low.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="bg-white rounded-2xl p-2.5 border border-slate-200/80 shadow-xs">
              <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Close</span>
              <span className={`text-[11px] font-mono font-bold block mt-0.5 leading-none ${displayedCandle.close >= displayedCandle.open ? "text-emerald-600" : "text-rose-600"}`}>
                ${displayedCandle.close.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* Vector Candlestick Chart */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4 relative overflow-hidden">
            <div className="flex justify-between items-center select-none">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="text-xs text-slate-500 font-bold uppercase tracking-wider">Live Candlestick Trend</span>
              </div>
              
              {/* Timeframe selector tabs */}
              <div className="flex gap-1 p-0.5 rounded-xl bg-slate-100 border border-slate-200/80">
                {(['1m', '5m', '1h', '4h'] as const).map(tf => (
                  <button
                    key={tf}
                    onClick={() => setChartTimeframe(tf)}
                    className={`px-2.5 py-1 text-[10px] font-bold rounded-lg transition-all uppercase cursor-pointer ${
                      chartTimeframe === tf 
                        ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60 font-black' 
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            {/* SVG Chart area */}
            <div className="w-full h-[200px] relative">
              <svg viewBox="0 0 350 200" className="w-full h-full overflow-visible">
                {/* Horizontal Grid lines */}
                <line x1="0" y1="25" x2="350" y2="25" stroke="#f1f5f9" strokeDasharray="3 3" />
                <line x1="0" y1="100" x2="350" y2="100" stroke="#f1f5f9" strokeDasharray="3 3" />
                <line x1="0" y1="175" x2="350" y2="175" stroke="#f1f5f9" strokeDasharray="3 3" />

                {/* SVG Definitions for Gradients & Glow Filters */}
                <defs>
                  <linearGradient id="upCandleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="100%" stopColor="#059669" />
                  </linearGradient>
                  <linearGradient id="downCandleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#f43f5e" />
                    <stop offset="100%" stopColor="#be123c" />
                  </linearGradient>
                  <filter id="activeGlow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="1.5" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                </defs>

                {/* Horizontal Grid lines with price labels */}
                <g opacity="0.7">
                  <line x1="0" y1="25" x2="305" y2="25" stroke="#e2e8f0" strokeDasharray="3 3" />
                  <text x="310" y="28" fill="#94a3b8" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
                    ${(min + ((200 - 25 - 25) / 145) * range).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </text>

                  <line x1="0" y1="100" x2="305" y2="100" stroke="#e2e8f0" strokeDasharray="3 3" />
                  <text x="310" y="103" fill="#94a3b8" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
                    ${(min + ((200 - 100 - 25) / 145) * range).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </text>

                  <line x1="0" y1="175" x2="305" y2="175" stroke="#e2e8f0" strokeDasharray="3 3" />
                  <text x="310" y="178" fill="#94a3b8" fontSize="7.5" fontFamily="monospace" fontWeight="bold">
                    ${(min + ((200 - 175 - 25) / 145) * range).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </text>
                </g>

                {/* Vertical tracking crosshair line when hovering */}
                {hoveredCandle && (
                  <line
                    x1={15 + (candles.indexOf(hoveredCandle) / (candles.length - 1)) * 290}
                    y1="10"
                    x2={15 + (candles.indexOf(hoveredCandle) / (candles.length - 1)) * 290}
                    y2="190"
                    stroke="#94a3b8"
                    strokeOpacity="0.8"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                    pointerEvents="none"
                  />
                )}

                {/* Horizontal tracking intersection line when hovering */}
                {hoveredCandle && (
                  <line
                    x1="0"
                    y1={getY(hoveredCandle.close)}
                    x2="305"
                    y2={getY(hoveredCandle.close)}
                    stroke="#94a3b8"
                    strokeOpacity="0.8"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                    pointerEvents="none"
                  />
                )}

                {/* Live Real-time Price Horizontal Indicator Line */}
                <line
                  x1="0"
                  y1={getY(liveCoin.price)}
                  x2="305"
                  y2={getY(liveCoin.price)}
                  stroke={liveCoin.change24h >= 0 ? "rgba(16, 185, 129, 0.7)" : "rgba(244, 63, 94, 0.7)"}
                  strokeWidth="1.25"
                  strokeDasharray="3 3"
                  className="animate-pulse"
                  pointerEvents="none"
                />

                {/* Pulsing target coordinate dot on live price line */}
                <circle
                  cx="305"
                  cy={getY(liveCoin.price)}
                  r="4"
                  fill={liveCoin.change24h >= 0 ? "#10b981" : "#f43f5e"}
                  className="animate-ping"
                  pointerEvents="none"
                />
                <circle
                  cx="305"
                  cy={getY(liveCoin.price)}
                  r="2.5"
                  fill={liveCoin.change24h >= 0 ? "#10b981" : "#f43f5e"}
                  pointerEvents="none"
                />

                {/* Candlesticks & Volumes */}
                {candles.map((candle, i) => {
                  const cx = 15 + (i / (candles.length - 1)) * 290;
                  const yOpen = getY(candle.open);
                  const yClose = getY(candle.close);
                  const yHigh = getY(candle.high);
                  const yLow = getY(candle.low);
                  const isUp = candle.close >= candle.open;
                  const bodyWidth = 8;
                  const isActive = i === candles.length - 1;

                  const volHeight = 10 + (Math.sin(i * 1.5) + 1.2) * 6;
                  const volY = 198 - volHeight;

                  return (
                    <g 
                      key={i}
                      className="cursor-crosshair group/candle"
                      onMouseEnter={() => setHoveredCandle(candle)}
                      onMouseLeave={() => setHoveredCandle(null)}
                    >
                      {/* Volume block at bottom */}
                      <rect
                        x={cx - bodyWidth / 2}
                        y={volY}
                        width={bodyWidth}
                        height={volHeight}
                        fill={isUp ? "#10b981" : "#f43f5e"}
                        fillOpacity={isUp ? 0.2 : 0.25}
                        className="hover:fill-opacity-50 transition-all duration-150"
                        rx="1"
                      />

                      {/* Wick / Shadow line */}
                      <line
                        x1={cx}
                        y1={yHigh}
                        x2={cx}
                        y2={yLow}
                        stroke={isUp ? "#10b981" : "#f43f5e"}
                        strokeWidth="1.5"
                        className="group-hover/candle:stroke-slate-900 transition-colors"
                      />

                      {/* Candle body rect */}
                      <rect
                        x={cx - bodyWidth / 2}
                        y={Math.min(yOpen, yClose)}
                        width={bodyWidth}
                        height={Math.max(2.5, Math.abs(yOpen - yClose))}
                        fill={isUp ? "url(#upCandleGrad)" : "url(#downCandleGrad)"}
                        stroke={isUp ? "#059669" : "#be123c"}
                        strokeWidth="0.75"
                        rx="1.5"
                        filter={isActive ? "url(#activeGlow)" : undefined}
                        className={`transition-all duration-150 ${isActive ? 'animate-pulse' : ''}`}
                      />

                      {/* Hover capture block */}
                      <rect
                        x={cx - bodyWidth}
                        y="0"
                        width={bodyWidth * 2}
                        height="200"
                        fill="transparent"
                      />
                    </g>
                  );
                })}

                {/* Interactive Tooltip showing exact OHLC values on hover */}
                {hoveredCandle && (() => {
                  const hIndex = candles.indexOf(hoveredCandle);
                  const cx = 15 + (hIndex / (candles.length - 1)) * 290;
                  const isLeftHalf = hIndex < candles.length / 2;
                  
                  const tx = isLeftHalf ? cx + 12 : cx - 127;
                  const cy = getY(hoveredCandle.close);
                  const ty = Math.max(10, Math.min(105, cy - 42));
                  const isUp = hoveredCandle.close >= hoveredCandle.open;
                  
                  return (
                    <g transform={`translate(${tx}, ${ty})`} pointerEvents="none" className="transition-all duration-75">
                      <rect 
                        width="115" 
                        height="84" 
                        rx="10" 
                        fill="#0f172a" 
                        fillOpacity="0.95" 
                        stroke={isUp ? "#10b981" : "#f43f5e"} 
                        strokeWidth="1.2" 
                      />
                      
                      <text x="8" y="14" fill="#94a3b8" fontSize="7" fontWeight="bold" fontFamily="monospace">
                        CANDLE STATS
                      </text>
                      <text x="107" y="14" fill={isUp ? "#34d399" : "#fb7185"} fontSize="7" fontWeight="900" fontFamily="monospace" textAnchor="end">
                        {isUp ? "▲ BULLISH" : "▼ BEARISH"}
                      </text>
                      
                      <line x1="8" y1="18" x2="107" y2="18" stroke="#334155" strokeWidth="1" />
                      
                      <text x="8" y="28" fill="#94a3b8" fontSize="7" fontFamily="monospace" fontWeight="bold">OPEN:</text>
                      <text x="107" y="28" fill="#f8fafc" fontSize="7" fontFamily="monospace" fontWeight="900" textAnchor="end">
                        ${hoveredCandle.open.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </text>

                      <text x="8" y="38" fill="#94a3b8" fontSize="7" fontFamily="monospace" fontWeight="bold">HIGH:</text>
                      <text x="107" y="38" fill="#34d399" fontSize="7" fontFamily="monospace" fontWeight="900" textAnchor="end">
                        ${hoveredCandle.high.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </text>

                      <text x="8" y="48" fill="#94a3b8" fontSize="7" fontFamily="monospace" fontWeight="bold">LOW:</text>
                      <text x="107" y="48" fill="#fb7185" fontSize="7" fontFamily="monospace" fontWeight="900" textAnchor="end">
                        ${hoveredCandle.low.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </text>

                      <text x="8" y="58" fill="#94a3b8" fontSize="7" fontFamily="monospace" fontWeight="bold">CLOSE:</text>
                      <text x="107" y="58" fill="#f8fafc" fontSize="7" fontFamily="monospace" fontWeight="900" textAnchor="end">
                        ${hoveredCandle.close.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </text>

                      <text x="8" y="68" fill="#94a3b8" fontSize="7" fontFamily="monospace" fontWeight="bold">TIME:</text>
                      <text x="107" y="68" fill="#6ee7b7" fontSize="7" fontFamily="monospace" fontWeight="900" textAnchor="end">
                        {formatCandleTime(hoveredCandle.timestamp, chartTimeframe)}
                      </text>

                      <text x="8" y="78" fill="#64748b" fontSize="6.5" fontFamily="monospace" fontWeight="bold">VOL:</text>
                      <text x="107" y="78" fill="#cbd5e1" fontSize="6.5" fontFamily="monospace" fontWeight="bold" textAnchor="end">
                        {(hoveredCandle.volume || 100).toFixed(0)}k USDT
                      </text>
                    </g>
                  );
                })()}
              </svg>

              {/* Dynamic Floating Price Tag Bubble on right aligned with the live price line */}
              <div 
                className="absolute text-[9px] font-mono font-bold select-none pointer-events-none transition-all duration-300 px-2 py-0.5 rounded-lg shadow-sm flex items-center gap-1.5 border"
                style={{ 
                  right: '44px',
                  top: `${getY(liveCoin.price)}px`, 
                  transform: 'translateY(-50%)',
                  backgroundColor: liveCoin.change24h >= 0 ? '#10b981' : '#f43f5e',
                  borderColor: liveCoin.change24h >= 0 ? '#059669' : '#e11d48',
                  color: '#ffffff'
                }}
              >
                <span className="relative flex h-1.5 w-1.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white"></span>
                </span>
                <span>${liveCoin.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>

              {/* Chart Range Labels */}
              <div className="absolute top-1 left-2 text-[10px] font-bold font-mono px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 shadow-xs">
                H: ${max.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="absolute bottom-1 left-2 text-[10px] font-bold font-mono px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 shadow-xs">
                L: ${min.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
          </div>

          {/* High Fidelity Financial Statistics Grid Card */}
          <div className="grid grid-cols-2 gap-3 select-none">
            <div className="p-4 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex flex-col justify-between">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">24h Volume</span>
              <span className="text-base font-bold text-slate-900 mt-1 block tabular-nums">
                {vol24h}
              </span>
            </div>
            <div className="p-4 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex flex-col justify-between">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Market Capitalization</span>
              <span className="text-base font-bold text-slate-900 mt-1 block tabular-nums">
                {mcap24h}
              </span>
            </div>
          </div>

          {/* Holding Information Banner */}
          <div className="p-4 rounded-3xl bg-white border border-slate-200/80 shadow-xs flex justify-between items-center select-none">
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Your Holdings</span>
              <span className="text-sm font-semibold text-slate-800 mt-0.5 block tabular-nums">
                {holding.toLocaleString(undefined, {
                  minimumFractionDigits: liveCoin.symbol === 'BTC' || liveCoin.symbol === 'ETH' ? 6 : 2,
                  maximumFractionDigits: liveCoin.symbol === 'BTC' || liveCoin.symbol === 'ETH' ? 8 : 4
                })} {liveCoin.symbol}
                {getLockedAmount(liveCoin.symbol) > 0 && (
                  <span className="text-[10px] text-amber-600 block font-semibold mt-0.5">
                    Available: {(holding - getLockedAmount(liveCoin.symbol)).toLocaleString(undefined, {
                      minimumFractionDigits: liveCoin.symbol === 'BTC' || liveCoin.symbol === 'ETH' ? 6 : 2,
                      maximumFractionDigits: liveCoin.symbol === 'BTC' || liveCoin.symbol === 'ETH' ? 8 : 4
                    })} (Contracted: {getLockedAmount(liveCoin.symbol)})
                  </span>
                )}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">USDT VALUATION</span>
              <span className="text-sm text-[#ff444f] font-bold mt-0.5 block tabular-nums">${usdVal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
            </div>
          </div>

          {/* BUY/SELL Interactive Form */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex justify-between items-center select-none">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Instant Trading Desk</span>
              <span className="text-[10px] text-slate-400 font-semibold font-mono">
                Available: ${Math.max(0, getCoinHolding('USDT') - getLockedAmount('USDT')).toLocaleString(undefined, { minimumFractionDigits: 2 })} USDT
              </span>
            </div>

            {/* BUY / SELL Switch tabs */}
            <div className="grid grid-cols-2 p-1 bg-slate-100 border border-slate-200/80 rounded-2xl gap-1">
              <button
                type="button"
                onClick={() => {
                  setQuickTradeType('BUY');
                  setTradeMessage(null);
                }}
                className={`py-2.5 text-xs font-bold uppercase tracking-wider rounded-xl transition-all cursor-pointer ${
                  quickTradeType === 'BUY'
                    ? 'bg-emerald-500 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 font-semibold'
                }`}
              >
                BUY {liveCoin.symbol}
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickTradeType('SELL');
                  setTradeMessage(null);
                }}
                className={`py-2.5 text-xs font-bold uppercase tracking-wider rounded-xl transition-all cursor-pointer ${
                  quickTradeType === 'SELL'
                    ? 'bg-rose-500 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 font-semibold'
                }`}
              >
                SELL {liveCoin.symbol}
              </button>
            </div>

            {/* Input field */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Order Size ({liveCoin.symbol})</label>
                
                {/* Percent shortcuts */}
                <div className="flex gap-1.5">
                  {([25, 50, 75, 100] as const).map(pct => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        if (quickTradeType === 'BUY') {
                          const availableSpend = Math.max(0, getCoinHolding('USDT') - getLockedAmount('USDT'));
                          const spend = availableSpend * (pct / 100);
                          setQuickTradeAmount(parseFloat((spend / liveCoin.price).toFixed(6)).toString());
                        } else {
                          const lockedCoin = getLockedAmount(liveCoin.symbol);
                          const unlockedHolding = Math.max(0, holding - lockedCoin);
                          const sellAmt = unlockedHolding * (pct / 100);
                          setQuickTradeAmount(parseFloat(sellAmt.toFixed(6)).toString());
                        }
                        setTradeMessage(null);
                      }}
                      className="px-2 py-0.5 text-[10px] font-bold rounded-lg cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors"
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <input
                  type="number"
                  placeholder={`0.00 ${liveCoin.symbol}`}
                  value={quickTradeAmount}
                  onChange={(e) => {
                    setQuickTradeAmount(e.target.value);
                    setTradeMessage(null);
                  }}
                  className="w-full p-3.5 pr-20 bg-slate-50 border border-slate-200/90 rounded-2xl text-sm focus:outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 font-mono text-slate-900 placeholder:text-slate-400 transition-all"
                />
                <span className="absolute right-4 top-3.5 text-xs text-slate-400 font-bold font-mono uppercase">{liveCoin.symbol}</span>
              </div>

              {/* Calculated estimated value subtext */}
              {quickTradeAmount && parseFloat(quickTradeAmount) > 0 && (
                <div className="flex justify-between items-center text-[11px] text-slate-500 font-mono px-1">
                  <span>Estimated Value:</span>
                  <span className="font-bold text-slate-800">
                    $ {((parseFloat(quickTradeAmount) || 0) * liveCoin.price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                  </span>
                </div>
              )}
            </div>

            {/* Submission Button */}
            <button
              type="button"
              disabled={tradeLoading || !quickTradeAmount || parseFloat(quickTradeAmount) <= 0}
              onClick={() => handleBuySellCrypto(liveCoin.symbol, quickTradeType, quickTradeAmount)}
              className={`w-full py-4 rounded-2xl font-bold text-sm tracking-wide text-white flex items-center justify-center gap-2 transition-all shadow-md active:scale-[0.99] disabled:opacity-40 disabled:pointer-events-none cursor-pointer ${
                quickTradeType === 'BUY' 
                  ? 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/20' 
                  : 'bg-rose-500 hover:bg-rose-600 shadow-rose-500/20'
              }`}
            >
              {tradeLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Executing Order...</span>
                </>
              ) : (
                <span>Place {quickTradeType} Order</span>
              )}
            </button>
          </div>
        </main>
      </div>
    );
  }

  // Calculate MMF Earn totals
  const activeInvs = activeInvestments.filter((inv: any) => inv.status === 'active');
  const totalInvestedUSD = activeInvs.reduce((sum: number, inv: any) => {
    const liveCoin = cryptoPrices.find((c: any) => c.symbol === inv.coinSymbol);
    return sum + inv.amount * (liveCoin ? liveCoin.price : 0);
  }, 0);

  const totalDailyProfitUSD = activeInvs.reduce((sum: number, inv: any) => {
    const liveCoin = cryptoPrices.find((c: any) => c.symbol === inv.coinSymbol);
    const dailyEarningCoin = inv.amount * (inv.dailyRate / 100);
    return sum + dailyEarningCoin * (liveCoin ? liveCoin.price : 0);
  }, 0);

  const isHideHeader = 
    Boolean(arbitrageGuideCoin) || 
    Boolean(selectedLeadForCopy);

  const isHideFooter = 
    Boolean(arbitrageGuideCoin) || 
    Boolean(selectedLeadForCopy);

  return (
    <div 
      id="user-dashboard-root" 
      className={`min-h-screen font-sans transition-colors duration-300 ${
        isHideFooter ? 'pb-10' : 'pb-24'
      } ${(activeTab === 'home' || activeTab === 'wallet' || activeTab === 'trade' || activeTab === 'history') ? 'bg-[#f4f5f8] text-slate-900' : 'bg-[#131722] text-slate-100'}`}
    >
      {/* Top App Bar with Notification Bell and User Profile Avatar */}
      {!isHideHeader && (
        <header className={`bg-[#151922] text-white sticky top-0 z-30 px-4 py-2.5 ${
          (activeTab === 'home' || activeTab === 'wallet' || activeTab === 'trade') ? 'border-b-0' : 'border-b border-slate-800/80'
        }`}>
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            {/* App Logo & User's Name */}
            <div 
              onClick={onOpenProfile}
              className="flex items-center gap-2.5 min-w-0 pr-2 cursor-pointer group"
              title="Open profile"
            >
              <div className="w-8 h-8 rounded-xl bg-slate-800/90 border border-slate-700/80 p-0.5 flex items-center justify-center shrink-0 shadow-sm group-hover:border-slate-600 transition-colors overflow-hidden">
                <img src="/icon.svg" alt="LONGPAY" className="w-full h-full object-contain rounded-lg" />
              </div>
              <h1 className="font-bold text-base sm:text-lg tracking-tight text-white font-sans truncate group-hover:text-slate-200 transition-colors">
                {profile?.fullName || user?.displayName || (user?.email ? user.email.split('@')[0] : 'User')}
              </h1>
            </div>

            {/* Actions: Log Out, Notification Bell & User Avatar */}
            <div className="flex items-center gap-2 sm:gap-2.5 relative">
              {/* Modern Log Out Button (placed just before notification bell) */}
              <button
                type="button"
                id="top-bar-logout-btn"
                onClick={onLogout}
                className="group flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-slate-300 hover:text-white bg-slate-800/80 hover:bg-rose-500/15 border border-slate-700/80 hover:border-rose-500/30 transition-all duration-200 cursor-pointer shadow-xs active:scale-95"
                title="Log out"
                aria-label="Log out"
              >
                <LogOut size={16} strokeWidth={2.2} className="text-slate-400 group-hover:text-rose-400 group-hover:-translate-x-0.5 transition-all" />
                <span className="hidden sm:inline text-xs font-semibold text-slate-300 group-hover:text-rose-300">
                  Logout
                </span>
              </button>

              {/* Notification Bell */}
              <button
                type="button"
                id="top-bar-notification-btn"
                onClick={() => setIsNotificationsOpen(prev => !prev)}
                className={`relative p-2 rounded-xl transition-all cursor-pointer ${
                  isNotificationsOpen 
                    ? 'text-white bg-slate-800 border border-emerald-500/50' 
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
                title="Notifications & Activity"
                aria-label="Open notifications"
              >
                <Bell size={19} strokeWidth={2.2} className={unreadNotificationCount > 0 ? 'text-emerald-400' : ''} />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white font-mono font-black text-[10px] shadow-sm border border-slate-900">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 pointer-events-none"></span>
                    <span className="relative z-10">{unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}</span>
                  </span>
                )}
              </button>

              {/* Notification Dropdown / Popover Sheet */}
              {isNotificationsOpen && (
                <>
                  {/* Backdrop */}
                  <div 
                    className="fixed inset-0 z-40 bg-black/45 backdrop-blur-2xs"
                    onClick={() => setIsNotificationsOpen(false)}
                  />

                  {/* Popover Card */}
                  <div 
                    id="notification-popover-menu"
                    className="fixed sm:absolute top-14 sm:top-full right-3 sm:right-0 inset-x-3 sm:inset-x-auto sm:w-[390px] z-50 bg-white text-zinc-900 rounded-3xl border border-zinc-200/90 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 text-left font-sans flex flex-col max-h-[82vh] sm:max-h-[520px] sm:mt-2"
                  >
                    {/* Header */}
                    <div className="p-3.5 sm:p-4 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/80">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-600">
                          <Bell size={16} />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <h3 className="font-bold text-sm text-zinc-900">Notifications</h3>
                            {unreadNotificationCount > 0 ? (
                              <span className="text-[10px] font-black font-mono px-2 py-0.2 rounded-full bg-emerald-500 text-white shadow-2xs">
                                {unreadNotificationCount} new
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-zinc-500 bg-zinc-100 px-1.5 py-0.2 rounded-md">
                                Caught up
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-zinc-500">Latest 3 transaction updates & approval alerts</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {unreadNotificationCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllNotificationsAsRead}
                            className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 px-2 py-1 rounded-lg hover:bg-emerald-50 transition-colors cursor-pointer flex items-center gap-1"
                            title="Mark all as read"
                          >
                            <CheckCheck size={14} />
                            <span className="hidden xs:inline">Mark read</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsNotificationsOpen(false)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
                          title="Close"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Filter Tabs */}
                    <div className="px-3.5 pt-2.5 pb-2 flex gap-1.5 border-b border-zinc-100 bg-white">
                      <button
                        type="button"
                        onClick={() => setNotificationFilter('all')}
                        className={`text-[11px] font-bold px-3 py-1.5 rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                          notificationFilter === 'all'
                            ? 'bg-zinc-900 text-white shadow-xs'
                            : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200/80'
                        }`}
                      >
                        <span>All</span>
                        <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${notificationFilter === 'all' ? 'bg-white/20 text-white' : 'bg-zinc-200 text-zinc-700'}`}>
                          {Math.min(notificationItems.length, 3)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setNotificationFilter('deposits')}
                        className={`text-[11px] font-bold px-3 py-1.5 rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                          notificationFilter === 'deposits'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200/80'
                        }`}
                      >
                        <span>Deposits</span>
                        <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${notificationFilter === 'deposits' ? 'bg-white/20 text-white' : 'bg-zinc-200 text-zinc-700'}`}>
                          {Math.min(notificationItems.filter(t => t.type?.includes('deposit')).length, 3)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setNotificationFilter('withdrawals')}
                        className={`text-[11px] font-bold px-3 py-1.5 rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                          notificationFilter === 'withdrawals'
                            ? 'bg-teal-600 text-white shadow-xs'
                            : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200/80'
                        }`}
                      >
                        <span>Withdrawals</span>
                        <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${notificationFilter === 'withdrawals' ? 'bg-white/20 text-white' : 'bg-zinc-200 text-zinc-700'}`}>
                          {Math.min(notificationItems.filter(t => t.type?.includes('withdraw')).length, 3)}
                        </span>
                      </button>
                    </div>

                    {/* Notifications List */}
                    <div className="flex-1 overflow-y-auto divide-y divide-zinc-100">
                      {filteredNotifications.length === 0 ? (
                        <div className="py-12 px-4 flex flex-col items-center justify-center text-center">
                          <div className="w-12 h-12 rounded-2xl bg-zinc-100 flex items-center justify-center text-zinc-400 mb-2.5">
                            <BellOff size={22} />
                          </div>
                          <p className="text-xs font-bold text-zinc-800">No notifications yet</p>
                          <p className="text-[11px] text-zinc-500 max-w-[240px] mt-1 leading-relaxed">
                            When your deposit or withdrawal is submitted and approved by administration, live alerts will appear here.
                          </p>
                        </div>
                      ) : (
                        filteredNotifications.map((tx) => {
                          const isFailed = tx.status === 'DECLINED' || tx.status === 'FAILED' || tx.status === 'EXPIRED' || tx.status === 'CANCELLED' || tx.gatewayStatus === 'expired' || tx.gatewayStatus === 'failed';
                          const isUnread = !readNotificationIds.includes(tx.id) && (tx.status === 'APPROVED' || isFailed);
                          const isDeposit = tx.type?.includes('deposit');
                          const isWithdraw = tx.type?.includes('withdraw');
                          const isApproved = tx.status === 'APPROVED';
                          const isDeclined = tx.status === 'DECLINED';
                          const isPending = !isApproved && !isFailed;

                          return (
                            <div
                              key={tx.id}
                              onClick={() => handleMarkNotificationAsRead(tx.id)}
                              className={`p-3.5 transition-colors cursor-pointer flex items-start gap-3 relative group ${
                                isUnread ? 'bg-emerald-50/40 hover:bg-emerald-50/70' : 'hover:bg-zinc-50/80 bg-white'
                              }`}
                            >
                              {/* Visual Status Icon */}
                              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border mt-0.5 ${
                                isApproved 
                                  ? isDeposit 
                                    ? 'bg-emerald-50 text-emerald-600 border-emerald-200/80' 
                                    : 'bg-teal-50 text-teal-600 border-teal-200/80'
                                  : isFailed 
                                    ? 'bg-rose-50 text-rose-600 border-rose-200/80'
                                    : 'bg-amber-50 text-amber-600 border-amber-200/80'
                              }`}>
                                {isApproved ? (
                                  isDeposit ? <ArrowDownLeft size={18} strokeWidth={2.5} /> : <ArrowUpRight size={18} strokeWidth={2.5} />
                                ) : isFailed ? (
                                  <AlertTriangle size={17} strokeWidth={2.2} />
                                ) : (
                                  <Clock size={17} strokeWidth={2.2} />
                                )}
                              </div>

                              {/* Content */}
                              <div className="flex-1 min-w-0 text-left">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-xs text-zinc-900 truncate">
                                    {isDeposit 
                                      ? (isApproved ? 'Deposit Approved' : isFailed ? 'Deposit Failed' : 'Deposit Submitted')
                                      : isWithdraw 
                                        ? (isApproved ? 'Withdrawal Approved' : isFailed ? 'Withdrawal Declined' : 'Withdrawal Pending')
                                        : tx.paymentMessage || 'Transaction Update'}
                                  </span>
                                  <span className="text-[10px] text-zinc-400 font-medium shrink-0">
                                    {formatNotificationTime(tx.createdAt)}
                                  </span>
                                </div>

                                <div className="flex items-baseline gap-1.5 mt-0.5">
                                  <span className={`text-sm font-black font-mono ${
                                    isApproved 
                                      ? 'text-emerald-700' 
                                      : isDeclined 
                                        ? 'text-rose-600' 
                                        : 'text-zinc-800'
                                  }`}>
                                    {isDeposit ? '+' : '-'}${Number(tx.amount || 0).toFixed(2)}
                                  </span>
                                  <span className="text-[10px] font-bold text-zinc-500 uppercase font-mono">
                                    {tx.coinSymbol || 'USDT'}
                                  </span>
                                  {tx.network && (
                                    <span className="text-[9px] font-bold font-mono px-1.5 py-0.2 bg-zinc-100 text-zinc-600 rounded border border-zinc-200/80">
                                      {tx.network}
                                    </span>
                                  )}
                                </div>

                                <p className="text-[11px] text-zinc-500 mt-1 leading-snug line-clamp-2">
                                  {isApproved ? (
                                    isDeposit 
                                      ? 'Funds have been verified and credited directly to your account balance.' 
                                      : `Funds released to destination address ${tx.address ? `${tx.address.slice(0, 6)}...${tx.address.slice(-4)}` : ''}.`
                                  ) : isDeclined ? (
                                    tx.paymentMessage || 'Transaction could not be approved. Please contact customer support.'
                                  ) : (
                                    'Transaction is currently in administrative queue awaiting blockchain confirmation.'
                                  )}
                                </p>

                                <div className="flex items-center gap-2 mt-2">
                                  <span className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                    isApproved 
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80' 
                                      : isDeclined 
                                        ? 'bg-rose-50 text-rose-700 border border-rose-200/80'
                                        : 'bg-amber-50 text-amber-700 border border-amber-200/80'
                                  }`}>
                                    {isApproved && <CheckCircle2 size={10} />}
                                    {isDeclined && <AlertCircle size={10} />}
                                    {isPending && <Clock size={10} />}
                                    <span>{isApproved ? 'Approved' : isDeclined ? 'Declined' : 'Pending Verification'}</span>
                                  </span>

                                  {isUnread && (
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="Unread" />
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Footer */}
                    <div className="p-3 border-t border-zinc-100 bg-zinc-50/80 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNotificationsOpen(false);
                          handleTabChange('history');
                        }}
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-800 transition-colors cursor-pointer inline-flex items-center gap-1 hover:underline"
                      >
                        <span>View All Transaction History</span>
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* User Avatar */}
              <button
                type="button"
                id="top-bar-user-avatar-btn"
                onClick={onOpenProfile}
                className="flex items-center gap-2 p-0.5 rounded-full border border-slate-700/80 hover:border-emerald-500 transition-all cursor-pointer group bg-slate-800/60"
                title="User Profile & Settings"
                aria-label="Open profile settings"
              >
                <div className="w-7 h-7 rounded-full overflow-hidden flex items-center justify-center bg-slate-700 shrink-0">
                  {profile?.photoUrl || user?.photoURL ? (
                    <img
                      src={profile?.photoUrl || user?.photoURL}
                      alt="Profile"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <User size={15} className="text-slate-300 group-hover:text-white" strokeWidth={2.2} />
                  )}
                </div>
              </button>
            </div>
          </div>
        </header>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center min-h-[350px] gap-3">
          <RefreshCw size={28} className="text-emerald-500 animate-spin" />
          <span className="text-xs text-slate-400 font-semibold">Decrypting wallet keys...</span>
        </div>
      ) : (
        <main className={(activeTab === 'home' || activeTab === 'wallet' || activeTab === 'trade' || activeTab === 'history') && !arbitrageGuideCoin ? 'w-full' : 'max-w-4xl mx-auto px-4 space-y-6 pt-4 sm:pt-5'}>
          {pricesLoadError && (
            <div className={(activeTab === 'home' || activeTab === 'wallet' || activeTab === 'trade' || activeTab === 'history') ? 'bg-[#151922] px-4 pt-2' : ''}>
              <div className={`max-w-4xl mx-auto flex items-start gap-2.5 p-3.5 border rounded-2xl text-[11px] font-medium leading-relaxed shadow-lg animate-fade-in transition-colors duration-300 ${
                isLightTheme
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-amber-500/10 border-amber-500/20 text-amber-400'
              }`}>
                <AlertCircle size={15} className={`shrink-0 mt-0.5 ${activeTab === 'home' ? 'text-amber-400' : 'text-amber-400'}`} />
                <div className="flex-1">
                  <span className="font-bold">Offline Rates Active: </span>
                  {pricesLoadError}
                </div>
              </div>
            </div>
          )}
          
          {arbitrageGuideCoin ? (() => {
            const liveGuideCoin = cryptoPrices.find(c => c.symbol === arbitrageGuideCoin.symbol);
            const currentGuidePrice = liveGuideCoin ? liveGuideCoin.price : arbitrageGuideCoin.price;
            const guidePriceRatio = arbitrageGuideCoin.price > 0 ? currentGuidePrice / arbitrageGuideCoin.price : 1;
            const currentExtMin = arbitrageGuideCoin.extMin * guidePriceRatio;
            const currentExtMax = arbitrageGuideCoin.extMax * guidePriceRatio;
            const currentAvgExt = (currentExtMin + currentExtMax) / 2;
            const currentSpread = Math.max(0, currentGuidePrice - currentAvgExt);
            const currentSpreadPct = currentAvgExt > 0 ? (currentSpread / currentAvgExt) * 100 : arbitrageGuideCoin.spreadPct;

            return (
              <div className="space-y-6 animate-fade-in pb-10">
                {/* Top Navigation / Back Header */}
                <div className="flex items-center gap-3 border-b pb-4 border-zinc-200/80 dark:border-zinc-700/80">
                  <button
                    onClick={() => setArbitrageGuideCoin(null)}
                    className={`p-2.5 rounded-xl font-black transition-all cursor-pointer shadow-xs flex items-center justify-center ${
                      isLightTheme 
                        ? 'bg-zinc-100 hover:bg-zinc-200 text-zinc-900 border border-zinc-200/80' 
                        : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'
                    }`}
                    title="Back to Dashboard"
                  >
                    <ArrowLeft size={18} />
                  </button>

                  <h2 className={`text-sm sm:text-base font-black uppercase tracking-wider ${
                    isLightTheme ? 'text-zinc-900' : 'text-white'
                  }`}>
                    ⚡ {arbitrageGuideCoin.symbol} LONGPAY GUIDE
                  </h2>
                </div>

                {/* Coin Dedicated Header - Matches Arbitrage Card Theme */}
                <div className={`p-5 sm:p-6 rounded-3xl border space-y-4 ${
                  isLightTheme 
                    ? 'bg-[#FFF8E1] border-amber-300/90 shadow-md' 
                    : 'bg-slate-900/40 border-slate-850/70'
                }`}>
                  <div className="flex items-center gap-4">
                    <CoinIcon symbol={arbitrageGuideCoin.symbol} className="w-12 h-12 rounded-full shrink-0 shadow-xs" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h1 className={`text-lg sm:text-xl font-black tracking-tight ${isLightTheme ? 'text-zinc-900' : 'text-white'}`}>
                          {arbitrageGuideCoin.name} ({arbitrageGuideCoin.symbol})
                        </h1>
                        <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                          isLightTheme ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        }`}>
                          +{currentSpreadPct.toFixed(2)}% Spread
                        </span>
                      </div>
                      <p className={`text-xs font-medium mt-0.5 ${isLightTheme ? 'text-zinc-600' : 'text-zinc-400'}`}>
                        Dedicated Arbitrage Trading Tutorial & Market Rate Spread
                      </p>
                    </div>
                  </div>

                  {/* Price badges comparison row */}
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div className={`p-3 rounded-2xl border flex flex-col justify-between ${
                      isLightTheme ? 'bg-rose-500/10 border-rose-200' : 'bg-rose-500/10 border-rose-500/20'
                    }`}>
                      <span className={`block text-[9px] font-extrabold uppercase tracking-wider mb-1 ${
                        isLightTheme ? 'text-black' : 'text-black font-extrabold bg-white/90 px-1 rounded-[3px] inline-block w-fit'
                      }`}>
                        Price in Binance, OKX, Bybit
                      </span>
                      <span className={`font-black font-mono text-xs ${isLightTheme ? 'text-rose-700' : 'text-rose-300'}`}>
                        ${currentExtMin.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} - ${currentExtMax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                      </span>
                    </div>

                    <div className={`p-3 rounded-2xl border flex flex-col justify-between ${
                      isLightTheme ? 'bg-emerald-500/10 border-emerald-300' : 'bg-emerald-500/10 border-emerald-500/20'
                    }`}>
                      <span className={`block text-[9px] font-extrabold uppercase tracking-wider mb-1 ${
                        isLightTheme ? 'text-black' : 'text-black font-extrabold bg-white/90 px-1 rounded-[3px] inline-block w-fit'
                      }`}>
                        Price here
                      </span>
                      <span className={`font-black font-mono text-xs ${isLightTheme ? 'text-emerald-700' : 'text-emerald-300'}`}>
                        ${currentGuidePrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Step-by-Step Tutorial Guide */}
                <div className={`p-5 sm:p-6 rounded-3xl border space-y-4 ${
                  isLightTheme ? 'bg-white border-zinc-200/80 shadow-md' : 'bg-slate-800 border-slate-700/80'
                }`}>
                  <div className="flex items-center gap-2 border-b pb-3 border-zinc-200/60 dark:border-zinc-700/60">
                    <BookOpen className="text-amber-500 shrink-0" size={18} />
                    <div>
                      <h2 className={`text-sm sm:text-base font-black uppercase tracking-wide ${isLightTheme ? 'text-zinc-900' : 'text-white'}`}>
                        STEPS TO FOLLOW
                      </h2>
                    </div>
                  </div>

                  <div className="space-y-3.5">
                    {/* Step 1 */}
                    <div className={`p-3.5 rounded-2xl border space-y-1.5 ${
                      isLightTheme ? 'bg-zinc-50 border-zinc-200/80' : 'bg-slate-900/60 border-slate-700/60'
                    }`}>
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                          isLightTheme ? 'bg-amber-500 text-white' : 'bg-emerald-500 text-slate-950'
                        }`}>1</span>
                        <h3 className={`text-xs font-black ${isLightTheme ? 'text-zinc-900' : 'text-white'}`}>
                          Acquire {arbitrageGuideCoin.symbol} on External Exchanges
                        </h3>
                      </div>
                      <p className={`text-xs leading-relaxed pl-8 ${isLightTheme ? 'text-zinc-600' : 'text-zinc-300'}`}>
                        Purchase <strong className="font-bold">{arbitrageGuideCoin.name} ({arbitrageGuideCoin.symbol})</strong> on major exchanges like <strong className="font-bold">{arbitrageGuideCoin.platforms.join(', ')}</strong> where it trades lower at <strong className="font-bold">${currentExtMin.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} – ${currentExtMax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</strong>.
                      </p>
                    </div>

                    {/* Step 2 */}
                    <div className={`p-3.5 rounded-2xl border space-y-1.5 ${
                      isLightTheme ? 'bg-zinc-50 border-zinc-200/80' : 'bg-slate-900/60 border-slate-700/60'
                    }`}>
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                          isLightTheme ? 'bg-amber-500 text-white' : 'bg-emerald-500 text-slate-950'
                        }`}>2</span>
                        <h3 className={`text-xs font-black ${isLightTheme ? 'text-zinc-900' : 'text-white'}`}>
                          Transfer {arbitrageGuideCoin.symbol} to Platform Wallet
                        </h3>
                      </div>
                      <p className={`text-xs leading-relaxed pl-8 ${isLightTheme ? 'text-zinc-600' : 'text-zinc-300'}`}>
                        Navigate to <strong className="font-bold">Wallet &gt; Deposit</strong> on this platform, choose <strong className="font-bold">{arbitrageGuideCoin.symbol}</strong>, copy your address, and transfer your tokens from your exchange account.
                      </p>
                    </div>

                    {/* Step 3 */}
                    <div className={`p-3.5 rounded-2xl border space-y-1.5 ${
                      isLightTheme ? 'bg-zinc-50 border-zinc-200/80' : 'bg-slate-900/60 border-slate-700/60'
                    }`}>
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                          isLightTheme ? 'bg-amber-500 text-white' : 'bg-emerald-500 text-slate-950'
                        }`}>3</span>
                        <h3 className={`text-xs font-black ${isLightTheme ? 'text-zinc-900' : 'text-white'}`}>
                          Sell at Premium Rate (${currentGuidePrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })})
                        </h3>
                      </div>
                      <p className={`text-xs leading-relaxed pl-8 ${isLightTheme ? 'text-zinc-600' : 'text-zinc-300'}`}>
                        Once your deposit confirms, swap your <strong className="font-bold">{arbitrageGuideCoin.symbol}</strong> at our elevated platform rate of <strong className="font-bold text-emerald-600 dark:text-emerald-400">${currentGuidePrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</strong> to capture your <strong className="font-bold text-amber-600 dark:text-amber-400">+{currentSpreadPct.toFixed(2)}% profit margin</strong>.
                      </p>
                    </div>

                    {/* Step 4 */}
                    <div className={`p-3.5 rounded-2xl border space-y-1.5 ${
                      isLightTheme ? 'bg-zinc-50 border-zinc-200/80' : 'bg-slate-900/60 border-slate-700/60'
                    }`}>
                      <div className="flex items-center gap-2">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                          isLightTheme ? 'bg-amber-500 text-white' : 'bg-emerald-500 text-slate-950'
                        }`}>4</span>
                        <h3 className={`text-xs font-black ${isLightTheme ? 'text-zinc-900' : 'text-white'}`}>
                          Instant Profit Settlement
                        </h3>
                      </div>
                      <p className={`text-xs leading-relaxed pl-8 ${isLightTheme ? 'text-zinc-600' : 'text-zinc-300'}`}>
                        Your profits are instantly credited to your wallet balance. Withdraw anytime or repeat the arbitrage sequence.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Floating Draggable Deposit Button */}
                <motion.button
                  drag
                  dragMomentum={false}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    const sym = arbitrageGuideCoin?.symbol;
                    if (sym) {
                      sessionStorage.setItem('preselected_deposit_coin', sym);
                      localStorage.setItem('preselected_deposit_coin', sym);
                    }
                    setArbitrageGuideCoin(null);
                    onOpenDeposit(sym);
                  }}
                  className={`fixed bottom-8 right-6 z-50 px-5 py-3.5 rounded-2xl font-black text-xs sm:text-sm shadow-2xl flex items-center gap-2.5 cursor-grab active:cursor-grabbing border select-none ${
                    isLightTheme 
                      ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-400/80 shadow-amber-500/30' 
                      : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 border-emerald-400/80 shadow-emerald-500/30'
                  }`}
                >
                  <Sparkles size={16} className="animate-pulse shrink-0" />
                  <span>Deposit {arbitrageGuideCoin.symbol} Now</span>
                </motion.button>
              </div>
            );
          })() : showQuantifyContractsView ? (() => {
            const currentEat = getCurrentEatTime(quantifySettings?.timezone || 'Africa/Nairobi');
            const unlockStatus = isQuantifyUnlocked(quantifySettings);
            const activeUserPkgs = userInvestmentPackages.filter(p => p.status === 'ACTIVE' || !p.status);
            const totalActiveCapital = activeUserPkgs.reduce((sum, p) => sum + (Number(p.price) || 0), 0);
            const totalDailyPotential = activeUserPkgs.reduce((sum, p) => sum + (Number(p.dailyProfit) || 0), 0);
            const totalClaimedLifetime = userInvestmentPackages.reduce((sum, p) => sum + (Number(p.totalProfitClaimed) || 0), 0);
            const unquantifiedTodayCount = activeUserPkgs.filter(p => p.lastQuantifiedDate !== currentEat.dateString && (p.daysQuantified || 0) < p.durationDays).length;

            return (
              <div id="quantify-active-contracts-view" className="w-full bg-[#f4f5f8] min-h-[calc(100vh-140px)] px-3.5 sm:px-4 pt-3.5 pb-24 space-y-4 sm:space-y-5 animate-fade-in">
                <div className="max-w-4xl mx-auto space-y-4 sm:space-y-5">

                  {/* 1. Header with Back Button and EAT Clock */}
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      id="back-to-dashboard-btn"
                      onClick={() => setShowQuantifyContractsView(false)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white border border-slate-200/90 text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-all font-semibold text-xs cursor-pointer shadow-xs active:scale-95"
                    >
                      <ArrowLeft size={16} />
                      <span>Back to Dashboard</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-full border border-slate-200 shadow-xs">
                        <Clock size={13} className="text-[#ff444f]" />
                        <span className="font-sans tabular-nums font-bold text-slate-800">{currentEat.timeString12h} EAT</span>
                      </span>
                    </div>
                  </div>

                  {/* 2. Real-Time Countdown Timer Hero Card */}
                  <div id="quantify-timer-hero-card" className="relative overflow-hidden rounded-[26px] sm:rounded-3xl bg-gradient-to-br from-[#131822] via-[#171f2d] to-[#0f141d] text-white p-5 sm:p-6 shadow-xl shadow-slate-900/10 border border-slate-800/80">
                    <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#ff444f]/20 blur-3xl pointer-events-none" />
                    <div className="absolute -bottom-16 -left-16 w-40 h-40 rounded-full bg-amber-500/15 blur-3xl pointer-events-none" />

                    <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <div className={`w-2 h-2 rounded-full ${unlockStatus.isUnlocked ? 'bg-emerald-400 animate-pulse' : 'bg-[#ff444f] animate-ping'}`} />
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                            {unlockStatus.isUnlocked ? 'Quantify Window Open' : 'Daily Quantify Countdown'}
                          </span>
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white font-sans">
                          {unlockStatus.isUnlocked ? 'Window is Open for Profit Settlement' : 'Window Opens In'}
                        </h2>
                        <p className="text-xs text-slate-400 max-w-md">
                          Daily quantitative settlement window opens at <span className="text-white font-semibold">{formatUnlockTime(quantifySettings?.unlockHour ?? 14, quantifySettings?.unlockMinute ?? 0)}</span> ({quantifySettings?.timezone || 'Africa/Nairobi'}). Active packages harvest algorithmic daily returns once per cycle.
                        </p>
                      </div>

                      {/* Real-time Timer Box */}
                      <div className="shrink-0 flex flex-col items-start md:items-end">
                        <div className="px-4 py-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md flex items-center gap-3 shadow-inner">
                          <div className="w-10 h-10 rounded-xl bg-[#ff444f]/20 border border-[#ff444f]/30 flex items-center justify-center text-[#ff444f]">
                            {unlockStatus.isUnlocked ? (
                              <Zap size={20} className="fill-current animate-bounce text-amber-300" />
                            ) : (
                              <Clock size={20} className="animate-pulse text-[#ff444f]" />
                            )}
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block font-sans">
                              {unlockStatus.isUnlocked ? 'Window Status' : 'Time Remaining'}
                            </span>
                            <span className="text-2xl sm:text-3xl font-extrabold font-mono tracking-tight text-white tabular-nums">
                              {unlockStatus.isUnlocked ? 'READY' : unlockStatus.countdownText}
                            </span>
                          </div>
                        </div>
                        {unquantifiedTodayCount > 0 && unlockStatus.isUnlocked && (
                          <span className="mt-2 text-[10.5px] font-bold text-emerald-400 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                            {unquantifiedTodayCount} package{unquantifiedTodayCount > 1 ? 's' : ''} ready to quantify
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 3. Executive Metrics Grid */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Active Capital</span>
                      <span className="text-lg sm:text-xl font-bold font-sans text-slate-900 tabular-nums">
                        ${totalActiveCapital.toFixed(2)} <span className="text-xs font-normal text-slate-400">USD</span>
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5">Across {activeUserPkgs.length} contract{activeUserPkgs.length === 1 ? '' : 's'}</span>
                    </div>

                    <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs">
                      <span className="text-[11px] font-semibold text-[#ff444f] uppercase tracking-wider block">Daily Profit Rate</span>
                      <span className="text-lg sm:text-xl font-bold font-sans text-[#ff444f] tabular-nums">
                        +${totalDailyPotential.toFixed(2)} <span className="text-xs font-normal text-rose-400">USD/day</span>
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5">Settles daily at 2:00 PM</span>
                    </div>

                    <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs">
                      <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider block">Total Harvested</span>
                      <span className="text-lg sm:text-xl font-bold font-sans text-emerald-600 tabular-nums">
                        +${totalClaimedLifetime.toFixed(2)} <span className="text-xs font-normal text-emerald-400">USD</span>
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5">Credited to wallet balance</span>
                    </div>

                    <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Active Contracts</span>
                      <span className="text-lg sm:text-xl font-bold font-sans text-slate-900 tabular-nums">
                        {activeUserPkgs.length} <span className="text-xs font-normal text-slate-400">Contracts</span>
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        {unquantifiedTodayCount > 0 && unlockStatus.isUnlocked ? `${unquantifiedTodayCount} ready to claim` : 'Synchronized'}
                      </span>
                    </div>
                  </div>

                  {/* 4. Active Contracts Section */}
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <TrendingUp size={18} className="text-[#ff444f]" />
                        <h2 className="text-base sm:text-lg font-bold font-sans text-slate-900 tracking-tight">
                          Active Contracts ({activeUserPkgs.length})
                        </h2>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setShowQuantifyContractsView(false);
                          handleTabChange('trade');
                        }}
                        className="text-xs font-bold text-[#ff444f] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>+ Explore VIP Packages</span>
                      </button>
                    </div>

                    {activeUserPkgs.length === 0 ? (
                      <div className="bg-white rounded-3xl p-8 sm:p-10 border border-slate-200/90 shadow-xs text-center space-y-4">
                        <div className="w-16 h-16 rounded-3xl bg-red-50 border border-red-200 text-[#ff444f] mx-auto flex items-center justify-center shadow-xs">
                          <Zap size={32} className="fill-[#ff444f]" />
                        </div>
                        <div className="max-w-sm mx-auto space-y-1.5">
                          <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                            No Active Quantify Contracts
                          </h3>
                          <p className="text-xs text-slate-500 leading-relaxed">
                            You don't have any active quantitative contracts running right now. Subscribe to a VIP package to unlock automated daily algorithmic yield.
                          </p>
                        </div>
                        <button
                          type="button"
                          id="explore-vip-packages-empty-btn"
                          onClick={() => {
                            setShowQuantifyContractsView(false);
                            handleTabChange('trade');
                          }}
                          className="px-6 py-3 rounded-2xl bg-[#ff444f] hover:bg-[#ea3943] active:scale-[0.98] text-white font-bold text-xs uppercase tracking-wider shadow-md shadow-[#ff444f]/25 transition-all cursor-pointer inline-flex items-center gap-2"
                        >
                          <Crown size={16} />
                          <span>Explore VIP Packages</span>
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {activeUserPkgs.map((userPkg) => {
                          const isTodayQuantified = userPkg.lastQuantifiedDate === currentEat.dateString;
                          const isFullyMatured = (userPkg.daysQuantified || 0) >= userPkg.durationDays;
                          const canQuantifyNow = unlockStatus.isUnlocked && !isTodayQuantified && !isFullyMatured;
                          const daysDone = userPkg.daysQuantified || 0;
                          const daysLeft = Math.max(0, userPkg.durationDays - daysDone);
                          const progressPercent = Math.min(100, Math.round((daysDone / userPkg.durationDays) * 100));
                          const boosted = calculateBoostedDailyProfit(
                            Number(userPkg.dailyProfit) || 0,
                            profile?.quantifyYieldBoost,
                            quantifyClockTick
                          );

                          return (
                            <div 
                              key={userPkg.id}
                              className="bg-white rounded-2xl p-4 sm:p-4.5 border border-slate-200/90 shadow-xs hover:shadow-md transition-all space-y-3 relative"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h3 className="text-base font-bold text-slate-900 font-sans tracking-tight">
                                    {userPkg.packageName}
                                  </h3>
                                  {userPkg.isTrial && (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
                                      Trial
                                    </span>
                                  )}
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold uppercase tracking-wider bg-red-50 text-[#ff444f] border border-red-200/80">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#ff444f] animate-pulse" />
                                    Active · Day {daysDone}/{userPkg.durationDays}
                                  </span>
                                </div>

                                <div className="text-right shrink-0">
                                  <span className="text-base font-bold font-sans tabular-nums text-[#ff444f] tracking-tight">
                                    +${boosted.totalProfit.toFixed(2)}
                                  </span>
                                  <span className={`text-[10px] font-semibold block uppercase tracking-wider ${boosted.isBoosted ? 'text-emerald-600' : 'text-slate-400'}`}>
                                    {boosted.isBoosted ? `+${boosted.bonusPercent}% Boost` : 'Daily Profit'}
                                  </span>
                                </div>
                              </div>

                              {/* Compact 3-chip row */}
                              <div className="grid grid-cols-3 gap-2 text-center">
                                <div className="py-2 px-2.5 rounded-xl bg-slate-50 border border-slate-100">
                                  <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wider block">Capital</span>
                                  <span className="text-xs font-semibold font-sans tabular-nums text-slate-800">
                                    {userPkg.isTrial ? 'Free Trial' : `$${(Number(userPkg.price) || 0).toFixed(0)} USD`}
                                  </span>
                                </div>
                                <div className="py-2 px-2.5 rounded-xl bg-red-50/70 border border-red-100">
                                  <span className="text-[10px] font-semibold text-[#ff444f] uppercase tracking-wider block">Harvested</span>
                                  <span className="text-xs font-bold font-sans tabular-nums text-[#ff444f]">
                                    +${(Number(userPkg.totalProfitClaimed) || 0).toFixed(2)}
                                  </span>
                                </div>
                                <div className="py-2 px-2.5 rounded-xl bg-slate-50 border border-slate-100">
                                  <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wider block">Remaining</span>
                                  <span className="text-xs font-semibold font-sans tabular-nums text-slate-800">
                                    {daysLeft} Days
                                  </span>
                                </div>
                              </div>

                              {/* Compact progress bar */}
                              <div className="space-y-1">
                                <div className="flex justify-between text-xs font-medium text-slate-500">
                                  <span>Contract Progress</span>
                                  <span className="font-sans tabular-nums text-[#ff444f] font-semibold">{progressPercent}% Completed</span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                  <div 
                                    className="h-full rounded-full bg-[#ff444f] transition-all duration-500"
                                    style={{ width: `${progressPercent}%` }}
                                  />
                                </div>
                              </div>

                              {/* QUANTIFY BUTTON */}
                              {isFullyMatured ? (
                                <button
                                  disabled
                                  className="w-full py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider bg-slate-100 text-slate-400 flex items-center justify-center gap-1.5 cursor-not-allowed"
                                >
                                  <CheckCircle2 size={15} />
                                  <span>Contract Completed ({userPkg.durationDays} Days)</span>
                                </button>
                              ) : isTodayQuantified ? (
                                <div className="space-y-1">
                                  <button
                                    disabled
                                    className="w-full py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider bg-red-50 text-[#ff444f] border border-red-200/80 flex items-center justify-center gap-1.5 cursor-default"
                                  >
                                    <CheckCircle2 size={15} className="text-[#ff444f]" />
                                    <span>Today's Profit Claimed (+${boosted.totalProfit.toFixed(2)} USD)</span>
                                  </button>
                                  <p className="text-[10px] text-center text-slate-400 flex items-center justify-center gap-1">
                                    <Clock size={11} />
                                    Next harvest tomorrow after {formatUnlockTime(quantifySettings?.unlockHour ?? 14, quantifySettings?.unlockMinute ?? 0)}
                                  </p>
                                </div>
                              ) : canQuantifyNow ? (
                                <div className="space-y-1">
                                  <button
                                    type="button"
                                    onClick={() => handleQuantifyPackage(userPkg)}
                                    disabled={quantifyingPackageId === userPkg.id}
                                    className="w-full py-3 rounded-xl font-semibold text-xs uppercase tracking-wider bg-[#ff444f] hover:bg-[#ea3943] active:scale-[0.98] text-white shadow-md shadow-[#ff444f]/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
                                  >
                                    <Zap size={15} className="fill-current animate-bounce text-amber-300" />
                                    <span>Quantify Now (+${boosted.totalProfit.toFixed(2)} USD)</span>
                                  </button>
                                  <p className="text-[10.5px] text-center text-[#ff444f] font-semibold flex items-center justify-center gap-1">
                                    <Sparkles size={11} className="text-amber-500" />
                                    {boosted.isBoosted
                                      ? `Boost active (+${boosted.bonusPercent}%)! Click to harvest instantly to your wallet.`
                                      : 'Ready to harvest! Click to deposit instantly to your wallet.'}
                                  </p>
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <button
                                    disabled
                                    className="w-full py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider bg-slate-100 text-slate-400 flex items-center justify-center gap-1.5 cursor-not-allowed border border-slate-200"
                                  >
                                    <Lock size={14} />
                                    <span>Quantify (Locked • In {unlockStatus.countdownText})</span>
                                  </button>
                                  <p className="text-[10px] text-center text-slate-400 flex items-center justify-center gap-1">
                                    <Clock size={11} />
                                    Daily window opens after {formatUnlockTime(quantifySettings?.unlockHour ?? 14, quantifySettings?.unlockMinute ?? 0)}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                </div>
              </div>
            );
          })() : (
            <>
              {/* TAB 1: HOME (SUGGESTION 1: MODERN FINTECH CARD) */}
          {activeTab === 'home' && (
            <div className="w-full bg-[#f4f5f8] min-h-[calc(100vh-140px)] px-3.5 sm:px-4 pt-3.5 pb-10 space-y-4 sm:space-y-5 animate-fade-in">
              <div className="max-w-4xl mx-auto space-y-4 sm:space-y-5">
                
                {/* 1. Floating Executive Portfolio Balance Card */}
                <div className="relative overflow-hidden rounded-[26px] sm:rounded-3xl bg-gradient-to-br from-[#131822] via-[#171f2d] to-[#0f141d] text-white p-5 sm:p-6 shadow-xl shadow-slate-900/10 border border-slate-800/80">
                  {/* Subtle Brand Red Glow Accent */}
                  <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#ff444f]/15 blur-3xl pointer-events-none" />
                  <div className="absolute -bottom-16 -left-16 w-40 h-40 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />

                  {/* Top Row: Balance Label & Status Pill */}
                  <div className="relative flex justify-between items-center select-none">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-400">Total Net Worth</span>
                      <button
                        type="button"
                        id="wallet-eye-toggle-btn"
                        onClick={() => setIsBalanceBlurred(!isBalanceBlurred)}
                        className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors cursor-pointer"
                        title={isBalanceBlurred ? "Reveal balance" : "Hide balance"}
                        aria-label="Toggle balance visibility"
                      >
                        {isBalanceBlurred ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-bold text-slate-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>Live • USD</span>
                    </div>
                  </div>

                  {/* Main Balance Display */}
                  <div className="relative mt-2.5 flex items-baseline gap-2">
                    <h2 className={`text-3xl sm:text-4xl font-extrabold tracking-tight font-sans text-white transition-all duration-300 ${
                      isBalanceBlurred ? 'filter blur-md select-none pointer-events-none' : ''
                    }`}>
                      ${isBalanceBlurred ? '••••••••' : totalPortfolioValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </h2>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">USD</span>
                  </div>

                  {/* Sub-Stat Row: Est Daily Yield & Available USDT */}
                  <div className="relative flex flex-wrap items-center gap-2.5 mt-2.5 text-xs text-slate-400">
                    {(() => {
                      const qSummary = getActiveQuantifySummary(
                        userInvestmentPackages,
                        profile?.quantifyYieldBoost,
                        quantifyClockTick
                      );
                      return (
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-lg tabular-nums">
                          <TrendingUp size={12} />
                          <span>
                            +${qSummary.dailyBoostedYield.toFixed(2)}/day ({qSummary.bonusPercent > 0 ? `+${qSummary.bonusPercent}% Boost` : 'Est. Yield'})
                          </span>
                        </span>
                      );
                    })()}
                    <span className="text-slate-600 hidden sm:inline">•</span>
                    <span className="text-slate-400">
                      Available: <strong className="text-white font-medium">${movableBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT</strong>
                    </span>
                  </div>

                  {/* 3 Modern Action Pill Buttons */}
                  <div className="relative grid grid-cols-3 gap-2.5 mt-5 pt-4 border-t border-white/10">
                    {/* Deposit Button: Solid Akuna Red */}
                    <button
                      type="button"
                      id="deriv-deposit-action-btn"
                      onClick={() => onOpenDeposit()}
                      className="flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-3 rounded-2xl bg-[#ff444f] hover:bg-[#ea3943] text-white font-bold text-xs tracking-wide shadow-md shadow-[#ff444f]/25 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <Plus size={15} strokeWidth={2.5} />
                      <span>Deposit</span>
                    </button>

                    {/* Send / Transfer Button */}
                    <button
                      type="button"
                      id="deriv-transfer-action-btn"
                      onClick={onOpenSend}
                      className="flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-semibold text-xs tracking-wide active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <Send size={14} className="-rotate-12" />
                      <span>Send</span>
                    </button>

                    {/* Withdraw Button */}
                    <button
                      type="button"
                      id="deriv-withdraw-action-btn"
                      onClick={onOpenWithdraw}
                      className="flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-semibold text-xs tracking-wide active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <ArrowUpRight size={15} strokeWidth={2.5} />
                      <span>Withdraw</span>
                    </button>
                  </div>
                </div>

                {/* 2. Quick Action Shortcuts (4 Clean Rounded Tiles) */}
                <div className="grid grid-cols-4 gap-2 sm:gap-3">
                  {/* Shortcut 1: Deposit (Opens the deposit process) */}
                  <button
                    type="button"
                    id="home-quick-deposit-btn"
                    onClick={() => onOpenDeposit()}
                    className="bg-white hover:bg-slate-50 border border-slate-200/80 rounded-2xl p-2.5 sm:p-3 flex flex-col items-center justify-center gap-1.5 shadow-xs hover:shadow-md transition-all active:scale-95 cursor-pointer group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center border border-emerald-500/20 group-hover:scale-105 transition-transform shadow-xs">
                      <ArrowDownLeft size={19} strokeWidth={2.5} />
                    </div>
                    <span className="text-[11px] font-bold text-slate-800">Deposit</span>
                    <span className="text-[9px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.2 rounded-full border border-emerald-200/60 font-mono">Add Funds</span>
                  </button>

                  {/* Shortcut 2: Quantify (Opens dedicated Active Contracts view with Countdown Timer) */}
                  <button
                    type="button"
                    onClick={() => setShowQuantifyContractsView(true)}
                    className="bg-white hover:bg-slate-50 border border-slate-200/80 rounded-2xl p-2.5 sm:p-3 flex flex-col items-center justify-center gap-1.5 shadow-xs hover:shadow-md transition-all active:scale-95 cursor-pointer group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#ff444f]/15 to-rose-500/10 text-[#ff444f] flex items-center justify-center border border-[#ff444f]/20 group-hover:scale-105 transition-transform shadow-xs">
                      <Zap size={19} className="fill-[#ff444f]" />
                    </div>
                    <span className="text-[11px] font-bold text-slate-800">Quantify</span>
                    <span className="text-[9px] font-semibold text-rose-600 bg-rose-50 px-1.5 py-0.2 rounded-full border border-rose-200/60 font-mono">
                      {userInvestmentPackages.filter(p => p.status === 'ACTIVE' || !p.status).length > 0
                        ? `${userInvestmentPackages.filter(p => p.status === 'ACTIVE' || !p.status).length} Active`
                        : 'Contracts'}
                    </span>
                  </button>

                  {/* Shortcut 3: Referrals */}
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.setItem('profile_subpage', 'referral');
                      onOpenProfile();
                    }}
                    className="bg-white hover:bg-slate-50 border border-slate-200/80 rounded-2xl p-2.5 sm:p-3 flex flex-col items-center justify-center gap-1.5 shadow-xs hover:shadow-md transition-all active:scale-95 cursor-pointer group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center border border-indigo-500/20 group-hover:scale-105 transition-transform shadow-xs">
                      <Gift size={19} />
                    </div>
                    <span className="text-[11px] font-bold text-slate-800">Referrals</span>
                    <span className="text-[9px] font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.2 rounded-full border border-indigo-200/60 font-mono">Rewards</span>
                  </button>

                  {/* Shortcut 4: Customer Support */}
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.setItem('profile_subpage', 'support');
                      onOpenProfile();
                    }}
                    className="bg-white hover:bg-slate-50 border border-slate-200/80 rounded-2xl p-2.5 sm:p-3 flex flex-col items-center justify-center gap-1.5 shadow-xs hover:shadow-md transition-all active:scale-95 cursor-pointer group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-slate-900/10 text-slate-800 flex items-center justify-center border border-slate-200 group-hover:scale-105 transition-transform shadow-xs">
                      <Headphones size={19} />
                    </div>
                    <span className="text-[11px] font-bold text-slate-800">Support</span>
                    <span className="text-[9px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.2 rounded-full border border-slate-200 font-mono">24/7 Live</span>
                  </button>
                </div>

                {/* 3. News Slideshow Banner */}
                <NewsCarousel 
                  cryptoPrices={cryptoPrices} 
                  onOpenDeposit={() => onOpenDeposit()}
                  onOpenProfile={onOpenProfile}
                  onSwitchTab={handleTabChange}
                />

                {/* 4. Streamlined Vertical Market Watchlist */}
                <div className="space-y-3 pt-1">
                  <div className="flex justify-between items-center px-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 font-sans">Live Crypto Markets</h3>
                      <span className="flex h-2 w-2 relative">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                      </span>
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Tier-1 Liquidity</span>
                  </div>

                  {/* Single-Column Modern Asset Watchlist with Sparkline & Direct Trade Action */}
                  <div id="live-crypto-list" className="bg-white rounded-3xl border border-slate-200/80 shadow-xs divide-y divide-slate-100 overflow-hidden">
                    {filteredCrypto.map(coin => {
                      const isPositive = coin.change24h >= 0;
                      return (
                        <div 
                          key={coin.symbol} 
                          onClick={() => {
                            setSelectedCoin(coin);
                            setTradeMessage(null);
                            setQuickTradeAmount('');
                            setQuickTradeType('BUY');
                          }}
                          className="p-3.5 sm:p-4 hover:bg-slate-50/80 active:bg-slate-100 transition-colors cursor-pointer flex items-center justify-between gap-3 group"
                        >
                          {/* Left: Token Icon + Symbol & Name */}
                          <div className="flex items-center gap-3 min-w-0">
                            <CoinIcon symbol={coin.symbol} className="w-9 h-9 sm:w-10 sm:h-10 shrink-0" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-sm text-slate-900 group-hover:text-[#ff444f] transition-colors">{coin.symbol}</span>
                                <span className="text-[9px] font-mono uppercase text-slate-500 font-bold px-1.5 py-0.2 rounded bg-slate-100 border border-slate-200/60">Spot</span>
                              </div>
                              <span className="text-xs text-slate-400 block truncate mt-0.5">{coin.name}</span>
                            </div>
                          </div>

                          {/* Middle: Mini Visual Sparkline Wave */}
                          <div className="hidden xs:flex sm:flex items-center justify-center w-16 sm:w-20 opacity-80 group-hover:opacity-100 transition-opacity">
                            <svg className="w-14 sm:w-16 h-5 overflow-visible" viewBox="0 0 60 20">
                              <path
                                d={isPositive ? "M0 16 Q15 13, 30 8 T60 3" : "M0 4 Q15 8, 30 13 T60 17"}
                                fill="none"
                                stroke={isPositive ? "#10b981" : "#ff444f"}
                                strokeWidth="2"
                                strokeLinecap="round"
                              />
                            </svg>
                          </div>

                          {/* Right: Live Price & 24h Change Pill */}
                          <div className="text-right shrink-0">
                            <div className="font-bold text-sm font-sans tracking-tight text-slate-900">
                              ${coin.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                            </div>
                            <div className="flex items-center justify-end gap-1 mt-0.5">
                              <span className={`inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                                isPositive 
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60' 
                                  : 'bg-rose-50 text-rose-700 border border-rose-200/60'
                              }`}>
                                {isPositive ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                                <span>{isPositive ? '+' : ''}{coin.change24h.toFixed(2)}%</span>
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {filteredCrypto.length === 0 && (
                      <div className="p-8 text-center bg-white">
                        <p className="text-slate-500 text-xs font-medium">No supported token matched your query.</p>
                      </div>
                    )}
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* TAB 2: DETAILED WALLET TRANSACTIONS */}
          {activeTab === 'wallet' && (
            <div id="wallet-tab-container" className="w-full bg-[#f4f5f8] px-4 pt-3 pb-24 min-h-[calc(100vh-60px)]">
              <div className="max-w-4xl mx-auto space-y-4 sm:space-y-5">
                
                {/* 1. Floating Executive Wallet Card */}
                <div id="wallet-tab-balance-card" className="relative overflow-hidden rounded-[26px] sm:rounded-3xl bg-gradient-to-br from-[#131822] via-[#171f2d] to-[#0f141d] text-white p-5 sm:p-6 shadow-xl shadow-slate-900/10 border border-slate-800/80">
                  {/* Subtle Brand Red Glow Accent */}
                  <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#ff444f]/15 blur-3xl pointer-events-none" />
                  <div className="absolute -bottom-16 -left-16 w-40 h-40 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />

                  {/* Top Row: Balance Label & Status Pill */}
                  <div className="relative flex justify-between items-center select-none">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-400">Available USDT Balance</span>
                      <button
                        type="button"
                        id="wallet-tab-eye-toggle-btn"
                        onClick={() => setIsBalanceBlurred(!isBalanceBlurred)}
                        className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800/60 transition-colors cursor-pointer"
                        title={isBalanceBlurred ? "Reveal balance" : "Hide balance"}
                        aria-label="Toggle balance visibility"
                      >
                        {isBalanceBlurred ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-bold text-slate-300">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>USDT WALLET</span>
                    </div>
                  </div>

                  {/* Main Amount */}
                  <div className="relative mt-2.5 flex items-baseline gap-2">
                    <h2 className={`text-3xl sm:text-4xl font-extrabold tracking-tight font-sans text-white transition-all duration-300 ${
                      isBalanceBlurred ? 'filter blur-md select-none pointer-events-none' : ''
                    }`}>
                      ${isBalanceBlurred ? '••••••••' : movableBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </h2>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">USD</span>
                  </div>

                  {/* Sub-Stat Row: In Active Quantify & Total Net Worth */}
                  <div className="relative flex flex-wrap items-center gap-2.5 mt-2.5 text-xs text-slate-400">
                    {(() => {
                      const qSummary = getActiveQuantifySummary(
                        userInvestmentPackages,
                        profile?.quantifyYieldBoost,
                        quantifyClockTick
                      );
                      return (
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-lg tabular-nums">
                          <TrendingUp size={12} />
                          <span>In Quantify: ${qSummary.activeCapital.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</span>
                        </span>
                      );
                    })()}
                    <span className="text-slate-600 hidden sm:inline">•</span>
                    <span className="text-slate-400">
                      Portfolio Net Worth: <strong className="text-white font-medium">${totalPortfolioValue.toLocaleString(undefined, { minimumFractionDigits: 2 })} USD</strong>
                    </span>
                  </div>

                  {/* 3 Modern Action Pill Buttons */}
                  <div className="relative grid grid-cols-3 gap-2.5 mt-5 pt-4 border-t border-white/10">
                    {/* Deposit Button: Solid Akuna Red */}
                    <button
                      type="button"
                      id="add-funds-btn-wallet-tab"
                      onClick={() => onOpenDeposit()}
                      className="flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-3 rounded-2xl bg-[#ff444f] hover:bg-[#ea3943] text-white font-bold text-xs tracking-wide shadow-md shadow-[#ff444f]/25 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <Plus size={15} strokeWidth={2.5} />
                      <span>Deposit</span>
                    </button>

                    {/* Send Button */}
                    <button
                      type="button"
                      id="send-funds-btn-wallet-tab"
                      onClick={onOpenSend}
                      className="flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-semibold text-xs tracking-wide active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <Send size={14} className="-rotate-12" />
                      <span>Send</span>
                    </button>

                    {/* Withdraw Button */}
                    <button
                      type="button"
                      id="withdraw-funds-btn-wallet-tab"
                      onClick={onOpenWithdraw}
                      className="flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-semibold text-xs tracking-wide active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <ArrowUpRight size={15} strokeWidth={2.5} />
                      <span>Withdraw</span>
                    </button>
                  </div>
                </div>

                {/* Promo Code & Voucher Banner Quick Card */}
                <div 
                  id="wallet-promo-voucher-banner"
                  onClick={() => {
                    localStorage.setItem('profile_subpage', 'vouchers');
                    onOpenProfile();
                  }}
                  className="p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer group flex items-center justify-between gap-3 shadow-xs hover:scale-[1.01] active:scale-[0.99] bg-white border-slate-200/80 hover:border-[#ff444f]/40"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-all bg-[#ff444f]/10 text-[#ff444f] shadow-xs">
                      <Tag size={18} strokeWidth={2.5} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold truncate tracking-tight text-slate-900">
                          Have a Promo Code
                        </h4>
                        <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0 tracking-wider font-mono bg-red-50 text-[#ff444f] border border-red-200/60">
                          REWARDS
                        </span>
                      </div>
                      <p className="text-[11px] font-medium truncate mt-0.5 text-slate-500">
                        Redeem bonus vouchers & promo codes
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 text-xs font-bold px-3 py-1.5 rounded-xl transition-all bg-[#ff444f] hover:bg-[#ea3943] text-white shadow-xs shadow-[#ff444f]/25 group-hover:shadow-md">
                    <span>Redeem</span>
                    <ChevronRight size={14} strokeWidth={2.5} className="group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>

                  {/* Asset Holdings Section */}
                  <div id="wallet-assets-holdings" className="space-y-3.5">
                    <div className="flex justify-between items-center">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">MY ASSETS</h3>
                      <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                        {userAssets.filter(a => a.coinAmount > 0).length || 0} Assets
                      </span>
                    </div>

                    {/* Visual Distribution Bar */}
                    <div id="assets-distribution-bar" className="h-2 w-full bg-slate-200 rounded-full overflow-hidden flex shadow-inner">
                      {userAssets.map(asset => {
                        const pct = totalPortfolioValue > 0 ? (asset.usdValue / totalPortfolioValue) * 100 : 0;
                        if (pct === 0) return null;
                        
                        let barColor = 'bg-emerald-500';
                        if (asset.symbol === 'BTC') barColor = 'bg-amber-500';
                        if (asset.symbol === 'ETH') barColor = 'bg-indigo-500';
                        if (asset.symbol === 'USDC') barColor = 'bg-cyan-500';
                        if (asset.symbol === 'SOL') barColor = 'bg-purple-500';
                        if (asset.symbol === 'BNB') barColor = 'bg-yellow-500';

                        return (
                          <div 
                            key={asset.symbol} 
                            style={{ width: `${pct}%` }} 
                            className={`${barColor} h-full transition-all duration-500`}
                            title={`${asset.symbol}: ${pct.toFixed(1)}%`}
                          />
                        );
                      })}
                      {totalPortfolioValue === 0 && (
                        <div className="w-full h-full bg-slate-200" />
                      )}
                    </div>

                    {/* Assets Grid/List */}
                    <div className="grid grid-cols-1 gap-2.5">
                      {userAssets.filter(asset => asset.coinAmount > 0).map(asset => {
                        const assetPct = totalPortfolioValue > 0 ? (asset.usdValue / totalPortfolioValue) * 100 : 0;
                        return (
                          <div 
                            key={asset.symbol}
                            id={`asset-card-${asset.symbol.toLowerCase()}`}
                            onClick={() => {
                              const originalCoin = cryptoPrices.find(c => c.symbol === asset.symbol);
                              if (originalCoin) {
                                setSelectedCoin(originalCoin);
                                setTradeMessage(null);
                                setQuickTradeAmount('');
                                setQuickTradeType('BUY');
                              }
                            }}
                            className="flex flex-col p-4 border rounded-2xl hover:scale-[1.01] active:scale-[0.99] transition-all cursor-pointer group bg-white hover:bg-slate-50 border-slate-200/80 hover:border-slate-300 shadow-xs"
                          >
                            <div className="flex justify-between items-center">
                              <div className="flex items-center gap-3">
                                <CoinIcon symbol={asset.symbol} className="w-10 h-10" />
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-xs text-slate-900 group-hover:text-emerald-600 transition-colors">{asset.name}</span>
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border text-slate-600 bg-slate-100 border-slate-200">
                                      {assetPct.toFixed(1)}%
                                    </span>
                                  </div>
                                  <span className="text-[10px] font-mono mt-0.5 block text-slate-500">
                                    1 {asset.symbol} ≈ ${asset.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                <div className="text-right">
                                  <span className="font-extrabold text-xs block font-mono text-slate-900">
                                    {asset.coinAmount.toLocaleString(undefined, {
                                      minimumFractionDigits: asset.symbol === 'BTC' || asset.symbol === 'ETH' ? 6 : 2,
                                      maximumFractionDigits: asset.symbol === 'BTC' || asset.symbol === 'ETH' ? 8 : 4
                                    })} {asset.symbol}
                                  </span>
                                  <span className="text-[10px] font-extrabold text-emerald-600 font-mono block mt-0.5">
                                    $ {asset.usdValue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </span>
                                </div>

                                <div className="text-slate-400 group-hover:text-emerald-600 transition-colors">
                                  <ArrowRight size={14} className="transform group-hover:translate-x-0.5 transition-transform" />
                                </div>
                              </div>
                            </div>

                            {asset.lockedAmount > 0 && (
                              <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-between items-center text-[10px] font-mono">
                                <div className="flex items-center gap-1 font-bold text-slate-500">
                                  <Unlock size={11} className="text-emerald-600 shrink-0" />
                                  <span>Liquid:</span>
                                  <span className="text-emerald-600 font-extrabold">
                                    {asset.unlockedAmount.toLocaleString(undefined, {
                                      minimumFractionDigits: asset.symbol === 'BTC' || asset.symbol === 'ETH' ? 4 : 2,
                                      maximumFractionDigits: 6
                                    })} {asset.symbol}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1 font-bold text-slate-500">
                                  <Activity size={11} className="text-amber-600 shrink-0" />
                                  <span>Trading:</span>
                                  <span className="text-amber-600 font-extrabold">
                                    {asset.lockedAmount.toLocaleString(undefined, {
                                      minimumFractionDigits: asset.symbol === 'BTC' || asset.symbol === 'ETH' ? 4 : 2,
                                      maximumFractionDigits: 6
                                    })} {asset.symbol}
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                      {userAssets.filter(asset => asset.coinAmount > 0).length === 0 && (
                        <div className="text-center py-8 px-4 border border-slate-200 rounded-2xl bg-white shadow-xs select-none">
                          <p className="text-slate-600 text-xs font-semibold">Your asset holdings list is currently empty.</p>
                          <p className="text-slate-400 text-[10px] mt-1.5 leading-relaxed max-w-[280px] mx-auto">
                            Please convert your available USD wallet balance, or choose a coin from the Market list on the home screen to buy it.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          
          {/* TAB 3: QUANTIFY TERMINAL */}
          {activeTab === 'trade' && (() => {
            const currentEat = getCurrentEatTime(quantifySettings?.timezone || 'Africa/Nairobi');
            const unlockStatus = isQuantifyUnlocked(quantifySettings);
            const userWalletBalance = getWalletBalance(profile);

            // Default fallback packages if Firestore catalog is still syncing
            const displayPackages: InvestmentPackage[] = investmentPackages.length > 0 ? investmentPackages : [
              {
                id: 'pkg-kal',
                name: 'KAL',
                badge: 'STARTER',
                price: 10,
                dailyProfit: 2,
                durationDays: 30,
                upsellPackageId: 'pkg-vip-1',
                crossSellPackageId: 'pkg-vip-1',
                description: 'High-frequency quantitative starter package. $2.00 USD daily profit credited after 2:00 PM EAT.'
              },
              {
                id: 'pkg-vip-1',
                name: 'VIP 1',
                badge: 'POPULAR',
                price: 50,
                dailyProfit: 11,
                durationDays: 30,
                isFeatured: true,
                highlightNote: 'Best daily efficiency',
                upsellPackageId: 'pkg-vip-2',
                crossSellPackageId: 'pkg-vip-2',
                description: 'Algorithmic arbitrage liquidity tier. $11.00 USD daily profit credited after 2:00 PM EAT.'
              },
              {
                id: 'pkg-vip-2',
                name: 'VIP 2',
                badge: 'HIGH YIELD',
                price: 100,
                dailyProfit: 24,
                durationDays: 30,
                upsellPackageId: 'pkg-institutional',
                description: 'Premium institutional quantitative tier. $24.00 USD daily profit credited after 2:00 PM EAT.'
              },
              {
                id: 'pkg-institutional',
                name: 'INSTITUTIONAL',
                badge: 'MAX YIELD',
                price: 500,
                dailyProfit: 135,
                durationDays: 45,
                description: 'Institutional-grade cross-venue arbitrage. $135.00 USD daily profit credited after 2:00 PM EAT.'
              }
            ];

            const activeCampaign = getActiveCampaignAnnouncement(quantifySettings, quantifyClockTick);
            const hasCustomUpsellLinks = displayPackages.some((p) => Boolean(p.upsellPackageId));
            const showDailyCutoff = quantifySettings.showDailyCutoffBanner !== false;
            const enableCheckoutUpsell = quantifySettings.enableCheckoutUpsell !== false;
            const enableCrossSell = quantifySettings.enablePostPurchaseCrossSell !== false;

            const activeUserPkgs = userInvestmentPackages.filter(p => p.status === 'ACTIVE' || !p.status);
            const totalDailyPotential = activeUserPkgs.reduce((sum, p) => sum + (Number(p.dailyProfit) || 0), 0);
            const totalClaimedLifetime = userInvestmentPackages.reduce((sum, p) => sum + (Number(p.totalProfitClaimed) || 0), 0);
            const unquantifiedTodayCount = activeUserPkgs.filter(p => p.lastQuantifiedDate !== currentEat.dateString && (p.daysQuantified || 0) < p.durationDays).length;

            return (
              <div id="quantify-investment-terminal" className="w-full bg-[#f4f5f8] px-4 pt-3 pb-24 min-h-[calc(100vh-60px)]">
                <div className="max-w-4xl mx-auto space-y-4 sm:space-y-5">
                  {/* 1. Floating Executive Quantify Terminal Card */}
                  <div id="quantify-terminal-hero" className="relative overflow-hidden rounded-[26px] sm:rounded-3xl bg-gradient-to-br from-[#131822] via-[#171f2d] to-[#0f141d] text-white p-5 sm:p-6 shadow-xl shadow-slate-900/10 border border-slate-800/80">
                    <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#ff444f]/15 blur-3xl pointer-events-none" />
                    <div className="absolute -bottom-16 -left-16 w-40 h-40 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />

                    {/* Top Row: Title, EAT Clock, and Daily Window Status */}
                    <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 select-none">
                      <div className="flex items-center gap-3 flex-wrap">
                        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white font-sans">
                          Quantify Terminal
                        </h1>
                        <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 bg-white/5 px-2.5 py-1 rounded-full border border-white/10">
                          <Clock size={12} className="text-slate-400" />
                          <span className="font-sans tabular-nums">{currentEat.timeString12h} EAT</span>
                        </span>
                      </div>

                      {/* Unlock Status Card */}
                      <div className="shrink-0">
                        <div className={`px-3 py-1.5 rounded-full border flex items-center gap-2 backdrop-blur-xs ${
                          unlockStatus.isUnlocked
                            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                            : 'bg-white/5 border-white/10 text-slate-300'
                        }`}>
                          <div className={`w-2 h-2 rounded-full shrink-0 ${
                            unlockStatus.isUnlocked ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                          }`} />
                          <span className="text-[11px] font-bold uppercase tracking-wider">
                            {unlockStatus.isUnlocked ? 'Window Open' : `Locked • Opens in ${unlockStatus.countdownText}`}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 4 Clean Space-Saving Metric Cards */}
                    <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-4 mt-4 border-t border-white/10">
                      <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <span className="text-[10px] font-semibold text-slate-400 block uppercase tracking-wider">Daily Yield Ready</span>
                        <span className="text-base sm:text-lg font-bold font-sans tabular-nums text-[#ff444f] mt-0.5 block">
                          +${totalDailyPotential.toFixed(2)} <span className="text-[11px] font-normal text-slate-400">/day</span>
                        </span>
                      </div>

                      <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <span className="text-[10px] font-semibold text-slate-400 block uppercase tracking-wider">Active Packages</span>
                        <span className="text-base sm:text-lg font-bold font-sans tabular-nums text-white mt-0.5 block">
                          {activeUserPkgs.length} <span className="text-[11px] font-normal text-slate-400">{activeUserPkgs.length === 1 ? 'Package' : 'Packages'}</span>
                        </span>
                      </div>

                      <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <span className="text-[10px] font-semibold text-slate-400 block uppercase tracking-wider">Total Claimed</span>
                        <span className="text-base sm:text-lg font-bold font-sans tabular-nums text-white mt-0.5 block">
                          ${totalClaimedLifetime.toFixed(2)} <span className="text-[11px] font-normal text-slate-400">USD</span>
                        </span>
                      </div>

                      <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <span className="text-[10px] font-semibold text-slate-400 block uppercase tracking-wider">Wallet Balance</span>
                        <span className="text-base sm:text-lg font-bold font-sans tabular-nums text-white mt-0.5 block">
                          ${userWalletBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 2. MAIN BODY */}
                  <div className="space-y-4 sm:space-y-5">

                    {/* Active Packages Quick Navigation Banner if user has active contracts */}
                    {activeUserPkgs.length > 0 && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-slate-200/90 shadow-xs">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-red-50 text-[#ff444f] flex items-center justify-center border border-red-200/60 shrink-0">
                            <Zap size={20} className="fill-[#ff444f]" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 font-sans">
                                {activeUserPkgs.length} Active Quantify Contract{activeUserPkgs.length > 1 ? 's' : ''}
                              </span>
                              {unquantifiedTodayCount > 0 && unlockStatus.isUnlocked && (
                                <span className="text-[10px] font-bold text-[#ff444f] bg-red-50 px-2 py-0.5 rounded-full border border-red-200 animate-pulse">
                                  {unquantifiedTodayCount} Ready
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 block">
                              Total Daily Potential: <span className="font-bold text-[#ff444f]">+${totalDailyPotential.toFixed(2)} USD</span>
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setShowQuantifyContractsView(true)}
                          className="px-3.5 py-2 rounded-xl bg-[#ff444f] hover:bg-[#ea3943] text-white text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-xs shrink-0 flex items-center justify-center gap-1.5"
                        >
                          <span>View Active Contracts</span>
                          <ArrowRight size={14} />
                        </button>
                      </div>
                    )}


                    {/* SECTION: AVAILABLE INVESTMENT PACKAGES CATALOG */}
                    <div className="space-y-3 pt-1">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h2 className="text-base sm:text-lg font-bold font-sans text-slate-900 tracking-tight flex items-center gap-2">
                            <Sparkles size={18} className="text-amber-500" />
                            Quantify Packages
                          </h2>
                        </div>
                      </div>

                      {/* Real Ethical Daily Cutoff Banner (Tied to actual Admin EAT Schedule) */}
                      {showDailyCutoff && (
                        <div
                          id="quantify-daily-cutoff-banner"
                          className={`rounded-2xl px-4 py-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                            unlockStatus.isUnlocked
                              ? 'bg-emerald-50/90 border-emerald-200/80 text-emerald-950'
                              : 'bg-white border-slate-200/90 text-slate-800 shadow-[0_2px_10px_rgba(15,23,42,0.03)]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                unlockStatus.isUnlocked
                                  ? 'bg-emerald-600/10 text-emerald-700'
                                  : 'bg-[#ff444f]/10 text-[#ff444f]'
                              }`}
                            >
                              <Clock size={15} />
                            </div>
                            <p className="font-medium leading-snug">
                              {unlockStatus.isUnlocked ? (
                                <>
                                  <strong className="font-bold text-emerald-800">Today&apos;s Quantify window is open</strong>
                                  {' · '}Activate a package now to harvest today&apos;s daily profit right away.
                                </>
                              ) : (
                                <>
                                  Activate before{' '}
                                  <strong className="font-bold text-slate-900">{unlockStatus.unlockTimeString}</strong>{' '}
                                  to catch today&apos;s yield cycle.
                                </>
                              )}
                            </p>
                          </div>
                          {!unlockStatus.isUnlocked && (
                            <span className="text-xs font-bold tabular-nums text-[#ff444f] whitespace-nowrap shrink-0 pl-10 sm:pl-0">
                              {unlockStatus.countdownText} left
                            </span>
                          )}
                        </div>
                      )}

                      {/* Optional Admin-Scheduled Campaign Announcement */}
                      {activeCampaign && (
                        <div
                          id="quantify-campaign-announcement"
                          className="rounded-2xl px-4 py-2.5 bg-[#131822] text-white border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Tag size={14} className="text-amber-400 shrink-0" />
                            <span className="font-medium text-slate-100">{activeCampaign.message}</span>
                          </div>
                          {activeCampaign.remainingText && (
                            <span className="text-[11px] font-semibold tabular-nums text-amber-300 whitespace-nowrap shrink-0">
                              Ends in {activeCampaign.remainingText}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {displayPackages.map((pkg) => {
                          const pricing = getEffectivePackagePricing(pkg, quantifyClockTick);
                          const slotStatus = getPackageSlotStatus(pkg);
                          const isOwned = activeUserPkgs.some(p => p.packageId === pkg.id || p.packageName.toLowerCase() === pkg.name.toLowerCase());
                          const companionInfo =
                            isOwned && enableCrossSell
                              ? resolveCrossSellCompanion(pkg, displayPackages, quantifyClockTick)
                              : null;

                          return (
                            <div
                              key={pkg.id}
                              data-package-id={pkg.id}
                              className={`bg-white rounded-3xl overflow-hidden border transition-all duration-200 flex flex-col justify-between group relative ${
                                pkg.isFeatured
                                  ? 'border-[#ff444f]/55 ring-2 ring-[#ff444f]/15 shadow-lg shadow-[#ff444f]/10'
                                  : 'border-slate-200/90 shadow-sm hover:shadow-xl hover:shadow-[#ff444f]/10 hover:border-[#ff444f]/40'
                              }`}
                            >
                              {/* Featured Recommended Anchor Strip (Ethical single-anchor highlight) */}
                              {pkg.isFeatured && (
                                <div className="bg-[#131822] text-white px-4 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                                  <span className="inline-flex items-center gap-1.5 font-bold tracking-wide text-amber-300">
                                    <Star size={11} className="fill-amber-300 text-amber-300 shrink-0" />
                                    Recommended
                                  </span>
                                  <span className="text-slate-300 font-medium truncate">
                                    {pkg.highlightNote?.trim() || 'Best daily efficiency'}
                                  </span>
                                </div>
                              )}

                              {/* Real Timed Promo Banner (Auto-hides upon expiry) */}
                              {pricing.isPromoActive && (
                                <div className="bg-emerald-50 border-b border-emerald-200/70 px-4 py-1.5 flex items-center justify-between gap-2 text-[11px] text-emerald-900">
                                  <span className="font-bold truncate inline-flex items-center gap-1">
                                    <Tag size={11} className="text-emerald-600 shrink-0" />
                                    {pricing.promoLabel}
                                  </span>
                                  {pricing.promoRemainingText && (
                                    <span className="font-semibold tabular-nums text-emerald-700 whitespace-nowrap shrink-0">
                                      {pricing.promoRemainingText} left
                                    </span>
                                  )}
                                </div>
                              )}

                              <div className="p-5 flex-1 flex flex-col justify-between">
                                <div className="space-y-3.5">
                                  {/* Header: Package Name & Effective Price */}
                                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                                    <div className="min-w-0">
                                      <h3 className="text-lg sm:text-xl font-bold text-slate-900 font-sans tracking-tight truncate">
                                        {pkg.name}
                                      </h3>
                                      <p className="text-[11px] font-semibold text-slate-500 mt-0.5 tabular-nums">
                                        {pkg.badge ? `${pkg.badge} · ` : ''}
                                        {pricing.dailyRoiPercent}% daily yield
                                      </p>
                                    </div>

                                    <div className="text-right shrink-0">
                                      <div className="flex items-baseline justify-end gap-1">
                                        <span className="text-2xl font-bold font-sans text-slate-900 tracking-tight tabular-nums leading-none">
                                          ${pricing.effectivePrice.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                        </span>
                                        <span className="text-[11px] font-semibold text-slate-500 uppercase">USD</span>
                                      </div>
                                      {pricing.hasPriceDiscount && (
                                        <p className="text-[11px] text-emerald-600 font-semibold tabular-nums mt-0.5">
                                          <span className="text-slate-400 line-through mr-1">${pricing.originalPrice.toFixed(0)}</span>
                                          Save {pricing.savingsPercent}%
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {/* Full-Width Solid Brand Red Daily Profit Banner */}
                                  <div
                                    className="rounded-2xl p-3.5 text-white shadow-sm flex items-center justify-between gap-2"
                                    style={{
                                      backgroundColor: '#ff444f',
                                      boxShadow: '0 4px 14px -2px rgba(255, 68, 79, 0.28)'
                                    }}
                                  >
                                    <div>
                                      <div className="flex items-center gap-1.5 text-white/90 text-[11px] font-semibold uppercase tracking-wider">
                                        <Zap size={13} className="fill-amber-300 text-amber-300" />
                                        <span>Daily Profit</span>
                                      </div>
                                      <div className="mt-1 flex items-baseline gap-1.5">
                                        <span className="text-2xl sm:text-[26px] font-bold font-sans text-white tracking-tight tabular-nums leading-none">
                                          +${pricing.effectiveDailyProfit.toFixed(2)}
                                        </span>
                                        <span className="text-[11px] font-semibold text-white/90 uppercase tracking-wide">/ Day</span>
                                      </div>
                                      {pricing.hasProfitBonus && (
                                        <p className="text-[11px] font-semibold text-amber-200 mt-1 tabular-nums">
                                          Includes +${pricing.promoBonusDailyProfit.toFixed(2)}/day promo bonus
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {/* Side-by-side Metric Tiles Underneath (Cycles & Total Harvest) */}
                                  <div className="grid grid-cols-2 gap-2.5">
                                    <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3">
                                      <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 block">
                                        Cycle
                                      </span>
                                      <span className="text-sm sm:text-base font-semibold font-sans text-slate-900 tabular-nums block mt-1">
                                        {pricing.durationDays} Days
                                      </span>
                                    </div>

                                    <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3">
                                      <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 block">
                                        Total Harvest
                                      </span>
                                      <span className="text-sm sm:text-base font-bold font-sans text-[#ff444f] tabular-nums block mt-1">
                                        +${pricing.totalReturn.toFixed(0)} <span className="text-xs font-semibold text-slate-400">USD</span>
                                      </span>
                                    </div>
                                  </div>

                                  {/* Real Allocation Capacity Bar (Only shown when Admin sets maxSlots > 0) */}
                                  {slotStatus.hasCap && (
                                    <div className="space-y-1.5 pt-0.5">
                                      <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums">
                                        <span className={slotStatus.isSoldOut ? 'text-rose-600' : slotStatus.isLowStock ? 'text-amber-700' : 'text-slate-600'}>
                                          {slotStatus.isSoldOut
                                            ? 'Allocation Full'
                                            : `${slotStatus.remainingSlots} of ${slotStatus.maxSlots} slots remaining`}
                                        </span>
                                        <span className="text-slate-400">{slotStatus.fillPercent}%</span>
                                      </div>
                                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                        <div
                                          className={`h-full rounded-full transition-all duration-500 ${
                                            slotStatus.isSoldOut
                                              ? 'bg-rose-500'
                                              : slotStatus.isLowStock
                                                ? 'bg-amber-500'
                                                : 'bg-emerald-500'
                                          }`}
                                          style={{ width: `${slotStatus.fillPercent}%` }}
                                        />
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {/* Action Button & Companion Cross-Sell Hint */}
                                <div className="pt-4">
                                  <button
                                    type="button"
                                    disabled={slotStatus.isSoldOut}
                                    onClick={() => setSelectedPackageForPurchase(pkg)}
                                    className={`w-full py-3.5 px-4 rounded-2xl font-semibold text-sm tracking-normal whitespace-nowrap transition-all duration-200 flex items-center justify-center gap-2 group/btn ${
                                      slotStatus.isSoldOut
                                        ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                                        : pkg.isFeatured
                                          ? 'bg-[#ff444f] hover:bg-[#e53944] active:scale-[0.98] text-white shadow-md shadow-[#ff444f]/25 cursor-pointer'
                                          : 'bg-slate-900 hover:bg-[#ff444f] active:scale-[0.98] text-white shadow-sm hover:shadow-lg hover:shadow-[#ff444f]/25 cursor-pointer'
                                    }`}
                                  >
                                    {slotStatus.isSoldOut ? (
                                      <span>Allocation Filled</span>
                                    ) : (
                                      <>
                                        <Zap size={14} className="fill-amber-400 text-amber-400 group-hover/btn:scale-110 transition-transform" />
                                        <span>
                                          {isOwned
                                            ? `Add Another · $${pricing.effectivePrice}`
                                            : `Quantify · $${pricing.effectivePrice} USD`}
                                        </span>
                                      </>
                                    )}
                                  </button>

                                  {companionInfo ? (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedPackageForPurchase(companionInfo.companion)}
                                      className="w-full mt-2.5 text-[11px] font-semibold text-slate-600 hover:text-[#ff444f] transition-colors flex items-center justify-center gap-1 cursor-pointer"
                                    >
                                      <span>Pair with {companionInfo.companion.name} (+${companionInfo.pricing.effectiveDailyProfit.toFixed(2)}/day)</span>
                                      <ArrowRight size={12} />
                                    </button>
                                  ) : (
                                    <p className="text-xs text-slate-500 text-center mt-2.5">
                                      {slotStatus.isSoldOut
                                        ? 'New tranche opens soon'
                                        : isOwned
                                          ? 'Active tier · Click to stack another'
                                          : 'Instant activation · Daily harvest'}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* MODAL 1: PURCHASE CONFIRMATION MODAL (WITH QUANTIFY VOUCHER & ETHICAL NEXT-TIER UPSELL) */}
                {selectedPackageForPurchase && (() => {
                  const selPricing = getEffectivePackagePricing(selectedPackageForPurchase, quantifyClockTick);
                  const selSlots = getPackageSlotStatus(selectedPackageForPurchase);
                  const usableVouchers = getUsableDiscountVouchersForPackage(
                    profile?.activeDiscountVouchers,
                    selPricing.effectivePrice,
                    quantifyClockTick
                  );
                  const selectedVoucherObj =
                    selectedDiscountVoucherId === 'NONE'
                      ? null
                      : usableVouchers.find((v) => v.voucher.id === selectedDiscountVoucherId)?.voucher ??
                        usableVouchers[0]?.voucher ??
                        null;
                  const voucherCalc = calculateVoucherDiscount(
                    selPricing.effectivePrice,
                    selectedVoucherObj,
                    quantifyClockTick
                  );
                  const finalCheckoutPrice = voucherCalc.finalPrice;
                  const boostedDaily = calculateBoostedDailyProfit(
                    selPricing.effectiveDailyProfit,
                    profile?.quantifyYieldBoost,
                    quantifyClockTick
                  );
                  const upsell = enableCheckoutUpsell
                    ? buildUpsellComparison(
                        selectedPackageForPurchase,
                        displayPackages,
                        quantifyClockTick,
                        !hasCustomUpsellLinks
                      )
                    : null;

                  return (
                    <div
                      id="package-purchase-modal"
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="purchase-modal-title"
                      className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
                      onClick={() => setSelectedPackageForPurchase(null)}
                    >
                      <div
                        className="w-full max-w-md rounded-3xl p-6 bg-white border border-slate-200 text-slate-900 shadow-2xl relative max-h-[90vh] overflow-y-auto"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          aria-label="Close purchase confirmation"
                          onClick={() => setSelectedPackageForPurchase(null)}
                          className="absolute top-4 right-4 p-2 rounded-full text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                        >
                          <X size={18} />
                        </button>

                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-[#ff444f] shrink-0">
                            <Zap size={24} className="fill-current text-[#ff444f]" />
                          </div>
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[#ff444f]">
                              {selPricing.isPromoActive ? selPricing.promoLabel : 'Confirm Quantify Contract'}
                            </p>
                            <h3 id="purchase-modal-title" className="text-xl font-bold font-sans text-slate-900 mt-0.5">
                              {selectedPackageForPurchase.name}
                            </h3>
                          </div>
                        </div>

                        {/* Package Breakdown Box */}
                        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 mb-4">
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-slate-500 font-medium">Entry Capital:</span>
                            <div className="text-right tabular-nums">
                              {(selPricing.hasPriceDiscount || voucherCalc.discountAmount > 0) && (
                                <span className="text-slate-400 line-through mr-1.5 text-xs">
                                  ${(selPricing.hasPriceDiscount ? selPricing.originalPrice : selPricing.effectivePrice).toFixed(2)}
                                </span>
                              )}
                              <span className="font-bold font-sans text-sm text-slate-900">
                                ${finalCheckoutPrice.toFixed(2)} USD
                              </span>
                            </div>
                          </div>
                          {voucherCalc.appliedVoucher && voucherCalc.discountAmount > 0 && (
                            <div className="flex justify-between items-center text-xs">
                              <span className="text-emerald-700 font-medium inline-flex items-center gap-1">
                                <Tag size={12} />
                                Voucher ({voucherCalc.appliedVoucher.code}):
                              </span>
                              <span className="font-bold font-sans tabular-nums text-emerald-700 text-xs">
                                -${voucherCalc.discountAmount.toFixed(2)} USD
                              </span>
                            </div>
                          )}
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-slate-500 font-medium">Daily Profit:</span>
                            <div className="text-right tabular-nums">
                              <span className="font-bold font-sans text-[#ff444f] text-sm">
                                +${boostedDaily.totalProfit.toFixed(2)} USD / Day
                              </span>
                              {boostedDaily.isBoosted && (
                                <span className="block text-[10px] font-semibold text-emerald-600">
                                  Includes +{boostedDaily.bonusPercent}% active Yield Boost
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-slate-500 font-medium">Contract Duration:</span>
                            <span className="font-semibold font-sans text-sm text-slate-800">
                              {selPricing.durationDays} Days
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-xs pt-2 border-t border-slate-200">
                            <span className="text-slate-600 font-bold">Total Estimated Harvest:</span>
                            <span className="font-bold font-sans tabular-nums text-[#ff444f] text-base">
                              +${selPricing.totalReturn.toFixed(2)} USD
                            </span>
                          </div>
                        </div>

                        {/* Quantify Package Discount Voucher Selector */}
                        {usableVouchers.length > 0 && (
                          <div
                            id="checkout-voucher-selector"
                            className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 mb-4 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 inline-flex items-center gap-1.5">
                                <Tag size={12} />
                                Discount Voucher Available
                              </span>
                              <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                                {usableVouchers.length} eligible
                              </span>
                            </div>
                            <div className="space-y-1.5">
                              {usableVouchers.map(({ voucher, discountAmount }) => {
                                const isPicked = voucherCalc.appliedVoucher?.id === voucher.id;
                                return (
                                  <button
                                    key={voucher.id}
                                    type="button"
                                    onClick={() => setSelectedDiscountVoucherId(voucher.id)}
                                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                                      isPicked
                                        ? 'bg-white border-emerald-500 ring-1 ring-emerald-500/30'
                                        : 'bg-white/70 border-emerald-200/70 hover:bg-white'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-slate-900 truncate">
                                        {voucher.code} · {voucher.title}
                                      </p>
                                      <p className="text-[11px] text-slate-500">
                                        {voucher.discountMode === 'fixed'
                                          ? `$${voucher.value} off entry capital`
                                          : `${voucher.value}% off entry capital`}
                                      </p>
                                    </div>
                                    <span className="text-xs font-bold text-emerald-700 tabular-nums shrink-0">
                                      -${discountAmount.toFixed(2)}
                                    </span>
                                  </button>
                                );
                              })}
                              <button
                                type="button"
                                onClick={() => setSelectedDiscountVoucherId('NONE')}
                                className={`w-full px-3 py-1.5 rounded-xl border text-[11px] font-semibold text-left transition-all cursor-pointer ${
                                  selectedDiscountVoucherId === 'NONE'
                                    ? 'bg-white border-slate-400 text-slate-900'
                                    : 'bg-transparent border-transparent text-slate-500 hover:text-slate-700'
                                }`}
                              >
                                Save voucher for later (pay standard price)
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Ethical Value-Based Next-Tier Upsell Comparison */}
                        {upsell && (
                          <div
                            id="checkout-upsell-comparison"
                            className="p-3.5 rounded-2xl bg-[#131822] text-white border border-slate-800 mb-4 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-amber-300">
                                  Higher Yield Option · {upsell.target.name}
                                </p>
                                <p className="text-xs text-slate-200 mt-1 leading-relaxed">
                                  {upsell.pitch}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                              <span className="text-[11px] font-semibold text-emerald-400 tabular-nums">
                                +${upsell.targetPricing.effectiveDailyProfit.toFixed(2)}/day · ${upsell.targetPricing.effectivePrice} USD
                              </span>
                              <button
                                type="button"
                                onClick={() => setSelectedPackageForPurchase(upsell.target)}
                                className="px-3 py-1.5 rounded-xl bg-white hover:bg-amber-50 text-[#131822] text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1"
                              >
                                <span>Switch to {upsell.target.name}</span>
                                <ArrowRight size={12} />
                              </button>
                            </div>
                          </div>
                        )}

                        {/* User Balance Check */}
                        <div className={`p-3.5 rounded-2xl border mb-4 flex items-center justify-between ${
                          userWalletBalance >= finalCheckoutPrice
                            ? 'bg-slate-50 border-slate-200'
                            : 'bg-rose-50 border-rose-200/80'
                        }`}>
                          <div>
                            <span className="text-[11px] text-slate-500 block font-medium">Your Available Balance</span>
                            <span className="text-sm font-bold font-sans tabular-nums text-slate-900">
                              ${userWalletBalance.toFixed(2)} USD
                            </span>
                          </div>

                          {userWalletBalance < finalCheckoutPrice && (
                            <span className="text-xs font-bold text-rose-700 tabular-nums">
                              Short ${(finalCheckoutPrice - userWalletBalance).toFixed(2)} USD
                            </span>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="space-y-2">
                          {selSlots.isSoldOut ? (
                            <button
                              type="button"
                              disabled
                              className="w-full py-3.5 rounded-2xl font-semibold text-xs uppercase tracking-wider bg-slate-200 text-slate-500 cursor-not-allowed"
                            >
                              Allocation Filled
                            </button>
                          ) : userWalletBalance >= finalCheckoutPrice ? (
                            <button
                              type="button"
                              onClick={() => handlePurchasePackage(selectedPackageForPurchase, voucherCalc.appliedVoucher)}
                              disabled={isPurchasingPackage}
                              className="w-full py-3.5 rounded-2xl font-semibold text-xs uppercase tracking-wider bg-[#ff444f] hover:bg-[#ea3943] active:scale-[0.98] text-white shadow-lg shadow-[#ff444f]/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                              {isPurchasingPackage ? (
                                <>
                                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                  <span>Activating Package...</span>
                                </>
                              ) : (
                                <>
                                  <Check size={16} />
                                  <span>Confirm & Activate (${finalCheckoutPrice.toFixed(2)} USD)</span>
                                </>
                              )}
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPackageForPurchase(null);
                                  onOpenDeposit('USDT');
                                }}
                                className="w-full py-3.5 rounded-2xl font-semibold text-xs uppercase tracking-wider bg-[#ff444f] hover:bg-[#ea3943] active:scale-[0.98] text-white shadow-md shadow-[#ff444f]/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
                              >
                                <Coins size={16} />
                                <span>Deposit Funds to Purchase</span>
                              </button>
                              {enableCrossSell && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPackageForPurchase(null);
                                    localStorage.setItem('profile_subpage', 'vouchers');
                                    onOpenProfile();
                                  }}
                                  className="w-full py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-[#ff444f] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <Gift size={13} />
                                  <span>Have a promo voucher? Redeem it to boost balance</span>
                                </button>
                              )}
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedPackageForPurchase(null)}
                            className="w-full py-2 rounded-2xl font-bold text-xs text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* MODAL 1B: POST-PURCHASE ACTIVATION & ETHICAL CROSS-SELL MODAL */}
                {purchasedSuccessInfo && (() => {
                  const companion = enableCrossSell
                    ? resolveCrossSellCompanion(purchasedSuccessInfo.pkg, displayPackages, quantifyClockTick)
                    : null;
                  return (
                    <div
                      id="package-activated-modal"
                      role="dialog"
                      aria-modal="true"
                      className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
                      onClick={() => setPurchasedSuccessInfo(null)}
                    >
                      <div
                        className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="bg-gradient-to-br from-[#161c28] to-[#0f141d] p-6 text-white text-center space-y-2">
                          <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 mx-auto flex items-center justify-center">
                            <CheckCircle2 size={24} />
                          </div>
                          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-400">
                            Contract Activated
                          </p>
                          <h3 className="text-xl font-bold tracking-tight">
                            {purchasedSuccessInfo.pkg.name} is Now Live
                          </h3>
                          <p className="text-xs text-slate-300 tabular-nums">
                            +${purchasedSuccessInfo.effectiveDailyProfit.toFixed(2)} USD/day · {purchasedSuccessInfo.durationDays} days · Daily unlock {unlockStatus.unlockTimeString}
                          </p>
                        </div>

                        <div className="p-6 space-y-4">
                          {/* Ethical Post-Purchase Cross-Sell */}
                          {enableCrossSell && (
                            companion ? (
                              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                  Recommended Companion Tier
                                </p>
                                <p className="text-xs text-slate-700 leading-relaxed">
                                  {companion.pitch}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPurchasedSuccessInfo(null);
                                    setSelectedPackageForPurchase(companion.companion);
                                  }}
                                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#ff444f] hover:underline cursor-pointer"
                                >
                                  <span>Preview {companion.companion.name} (${companion.pricing.effectivePrice} USD)</span>
                                  <ArrowRight size={13} />
                                </button>
                              </div>
                            ) : (
                              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900">Earn Referral Commission</p>
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    Invite a partner and put referral rewards toward your next Quantify tier.
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPurchasedSuccessInfo(null);
                                    localStorage.setItem('profile_subpage', 'referral');
                                    onOpenProfile();
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Invite
                                </button>
                              </div>
                            )
                          )}

                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPurchasedSuccessInfo(null);
                                setShowQuantifyContractsView(true);
                              }}
                              className="flex-1 py-3 rounded-2xl bg-[#ff444f] hover:bg-[#e53944] text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              View Active Contracts
                            </button>
                            <button
                              type="button"
                              onClick={() => setPurchasedSuccessInfo(null)}
                              className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })()}

          {/* TAB 4: HISTORY */}
          {activeTab === 'history' && (
            <div id="history-tab-container" className="w-full bg-[#f4f5f8] px-4 pt-3 pb-24 min-h-[calc(100vh-60px)]">
              <div className="max-w-4xl mx-auto space-y-4 sm:space-y-5">
                <ActivityLog
                  userId={user.uid}
                  isLightTheme={isLightTheme}
                  onMakeDeposit={() => onOpenDeposit('USDT')}
                  onExploreQuantify={() => handleTabChange('trade')}
                />
              </div>
            </div>
          )}
            </>
          )}

          {/* MODAL 2: QUANTIFYING EXECUTION OVERLAY */}
          {quantifyingPackageId && (
            <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
              <div className="w-full max-w-sm rounded-3xl p-6 sm:p-8 bg-[#151922] border border-slate-800 shadow-2xl text-center space-y-5 text-white">
                <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                  <div className="absolute inset-0 rounded-full border-2 border-rose-500/20 animate-ping"></div>
                  <div className="absolute inset-1 rounded-full border-2 border-rose-500 border-t-transparent animate-spin"></div>
                  <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
                    <Zap size={24} className="fill-current animate-pulse" />
                  </div>
                </div>

                <div>
                  <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-300 border border-rose-500/30 inline-block mb-2">
                    Algorithmic Settlement
                  </span>
                  <h3 className="text-xl font-bold tracking-tight">
                    Quantifying Daily Yield...
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 font-mono">
                    Calculating quantitative profit settlement
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 text-[11px] font-mono text-slate-400 space-y-2 text-left">
                  <div className="flex items-center gap-2 text-emerald-400">
                    <Check size={13} />
                    <span>EAT Time Window: Validated</span>
                  </div>
                  <div className="flex items-center gap-2 text-emerald-400">
                    <Check size={13} />
                    <span>Contract Signature: Verified</span>
                  </div>
                  <div className="flex items-center gap-2 text-rose-400 animate-pulse">
                    <Zap size={13} />
                    <span>Depositing profit to wallet balance...</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* MODAL 3: QUANTIFY SUCCESS RECEIPT MODAL */}
          {quantifySuccessReceipt && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
              <div className="w-full max-w-md rounded-3xl p-6 sm:p-7 bg-white border border-slate-200 text-slate-900 shadow-2xl relative text-center">
                <div className="w-16 h-16 rounded-3xl bg-red-50 border border-red-200 text-[#ff444f] mx-auto flex items-center justify-center mb-4">
                  <CheckCircle2 size={36} className="animate-bounce" />
                </div>

                <span className="px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-red-50 text-[#ff444f] border border-red-200/80 inline-block mb-1.5">
                  Daily Quantify Successful
                </span>

                <h3 className="text-2xl font-bold tracking-tight text-slate-900">
                  Daily Profit Credited!
                </h3>

                <p className="text-xs text-slate-500 mt-1">
                  Your daily profit for <span className="font-bold text-slate-800">{quantifySuccessReceipt.packageName}</span> has been deposited directly into your wallet.
                </p>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 my-5 space-y-2.5">
                  {quantifySuccessReceipt.boostBonus && quantifySuccessReceipt.boostBonus > 0 ? (
                    <>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-slate-500">Base Daily Profit:</span>
                        <span className="text-xs font-semibold font-sans tabular-nums text-slate-700">
                          +${(quantifySuccessReceipt.baseProfit ?? quantifySuccessReceipt.profit).toFixed(2)} USD
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-emerald-700 font-medium">Yield Boost (+{quantifySuccessReceipt.boostPercent}%):</span>
                        <span className="text-xs font-bold font-sans tabular-nums text-emerald-700">
                          +${quantifySuccessReceipt.boostBonus.toFixed(2)} USD
                        </span>
                      </div>
                    </>
                  ) : null}
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-500">Profit Added:</span>
                    <span className="text-base font-bold font-sans tabular-nums text-[#ff444f]">
                      +${quantifySuccessReceipt.profit.toFixed(2)} USD
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-500">New Wallet Balance:</span>
                    <span className="text-sm font-bold font-sans tabular-nums text-slate-900">
                      ${quantifySuccessReceipt.newBalance.toFixed(2)} USD
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-xs pt-2 border-t border-slate-200">
                    <span className="text-slate-500">Next Quantify:</span>
                    <span className="text-xs font-semibold font-sans text-slate-700">
                      Tomorrow after {formatUnlockTime(quantifySettings?.unlockHour ?? 14, quantifySettings?.unlockMinute ?? 0)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setQuantifySuccessReceipt(null)}
                  className="w-full py-3.5 rounded-2xl font-semibold text-xs uppercase tracking-wider bg-[#ff444f] hover:bg-[#ea3943] active:scale-[0.98] text-white shadow-md shadow-[#ff444f]/25 transition-all cursor-pointer"
                >
                  Continue
                </button>
              </div>
            </div>
          )}
        </main>
      )}

      {/* STICKY BOTTOM NAVIGATION */}
      {!isHideFooter && (
        <footer className="fixed bottom-0 left-0 right-0 z-30 px-3 py-1.5 flex justify-around items-center max-w-md md:max-w-4xl mx-auto border-t bg-white border-[#eaecf0] shadow-lg">
          {([
            { id: 'home', label: 'Home', icon: Home },
            { id: 'trade', label: 'Quantify', icon: LineChart },
            { id: 'wallet', label: 'Wallet', icon: Wallet },
            { id: 'history', label: 'History', icon: History },
          ] as const).map(tab => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`nav-tab-btn-${tab.id}`}
                onClick={() => handleTabChange(tab.id as any)}
                className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition-all cursor-pointer ${
                  isSelected 
                    ? 'text-[#ff444f] font-bold' 
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon size={20} className={isSelected ? 'scale-105 text-[#ff444f]' : 'text-slate-500'} strokeWidth={isSelected ? 2.5 : 2} />
                <span className="text-[10px] tracking-tight">{tab.label}</span>
              </button>
            );
          })}
        </footer>
      )}

      {/* Draggable Floating Support Icon (Visible on Home, Wallet, Trade & History tabs) */}
      {(activeTab === 'home' || activeTab === 'wallet' || activeTab === 'trade' || activeTab === 'history') && !isHideFooter && (
        <motion.div
          id="draggable-floating-support"
          drag
          dragMomentum={false}
          dragElastic={0.12}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onDragStart={() => {
            dragStartTimeRef.current = Date.now();
            setIsDraggingSupport(true);
          }}
          onDragEnd={() => {
            setTimeout(() => {
              setIsDraggingSupport(false);
            }, 200);
          }}
          className="fixed bottom-20 right-4 z-40 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <button
            type="button"
            id="floating-support-btn"
            onClick={(e) => {
              if (isDraggingSupport || (dragStartTimeRef.current > 0 && Date.now() - dragStartTimeRef.current < 250)) {
                e.preventDefault();
                return;
              }
              localStorage.setItem('profile_subpage', 'support');
              onOpenProfile();
            }}
            className="relative flex items-center justify-center w-13 h-13 rounded-full bg-gradient-to-tr from-[#ff444f] via-rose-500 to-red-400 text-white shadow-xl shadow-[#ff444f]/40 border-2 border-white focus:outline-none group active:shadow-inner cursor-pointer"
            title="Customer Support (Zangi & Telegram)"
            aria-label="Open Customer Support"
          >
            {/* Live Online Status Dot */}
            <span className="absolute top-0 right-0 flex h-3.5 w-3.5 -mt-0.5 -mr-0.5 pointer-events-none">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-white border-2 border-[#ff444f]"></span>
            </span>

            {/* Support Headset Icon */}
            <Headphones size={22} className="text-white group-hover:scale-110 transition-transform" />

            {/* Tooltip on Desktop Hover */}
            <div className="absolute right-full mr-2.5 top-1/2 -translate-y-1/2 px-2.5 py-1 bg-zinc-900/90 backdrop-blur-sm text-white text-[11px] font-bold rounded-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-md hidden sm:flex items-center gap-1.5 border border-zinc-800">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
              <span>Customer Support</span>
            </div>
          </button>
        </motion.div>
      )}



      {/* Modern Transfer In / Transfer Out Modal for Trade Balance */}
      {transferModalType && (() => {
        const walletBal = getWalletBalance(profile);
        const { freeTransferrable, lockedCapital } = getCopyTradeLockedAndFree();
        const tradeBal = profile?.tradeBalance ?? 0;
        const maxTransferrable = transferModalType === 'IN' ? walletBal : freeTransferrable;
        const numAmount = parseFloat(transferAmountInput) || 0;
        const isValidAmount = numAmount > 0 && numAmount <= maxTransferrable;

        const newWalletBal = Math.max(0, walletBal + (transferModalType === 'IN' ? -numAmount : numAmount));
        const newTradeBal = Math.max(0, tradeBal + (transferModalType === 'IN' ? numAmount : -numAmount));

        return (
          <div 
            id="trade-balance-transfer-modal" 
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-md animate-fade-in"
            onClick={(e) => {
              if (e.target === e.currentTarget) setTransferModalType(null);
            }}
          >
            <div 
              className={`w-full sm:max-w-md rounded-t-[32px] sm:rounded-3xl p-5 sm:p-6 border shadow-2xl space-y-4 sm:space-y-5 relative overflow-hidden flex flex-col max-h-[90vh] animate-scale-up ${
                isLightTheme 
                  ? 'bg-white border-zinc-200/90 text-zinc-900 shadow-slate-900/10' 
                  : 'bg-[#0e1320] border-slate-800 text-white shadow-black/60'
              }`}
            >
              {/* Mobile Drag Handle Pill */}
              <div className="w-12 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-1 shrink-0 sm:hidden" />

              {/* Modal Header */}
              <div className="flex items-center justify-between pb-1 shrink-0">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-sm border ${
                    transferModalType === 'IN'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                      : 'bg-teal-500/10 border-teal-500/30 text-teal-600 dark:text-teal-400'
                  }`}>
                    {transferModalType === 'IN' ? <ArrowDownLeft size={20} strokeWidth={2.6} /> : <ArrowRightLeft size={18} strokeWidth={2.4} />}
                  </div>
                  <div>
                    <h2 className={`text-lg sm:text-xl font-black tracking-tight ${isLightTheme ? 'text-zinc-900' : 'text-white'}`}>
                      {transferModalType === 'IN' ? 'Transfer to Trade' : 'Transfer to Wallet'}
                    </h2>
                    <p className={`text-xs font-medium ${isLightTheme ? 'text-zinc-500' : 'text-zinc-400'}`}>
                      Instant zero-fee internal fund movement
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  id="close-transfer-modal-btn"
                  onClick={() => setTransferModalType(null)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    isLightTheme 
                      ? 'bg-zinc-100 hover:bg-zinc-200 text-zinc-600' 
                      : 'bg-slate-800 hover:bg-slate-700 text-zinc-300'
                  }`}
                  title="Close modal"
                >
                  <X size={16} strokeWidth={2.5} />
                </button>
              </div>

              {/* Route Path Flow (From / To Account Cards with Swap Button) */}
              <div className="relative">
                <div className={`p-3 rounded-2xl border ${
                  isLightTheme ? 'bg-zinc-50 border-zinc-200/90' : 'bg-slate-900/70 border-slate-800/80'
                } flex items-center justify-between gap-3`}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      transferModalType === 'IN'
                        ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                        : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    }`}>
                      {transferModalType === 'IN' ? <Wallet size={16} /> : <LineChart size={16} />}
                    </div>
                    <div className="min-w-0">
                      <span className={`text-[9.5px] font-black uppercase tracking-wider block ${
                        isLightTheme ? 'text-zinc-400' : 'text-zinc-500'
                      }`}>
                        From Account
                      </span>
                      <span className={`text-xs sm:text-sm font-extrabold truncate block ${
                        isLightTheme ? 'text-zinc-900' : 'text-white'
                      }`}>
                        {transferModalType === 'IN' ? 'Main System Wallet' : 'Trade Account'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`text-[9px] uppercase font-bold block ${
                      isLightTheme ? 'text-zinc-400' : 'text-zinc-500'
                    }`}>
                      Available
                    </span>
                    <span className={`text-xs sm:text-sm font-mono font-black ${
                      isLightTheme ? 'text-zinc-900' : 'text-white'
                    }`}>
                      ${(transferModalType === 'IN' ? walletBal : freeTransferrable).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {/* Circular Swap Direction Button in Middle */}
                <div className="flex justify-center -my-2.5 relative z-10">
                  <button
                    type="button"
                    onClick={() => {
                      setTransferModalType(transferModalType === 'IN' ? 'OUT' : 'IN');
                      setTransferAmountInput('');
                    }}
                    className={`w-7 h-7 rounded-full border shadow-sm flex items-center justify-center transition-all hover:scale-110 active:scale-95 cursor-pointer ${
                      isLightTheme 
                        ? 'bg-white border-zinc-300 text-zinc-700 hover:bg-zinc-100 hover:text-emerald-600' 
                        : 'bg-slate-800 border-slate-700 text-zinc-300 hover:bg-slate-700 hover:text-emerald-400'
                    }`}
                    title="Switch transfer direction"
                  >
                    <ArrowRightLeft size={12} strokeWidth={2.4} />
                  </button>
                </div>

                <div className={`p-3 rounded-2xl border ${
                  isLightTheme ? 'bg-zinc-50 border-zinc-200/90' : 'bg-slate-900/70 border-slate-800/80'
                } flex items-center justify-between gap-3`}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      transferModalType === 'IN'
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                    }`}>
                      {transferModalType === 'IN' ? <LineChart size={16} /> : <Wallet size={16} />}
                    </div>
                    <div className="min-w-0">
                      <span className={`text-[9.5px] font-black uppercase tracking-wider block ${
                        isLightTheme ? 'text-zinc-400' : 'text-zinc-500'
                      }`}>
                        To Account
                      </span>
                      <span className={`text-xs sm:text-sm font-extrabold truncate block ${
                        isLightTheme ? 'text-zinc-900' : 'text-white'
                      }`}>
                        {transferModalType === 'IN' ? 'Trade Account' : 'Main System Wallet'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`text-[9px] uppercase font-bold block ${
                      isLightTheme ? 'text-zinc-400' : 'text-zinc-500'
                    }`}>
                      Current Balance
                    </span>
                    <span className={`text-xs sm:text-sm font-mono font-black ${
                      isLightTheme ? 'text-zinc-900' : 'text-white'
                    }`}>
                      ${(transferModalType === 'IN' ? tradeBal : walletBal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Amount Input Card */}
              <div className={`p-4 rounded-2xl border space-y-3 transition-all ${
                isLightTheme 
                  ? 'bg-zinc-50/70 border-zinc-200/90 focus-within:bg-white focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/15' 
                  : 'bg-slate-950/70 border-slate-800 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20'
              }`}>
                <div className="flex items-center justify-between text-xs">
                  <label className={`font-black uppercase tracking-wider text-[10px] ${
                    isLightTheme ? 'text-zinc-600' : 'text-zinc-400'
                  }`}>
                    Amount to Transfer
                  </label>
                  <span className={`text-[10.5px] font-mono ${isLightTheme ? 'text-zinc-600' : 'text-zinc-400'}`}>
                    Available: <strong className={isLightTheme ? 'text-emerald-700 font-bold' : 'text-emerald-400 font-bold'}>${maxTransferrable.toFixed(2)}</strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`text-2xl font-black font-mono ${isLightTheme ? 'text-zinc-400' : 'text-zinc-500'}`}>$</span>
                  <input
                    id="trade-transfer-amount-input"
                    type="number"
                    step="any"
                    placeholder="0.00"
                    value={transferAmountInput}
                    onChange={(e) => setTransferAmountInput(e.target.value)}
                    className={`w-full bg-transparent font-mono text-2xl sm:text-3xl font-black outline-none ${
                      isLightTheme ? 'text-zinc-900 placeholder:text-zinc-300' : 'text-white placeholder:text-zinc-700'
                    }`}
                  />
                  <span className={`text-xs font-black font-mono uppercase shrink-0 ${isLightTheme ? 'text-zinc-400' : 'text-zinc-500'}`}>USD</span>
                  <button
                    type="button"
                    onClick={() => setTransferAmountInput(maxTransferrable.toFixed(2))}
                    className="px-2.5 py-1 rounded-lg text-[10px] font-mono font-black bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all cursor-pointer uppercase shadow-2xs shrink-0 border border-emerald-400 active:scale-95"
                  >
                    MAX
                  </button>
                </div>
              </div>

              {/* Dynamic Live Balance Preview */}
              <div className={`p-3.5 rounded-2xl border text-xs space-y-2 ${
                isLightTheme 
                  ? 'bg-emerald-50/60 border-emerald-200/80 text-emerald-950' 
                  : 'bg-emerald-950/20 border-emerald-900/40 text-emerald-200'
              }`}>
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="font-sans font-medium opacity-80">New Wallet Balance:</span>
                  <strong className={`font-black ${isLightTheme ? 'text-zinc-900' : 'text-white'}`}>
                    ${newWalletBal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                  </strong>
                </div>
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="font-sans font-medium opacity-80">New Trade Account Balance:</span>
                  <strong className={`font-black ${isLightTheme ? 'text-emerald-800' : 'text-emerald-400'}`}>
                    ${newTradeBal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                  </strong>
                </div>
                <div className={`flex items-center justify-between pt-1 border-t text-[10px] ${
                  isLightTheme ? 'border-emerald-200/60 text-emerald-800' : 'border-emerald-900/40 text-emerald-400'
                }`}>
                  <span className="flex items-center gap-1 font-semibold">
                    <Zap size={11} className="shrink-0 fill-current" />
                    <span>Instant Internal Movement</span>
                  </span>
                  <span className="font-mono font-bold uppercase tracking-wider">Fee: $0.00 (Zero Fee)</span>
                </div>
              </div>

              {/* Contracted capital warning if trying to transfer out with active contracts */}
              {transferModalType === 'OUT' && lockedCapital > 0 && (
                <div className={`p-2.5 rounded-xl border text-[10.5px] flex items-center gap-2 ${
                  isLightTheme ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-amber-950/30 border-amber-800/40 text-amber-300'
                }`}>
                  <Lock size={12} className="shrink-0" />
                  <span>${lockedCapital.toFixed(2)} USD is currently allocated to active expert contracts and will release upon contract completion.</span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-1 flex gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setTransferModalType(null)}
                  className={`py-3.5 px-4 rounded-2xl border text-xs font-bold uppercase tracking-wider cursor-pointer transition-all ${
                    isLightTheme 
                      ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-200 text-zinc-700' 
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-zinc-300'
                  }`}
                >
                  Cancel
                </button>
                <button
                  id="trade-transfer-confirm-btn"
                  type="button"
                  disabled={isTransferring || !isValidAmount}
                  onClick={transferModalType === 'IN' ? handleConfirmTransferIn : handleConfirmTransferOut}
                  className={`flex-1 py-3.5 rounded-2xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg active:scale-[0.985] cursor-pointer ${
                    !isValidAmount
                      ? isLightTheme
                        ? 'bg-zinc-200 text-zinc-400 cursor-not-allowed border border-zinc-200'
                        : 'bg-slate-800 text-zinc-500 cursor-not-allowed border border-slate-700'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20 border border-emerald-400'
                  }`}
                >
                  {isTransferring ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Transferring...</span>
                    </>
                  ) : (
                    <>
                      {transferModalType === 'IN' ? <ArrowDownLeft size={15} strokeWidth={2.8} /> : <ArrowRightLeft size={14} strokeWidth={2.4} />}
                      <span>Confirm</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Active Contract Detail - Styled as a responsive, premium full-page view */}
      {selectedContractForDetail && (() => {
        const activeContracts = getMergedActiveContracts(userCopyTrades);
        const currentLeadKey = selectedContractForDetail.leadId || selectedContractForDetail.leadName || selectedContractForDetail.id;

        const freshTrade = activeContracts.find(t => (t.leadId || t.leadName || t.id) === currentLeadKey);
        const trade = freshTrade || selectedContractForDetail;

        const contract = getContractProgressDetails(trade);
        const tradeCapital = trade.contractCapital || trade.amount || 0;
        const netProfit = trade.netProfit || 0;
        const grossProfit = trade.grossProfit !== undefined ? trade.grossProfit : netProfit;
        const commissionDeducted = trade.commissionDeducted !== undefined ? trade.commissionDeducted : 0;
        const lead = copyLeads.find(l => (trade.leadId && l.id === trade.leadId) || (trade.leadName && l.name?.toLowerCase() === trade.leadName?.toLowerCase()))
          || DEFAULT_COPY_LEADS.find(l => (trade.leadId && l.id === trade.leadId) || (trade.leadName && l.name?.toLowerCase() === trade.leadName?.toLowerCase()));

        const currentMinCap = Number(lead?.minCapital ?? 0);
        const currentProfitRate = Number(lead?.dayProfitRate ?? 0);

        // Filter ONLY higher tier experts (strictly higher min capital, or higher daily yield if min capital is equal)
        const higherLeads = copyLeads
          .filter(l => {
            const isSameLead = (lead && l.id === lead.id) 
              || (l.name && trade.leadName && l.name.toLowerCase() === trade.leadName.toLowerCase()) 
              || (trade.leadId && l.id === trade.leadId);
            if (isSameLead) return false;

            const lMinCap = Number(l.minCapital ?? 0);
            const lProfit = Number(l.dayProfitRate ?? 0);

            return lMinCap > currentMinCap || (lMinCap === currentMinCap && lProfit > currentProfitRate);
          })
          .sort((a, b) => (Number(a.minCapital ?? 0) - Number(b.minCapital ?? 0)) || (Number(a.dayProfitRate ?? 0) - Number(b.dayProfitRate ?? 0)));

        return (
          <div className={`fixed inset-0 z-50 overflow-y-auto animate-fade-in font-sans ${
            isLightTheme ? 'bg-[#f4f5f8] text-zinc-900' : 'bg-[#0b0e14] text-white'
          }`}>
            {/* Top Navigation Header Bar */}
            <div className={`sticky top-0 z-30 border-b backdrop-blur-md px-4 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between gap-3 ${
              isLightTheme ? 'bg-white/95 border-zinc-200/90 shadow-xs' : 'bg-[#151a23]/95 border-slate-800/90 shadow-sm'
            }`}>
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedContractForDetail(null)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border shrink-0 shadow-2xs ${
                    isLightTheme
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200'
                      : 'bg-slate-800 hover:bg-slate-700 text-zinc-200 border-slate-700'
                  }`}
                >
                  <ArrowLeft size={14} />
                  <span>Back</span>
                </button>
                <div className="min-w-0">
                  <h2 className={`text-sm sm:text-base font-bold truncate ${isLightTheme ? 'text-zinc-950' : 'text-white'}`}>
                    Contract Details
                  </h2>
                </div>
              </div>

              {/* Status Badge & Close */}
              <div className="flex items-center gap-2 shrink-0">
                {contract.isUnlocked ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500 text-white text-[10px] sm:text-xs font-bold shadow-xs">
                    <Unlock size={12} className="shrink-0 text-white" /> Unlocked
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500 text-white text-[10px] sm:text-xs font-bold shadow-xs">
                    <Lock size={12} className="shrink-0 text-white" /> Active ({contract.progressPct}%)
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedContractForDetail(null)}
                  className={`p-1.5 sm:p-2 rounded-xl border transition-all cursor-pointer shadow-2xs ${
                    isLightTheme 
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200' 
                      : 'bg-slate-800 hover:bg-slate-700 text-zinc-300 border-slate-700'
                  }`}
                  title="Close Page"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Main Content Container */}
            <div className="max-w-2xl mx-auto px-4 py-4 sm:py-6 space-y-4 pb-24">
              
              {/* Unified Contract Overview Card */}
              <div className={`p-4 sm:p-5 rounded-3xl border shadow-sm space-y-4 ${
                isLightTheme ? 'bg-white border-zinc-200/90' : 'bg-[#151a23] border-slate-800/90'
              }`}>
                {/* Expert Info & Pair */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ExpertAvatar 
                      photoUrl={trade.leadPhotoUrl} 
                      name={trade.leadName} 
                      className="w-12 h-12 shrink-0" 
                      size={140} 
                      roundedClassName="rounded-2xl" 
                      borderClassName="border-2 border-emerald-500/80 shadow-xs" 
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500 text-white text-[9.5px] font-bold shadow-xs">
                          {trade.tradingPair || 'BTC/USDT'}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-800 text-white text-[9.5px] font-bold shadow-xs">
                          Verified Lead
                        </span>
                      </div>
                      <h1 className={`text-base sm:text-lg font-bold tracking-tight mt-1 truncate ${isLightTheme ? 'text-zinc-950' : 'text-white'}`}>
                        {trade.leadName}
                      </h1>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[10px] uppercase font-semibold tracking-wider text-zinc-500 dark:text-zinc-400 block mb-0.5">
                      Daily Yield
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {getLeadDailyProfitRange(lead)}
                    </span>
                  </div>
                </div>

                {/* Grid of Key Info: Traded Capital, Accrued Profit, Duration, Target Date */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
                  <div className={`p-3 rounded-2xl border text-center shadow-2xs ${
                    isLightTheme ? 'bg-zinc-50/80 border-zinc-200/80' : 'bg-slate-900/60 border-slate-800/80'
                  }`}>
                    <span className="text-[10px] uppercase font-semibold tracking-wider text-zinc-500 dark:text-zinc-400 block mb-0.5">
                      Traded Capital
                    </span>
                    <span className={`text-sm sm:text-base font-bold block mt-1 tabular-nums ${isLightTheme ? 'text-zinc-950' : 'text-white'}`}>
                      ${tradeCapital.toFixed(2)} USD
                    </span>
                  </div>

                  <div className={`p-3 rounded-2xl border text-center shadow-2xs ${
                    isLightTheme ? 'bg-zinc-50/80 border-zinc-200/80' : 'bg-slate-900/60 border-slate-800/80'
                  }`}>
                    <span className="text-[10px] uppercase font-semibold tracking-wider text-zinc-500 dark:text-zinc-400 block mb-0.5">
                      Accrued Profit
                    </span>
                    <span className="text-sm sm:text-base font-bold block mt-1 text-emerald-600 dark:text-emerald-400 tabular-nums">
                      +${netProfit.toFixed(2)} USD
                    </span>
                  </div>

                  <div className={`p-3 rounded-2xl border text-center shadow-2xs ${
                    isLightTheme ? 'bg-zinc-50/80 border-zinc-200/80' : 'bg-slate-900/60 border-slate-800/80'
                  }`}>
                    <span className="text-[10px] uppercase font-semibold tracking-wider text-zinc-500 dark:text-zinc-400 block mb-0.5">
                      Duration
                    </span>
                    <span className={`text-sm sm:text-base font-bold block mt-1 ${isLightTheme ? 'text-zinc-950' : 'text-white'}`}>
                      {contract.durationDays} Days
                    </span>
                  </div>

                  <div className={`p-3 rounded-2xl border text-center shadow-2xs ${
                    isLightTheme ? 'bg-zinc-50/80 border-zinc-200/80' : 'bg-slate-900/60 border-slate-800/80'
                  }`}>
                    <span className="text-[10px] uppercase font-semibold tracking-wider text-zinc-500 dark:text-zinc-400 block mb-0.5">
                      Target Date
                    </span>
                    <span className={`text-xs sm:text-[13px] font-bold block mt-1.5 truncate ${isLightTheme ? 'text-zinc-950' : 'text-white'}`}>
                      {contract.targetEndDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                  </div>
                </div>

                {/* Progress Bar & Countdown */}
                <div className={`p-3 sm:p-3.5 rounded-2xl border space-y-2 ${
                  isLightTheme ? 'bg-zinc-50/80 border-zinc-200/80' : 'bg-slate-900/60 border-slate-800/80'
                }`}>
                  <div className="flex justify-between items-center text-xs">
                    <span className={`font-semibold flex items-center gap-1.5 ${isLightTheme ? 'text-zinc-800' : 'text-zinc-300'}`}>
                      <Clock size={13} className="text-emerald-600 shrink-0" />
                      <span>Progress: <strong className="font-bold">{contract.workdaysElapsed} of {contract.durationDays} Days</strong></span>
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {contract.progressPct}%
                    </span>
                  </div>

                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden relative shadow-inner">
                    <div 
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-700"
                      style={{ width: `${Math.max(contract.progressPct, 1)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className={isLightTheme ? 'text-zinc-500' : 'text-zinc-400'}>
                      {contract.isUnlocked ? 'Contract Complete' : `${contract.workdaysRemaining} workdays remaining`}
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      Release: 100% Principal
                    </span>
                  </div>
                </div>
              </div>

              {/* Executed Signals Log */}
              <div className={`p-4 sm:p-5 rounded-3xl border space-y-3.5 shadow-sm ${
                isLightTheme ? 'bg-white border-zinc-200/90' : 'bg-[#151a23] border-slate-800/90'
              }`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className={`text-xs sm:text-sm font-bold uppercase tracking-wider flex items-center gap-2 ${
                    isLightTheme ? 'text-zinc-950' : 'text-white'
                  }`}>
                    <History size={16} className="text-emerald-600 shrink-0" />
                    <span>Execution Logs ({Array.isArray(trade.executedSignals) ? trade.executedSignals.length : 0})</span>
                  </h3>
                  <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500 text-white shadow-xs">
                    Settle Ledger
                  </span>
                </div>

                <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-0.5">
                  {Array.isArray(trade.executedSignals) && trade.executedSignals.length > 0 ? (
                    [...trade.executedSignals].reverse().map((sig: any, idx: number) => {
                      const execTimeFormatted = sig.executedAt 
                        ? new Date(sig.executedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                        : 'Settled';
                      const pair = sig.tradingPair || trade.tradingPair || 'BTC/USDT';
                      const tradedAmount = sig.amount || trade.contractCapital || trade.amount || 0;
                      const entryP = sig.entryPrice || '67,240.00';
                      const exitP = sig.exitPrice || '67,910.00';
                      const netP = sig.netProfit !== undefined ? sig.netProfit : 0;

                      return (
                        <div 
                          key={idx} 
                          className={`p-3.5 rounded-2xl border space-y-2.5 text-xs transition-all shadow-2xs ${
                            isLightTheme ? 'bg-zinc-50/80 border-zinc-200/80' : 'bg-slate-900/60 border-slate-800/80'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-[10px] px-2 py-0.5 rounded-md bg-slate-800 text-white shadow-xs">
                                {sig.code}
                              </span>
                              <span className="font-bold text-[10px] px-2 py-0.5 rounded-md bg-emerald-500 text-white shadow-xs">
                                {pair}
                              </span>
                              <span className={`text-[10.5px] font-semibold ${isLightTheme ? 'text-zinc-500' : 'text-zinc-400'}`}>
                                {sig.time || 'Settled'}
                              </span>
                            </div>
                            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase flex items-center gap-1">
                              <CheckCircle2 size={12} /> Settled
                            </span>
                          </div>

                          {/* Metric breakdown */}
                          <div className={`p-2.5 rounded-xl border grid grid-cols-3 gap-2 text-[10.5px] ${
                            isLightTheme ? 'bg-white border-zinc-200/80 shadow-2xs' : 'bg-slate-900 border-slate-800'
                          }`}>
                            <div>
                              <span className="text-[9px] uppercase font-semibold text-zinc-500 dark:text-zinc-400 block mb-0.5">Capital</span>
                              <span className={`font-bold tabular-nums ${isLightTheme ? 'text-zinc-950' : 'text-zinc-200'}`}>
                                ${tradedAmount.toFixed(2)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[9px] uppercase font-semibold text-zinc-500 dark:text-zinc-400 block mb-0.5">Entry &rarr; Exit</span>
                              <span className="font-medium text-zinc-400 tabular-nums">
                                <span className={isLightTheme ? 'text-zinc-800' : 'text-zinc-300'}>${entryP}</span> &rarr; <span className="text-emerald-600 dark:text-emerald-400 font-bold">${exitP}</span>
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-[9px] uppercase font-semibold text-emerald-600 dark:text-emerald-400 block mb-0.5">Net Profit</span>
                              <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                +${netP.toFixed(2)}
                              </span>
                            </div>
                          </div>

                          <div className={`flex items-center justify-between text-[9.5px] border-t pt-1.5 ${
                            isLightTheme ? 'border-zinc-200/80 text-zinc-500' : 'border-slate-800/60 text-zinc-400'
                          }`}>
                            <span>Settle Timestamp</span>
                            <span className="font-medium">{execTimeFormatted}</span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className={`p-4 text-center text-xs rounded-2xl border border-dashed ${
                      isLightTheme ? 'bg-zinc-50 border-zinc-200 text-zinc-500' : 'border-slate-800 text-zinc-500'
                    }`}>
                      No executed signal records found yet.
                    </div>
                  )}
                </div>
              </div>

              {/* Upgrade to Higher Tier Expert Action Banner */}
              <div className={`p-4 sm:p-5 rounded-3xl border shadow-sm space-y-3.5 ${
                isLightTheme ? 'bg-white border-zinc-200/90' : 'bg-[#151a23] border-slate-800/90'
              }`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Sparkles size={16} className="text-emerald-500" />
                    <h3 className={`text-xs sm:text-sm font-bold uppercase tracking-wider ${
                      isLightTheme ? 'text-zinc-950' : 'text-white'
                    }`}>
                      Upgrade to Higher Experts
                    </h3>
                  </div>
                  <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500 text-white shadow-xs">
                    Zero Penalty Rollover
                  </span>
                </div>

                {/* Key Points */}
                <div className={`p-3 rounded-2xl border text-xs space-y-1.5 ${
                  isLightTheme ? 'bg-zinc-50/80 border-zinc-200/80 text-zinc-700' : 'bg-slate-900/60 border-slate-800/80 text-zinc-300'
                }`}>
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span className="text-[11.5px] leading-tight">
                      <strong className="font-bold">100% Principal Rollover:</strong> ${tradeCapital.toFixed(2)} USD locked capital transfers instantly without forfeiture.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span className="text-[11.5px] leading-tight">
                      <strong className="font-bold">Instant Activation:</strong> Unlock higher daily profit yields and premium signals immediately.
                    </span>
                  </div>
                </div>

                {/* Display All Higher Experts Grid */}
                {higherLeads.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                    {higherLeads.map(target => (
                      <button
                        key={target.id}
                        type="button"
                        onClick={() => {
                          if (profile && profile.tradeEnabled === false) {
                            toast.error('Trading is currently paused for your account by the administrator. Please contact support.', 'Trading Paused');
                            return;
                          }
                          setUpgradeModalData({ oldTrade: trade, targetLead: target });
                        }}
                        className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-left cursor-pointer transition-all hover:scale-[1.01] hover:shadow-md active:scale-[0.99] group ${
                          isLightTheme 
                            ? 'bg-zinc-50/90 hover:bg-white border-zinc-200/90 hover:border-emerald-500/50 text-zinc-900 shadow-2xs' 
                            : 'bg-slate-900/80 hover:bg-slate-900 border-slate-800 hover:border-emerald-500/40 text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ExpertAvatar 
                            photoUrl={target.photoUrl} 
                            name={target.name} 
                            className="w-10 h-10 shrink-0" 
                            size={100} 
                            roundedClassName="rounded-2xl" 
                            borderClassName="border-2 border-emerald-500/80 shadow-xs"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-xs truncate group-hover:text-emerald-600 transition-colors">{target.name}</p>
                            <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 mt-0.5">
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">Min: ${target.minCapital ?? 50}</span>
                              <span>•</span>
                              <span>{target.winRate || '98.5%'}</span>
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 block tabular-nums">
                            {getLeadDailyProfitRange(target)}
                          </span>
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-emerald-500 text-white text-[10px] font-bold shadow-xs mt-1">
                            Upgrade &rarr;
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className={`p-4 text-center rounded-2xl border text-xs font-medium ${
                    isLightTheme ? 'bg-zinc-50/80 border-zinc-200 text-zinc-700' : 'bg-slate-900/60 border-slate-800 text-zinc-300'
                  }`}>
                    🌟 You are currently trading with our top-tier expert lead! Maximum profit rates and premium signals are active on this contract.
                  </div>
                )}
              </div>

              {/* Modern Capital Assurance Verified Banner */}
              <div className={`p-4 sm:p-4.5 rounded-3xl border text-xs flex items-start gap-3.5 shadow-sm ${
                isLightTheme 
                  ? 'bg-white border-zinc-200/90 text-zinc-800' 
                  : 'bg-[#151a23] border-slate-800/90 text-slate-200'
              }`}>
                <div className="w-9 h-9 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-500/20 mt-0.5">
                  <ShieldCheck size={20} strokeWidth={2.5} />
                </div>
                <div className="space-y-1 leading-relaxed text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className={`font-bold text-sm ${isLightTheme ? 'text-zinc-950' : 'text-white'}`}>
                      Capital Assurance Verified
                    </h4>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500 text-white text-[9.5px] font-bold shadow-xs">
                      <ShieldCheck size={10} className="text-white" /> 100% Protected
                    </span>
                  </div>
                  <p className={`text-xs leading-relaxed ${isLightTheme ? 'text-zinc-500' : 'text-slate-400'}`}>
                    Your traded principal of <strong className={`font-bold ${isLightTheme ? 'text-zinc-900' : 'text-white'}`}>${tradeCapital.toFixed(2)} USD</strong> is securely backed under capital assurance protocols for the full <strong>{contract.durationDays} workday</strong> duration. Accumulated accrued profits of <strong className="text-emerald-600 dark:text-emerald-400 font-bold">+${netProfit.toFixed(2)} USD</strong> remain unlocked and ready for transfer.
                  </p>
                </div>
              </div>

            </div>
          </div>
        );
      })()}

      {/* Modern Trade Settlement Receipt Modal */}
      {settledTradeReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto animate-fade-in">
          <div className={`w-full max-w-sm rounded-3xl border shadow-2xl p-5 relative my-auto font-sans text-left transition-all ${
            isLightTheme 
              ? 'bg-white border-zinc-200/90 text-zinc-900 shadow-emerald-500/10' 
              : 'bg-[#151922] border-slate-800 text-white shadow-emerald-950/40'
          }`}>
            {/* Top Close 'X' Button */}
            <button
              type="button"
              onClick={() => setSettledTradeReceipt(null)}
              className={`absolute top-4 right-4 p-1.5 rounded-full transition-colors cursor-pointer ${
                isLightTheme 
                  ? 'text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
              title="Close"
            >
              <X size={16} />
            </button>

            {/* Header: Icon + Status */}
            <div className="text-center space-y-1.5 pt-1">
              <div className="w-11 h-11 mx-auto rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-500 shadow-xs">
                <CheckCircle2 size={24} strokeWidth={2.5} />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Trade Executed
                </span>
                <div className="text-2xl font-black tracking-tight text-emerald-600 dark:text-emerald-400 mt-0.5">
                  +${settledTradeReceipt.netProfit.toFixed(2)}
                  <span className="text-xs font-bold ml-1 text-zinc-400 dark:text-slate-400">USD</span>
                </div>
                <p className="text-[11px] text-zinc-400 dark:text-slate-500 mt-0.5">
                  Settled at {settledTradeReceipt.executedAt}
                </p>
              </div>
            </div>

            {/* Trader & Signal Card */}
            <div className={`mt-3.5 p-2.5 rounded-2xl border flex items-center justify-between gap-2.5 ${
              isLightTheme ? 'bg-zinc-50 border-zinc-200/80' : 'bg-slate-900/60 border-slate-800/80'
            }`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <ExpertAvatar 
                  photoUrl={settledTradeReceipt.leadPhotoUrl} 
                  name={settledTradeReceipt.leadName} 
                  className="w-8 h-8 shrink-0" 
                  size={96} 
                  roundedClassName="rounded-full" 
                  borderClassName="border-2 border-emerald-500" 
                />
                <div className="min-w-0">
                  <h4 className="font-bold text-xs truncate">
                    {settledTradeReceipt.leadName}
                  </h4>
                  <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 dark:text-slate-400">
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">{settledTradeReceipt.tradingPair}</span>
                    <span>•</span>
                    <span className="text-[9px] uppercase font-bold px-1 rounded bg-zinc-200/60 dark:bg-slate-800 text-zinc-600 dark:text-slate-300">
                      {settledTradeReceipt.signalCode}
                    </span>
                  </div>
                </div>
              </div>

              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/60 shrink-0">
                Credited
              </span>
            </div>

            {/* Financial Details List */}
            <div className={`mt-3 p-3 rounded-2xl border text-xs divide-y ${
              isLightTheme 
                ? 'bg-zinc-50/60 border-zinc-200/80 divide-zinc-200/60 text-zinc-600' 
                : 'bg-slate-900/40 border-slate-800/80 divide-slate-800/60 text-slate-300'
            }`}>
              <div className="flex justify-between items-center pb-2">
                <span className="text-[11px] text-zinc-500 dark:text-slate-400">Traded Principal</span>
                <span className="font-bold text-zinc-900 dark:text-white tabular-nums">
                  ${settledTradeReceipt.tradedCapital.toFixed(2)} USD
                </span>
              </div>

              <div className="flex justify-between items-center py-2">
                <span className="text-[11px] text-zinc-500 dark:text-slate-400">Gross Return</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  +${settledTradeReceipt.grossProfit.toFixed(2)} USD
                </span>
              </div>

              <div className="flex justify-between items-center py-2">
                <span className="text-[11px] text-zinc-500 dark:text-slate-400">
                  Commission ({settledTradeReceipt.commissionPct}%)
                </span>
                <span className="font-bold text-rose-500 tabular-nums">
                  -${settledTradeReceipt.commissionCut.toFixed(2)} USD
                </span>
              </div>

              <div className="flex justify-between items-center py-2">
                <span className="text-[11px] text-zinc-500 dark:text-slate-400">Execution Prices</span>
                <span className="text-[11px] font-medium tabular-nums text-zinc-700 dark:text-slate-300">
                  <span className="text-teal-500 font-bold">${settledTradeReceipt.entryPrice}</span>
                  <span className="mx-1 text-zinc-400">→</span>
                  <span className="text-emerald-500 font-bold">${settledTradeReceipt.exitPrice}</span>
                </span>
              </div>

              <div className="flex justify-between items-center pt-2">
                <span className="text-[11px] font-semibold text-zinc-900 dark:text-white">Trade Balance</span>
                <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  ${settledTradeReceipt.newBalance.toFixed(2)} USD
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 mt-3.5 pt-0.5">
              {settledTradeReceipt.leadObj && (
                <button
                  type="button"
                  onClick={() => {
                    const matchedTrade = userCopyTrades.find(
                      t => t.leadId === settledTradeReceipt.leadObj?.id || t.leadName === settledTradeReceipt.leadObj?.name
                    );
                    if (matchedTrade) {
                      setSelectedContractForDetail(matchedTrade);
                    }
                    setSettledTradeReceipt(null);
                  }}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                    isLightTheme 
                      ? 'bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border-zinc-200' 
                      : 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700'
                  }`}
                >
                  View Contract
                </button>
              )}
              <button
                type="button"
                onClick={() => setSettledTradeReceipt(null)}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer bg-emerald-500 hover:bg-emerald-600 text-white shadow-md shadow-emerald-500/20 active:scale-[0.99]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Expert Upgrade & Principal Rollover Modal */}
      {upgradeModalData && (
        <UpgradeRolloverModal
          isOpen={true}
          onClose={() => setUpgradeModalData(null)}
          oldContract={upgradeModalData.oldTrade}
          targetLead={upgradeModalData.targetLead}
          availableLeads={copyLeads}
          onSelectTargetLead={(lead) => {
            setUpgradeModalData({
              ...upgradeModalData,
              targetLead: lead
            });
          }}
          freeTradeBalance={getCopyTradeLockedAndFree().freeTransferrable}
          isLightTheme={isLightTheme}
          onConfirmUpgrade={handleConfirmExpertUpgrade}
          isSubmitting={isSubmittingUpgrade}
        />
      )}

    </div>
  );
}
