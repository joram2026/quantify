import {
  collection,
  doc,
  getDocs,
  setDoc,
  query,
  where,
  writeBatch,
  serverTimestamp,
  arrayUnion,
  increment,
  getFirestore,
} from 'firebase/firestore';
import { db, app } from '../firebase';
import {
  ActiveDepositBonus,
  ActiveDiscountVoucher,
  ActiveYieldBoost,
  PromoCode,
  PromoCodeRewardType,
  UserAccount,
} from '../types';
import {
  getActiveDiscountVouchers,
  mergeYieldBoost,
  roundCurrency,
} from './quantifyRewards';

export interface RedemptionResult {
  success: boolean;
  message: string;
  promoCode?: PromoCode;
  rewardType?: PromoCodeRewardType;
  rewardValue?: number;
  newBalance?: number;
  newYieldBoost?: ActiveYieldBoost;
  newActiveDiscountVouchers?: ActiveDiscountVoucher[];
  newPendingDepositBonus?: ActiveDepositBonus;
  createdTrialPackageName?: string;
}

/**
 * Returns a valid Firestore instance from the passed db, exported db, or app fallback
 */
function getTargetDb(customDb?: any) {
  if (customDb) return customDb;
  if (db) return db;
  try {
    if (app) return getFirestore(app);
  } catch (err) {
    console.warn('Could not acquire Firestore instance:', err);
  }
  return null;
}

/**
 * Seed initial Quantify-native starter promo codes if collection is empty
 */
export async function seedDefaultPromoCodesIfEmpty(customDb?: any): Promise<void> {
  try {
    const targetDb = getTargetDb(customDb);
    if (!targetDb) {
      console.warn('Firestore database is not initialized yet. Skipping promo code seeding.');
      return;
    }
    const promoCol = collection(targetDb, 'promo_codes');
    const snap = await getDocs(promoCol);
    if (snap.empty) {
      const defaults: Omit<PromoCode, 'id'>[] = [
        {
          code: 'WELCOME10',
          title: 'Welcome $10 Main Wallet Bonus',
          description: 'Instant $10.00 USD credited to your main wallet — ready for Quantify packages or withdrawal.',
          type: 'CASH_BONUS',
          rewardValue: 10,
          minDepositRequirement: 0,
          maxRedemptions: 500,
          redemptionCount: 0,
          claimedBy: [],
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        {
          code: 'QUANT20',
          title: '20% Off Next Quantify Package',
          description: 'Save 20% (up to $50) on your next Quantify contract activation at checkout.',
          type: 'PACKAGE_DISCOUNT',
          rewardValue: 20,
          discountMode: 'percent',
          minPackagePrice: 10,
          maxDiscountAmount: 50,
          minDepositRequirement: 0,
          maxRedemptions: 500,
          redemptionCount: 0,
          claimedBy: [],
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        {
          code: 'BOOST15',
          title: '+15% Quantify Yield Boost (7 Days)',
          description: 'Boosts every daily Quantify profit harvest by +15% across all active contracts for 7 days.',
          type: 'DAILY_YIELD_BOOST',
          rewardValue: 15,
          durationDays: 7,
          minDepositRequirement: 0,
          maxRedemptions: 1000,
          redemptionCount: 0,
          claimedBy: [],
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        {
          code: 'TRIAL5D',
          title: 'Free 5-Day Trial Quantify Contract',
          description: 'Instantly activates a free 5-day Quantify contract paying +$1.50 USD per daily harvest.',
          type: 'TRIAL_PACKAGE',
          rewardValue: 1.5,
          durationDays: 5,
          trialPackageName: 'Starter Trial Quantify',
          minDepositRequirement: 0,
          maxRedemptions: 500,
          redemptionCount: 0,
          claimedBy: [],
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      ];

      for (const item of defaults) {
        const newDocRef = doc(promoCol);
        await setDoc(newDocRef, { ...item, id: newDocRef.id });
      }
    }
  } catch (err) {
    console.error('Error seeding default promo codes:', err);
  }
}

/**
 * Validates and redeems a Quantify-native promo code for a given user.
 * Gracefully maps any legacy TRADE_CAPITAL / EXTRA_SIGNAL_PASS / PERCENT_DEPOSIT_BOOST codes
 * into Quantify-native rewards so pre-existing codes remain useful.
 */
export async function redeemPromoCode(
  rawCode: string,
  user: UserAccount,
  customDb?: any
): Promise<RedemptionResult> {
  const cleanCode = (rawCode || '').trim().toUpperCase();
  if (!cleanCode) {
    return { success: false, message: 'Please enter a valid promo code.' };
  }

  try {
    const targetDb = getTargetDb(customDb);
    if (!targetDb) {
      return {
        success: false,
        message: 'Database connection is temporarily unavailable. Please try again.',
      };
    }

    // 1. Fetch promo code by code string
    const promoCol = collection(targetDb, 'promo_codes');
    const q = query(promoCol, where('code', '==', cleanCode));
    const snap = await getDocs(q);

    if (snap.empty) {
      return { success: false, message: `Promo code "${cleanCode}" is invalid or does not exist.` };
    }

    const promoDoc = snap.docs[0];
    const promo = { id: promoDoc.id, ...promoDoc.data() } as PromoCode;

    // 2. Validate active status
    if (!promo.isActive) {
      return { success: false, message: `Promo code "${cleanCode}" is no longer active.` };
    }

    // 3. Validate expiration
    if (promo.expiresAt) {
      const expDate = promo.expiresAt?.toDate ? promo.expiresAt.toDate() : new Date(promo.expiresAt);
      if (expDate && !isNaN(expDate.getTime()) && expDate < new Date()) {
        return {
          success: false,
          message: `Promo code "${cleanCode}" expired on ${expDate.toLocaleDateString()}.`,
        };
      }
    }

    // 4. Validate max redemptions
    const currentClaims = promo.redemptionCount ?? promo.currentRedemptions ?? 0;
    if (promo.maxRedemptions && promo.maxRedemptions > 0 && currentClaims >= promo.maxRedemptions) {
      return {
        success: false,
        message: `Promo code "${cleanCode}" has reached its maximum global claim limit.`,
      };
    }

    // 5. Validate user has not already claimed this code
    const claimedList = promo.claimedBy || [];
    if (claimedList.includes(user.uid)) {
      return {
        success: false,
        message: `You have already claimed promo code "${cleanCode}". Each user can only redeem once.`,
      };
    }

    // 6. Check min deposit requirement if configured
    if (promo.minDepositRequirement && promo.minDepositRequirement > 0) {
      if (!user.hasMadeFirstDeposit) {
        return {
          success: false,
          message: `This promo code requires a minimum deposit of $${promo.minDepositRequirement}. Please make a deposit first to unlock.`,
        };
      }
    }

    // 7. Execute atomic redemption updates
    const batch = writeBatch(targetDb);
    const nowMs = Date.now();

    const promoRef = doc(targetDb, 'promo_codes', promo.id);
    batch.update(promoRef, {
      redemptionCount: increment(1),
      currentRedemptions: increment(1),
      claimedBy: arrayUnion(user.uid),
      updatedAt: serverTimestamp(),
    });

    const claimCol = collection(targetDb, 'user_voucher_claims');
    const newClaimRef = doc(claimCol);
    const userRef = doc(targetDb, 'users', user.uid);
    const userUpdates: Record<string, any> = {};

    let rewardText = '';
    let newBalance: number | undefined;
    let newYieldBoost: ActiveYieldBoost | undefined;
    let newActiveDiscountVouchers: ActiveDiscountVoucher[] | undefined;
    let newPendingDepositBonus: ActiveDepositBonus | undefined;
    let createdTrialPackageName: string | undefined;

    if (promo.type === 'CASH_BONUS' || promo.type === 'TRADE_CAPITAL') {
      // Both CASH_BONUS and any legacy TRADE_CAPITAL credit Main Wallet so funds work directly in Quantify
      const amount = roundCurrency(Number(promo.rewardValue) || 0);
      newBalance = roundCurrency((user.balance || 0) + amount);
      userUpdates.balance = increment(amount);
      userUpdates.usdtBalance = increment(amount);
      rewardText = `$${amount.toFixed(2)} USD added to Main Wallet`;

      const txCol = collection(targetDb, 'transactions');
      const newTxRef = doc(txCol);
      batch.set(newTxRef, {
        id: newTxRef.id,
        userId: user.uid,
        userEmail: user.email,
        title: 'Voucher Cash Bonus',
        type: 'voucher_reward',
        amount,
        coinSymbol: 'USDT',
        isCredit: true,
        status: 'APPROVED',
        network: 'SYSTEM VOUCHER',
        paymentMessage: `Promo Code Reward: ${promo.code} (${promo.title})`,
        evidence: `Voucher Code: ${promo.code}`,
        createdAt: serverTimestamp(),
      });
    } else if (promo.type === 'PACKAGE_DISCOUNT') {
      const mode: 'percent' | 'fixed' = promo.discountMode === 'fixed' ? 'fixed' : 'percent';
      const val = Number(promo.rewardValue) || 0;
      const newVoucher: ActiveDiscountVoucher = {
        id: newClaimRef.id,
        code: promo.code,
        title: promo.title || `${mode === 'fixed' ? `$${val}` : `${val}%`} Off Quantify Package`,
        discountMode: mode,
        value: val,
        minPackagePrice: Number(promo.minPackagePrice) || 0,
        maxDiscountAmount: Number(promo.maxDiscountAmount) || 0,
        claimedAt: new Date(nowMs).toISOString(),
        expiresAt: promo.expiresAt
          ? (promo.expiresAt?.toDate ? promo.expiresAt.toDate() : new Date(promo.expiresAt)).toISOString()
          : null,
      };

      const existingActive = getActiveDiscountVouchers(user.activeDiscountVouchers, nowMs);
      newActiveDiscountVouchers = [...existingActive, newVoucher];
      userUpdates.activeDiscountVouchers = newActiveDiscountVouchers;

      const labelStr = mode === 'fixed' ? `$${val.toFixed(2)} OFF` : `${val}% OFF`;
      const capStr =
        mode === 'percent' && promo.maxDiscountAmount && promo.maxDiscountAmount > 0
          ? ` (up to $${promo.maxDiscountAmount})`
          : '';
      rewardText = `${labelStr}${capStr} your next Quantify package — apply at checkout`;
    } else if (promo.type === 'DAILY_YIELD_BOOST' || promo.type === 'EXTRA_SIGNAL_PASS') {
      // Legacy EXTRA_SIGNAL_PASS (hours) seamlessly maps to a +10% Quantify Yield Boost
      const bonusPercent =
        promo.type === 'EXTRA_SIGNAL_PASS' ? 10 : Math.max(1, Number(promo.rewardValue) || 10);
      const durationDays =
        promo.type === 'EXTRA_SIGNAL_PASS'
          ? Math.max(1, Number(promo.rewardValue || 24) / 24)
          : Math.max(1, Number(promo.durationDays) || 7);

      newYieldBoost = mergeYieldBoost(
        user.quantifyYieldBoost,
        bonusPercent,
        durationDays,
        promo.code,
        promo.title,
        nowMs
      );
      userUpdates.quantifyYieldBoost = newYieldBoost;

      const expStr = new Date(newYieldBoost.expiresAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      });
      rewardText = `+${newYieldBoost.bonusPercent}% Daily Quantify Yield Boost active for ${durationDays}d (until ${expStr})`;
    } else if (promo.type === 'TRIAL_PACKAGE') {
      const dailyProfit = roundCurrency(Math.max(0.1, Number(promo.rewardValue) || 1));
      const durationDays = Math.max(1, Math.round(Number(promo.durationDays) || 5));
      const pkgName = (promo.trialPackageName || promo.title || `${promo.code} Trial Package`).trim();
      createdTrialPackageName = pkgName;

      const userPkgRef = doc(collection(targetDb, 'user_packages'));
      batch.set(userPkgRef, {
        userId: user.uid,
        userEmail: user.email || '',
        packageId: `trial_${promo.id}`,
        packageName: pkgName,
        price: 0,
        dailyProfit,
        durationDays,
        badge: 'TRIAL VOUCHER',
        isTrial: true,
        voucherCode: promo.code,
        daysQuantified: 0,
        totalProfitClaimed: 0,
        lastQuantifiedDate: '',
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const txCol = collection(targetDb, 'transactions');
      const newTxRef = doc(txCol);
      batch.set(newTxRef, {
        id: newTxRef.id,
        userId: user.uid,
        userEmail: user.email,
        title: `Trial Quantify Activated: ${pkgName}`,
        type: 'voucher_reward',
        amount: 0,
        coinSymbol: 'USDT',
        isCredit: true,
        status: 'APPROVED',
        network: 'QUANTIFY TRIAL',
        paymentMessage: `Activated free ${durationDays}-day trial package "${pkgName}" (+$${dailyProfit.toFixed(2)}/day) via code ${promo.code}.`,
        evidence: `Voucher Code: ${promo.code}`,
        createdAt: serverTimestamp(),
      });

      rewardText = `Activated "${pkgName}" (+$${dailyProfit.toFixed(2)}/day for ${durationDays} days)`;
    } else if (promo.type === 'DEPOSIT_BONUS' || promo.type === 'PERCENT_DEPOSIT_BOOST') {
      const bonusPercent = Math.max(1, Number(promo.rewardValue) || 10);
      newPendingDepositBonus = {
        id: newClaimRef.id,
        code: promo.code,
        title: promo.title || `+${bonusPercent}% Next Deposit Match`,
        bonusPercent,
        minDepositAmount: Number(promo.minDepositRequirement) || 0,
        maxBonusAmount: Number(promo.maxDiscountAmount) || 0,
        claimedAt: new Date(nowMs).toISOString(),
        expiresAt: promo.expiresAt
          ? (promo.expiresAt?.toDate ? promo.expiresAt.toDate() : new Date(promo.expiresAt)).toISOString()
          : null,
      };
      userUpdates.pendingDepositBonus = newPendingDepositBonus;
      const capStr =
        promo.maxDiscountAmount && promo.maxDiscountAmount > 0
          ? ` (up to $${promo.maxDiscountAmount})`
          : '';
      rewardText = `+${bonusPercent}% bonus match armed for your next approved deposit${capStr}`;
    } else {
      rewardText = `${promo.title} activated successfully`;
    }

    if (Object.keys(userUpdates).length > 0) {
      batch.update(userRef, userUpdates);
    }

    batch.set(newClaimRef, {
      id: newClaimRef.id,
      userId: user.uid,
      userEmail: user.email,
      promoCodeId: promo.id,
      code: promo.code,
      title: promo.title,
      type: promo.type,
      rewardValue: promo.rewardValue,
      durationDays: promo.durationDays ?? null,
      discountMode: promo.discountMode ?? null,
      rewardText,
      claimedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      success: true,
      message: `Redeemed "${promo.code}": ${rewardText}.`,
      promoCode: promo,
      rewardType: promo.type,
      rewardValue: promo.rewardValue,
      newBalance,
      newYieldBoost,
      newActiveDiscountVouchers,
      newPendingDepositBonus,
      createdTrialPackageName,
    };
  } catch (err: any) {
    console.error('Error redeeming promo code:', err);
    return {
      success: false,
      message: 'Failed to redeem promo code: ' + (err.message || 'Unknown error occurred.'),
    };
  }
}
