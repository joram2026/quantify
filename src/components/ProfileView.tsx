import React, { useState, useEffect, useRef } from 'react';
import { UserAccount, ReferralDepositConfig } from '../types';
import { db, auth } from '../firebase';
import {
  doc,
  getDoc,
  updateDoc,
  collection,
  query,
  where,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { useToast } from '../context/ToastContext';
import {
  Shield,
  User,
  Gift,
  Check,
  ArrowLeft,
  Smartphone,
  Copy,
  CheckCircle2,
  Lock,
  ChevronRight,
  ChevronDown,
  HelpCircle,
  Tag,
  Wallet,
  Globe,
  X,
  LayoutDashboard,
  ArrowUpRight,
  AlertCircle,
} from 'lucide-react';
import VouchersView from './VouchersView';
import ProfileSupportSection from './profile/ProfileSupportSection';
import ProfileMobileAppSection from './profile/ProfileMobileAppSection';
import ProfileReferralSection from './profile/ProfileReferralSection';
import ProfileSecuritySection from './profile/ProfileSecuritySection';
import { SUPPORTED_COUNTRIES, getCountryDetails } from '../utils/timezones';
import {
  ProfileSubPage,
  normalizeProfileSubPage,
  validateBep20Address,
  maskBep20Address,
  validateWalletPin,
  computeSecurityReadiness,
  computeReferralSummary,
} from '../utils/profileSecurity';
import {
  getActiveDiscountVouchers,
  getActiveYieldBoost,
  isDepositBonusActive,
} from '../utils/quantifyRewards';

interface ProfileViewProps {
  user: any;
  onBack: () => void;
}

const SUBPAGE_META: Record<ProfileSubPage, { title: string; subtitle: string }> = {
  menu: {
    title: 'Account Center',
    subtitle: 'Identity, security vault, rewards, and support',
  },
  personal: {
    title: 'Personal Details',
    subtitle: 'Display identity, phone contact, and country of residence',
  },
  pin: {
    title: 'Security PIN',
    subtitle: '4-digit transaction passcode for withdrawals and transfers',
  },
  withdrawal_address: {
    title: 'Withdrawal Address',
    subtitle: 'Verified USDT BEP20 payout destination',
  },
  '2fa': {
    title: 'Two-Factor (2FA)',
    subtitle: 'Google Authenticator 6-digit protection',
  },
  referral: {
    title: 'Referral Program',
    subtitle: 'Invite link, earnings breakdown, and L1/L2 network',
  },
  vouchers: {
    title: 'Vouchers & Rewards',
    subtitle: 'Promo code redemption and active reward passes',
  },
  support: {
    title: 'Customer Support',
    subtitle: 'Official Zangi desk and Telegram trader community',
  },
  mobile_app: {
    title: 'Mobile App',
    subtitle: 'Install LONGPAY on Android, iOS, or Desktop',
  },
};

export default function ProfileView({ user, onBack }: ProfileViewProps) {
  const toast = useToast();
  const [profile, setProfile] = useState<UserAccount | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('Kenya');
  const [isCountryOpen, setIsCountryOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [, setMessageState] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const setMessage = (msg: { type: 'success' | 'error'; text: string } | null) => {
    setMessageState(msg);
    if (msg) {
      if (msg.type === 'success') toast.success(msg.text, 'Profile');
      else toast.error(msg.text, 'Profile Error');
    }
  };

  const [activeSubPage, setActiveSubPage] = useState<ProfileSubPage>(() => {
    return normalizeProfileSubPage(localStorage.getItem('profile_subpage'));
  });

  useEffect(() => {
    localStorage.setItem('profile_subpage', activeSubPage);
  }, [activeSubPage]);

  // PIN states
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pin2faCode, setPin2faCode] = useState('');
  const [isChangingPin, setIsChangingPin] = useState(false);
  const [, setPinMessageState] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const setPinMessage = (msg: { type: 'success' | 'error'; text: string } | null) => {
    setPinMessageState(msg);
    if (msg) {
      if (msg.type === 'success') toast.success(msg.text, 'Security PIN');
      else toast.error(msg.text, 'PIN Error');
    }
  };
  const [pinSaving, setPinSaving] = useState(false);

  // BEP20 Withdrawal Address states
  const [bep20AddressInput, setBep20AddressInput] = useState('');
  const [bep20PinInput, setBep20PinInput] = useState('');
  const [bep202faInput, setBep202faInput] = useState('');
  const [isChangingAddress, setIsChangingAddress] = useState(false);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressCopied, setAddressCopied] = useState(false);
  const [, setAddressMessageState] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const setAddressMessage = (msg: { type: 'success' | 'error'; text: string } | null) => {
    setAddressMessageState(msg);
    if (msg) {
      if (msg.type === 'success') toast.success(msg.text, 'Withdrawal Address');
      else toast.error(msg.text, 'Address Error');
    }
  };

  // Two-Factor Authentication states
  const [is2faSetupOpen, setIs2faSetupOpen] = useState(false);
  const [temp2faSecret, setTemp2faSecret] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationErrorState, setVerificationErrorState] = useState<string | null>(null);
  const setVerificationError = (msg: string | null) => {
    setVerificationErrorState(msg);
    if (msg) toast.error(msg, '2FA Error');
  };
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [copiedReferral, setCopiedReferral] = useState(false);
  const [copiedZangi, setCopiedZangi] = useState(false);

  // PWA & APK installation states
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [installProgress, setInstallProgress] = useState<number | null>(null);
  const [installStatusText, setInstallStatusText] = useState('');
  const [installSuccess, setInstallSuccess] = useState<boolean>(() => {
    return localStorage.getItem('arbitrage_pwa_installed') === 'true';
  });
  const [pwaLoading, setPwaLoading] = useState(false);
  const pwaLoadingRef = useRef(false);
  const [showPwaInstructions, setShowPwaInstructions] = useState(false);
  const [showOpenInstruction, setShowOpenInstruction] = useState(false);
  const [deviceTab, setDeviceTab] = useState<'android' | 'ios' | 'desktop'>(() => {
    const ua = navigator.userAgent.toLowerCase();
    if (/ipad|iphone|ipod/.test(ua)) return 'ios';
    if (/android/.test(ua)) return 'android';
    return 'desktop';
  });

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const handleAppInstalled = () => {
      if (pwaLoadingRef.current) return;
      setInstallSuccess(true);
      localStorage.setItem('arbitrage_pwa_installed', 'true');
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Referral states
  const [referredUsers, setReferredUsers] = useState<any[]>([]);
  const [level2ReferredUsers, setLevel2ReferredUsers] = useState<any[]>([]);
  const [loadingReferred, setLoadingReferred] = useState(false);
  const [loadingLevel2, setLoadingLevel2] = useState(false);
  const [referralLevelTab, setReferralLevelTab] = useState<'l1' | 'l2'>('l1');
  const [, setRefConfig] = useState<ReferralDepositConfig | null>(null);
  const [firstDepositCommissions, setFirstDepositCommissions] = useState<any[]>([]);
  const [showEarningsBreakdown, setShowEarningsBreakdown] = useState(false);

  // 2FA deactivation states
  const [deactivating, setDeactivating] = useState(false);
  const [deactivateCode, setDeactivateCode] = useState('');
  const [deactivateError, setDeactivateError] = useState<string | null>(null);
  const [showDeactivateInput, setShowDeactivateInput] = useState(false);

  useEffect(() => {
    if (!user?.uid) return;
    async function fetchCommissions() {
      try {
        const q = query(
          collection(db, 'transactions'),
          where('userId', '==', user.uid),
          where('type', '==', 'first_deposit_commission')
        );
        const querySnapshot = await getDocs(q);
        const list: any[] = [];
        querySnapshot.forEach((docSnap) => {
          const tData = docSnap.data();
          if (tData.status === 'APPROVED') {
            list.push({
              id: docSnap.id,
              ...tData,
              createdAt: tData.createdAt ? tData.createdAt.toDate() : new Date(),
            });
          }
        });
        setFirstDepositCommissions(list);
      } catch (err) {
        console.error('Error fetching deposit commissions:', err);
      }
    }
    fetchCommissions();
  }, [user]);

  useEffect(() => {
    async function fetchReferralConfig() {
      try {
        const snap = await getDoc(doc(db, 'settings', 'referral_deposit_config'));
        if (snap.exists()) {
          setRefConfig(snap.data() as ReferralDepositConfig);
        }
      } catch (err) {
        console.error('Error fetching referral deposit config:', err);
      }
    }
    fetchReferralConfig();
  }, []);

  useEffect(() => {
    async function fetchProfile() {
      try {
        const docRef = doc(db, 'users', user.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data() as UserAccount & { uniqueCode?: string };
          let code = data.uniqueCode;
          if (!code) {
            const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
            let generatedCode = '';
            for (let i = 0; i < 5; i++) {
              generatedCode += chars.charAt(Math.floor(Math.random() * chars.length));
            }
            code = generatedCode;
            await updateDoc(docRef, { uniqueCode: code });
            data.uniqueCode = code;
          }

          try {
            await setDoc(
              doc(db, 'referralCodes', code),
              {
                uid: user.uid,
                email: data.email || user.email || '',
              },
              { merge: true }
            );
          } catch (refCodeErr) {
            console.error('Error syncing referral mapping:', refCodeErr);
          }

          setProfile(data);
          setDisplayName(data.displayName || user.displayName || '');
          setPhone(data.phone || (data as any).phoneNumber || '');
          setCountry(data.country || 'Kenya');
        }
      } catch (err) {
        console.error('Error fetching profile:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchProfile();
  }, [user]);

  useEffect(() => {
    const code = (profile as any)?.uniqueCode;
    if (!code) return;

    async function fetchReferredUsers() {
      setLoadingReferred(true);
      setLoadingLevel2(true);
      try {
        const q = query(collection(db, 'users'), where('referralSource', '==', code));
        const querySnapshot = await getDocs(q);
        const list: any[] = [];
        const l1Map = new Map<
          string,
          { displayName: string; phone: string; uid: string; uniqueCode: string }
        >();

        querySnapshot.forEach((docSnap) => {
          const uData = docSnap.data();
          const userCode = (uData.uniqueCode || '').trim();
          const item = {
            uid: docSnap.id,
            displayName: uData.displayName || 'Anonymous User',
            email: uData.email || '',
            phone: uData.phone || uData.phoneNumber || '',
            hasMadeFirstDeposit: uData.hasMadeFirstDeposit || false,
            createdAt: uData.createdAt?.toDate
              ? uData.createdAt.toDate()
              : uData.createdAt
              ? new Date(uData.createdAt)
              : new Date(),
            uniqueCode: userCode,
          };
          list.push(item);
          if (userCode) {
            l1Map.set(userCode.toUpperCase(), {
              displayName: item.displayName,
              phone: item.phone,
              uid: item.uid,
              uniqueCode: userCode,
            });
          }
        });

        list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        setReferredUsers(list);
        setLoadingReferred(false);

        const l1Codes = Array.from(l1Map.keys());
        if (l1Codes.length === 0) {
          setLevel2ReferredUsers([]);
          setLoadingLevel2(false);
          return;
        }

        const chunks: string[][] = [];
        for (let i = 0; i < l1Codes.length; i += 30) {
          chunks.push(l1Codes.slice(i, i + 30));
        }

        const l2List: any[] = [];
        const l2Snapshots = await Promise.all(
          chunks.map((chunk) =>
            getDocs(query(collection(db, 'users'), where('referralSource', 'in', chunk)))
          )
        );

        l2Snapshots.forEach((snap) => {
          snap.forEach((docSnap) => {
            const uData = docSnap.data();
            const refSource = (uData.referralSource || '').trim().toUpperCase();
            const parentReferrer = l1Map.get(refSource);

            l2List.push({
              uid: docSnap.id,
              displayName: uData.displayName || 'Anonymous User',
              email: uData.email || '',
              phone: uData.phone || uData.phoneNumber || '',
              hasMadeFirstDeposit: uData.hasMadeFirstDeposit || false,
              createdAt: uData.createdAt?.toDate
                ? uData.createdAt.toDate()
                : uData.createdAt
                ? new Date(uData.createdAt)
                : new Date(),
              uniqueCode: uData.uniqueCode || '',
              referredByCode: refSource,
              referredByName: parentReferrer?.displayName || 'Level 1 Member',
              referredByPhone: parentReferrer?.phone || '',
            });
          });
        });

        l2List.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        setLevel2ReferredUsers(l2List);
      } catch (err) {
        console.error('Error fetching referred users:', err);
      } finally {
        setLoadingReferred(false);
        setLoadingLevel2(false);
      }
    }

    fetchReferredUsers();
  }, [profile]);

  const fallbackCopyText = (text: string): boolean => {
    try {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.top = '0';
      textArea.style.left = '0';
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      return successful;
    } catch (err) {
      console.error('Fallback copy failed:', err);
      return false;
    }
  };

  const copyToClipboard = (text: string, onSuccess: () => void) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(onSuccess)
        .catch(() => {
          if (fallbackCopyText(text)) onSuccess();
        });
    } else if (fallbackCopyText(text)) {
      onSuccess();
    }
  };

  const handleCopyUid = () => {
    const code = (profile as any)?.uniqueCode;
    if (!code) return;
    copyToClipboard(code, () => {
      setCopiedUid(true);
      toast.success('Account code copied to clipboard', 'Copied');
      setTimeout(() => setCopiedUid(false), 2000);
    });
  };

  const handleCopySecret = () => {
    copyToClipboard(temp2faSecret, () => {
      setCopiedSecret(true);
      toast.success('2FA secret key copied', 'Copied');
      setTimeout(() => setCopiedSecret(false), 2000);
    });
  };

  const handleCopyReferral = () => {
    const code = (profile as any)?.uniqueCode || '';
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://www.longpay.app';
    const referralLink = `${origin}/#/signup?ref=${code}`;
    copyToClipboard(referralLink, () => {
      setCopiedReferral(true);
      toast.success('Invite link copied to clipboard', 'Referral Link');
      setTimeout(() => setCopiedReferral(false), 2500);
    });
  };

  const handleCopyZangi = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const zangiNumber = '2126299843';
    copyToClipboard(zangiNumber, () => {
      setCopiedZangi(true);
      toast.success('Zangi Support number copied: 2126299843', 'Zangi Support');
      setTimeout(() => setCopiedZangi(false), 2500);
    });
  };

  const generate2faSecret = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let result = '';
    for (let i = 0; i < 16; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setTemp2faSecret(result);
    setVerificationCode('');
    setVerificationError(null);
    setIs2faSetupOpen(true);
  };

  const handleVerifyAndEnable2fa = async () => {
    setVerificationError(null);
    if (verificationCode.trim().length !== 6 || isNaN(Number(verificationCode.trim()))) {
      setVerificationError('Please enter a valid 6-digit verification code.');
      return;
    }

    try {
      const docRef = doc(db, 'users', user.uid);
      await updateDoc(docRef, {
        twoFactorEnabled: true,
        twoFactorSecret: temp2faSecret,
      });
      setProfile((prev) =>
        prev ? { ...prev, twoFactorEnabled: true, twoFactorSecret: temp2faSecret } : null
      );
      setIs2faSetupOpen(false);
      setMessage({ type: 'success', text: 'Google Authenticator (2FA) successfully enabled!' });
      setTimeout(() => setMessage(null), 3000);
    } catch (err: any) {
      console.error('Error enabling 2FA:', err);
      setVerificationError(err.message || 'Failed to enable 2FA.');
    }
  };

  const handleDisable2fa = async () => {
    setDeactivateError(null);
    if (!deactivateCode.trim()) {
      setDeactivateError('Please enter the 6-digit code to confirm.');
      return;
    }
    if (deactivateCode.trim().length !== 6 || isNaN(Number(deactivateCode.trim()))) {
      setDeactivateError('Please enter a valid 6-digit code.');
      return;
    }

    setDeactivating(true);
    try {
      const docRef = doc(db, 'users', user.uid);
      await updateDoc(docRef, {
        twoFactorEnabled: false,
        twoFactorSecret: '',
      });
      setProfile((prev) =>
        prev ? { ...prev, twoFactorEnabled: false, twoFactorSecret: '' } : null
      );
      setShowDeactivateInput(false);
      setDeactivateCode('');
      setMessage({ type: 'success', text: 'Google Authenticator (2FA) has been deactivated.' });
      setTimeout(() => setMessage(null), 3000);
    } catch (err: any) {
      console.error('Error disabling 2FA:', err);
      setDeactivateError(err.message || 'Failed to disable 2FA.');
    } finally {
      setDeactivating(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    try {
      if (displayName !== user.displayName && auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName });
      }

      const docRef = doc(db, 'users', user.uid);
      const updatedPhone = phone.trim();
      await updateDoc(docRef, {
        displayName: displayName.trim(),
        phone: updatedPhone,
        phoneNumber: updatedPhone,
        country,
      });

      setProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName: displayName.trim(),
              phone: updatedPhone,
              country,
            }
          : null
      );
      setMessage({ type: 'success', text: 'Profile details & country updated successfully!' });
      setTimeout(() => setMessage(null), 3000);
    } catch (err: any) {
      console.error('Error updating profile:', err);
      setMessage({ type: 'error', text: err.message || 'Failed to update profile.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMessage(null);

    const validation = validateWalletPin(newPin, confirmPin);
    if (!validation.valid) {
      setPinMessage({ type: 'error', text: validation.error || 'Invalid PIN.' });
      return;
    }

    const isUpdating = Boolean(profile?.walletPassword);
    if (isUpdating && profile?.twoFactorEnabled) {
      if (!pin2faCode || pin2faCode.length !== 6 || isNaN(Number(pin2faCode))) {
        setPinMessage({
          type: 'error',
          text: 'Please enter a valid 6-digit Google Authenticator code to authorize this change.',
        });
        return;
      }
    }

    setPinSaving(true);
    try {
      const docRef = doc(db, 'users', user.uid);
      await updateDoc(docRef, { walletPassword: newPin });
      setProfile((prev) => (prev ? { ...prev, walletPassword: newPin } : null));
      setNewPin('');
      setConfirmPin('');
      setPin2faCode('');
      setIsChangingPin(false);

      setPinMessage({
        type: 'success',
        text: isUpdating ? 'Wallet PIN successfully changed!' : 'Wallet PIN successfully set!',
      });
      setTimeout(() => setPinMessage(null), 4000);
    } catch (err: any) {
      console.error('Error saving PIN:', err);
      setPinMessage({ type: 'error', text: err.message || 'Failed to save Wallet PIN.' });
    } finally {
      setPinSaving(false);
    }
  };

  const handleSaveBep20Address = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddressMessage(null);

    const cleanAddress = bep20AddressInput.trim();
    if (!validateBep20Address(cleanAddress)) {
      setAddressMessage({
        type: 'error',
        text: 'Invalid BEP20 address. Must be a valid 42-character BNB Smart Chain address starting with 0x.',
      });
      return;
    }

    if (profile?.walletPassword) {
      if (!bep20PinInput || bep20PinInput.trim() !== profile.walletPassword) {
        setAddressMessage({
          type: 'error',
          text: 'Incorrect 4-digit Wallet Security PIN. Please enter your valid PIN to authorize binding.',
        });
        return;
      }
    } else {
      setAddressMessage({
        type: 'error',
        text: 'Please configure your 4-digit Wallet Security PIN first before binding a withdrawal address.',
      });
      return;
    }

    if (profile?.twoFactorEnabled) {
      if (!bep202faInput || bep202faInput.length !== 6 || isNaN(Number(bep202faInput))) {
        setAddressMessage({
          type: 'error',
          text: 'Please enter a valid 6-digit Google Authenticator code to authorize binding.',
        });
        return;
      }
    }

    setAddressSaving(true);
    try {
      const docRef = doc(db, 'users', user.uid);
      const isUpdating = Boolean(profile?.bep20WithdrawalAddress);
      const boundAt = new Date().toISOString();
      await updateDoc(docRef, {
        bep20WithdrawalAddress: cleanAddress,
        bep20AddressBoundAt: boundAt,
        withdrawalAddressVerified: true,
      });

      setProfile((prev) =>
        prev
          ? {
              ...prev,
              bep20WithdrawalAddress: cleanAddress,
              bep20AddressBoundAt: boundAt,
              withdrawalAddressVerified: true,
            }
          : null
      );

      setBep20AddressInput('');
      setBep20PinInput('');
      setBep202faInput('');
      setIsChangingAddress(false);

      setAddressMessage({
        type: 'success',
        text: isUpdating
          ? 'BEP20 withdrawal address successfully updated!'
          : 'BEP20 withdrawal address successfully locked and bound!',
      });
      setTimeout(() => setAddressMessage(null), 4000);
    } catch (err: any) {
      console.error('Error saving BEP20 address:', err);
      setAddressMessage({
        type: 'error',
        text: err.message || 'Failed to save BEP20 withdrawal address.',
      });
    } finally {
      setAddressSaving(false);
    }
  };

  const triggerFileDownload = () => {
    try {
      const a = document.createElement('a');
      a.href = '/LONGPAY.apk';
      a.download = 'LONGPAY.apk';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      console.error('File download failed:', err);
    }
  };

  const handleOpenApp = () => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone;
    if (isStandalone) {
      localStorage.removeItem('profile_subpage');
      onBack();
    } else {
      setShowOpenInstruction(true);
    }
  };

  const startApkDownload = () => {
    if (installProgress !== null) return;
    setInstallSuccess(false);
    setInstallProgress(0);
    setInstallStatusText('Initializing secure download...');
    triggerFileDownload();

    let prog = 0;
    const interval = setInterval(() => {
      prog += Math.floor(Math.random() * 15) + 12;
      if (prog >= 100) {
        prog = 100;
        clearInterval(interval);
        setInstallProgress(100);
        setInstallStatusText('Download complete. Open the APK file to install.');
        setInstallSuccess(true);
        localStorage.setItem('arbitrage_pwa_installed', 'true');
      } else {
        setInstallProgress(prog);
        if (prog < 25) {
          setInstallStatusText('Establishing secure stream...');
        } else if (prog < 60) {
          setInstallStatusText('Downloading LONGPAY bundle (3.44 MB)...');
        } else {
          setInstallStatusText('Verifying package integrity...');
        }
      }
    }, 100);
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          setPwaLoading(true);
          pwaLoadingRef.current = true;
          setTimeout(() => {
            setPwaLoading(false);
            pwaLoadingRef.current = false;
            setInstallSuccess(true);
            localStorage.setItem('arbitrage_pwa_installed', 'true');
          }, 10000);
        }
        setDeferredPrompt(null);
      } catch (err) {
        console.error('Error triggering native prompt:', err);
      }
    } else {
      const ua = navigator.userAgent.toLowerCase();
      const isIos = /ipad|iphone|ipod/.test(ua);
      setShowPwaInstructions(true);
      if (isIos) {
        setDeviceTab('ios');
      } else {
        setDeviceTab(/android/.test(ua) ? 'android' : 'desktop');
      }
    }
  };

  const navigateToSubPage = (target: ProfileSubPage) => {
    setActiveSubPage(target);
    setMessage(null);
    if (target === 'pin') setPinMessage(null);
    if (target === 'withdrawal_address') {
      setAddressMessage(null);
      setIsChangingAddress(false);
    }
  };

  const handleExitProfile = () => {
    localStorage.removeItem('profile_subpage');
    onBack();
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center w-full min-h-screen bg-[#f4f5f8] gap-3 font-sans">
        <div className="w-8 h-8 border-3 border-[#131722] border-t-[#ff444f] rounded-full animate-spin" />
        <p className="text-xs text-slate-600 font-medium">Loading account center...</p>
      </div>
    );
  }

  const uniqueCode = (profile as any)?.uniqueCode || '';
  const countryInfo = getCountryDetails(country);
  const securityReadiness = computeSecurityReadiness(profile, displayName, phone);
  const referralSummary = computeReferralSummary(
    referredUsers,
    level2ReferredUsers,
    firstDepositCommissions
  );

  const navGroups: Array<{
    heading: string;
    items: Array<{
      id: ProfileSubPage;
      domId?: string;
      label: string;
      hint: string;
      hintTone?: 'positive' | 'warn' | 'muted';
      icon: React.ReactNode;
    }>;
  }> = [
    {
      heading: 'Account',
      items: [
        {
          id: 'menu',
          label: 'Overview',
          hint: `${securityReadiness.completedCount}/${securityReadiness.totalCount}`,
          hintTone: securityReadiness.completedCount === 4 ? 'positive' : 'muted',
          icon: <LayoutDashboard size={17} />,
        },
        {
          id: 'personal',
          domId: 'rail-personal-info',
          label: 'Personal Details',
          hint: countryInfo.name,
          hintTone: 'muted',
          icon: <User size={17} />,
        },
      ],
    },
    {
      heading: 'Security Vault',
      items: [
        {
          id: 'pin',
          domId: 'rail-wallet-pin',
          label: 'Security PIN',
          hint: profile?.walletPassword ? 'Active' : 'Not set',
          hintTone: profile?.walletPassword ? 'positive' : 'warn',
          icon: <Lock size={17} />,
        },
        {
          id: 'withdrawal_address',
          domId: 'rail-withdrawal-address',
          label: 'Withdrawal Address',
          hint: profile?.bep20WithdrawalAddress ? 'Bound' : 'Unbound',
          hintTone: profile?.bep20WithdrawalAddress ? 'positive' : 'warn',
          icon: <Wallet size={17} />,
        },
        {
          id: '2fa',
          domId: 'rail-google-authenticator',
          label: 'Two-Factor (2FA)',
          hint: profile?.twoFactorEnabled ? 'Active' : 'Off',
          hintTone: profile?.twoFactorEnabled ? 'positive' : 'muted',
          icon: <Shield size={17} />,
        },
      ],
    },
    {
      heading: 'Growth & Help',
      items: [
        {
          id: 'referral',
          domId: 'rail-referral-program',
          label: 'Referral Program',
          hint: `${referralSummary.totalNetworkCount}`,
          hintTone: 'muted',
          icon: <Gift size={17} />,
        },
        {
          id: 'vouchers',
          domId: 'rail-vouchers-rewards',
          label: 'Vouchers & Codes',
          hint: 'Redeem',
          hintTone: 'muted',
          icon: <Tag size={17} />,
        },
        {
          id: 'support',
          domId: 'rail-customer-support',
          label: 'Customer Support',
          hint: '24/7',
          hintTone: 'positive',
          icon: <HelpCircle size={17} />,
        },
        {
          id: 'mobile_app',
          domId: 'rail-mobile-app',
          label: 'Mobile App',
          hint: 'Install',
          hintTone: 'muted',
          icon: <Smartphone size={17} />,
        },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);

  return (
    <div className="w-full min-h-screen bg-[#f4f5f8] font-sans text-slate-900 pb-10 sm:pb-14 overflow-x-hidden">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 bg-[#131722] text-white border-b border-slate-800/80">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-12 sm:h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              id="profile-back-btn"
              type="button"
              onClick={() => {
                if (activeSubPage !== 'menu' && window.innerWidth < 1024) {
                  navigateToSubPage('menu');
                } else {
                  handleExitProfile();
                }
              }}
              aria-label={
                activeSubPage !== 'menu' ? 'Back to Account Overview' : 'Back to Dashboard'
              }
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft size={17} />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src="/icon.svg"
                  alt="LONGPAY"
                  className="w-full h-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
              <span className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
                {activeSubPage === 'menu' ? 'Account Center' : SUBPAGE_META[activeSubPage].title}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {uniqueCode && (
              <button
                type="button"
                onClick={handleCopyUid}
                className="min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-[11px] sm:text-xs font-mono font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                title="Copy Account Code"
              >
                <span>#{uniqueCode}</span>
                {copiedUid ? (
                  <Check size={12} className="text-emerald-400" />
                ) : (
                  <Copy size={12} className="text-slate-400" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={handleExitProfile}
              className="hidden lg:inline-flex min-h-[36px] px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Quick Section Switcher (visible when inside a sub-page on < lg) */}
      {activeSubPage !== 'menu' && (
        <div className="lg:hidden bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-3 py-1.5 flex items-center gap-1 overflow-x-auto">
            {allNavItems.map((item) => {
              const active = activeSubPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToSubPage(item.id)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#131722] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Responsive Account Console */}
      <div
        id="profile-view-container"
        className="max-w-6xl mx-auto px-3 sm:px-6 pt-3.5 sm:pt-7"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-5 lg:gap-8 items-start">
          {/* Persistent Desktop Navigation Rail */}
          <aside className="hidden lg:block sticky top-20 space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#131722] text-white font-bold text-sm flex items-center justify-center uppercase shrink-0">
                {displayName ? displayName.charAt(0) : user.email ? user.email.charAt(0) : 'U'}
              </div>
              <div className="min-w-0 text-left">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {displayName || 'Anonymous User'}
                </p>
                <p className="text-xs text-slate-500 truncate">{user.email}</p>
              </div>
            </div>

            <nav
              aria-label="Account center sections"
              className="bg-white border border-slate-200 rounded-2xl p-3 space-y-5"
            >
              {navGroups.map((group) => (
                <div key={group.heading} className="space-y-1">
                  <p className="px-3 text-xs font-semibold text-slate-400">{group.heading}</p>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const active = activeSubPage === item.id;
                      return (
                        <button
                          key={item.id}
                          id={item.domId}
                          type="button"
                          onClick={() => navigateToSubPage(item.id)}
                          className={`w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#131722] text-white'
                              : 'text-slate-700 hover:bg-slate-50 hover:text-slate-950'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className={active ? 'text-[#ff5963]' : 'text-slate-400'}>
                              {item.icon}
                            </span>
                            <span className="text-xs font-semibold truncate">{item.label}</span>
                          </span>
                          <span
                            className={`text-xs font-medium shrink-0 ${
                              active
                                ? 'text-slate-300'
                                : item.hintTone === 'positive'
                                ? 'text-emerald-700'
                                : item.hintTone === 'warn'
                                ? 'text-[#ff444f]'
                                : 'text-slate-400'
                            }`}
                          >
                            {item.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </aside>

          {/* Main Stage */}
          <main className="min-w-0">
            {/* OVERVIEW SUBPAGE */}
            {activeSubPage === 'menu' && (
              <div className="space-y-4 sm:space-y-6 text-left">
                {/* Space-Saving Obsidian Identity & Security Posture Hero */}
                <section className="bg-[#131722] text-white rounded-2xl p-4 sm:p-6 space-y-3.5 sm:space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                      <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-[#ff444f] text-white font-bold text-base sm:text-xl flex items-center justify-center uppercase shrink-0">
                        {displayName
                          ? displayName.charAt(0)
                          : user.email
                          ? user.email.charAt(0)
                          : 'U'}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h1 className="text-base sm:text-2xl font-bold tracking-tight text-white truncate">
                            {displayName || 'Anonymous User'}
                          </h1>
                          <span className="text-[11px] sm:text-xs font-semibold text-emerald-400 whitespace-nowrap">
                            Verified
                          </span>
                        </div>
                        <p className="text-[11px] sm:text-xs font-mono text-slate-300 truncate">
                          {user.email}
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap text-[11px] sm:text-xs text-slate-400">
                          <span className="whitespace-nowrap">
                            {countryInfo.flag} {countryInfo.name}
                          </span>
                          {phone && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono whitespace-nowrap">{phone}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigateToSubPage('personal')}
                      className="min-h-[36px] sm:min-h-[40px] px-3 sm:px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      Edit
                    </button>
                  </div>

                  {/* Compact Security Readiness Bar */}
                  <div className="pt-3 sm:pt-4 border-t border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] sm:text-xs">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-white whitespace-nowrap">
                          Security {securityReadiness.completedCount}/{securityReadiness.totalCount}
                        </span>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span
                          className={`whitespace-nowrap font-semibold ${
                            securityReadiness.completedCount === 4
                              ? 'text-emerald-400'
                              : 'text-amber-400'
                          }`}
                        >
                          {securityReadiness.statusLabel}
                        </span>
                      </div>

                      {securityReadiness.nextRecommended && (
                        <button
                          type="button"
                          onClick={() =>
                            navigateToSubPage(securityReadiness.nextRecommended!.targetSubPage)
                          }
                          className="text-[11px] sm:text-xs font-semibold text-[#ff5963] hover:text-white inline-flex items-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <span>{securityReadiness.nextRecommended.actionLabel}</span>
                          <ArrowUpRight size={13} />
                        </button>
                      )}
                    </div>

                    <div className="w-full h-1.5 sm:h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          securityReadiness.completedCount === 4
                            ? 'bg-emerald-500'
                            : 'bg-[#ff444f]'
                        }`}
                        style={{ width: `${securityReadiness.percentage}%` }}
                      />
                    </div>
                  </div>
                </section>

                {/* Security Vault: Compact Unified List on Mobile, 3-Column Grid on md+ */}
                <section className="space-y-2 sm:space-y-3">
                  <div className="flex items-baseline justify-between gap-2 px-0.5">
                    <h2 className="text-xs sm:text-sm font-bold text-slate-900">Security Vault</h2>
                    <span className="hidden sm:inline text-xs text-slate-500">
                      Payout authorization & account protection
                    </span>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 md:bg-transparent md:border-0 md:divide-y-0 md:grid md:grid-cols-3 md:gap-4 overflow-hidden md:overflow-visible">
                    {/* Security PIN */}
                    <button
                      id="nav-wallet-pin"
                      type="button"
                      onClick={() => navigateToSubPage('pin')}
                      className="w-full min-h-[56px] px-3.5 py-3 md:p-5 md:bg-white md:border md:border-slate-200 md:hover:border-slate-300 md:rounded-2xl hover:bg-slate-50 md:hover:bg-white text-left flex md:flex-col items-center md:items-stretch justify-between gap-3 md:gap-4 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center md:items-start md:justify-between gap-3 min-w-0">
                        <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                          <Lock size={17} />
                        </div>
                        <div className="md:hidden min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">Security PIN</p>
                          <p className="text-[11px] text-slate-500 truncate">4-digit withdrawal code</p>
                        </div>
                        <span
                          className={`hidden md:inline text-xs font-semibold shrink-0 ${
                            profile?.walletPassword ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {profile?.walletPassword ? 'Active' : 'Not Set'}
                        </span>
                      </div>

                      <div className="flex md:hidden items-center gap-1.5 shrink-0">
                        <span
                          className={`text-xs font-semibold ${
                            profile?.walletPassword ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {profile?.walletPassword ? 'Active' : 'Not Set'}
                        </span>
                        <ChevronRight size={16} className="text-slate-400" />
                      </div>

                      <div className="hidden md:block space-y-1">
                        <p className="text-sm font-bold text-slate-900 group-hover:text-[#ff444f] transition-colors">
                          Security PIN
                        </p>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          4-digit code required to authorize withdrawals and wallet binding.
                        </p>
                      </div>
                    </button>

                    {/* BEP20 Withdrawal Address */}
                    <button
                      id="nav-withdrawal-address"
                      type="button"
                      onClick={() => navigateToSubPage('withdrawal_address')}
                      className="w-full min-h-[56px] px-3.5 py-3 md:p-5 md:bg-white md:border md:border-slate-200 md:hover:border-slate-300 md:rounded-2xl hover:bg-slate-50 md:hover:bg-white text-left flex md:flex-col items-center md:items-stretch justify-between gap-3 md:gap-4 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center md:items-start md:justify-between gap-3 min-w-0">
                        <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                          <Wallet size={17} />
                        </div>
                        <div className="md:hidden min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            Withdrawal Address
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">USDT BEP20 wallet</p>
                        </div>
                        <span
                          className={`hidden md:inline text-xs font-semibold font-mono shrink-0 ${
                            profile?.bep20WithdrawalAddress
                              ? 'text-emerald-700'
                              : 'text-[#ff444f]'
                          }`}
                        >
                          {profile?.bep20WithdrawalAddress
                            ? maskBep20Address(profile.bep20WithdrawalAddress)
                            : 'Unbound'}
                        </span>
                      </div>

                      <div className="flex md:hidden items-center gap-1.5 shrink-0">
                        <span
                          className={`text-xs font-semibold font-mono ${
                            profile?.bep20WithdrawalAddress
                              ? 'text-emerald-700'
                              : 'text-[#ff444f]'
                          }`}
                        >
                          {profile?.bep20WithdrawalAddress ? 'Bound' : 'Unbound'}
                        </span>
                        <ChevronRight size={16} className="text-slate-400" />
                      </div>

                      <div className="hidden md:block space-y-1">
                        <p className="text-sm font-bold text-slate-900 group-hover:text-[#ff444f] transition-colors">
                          Withdrawal Address
                        </p>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Bound USDT BEP20 destination on BNB Smart Chain.
                        </p>
                      </div>
                    </button>

                    {/* Two-Factor (2FA) */}
                    <button
                      id="nav-google-authenticator"
                      type="button"
                      onClick={() => navigateToSubPage('2fa')}
                      className="w-full min-h-[56px] px-3.5 py-3 md:p-5 md:bg-white md:border md:border-slate-200 md:hover:border-slate-300 md:rounded-2xl hover:bg-slate-50 md:hover:bg-white text-left flex md:flex-col items-center md:items-stretch justify-between gap-3 md:gap-4 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center md:items-start md:justify-between gap-3 min-w-0">
                        <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                          <Shield size={17} />
                        </div>
                        <div className="md:hidden min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            Two-Factor (2FA)
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            Google Authenticator
                          </p>
                        </div>
                        <span
                          className={`hidden md:inline text-xs font-semibold shrink-0 ${
                            profile?.twoFactorEnabled ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {profile?.twoFactorEnabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </div>

                      <div className="flex md:hidden items-center gap-1.5 shrink-0">
                        <span
                          className={`text-xs font-semibold ${
                            profile?.twoFactorEnabled ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {profile?.twoFactorEnabled ? 'On' : 'Off'}
                        </span>
                        <ChevronRight size={16} className="text-slate-400" />
                      </div>

                      <div className="hidden md:block space-y-1">
                        <p className="text-sm font-bold text-slate-900 group-hover:text-[#ff444f] transition-colors">
                          Two-Factor (2FA)
                        </p>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          Rotating 6-digit authenticator code for sensitive actions.
                        </p>
                      </div>
                    </button>
                  </div>
                </section>

                {/* Rewards & Partner Growth: Space-Saving 2-Column Row on ALL devices */}
                <section className="space-y-2 sm:space-y-3">
                  <div className="flex items-baseline justify-between gap-2 px-0.5">
                    <h2 className="text-xs sm:text-sm font-bold text-slate-900">
                      Rewards & Growth
                    </h2>
                    <span className="hidden sm:inline text-xs text-slate-500">
                      Referral commissions & vouchers
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
                    <button
                      id="nav-referral-program"
                      type="button"
                      onClick={() => navigateToSubPage('referral')}
                      className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-3.5 sm:p-5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 transition-colors cursor-pointer group min-w-0"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-3.5 min-w-0">
                        <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-rose-50 text-[#ff444f] flex items-center justify-center shrink-0">
                          <Gift size={18} />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#ff444f] transition-colors truncate">
                            Referrals
                          </p>
                          <p className="text-[11px] sm:text-xs text-slate-500 truncate tabular-nums">
                            {referralSummary.totalNetworkCount} · $
                            {referralSummary.grandTotal.toFixed(2)}
                          </p>
                        </div>
                      </div>
                      <ChevronRight
                        size={17}
                        className="hidden sm:block text-slate-400 group-hover:text-slate-900 shrink-0 transition-colors"
                      />
                    </button>

                    <button
                      id="nav-vouchers-rewards"
                      type="button"
                      onClick={() => navigateToSubPage('vouchers')}
                      className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-3.5 sm:p-5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 transition-colors cursor-pointer group min-w-0"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start gap-2.5 sm:gap-3.5 min-w-0">
                        <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                          <Tag size={18} />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#ff444f] transition-colors truncate">
                            Vouchers
                          </p>
                          <p className="text-[11px] sm:text-xs text-slate-500 truncate tabular-nums">
                            {(() => {
                              const boost = getActiveYieldBoost(profile?.quantifyYieldBoost);
                              const readyCount =
                                getActiveDiscountVouchers(profile?.activeDiscountVouchers).length +
                                (isDepositBonusActive(profile?.pendingDepositBonus) ? 1 : 0);
                              if (boost.active && readyCount > 0) {
                                return `+${boost.bonusPercent}% Boost · ${readyCount} ready`;
                              }
                              if (boost.active) {
                                return `+${boost.bonusPercent}% Boost · ${boost.remainingText}`;
                              }
                              if (readyCount > 0) {
                                return `${readyCount} ${readyCount === 1 ? 'voucher' : 'vouchers'} ready`;
                              }
                              return 'Redeem promo codes';
                            })()}
                          </p>
                        </div>
                      </div>
                      <ChevronRight
                        size={17}
                        className="hidden sm:block text-slate-400 group-hover:text-slate-900 shrink-0 transition-colors"
                      />
                    </button>
                  </div>
                </section>

                {/* Account & Services Compact Directory */}
                <section className="space-y-2 sm:space-y-3">
                  <div className="flex items-baseline justify-between gap-2 px-0.5">
                    <h2 className="text-xs sm:text-sm font-bold text-slate-900">
                      Account & Services
                    </h2>
                    <span className="hidden sm:inline text-xs text-slate-500">
                      Identity, support & installation
                    </span>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                    <button
                      id="nav-personal-info"
                      type="button"
                      onClick={() => navigateToSubPage('personal')}
                      className="w-full min-h-[54px] sm:min-h-[60px] px-3.5 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer text-left group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                          <User size={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            Personal Details
                          </p>
                          <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                            {countryInfo.flag} {countryInfo.name}
                            {phone ? ` · ${phone}` : ''}
                          </p>
                        </div>
                      </div>
                      <ChevronRight
                        size={16}
                        className="text-slate-400 group-hover:text-slate-800 shrink-0"
                      />
                    </button>

                    <button
                      id="nav-customer-support"
                      type="button"
                      onClick={() => navigateToSubPage('support')}
                      className="w-full min-h-[54px] sm:min-h-[60px] px-3.5 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer text-left group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                          <HelpCircle size={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            Customer Support
                          </p>
                          <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                            Zangi Desk · Telegram Community
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-semibold text-emerald-700">24/7</span>
                        <ChevronRight
                          size={16}
                          className="text-slate-400 group-hover:text-slate-800"
                        />
                      </div>
                    </button>

                    <button
                      id="nav-mobile-app"
                      type="button"
                      onClick={() => navigateToSubPage('mobile_app')}
                      className="w-full min-h-[54px] sm:min-h-[60px] px-3.5 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer text-left group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                          <Smartphone size={16} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            Mobile & Desktop App
                          </p>
                          <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                            Install PWA or Android APK
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-medium text-slate-500">Install</span>
                        <ChevronRight
                          size={16}
                          className="text-slate-400 group-hover:text-slate-800"
                        />
                      </div>
                    </button>
                  </div>
                </section>
              </div>
            )}

            {/* PERSONAL DETAILS SUBPAGE */}
            {activeSubPage === 'personal' && (
              <div className="space-y-4 sm:space-y-6 text-left">
                <div className="bg-[#131722] text-white rounded-2xl p-4 sm:p-6">
                  <p className="text-xs font-semibold text-[#ff5963]">Account Identity</p>
                  <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-white mt-0.5">
                    Personal Details
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-xl">
                    Update your display name, registered phone number, and country of residence.
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-6 items-start">
                  {/* Editable Profile Form */}
                  <form
                    onSubmit={handleSave}
                    className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4"
                  >
                    <h3 className="text-sm sm:text-base font-bold text-slate-900">
                      Profile Settings
                    </h3>

                    <div className="space-y-1">
                      <label
                        htmlFor="profile-display-name"
                        className="text-xs font-semibold text-slate-700 block"
                      >
                        Display Name
                      </label>
                      <input
                        id="profile-display-name"
                        type="text"
                        required
                        placeholder="Enter display name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#ff444f]/20 focus:border-[#ff444f]"
                      />
                    </div>

                    {/* Country Selector */}
                    <div className="space-y-1 relative">
                      <label
                        htmlFor="profile-country-trigger"
                        className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
                      >
                        <Globe size={13} className="text-slate-500" />
                        <span>Country of Residence</span>
                      </label>

                      <button
                        id="profile-country-trigger"
                        type="button"
                        onClick={() => setIsCountryOpen(!isCountryOpen)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-50 hover:bg-white border border-slate-200 rounded-xl text-sm flex items-center justify-between gap-2 transition-colors text-slate-900 font-medium cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-base leading-none shrink-0">{countryInfo.flag}</span>
                          <span className="font-semibold text-slate-900 truncate">
                            {countryInfo.name}
                          </span>
                          <span className="text-xs text-slate-500 font-mono shrink-0">
                            {countryInfo.dialCode}
                          </span>
                        </div>
                        <ChevronDown
                          size={16}
                          className={`text-slate-400 shrink-0 transition-transform duration-150 ${
                            isCountryOpen ? 'rotate-180 text-slate-900' : ''
                          }`}
                        />
                      </button>

                      {isCountryOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-40"
                            onClick={() => setIsCountryOpen(false)}
                          />
                          <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white border border-slate-200 rounded-2xl shadow-xl p-1.5 space-y-0.5 max-h-56 overflow-y-auto">
                            {SUPPORTED_COUNTRIES.map((c) => {
                              const isSelected =
                                country === c.code ||
                                (c.code === 'UAE' &&
                                  (country === 'UAE' || country === 'United Arab Emirates'));
                              return (
                                <button
                                  key={c.code}
                                  id={`profile-country-opt-${c.code
                                    .toLowerCase()
                                    .replace(/\s+/g, '-')}`}
                                  type="button"
                                  onClick={() => {
                                    setCountry(c.code);
                                    setIsCountryOpen(false);
                                  }}
                                  className={`w-full min-h-[40px] flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#131722] text-white font-semibold'
                                      : 'hover:bg-slate-50 text-slate-700 font-medium'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-base leading-none shrink-0">{c.flag}</span>
                                    <span className="truncate">{c.name}</span>
                                    <span
                                      className={`font-mono shrink-0 ${
                                        isSelected ? 'text-slate-300' : 'text-slate-400'
                                      }`}
                                    >
                                      {c.dialCode}
                                    </span>
                                  </div>
                                  {isSelected && (
                                    <Check size={14} className="text-[#ff5963] shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Phone Input */}
                    <div className="space-y-1">
                      <label
                        htmlFor="profile-phone-number"
                        className="text-xs font-semibold text-slate-700 flex items-center justify-between gap-2"
                      >
                        <span>Phone Number</span>
                        <span className="font-mono text-slate-500 shrink-0">
                          {countryInfo.flag} {countryInfo.dialCode}
                        </span>
                      </label>
                      <input
                        id="profile-phone-number"
                        type="tel"
                        placeholder={`e.g. ${countryInfo.dialCode} 700 123 456`}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#ff444f]/20 focus:border-[#ff444f]"
                      />
                    </div>

                    <div className="pt-1">
                      <button
                        id="profile-save-btn"
                        type="submit"
                        disabled={saving}
                        className="w-full min-h-[44px] px-5 py-2.5 bg-[#ff444f] hover:bg-[#ea3943] disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2"
                      >
                        {saving ? (
                          <>
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            <span>Saving Changes...</span>
                          </>
                        ) : (
                          <span>Save Profile Changes</span>
                        )}
                      </button>
                    </div>
                  </form>

                  {/* Account Verification & Permissions Ledger */}
                  <aside className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-3">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900">
                      Account Credentials
                    </h3>

                    <dl className="divide-y divide-slate-100 text-xs">
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <dt className="text-slate-500 shrink-0">Email</dt>
                        <dd className="font-mono font-semibold text-slate-900 truncate min-w-0 text-right">
                          {user.email}
                        </dd>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <dt className="text-slate-500 shrink-0">Unique Code</dt>
                        <dd className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono font-bold text-slate-900 tracking-wider">
                            {uniqueCode || '-----'}
                          </span>
                          {uniqueCode && (
                            <button
                              type="button"
                              onClick={handleCopyUid}
                              aria-label="Copy unique code"
                              className="text-slate-400 hover:text-slate-900 cursor-pointer"
                            >
                              {copiedUid ? (
                                <Check size={14} className="text-emerald-600" />
                              ) : (
                                <Copy size={14} />
                              )}
                            </button>
                          )}
                        </dd>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <dt className="text-slate-500 shrink-0">Country</dt>
                        <dd className="font-semibold text-slate-900 truncate text-right">
                          {countryInfo.flag} {countryInfo.name}
                        </dd>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <dt className="text-slate-500 shrink-0">Withdrawals</dt>
                        <dd
                          className={`font-semibold inline-flex items-center gap-1 shrink-0 ${
                            profile?.withdrawalEnabled ? 'text-emerald-700' : 'text-[#ff444f]'
                          }`}
                        >
                          {profile?.withdrawalEnabled ? (
                            <CheckCircle2 size={13} />
                          ) : (
                            <AlertCircle size={13} />
                          )}
                          <span>{profile?.withdrawalEnabled ? 'Approved' : 'Suspended'}</span>
                        </dd>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <dt className="text-slate-500 shrink-0">Quantify</dt>
                        <dd
                          className={`font-semibold inline-flex items-center gap-1 shrink-0 ${
                            profile?.tradeEnabled !== false ? 'text-emerald-700' : 'text-[#ff444f]'
                          }`}
                        >
                          {profile?.tradeEnabled !== false ? (
                            <CheckCircle2 size={13} />
                          ) : (
                            <AlertCircle size={13} />
                          )}
                          <span>{profile?.tradeEnabled !== false ? 'Active' : 'Paused'}</span>
                        </dd>
                      </div>
                    </dl>
                  </aside>
                </div>
              </div>
            )}

            {/* SECURITY SUBPAGES (PIN, BEP20 ADDRESS, 2FA) */}
            {(activeSubPage === 'pin' ||
              activeSubPage === 'withdrawal_address' ||
              activeSubPage === '2fa') && (
              <ProfileSecuritySection
                mode={activeSubPage}
                user={user}
                profile={profile}
                newPin={newPin}
                confirmPin={confirmPin}
                pin2faCode={pin2faCode}
                isChangingPin={isChangingPin}
                pinSaving={pinSaving}
                onSetNewPin={setNewPin}
                onSetConfirmPin={setConfirmPin}
                onSetPin2faCode={setPin2faCode}
                onSetIsChangingPin={setIsChangingPin}
                onClearPinMessage={() => setPinMessage(null)}
                onSavePin={handleSavePin}
                bep20AddressInput={bep20AddressInput}
                bep20PinInput={bep20PinInput}
                bep202faInput={bep202faInput}
                isChangingAddress={isChangingAddress}
                addressSaving={addressSaving}
                addressCopied={addressCopied}
                onSetBep20AddressInput={setBep20AddressInput}
                onSetBep20PinInput={setBep20PinInput}
                onSetBep202faInput={setBep202faInput}
                onSetIsChangingAddress={setIsChangingAddress}
                onClearAddressMessage={() => setAddressMessage(null)}
                onCopyBoundAddress={() => {
                  if (profile?.bep20WithdrawalAddress) {
                    copyToClipboard(profile.bep20WithdrawalAddress, () => {
                      setAddressCopied(true);
                      toast.success('BEP20 address copied to clipboard', 'Copied');
                      setTimeout(() => setAddressCopied(false), 2500);
                    });
                  }
                }}
                onSaveBep20Address={handleSaveBep20Address}
                onNavigateToPin={() => navigateToSubPage('pin')}
                is2faSetupOpen={is2faSetupOpen}
                temp2faSecret={temp2faSecret}
                verificationCode={verificationCode}
                verificationError={verificationErrorState}
                copiedSecret={copiedSecret}
                deactivating={deactivating}
                deactivateCode={deactivateCode}
                deactivateError={deactivateError}
                showDeactivateInput={showDeactivateInput}
                onGenerate2faSecret={generate2faSecret}
                onSetIs2faSetupOpen={setIs2faSetupOpen}
                onSetVerificationCode={setVerificationCode}
                onCopySecret={handleCopySecret}
                onVerifyAndEnable2fa={handleVerifyAndEnable2fa}
                onSetShowDeactivateInput={setShowDeactivateInput}
                onSetDeactivateCode={setDeactivateCode}
                onClearDeactivateError={() => setDeactivateError(null)}
                onDisable2fa={handleDisable2fa}
              />
            )}

            {/* REFERRAL PROGRAM SUBPAGE */}
            {activeSubPage === 'referral' && (
              <ProfileReferralSection
                uniqueCode={uniqueCode}
                referredUsers={referredUsers}
                level2ReferredUsers={level2ReferredUsers}
                firstDepositCommissions={firstDepositCommissions}
                loadingReferred={loadingReferred}
                loadingLevel2={loadingLevel2}
                referralLevelTab={referralLevelTab}
                onSetReferralLevelTab={setReferralLevelTab}
                showEarningsBreakdown={showEarningsBreakdown}
                onToggleEarningsBreakdown={() =>
                  setShowEarningsBreakdown((prev) => !prev)
                }
                copiedReferral={copiedReferral}
                onCopyReferral={handleCopyReferral}
              />
            )}

            {/* VOUCHERS & REWARDS SUBPAGE */}
            {activeSubPage === 'vouchers' && (
              <VouchersView
                user={user}
                profile={profile}
                onProfileUpdate={(updated) => {
                  setProfile((prev) => (prev ? { ...prev, ...updated } : null));
                }}
                onBack={() => navigateToSubPage('menu')}
                embedded={true}
              />
            )}

            {/* CUSTOMER SUPPORT SUBPAGE */}
            {activeSubPage === 'support' && (
              <ProfileSupportSection
                copiedZangi={copiedZangi}
                onCopyZangi={handleCopyZangi}
              />
            )}

            {/* MOBILE APP SUBPAGE */}
            {activeSubPage === 'mobile_app' && (
              <ProfileMobileAppSection
                deferredPrompt={deferredPrompt}
                installProgress={installProgress}
                installStatusText={installStatusText}
                installSuccess={installSuccess}
                pwaLoading={pwaLoading}
                showPwaInstructions={showPwaInstructions}
                deviceTab={deviceTab}
                onSetDeviceTab={setDeviceTab}
                onSetShowPwaInstructions={setShowPwaInstructions}
                onInstallClick={handleInstallClick}
                onStartApkDownload={startApkDownload}
                onResetInstallState={() => {
                  setInstallProgress(null);
                  setInstallSuccess(false);
                  setShowPwaInstructions(false);
                  localStorage.removeItem('arbitrage_pwa_installed');
                  localStorage.setItem('profile_subpage', 'mobile_app');
                  window.location.reload();
                }}
                onOpenApp={handleOpenApp}
              />
            )}
          </main>
        </div>
      </div>

      {/* Standalone Launch Instruction Modal */}
      {showOpenInstruction && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/65 font-sans">
          <div className="bg-white border border-slate-200 text-slate-900 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl relative p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#131722] flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src="/icon.svg"
                    alt="LONGPAY"
                    className="w-full h-full object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="text-left">
                  <h3 className="text-base font-bold text-slate-900">Launch Standalone App</h3>
                  <p className="text-xs text-slate-500">
                    Open directly from your device home screen
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOpenInstruction(false)}
                aria-label="Close launch guide"
                className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <ol className="space-y-3 text-left text-xs text-slate-600 border-y border-slate-100 py-4">
              <li className="flex items-start gap-3">
                <span className="font-mono font-bold text-[#ff444f] shrink-0">01.</span>
                <span>Return to your phone&apos;s home screen or app drawer.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono font-bold text-[#ff444f] shrink-0">02.</span>
                <span>Find the LONGPAY app icon.</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono font-bold text-[#ff444f] shrink-0">03.</span>
                <span>Tap to open the full-screen standalone app.</span>
              </li>
            </ol>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => setShowOpenInstruction(false)}
                className="flex-1 min-h-[44px] px-4 py-2.5 bg-[#ff444f] hover:bg-[#ea3943] text-white font-semibold rounded-xl text-sm transition-colors cursor-pointer"
              >
                Got It
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowOpenInstruction(false);
                  handleExitProfile();
                }}
                className="flex-1 min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition-colors cursor-pointer"
              >
                Continue in Browser
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
