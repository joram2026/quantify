import { collection, getDocs, writeBatch, doc, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { CryptoNetwork, P2PMerchant, CryptoPrice } from './types';

export const DEFAULT_NETWORKS: CryptoNetwork[] = [
  {
    id: 'usdt',
    tokenName: 'Tether (USDT)',
    networks: ['BEP20'],
    addresses: {
      'BEP20': '0x126f67836EEA5760D599b158faA3A4510755bafD',
    },
    minWithdrawalUSD: 42,
    minDepositUSD: 5
  },
  {
    id: 'usdc',
    tokenName: 'USD Coin (USDC)',
    networks: ['BEP20'],
    addresses: {
      'BEP20': '0x126f67836EEA5760D599b158faA3A4510755bafD',
    },
    minWithdrawalUSD: 40,
    minDepositUSD: 5
  }
];

export const DEFAULT_MERCHANTS: P2PMerchant[] = [
  {
    id: 'alpha-trades',
    name: 'Alpha P2P (M-Pesa)',
    paymentNumber: '+254 712 345 678',
    rating: 4.9,
    providers: ['M-Pesa', 'Airtel Money'],
    rate: 135.0, // 1 USD = 135 KES
    type: 'both',
    minLimit: 500,
    maxLimit: 500000
  },
  {
    id: 'uganda-escrow',
    name: 'Elgon Swift P2P',
    paymentNumber: '+256 782 111 222',
    rating: 4.8,
    providers: ['MTN Mobile Money', 'Airtel Money'],
    rate: 3750.0, // 1 USD = 3750 UGX
    type: 'both',
    minLimit: 10000,
    maxLimit: 10000000
  },
  {
    id: 'safaricom-pro',
    name: 'Safaricom Direct Merchant',
    paymentNumber: '+254 798 765 432',
    rating: 4.95,
    providers: ['M-Pesa'],
    rate: 134.50,
    type: 'both',
    minLimit: 1000,
    maxLimit: 300000
  }
];

const DEFAULT_CRYPTO_PRICES: CryptoPrice[] = [
  { name: 'Tether', symbol: 'USDT', price: 1.00, change24h: 0.01, investmentRate: 2.5, winRate: 99.2 },
  { name: 'USD Coin', symbol: 'USDC', price: 1.00, change24h: -0.02, investmentRate: 2.5, winRate: 99.1 },
  { name: 'Bitcoin', symbol: 'BTC', price: 94250.30, change24h: 3.45, investmentRate: 3.5, winRate: 97.8 },
  { name: 'Ethereum', symbol: 'ETH', price: 3480.12, change24h: 1.82, investmentRate: 4.0, winRate: 96.5 },
  { name: 'XRP', symbol: 'XRP', price: 2.54, change24h: 4.12, investmentRate: 3.0, winRate: 94.5 },
  { name: 'World Coin', symbol: 'WLD', price: 2.80, change24h: -1.25, investmentRate: 5.0, winRate: 93.8 },
  { name: 'Tron', symbol: 'TRX', price: 0.22, change24h: 0.45, investmentRate: 3.5, winRate: 95.2 },
  { name: 'DOGE Coin', symbol: 'DOGE', price: 0.38, change24h: 2.15, investmentRate: 7.0, winRate: 92.4 },
  { name: 'Solana', symbol: 'SOL', price: 184.45, change24h: -2.15, investmentRate: 6.0, winRate: 95.8 },
  { name: 'Binance Coin', symbol: 'BNB', price: 592.20, change24h: 0.95, investmentRate: 4.5, winRate: 96.2 }
];

export async function seedFirestoreIfNeeded() {
  try {
    // Seed Networks
    const networksCol = collection(db, 'crypto_networks');
    const networksSnap = await getDocs(networksCol);
    if (networksSnap.empty) {
      const batch = writeBatch(db);
      DEFAULT_NETWORKS.forEach((net) => {
        const docRef = doc(db, 'crypto_networks', net.id.toLowerCase());
        batch.set(docRef, {
          ...net,
          id: net.id.toLowerCase(),
          minWithdrawalUSD: typeof net.minWithdrawalUSD === 'number' ? net.minWithdrawalUSD : 10,
          minDepositUSD: typeof net.minDepositUSD === 'number' ? net.minDepositUSD : 5
        });
      });
      await batch.commit();
      console.log('Successfully seeded crypto_networks');
    }

    // Seed Merchants
    const merchantsCol = collection(db, 'p2p_merchants');
    const merchantsSnap = await getDocs(merchantsCol);
    if (merchantsSnap.empty) {
      const batch = writeBatch(db);
      DEFAULT_MERCHANTS.forEach((merch) => {
        const docRef = doc(db, 'p2p_merchants', merch.id);
        batch.set(docRef, merch);
      });
      await batch.commit();
      console.log('Successfully seeded p2p_merchants');
    }

    // Seed Crypto Prices
    const pricesCol = collection(db, 'crypto_prices');
    const pricesSnap = await getDocs(pricesCol);
    if (pricesSnap.empty) {
      const batch = writeBatch(db);
      DEFAULT_CRYPTO_PRICES.forEach((cp) => {
        const docRef = doc(db, 'crypto_prices', cp.symbol);
        batch.set(docRef, cp);
      });
      await batch.commit();
      console.log('Successfully seeded crypto_prices');
    }

    // Seed Withdrawal Config if missing
    const withDocRef = doc(db, 'settings', 'withdrawal_config');
    const withSnap = await getDocs(collection(db, 'settings'));
    const hasWithDoc = withSnap.docs.some(d => d.id === 'withdrawal_config');
    if (!hasWithDoc) {
      await setDoc(withDocRef, {
        standardFeePercent: 20,
        minWithdrawalUSD: 10,
        customNotice: '',
        enableEarlyWithdrawalFee: false,
        activeContractFeePercent: 20,
        autoEnforceContractWarning: false
      });
      console.log('Successfully seeded settings/withdrawal_config');
    }

    // Seed Quantify Unlock Time Settings (2:00 PM EAT)
    const quantifyDocRef = doc(db, 'settings', 'quantify');
    const hasQuantifyDoc = withSnap.docs.some(d => d.id === 'quantify');
    if (!hasQuantifyDoc) {
      await setDoc(quantifyDocRef, {
        unlockHour: 14, // 2:00 PM
        unlockMinute: 0,
        timezone: 'Africa/Nairobi',
        timezoneLabel: 'EAT (East Africa Time)',
        updatedAt: new Date()
      });
      console.log('Successfully seeded settings/quantify');
    }

    // Seed Initial Investment Packages (including KAL: $10, $2/day, 30 days)
    const packagesCol = collection(db, 'investment_packages');
    const packagesSnap = await getDocs(packagesCol);
    if (packagesSnap.empty) {
      const defaultPackages = [
        {
          id: 'kal',
          name: 'KAL',
          price: 10,
          dailyProfit: 2,
          durationDays: 30,
          badge: 'STARTER',
          description: 'High-frequency algorithmic quantify package with 2.00 USD guaranteed daily return.',
          color: 'from-emerald-500 to-teal-500',
          active: true,
          order: 1
        },
        {
          id: 'vip-1',
          name: 'VIP 1',
          price: 50,
          dailyProfit: 6.5,
          durationDays: 30,
          badge: 'POPULAR',
          description: 'Algorithmic liquidity arbitrage strategy delivering 6.50 USD daily quantify yield.',
          color: 'from-blue-500 to-indigo-500',
          active: true,
          order: 2
        },
        {
          id: 'vip-2',
          name: 'VIP 2',
          price: 150,
          dailyProfit: 22.5,
          durationDays: 45,
          badge: 'HIGH YIELD',
          description: 'Multi-asset quant allocation yielding 22.50 USD daily returns upon 2:00 PM quantification.',
          color: 'from-amber-500 to-orange-500',
          active: true,
          order: 3
        },
        {
          id: 'institutional',
          name: 'INSTITUTIONAL',
          price: 500,
          dailyProfit: 85,
          durationDays: 60,
          badge: 'MAX RETURNS',
          description: 'Elite market making capital deployment generating 85.00 USD daily quantify yield.',
          color: 'from-purple-500 to-pink-500',
          active: true,
          order: 4
        }
      ];

      const batch = writeBatch(db);
      defaultPackages.forEach((pkg) => {
        const docRef = doc(db, 'investment_packages', pkg.id);
        batch.set(docRef, { ...pkg, createdAt: new Date() });
      });
      await batch.commit();
      console.log('Successfully seeded investment_packages (KAL, VIP 1, VIP 2, INSTITUTIONAL)');
    }
  } catch (error) {
    console.error('Error seeding Firestore starter data:', error);
  }
}
