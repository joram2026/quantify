import React from 'react';
import { UserAccount } from '../../types';
import {
  Lock,
  Shield,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  QrCode,
  Power,
  Smartphone,
} from 'lucide-react';
import { validateBep20Address } from '../../utils/profileSecurity';

interface ProfileSecuritySectionProps {
  mode: 'pin' | 'withdrawal_address' | '2fa';
  user: any;
  profile: UserAccount | null;
  newPin: string;
  confirmPin: string;
  pin2faCode: string;
  isChangingPin: boolean;
  pinSaving: boolean;
  onSetNewPin: (val: string) => void;
  onSetConfirmPin: (val: string) => void;
  onSetPin2faCode: (val: string) => void;
  onSetIsChangingPin: (val: boolean) => void;
  onClearPinMessage: () => void;
  onSavePin: (e: React.FormEvent) => void;
  bep20AddressInput: string;
  bep20PinInput: string;
  bep202faInput: string;
  isChangingAddress: boolean;
  addressSaving: boolean;
  addressCopied: boolean;
  onSetBep20AddressInput: (val: string) => void;
  onSetBep20PinInput: (val: string) => void;
  onSetBep202faInput: (val: string) => void;
  onSetIsChangingAddress: (val: boolean) => void;
  onClearAddressMessage: () => void;
  onCopyBoundAddress: () => void;
  onSaveBep20Address: (e: React.FormEvent) => void;
  onNavigateToPin: () => void;
  is2faSetupOpen: boolean;
  temp2faSecret: string;
  verificationCode: string;
  verificationError: string | null;
  copiedSecret: boolean;
  deactivating: boolean;
  deactivateCode: string;
  deactivateError: string | null;
  showDeactivateInput: boolean;
  onGenerate2faSecret: () => void;
  onSetIs2faSetupOpen: (val: boolean) => void;
  onSetVerificationCode: (val: string) => void;
  onCopySecret: () => void;
  onVerifyAndEnable2fa: () => void;
  onSetShowDeactivateInput: (val: boolean) => void;
  onSetDeactivateCode: (val: string) => void;
  onClearDeactivateError: () => void;
  onDisable2fa: () => void;
}

export default function ProfileSecuritySection({
  mode,
  user,
  profile,
  newPin,
  confirmPin,
  pin2faCode,
  isChangingPin,
  pinSaving,
  onSetNewPin,
  onSetConfirmPin,
  onSetPin2faCode,
  onSetIsChangingPin,
  onClearPinMessage,
  onSavePin,
  bep20AddressInput,
  bep20PinInput,
  bep202faInput,
  isChangingAddress,
  addressSaving,
  addressCopied,
  onSetBep20AddressInput,
  onSetBep20PinInput,
  onSetBep202faInput,
  onSetIsChangingAddress,
  onClearAddressMessage,
  onCopyBoundAddress,
  onSaveBep20Address,
  onNavigateToPin,
  is2faSetupOpen,
  temp2faSecret,
  verificationCode,
  verificationError,
  copiedSecret,
  deactivating,
  deactivateCode,
  deactivateError,
  showDeactivateInput,
  onGenerate2faSecret,
  onSetIs2faSetupOpen,
  onSetVerificationCode,
  onCopySecret,
  onVerifyAndEnable2fa,
  onSetShowDeactivateInput,
  onSetDeactivateCode,
  onClearDeactivateError,
  onDisable2fa,
}: ProfileSecuritySectionProps) {
  if (mode === 'pin') {
    const isConfigured = Boolean(profile?.walletPassword);
    return (
      <div id="wallet-pin-security-card" className="space-y-4 sm:space-y-6 text-left">
        <div className="bg-[#131722] text-white rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <p className="text-xs font-semibold text-[#ff5963]">Transaction Authorization</p>
              <span
                className={`sm:hidden text-xs font-semibold inline-flex items-center gap-1 ${
                  isConfigured ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {isConfigured ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                {isConfigured ? 'Configured' : 'Not Set'}
              </span>
            </div>
            <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
              Wallet Security PIN
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
              Your 4-digit PIN authorizes crypto withdrawals, transfers, and payout wallet updates.
            </p>
          </div>
          <div className="hidden sm:block shrink-0 text-sm font-semibold">
            {isConfigured ? (
              <span className="text-emerald-400 inline-flex items-center gap-1.5">
                <CheckCircle2 size={16} />
                Configured
              </span>
            ) : (
              <span className="text-amber-400 inline-flex items-center gap-1.5">
                <AlertCircle size={16} />
                Not Set
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-6 items-start">
          <div className="lg:col-span-3">
            {isConfigured && !isChangingPin ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <Lock size={18} />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900">
                      Security PIN Active
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      Your 4-digit PIN protects all outbound transfers and withdrawal address updates.
                    </p>
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-100">
                  <button
                    id="change-pin-toggle-btn"
                    type="button"
                    onClick={() => {
                      onSetIsChangingPin(true);
                      onSetNewPin('');
                      onSetConfirmPin('');
                      onSetPin2faCode('');
                      onClearPinMessage();
                    }}
                    className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-[#131722] hover:bg-slate-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    Change Security PIN
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={onSavePin}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4"
              >
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    {isConfigured ? 'Update 4-Digit PIN' : 'Create 4-Digit Wallet PIN'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Enter 4 numeric digits distinct from your login password.
                  </p>
                </div>

                {/* Compact 2-column PIN inputs even on 320px screens */}
                <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
                  <div className="space-y-1">
                    <label
                      htmlFor="profile-new-pin-input"
                      className="text-xs font-semibold text-slate-700 block truncate"
                    >
                      New PIN
                    </label>
                    <input
                      id="profile-new-pin-input"
                      type="password"
                      required
                      maxLength={4}
                      placeholder="••••"
                      value={newPin}
                      onChange={(e) => onSetNewPin(e.target.value.replace(/\D/g, ''))}
                      className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono text-base tracking-[0.35em] text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#ff444f]/20 focus:border-[#ff444f]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="profile-confirm-pin-input"
                      className="text-xs font-semibold text-slate-700 block truncate"
                    >
                      Confirm PIN
                    </label>
                    <input
                      id="profile-confirm-pin-input"
                      type="password"
                      required
                      maxLength={4}
                      placeholder="••••"
                      value={confirmPin}
                      onChange={(e) => onSetConfirmPin(e.target.value.replace(/\D/g, ''))}
                      className="w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono text-base tracking-[0.35em] text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#ff444f]/20 focus:border-[#ff444f]"
                    />
                  </div>
                </div>

                {isConfigured && profile?.twoFactorEnabled && (
                  <div className="space-y-1.5 pt-3 border-t border-slate-100">
                    <label
                      htmlFor="profile-pin-2fa-input"
                      className="text-xs font-semibold text-slate-700 flex items-center justify-between gap-2"
                    >
                      <span>Authenticator (2FA) Code</span>
                      <span className="text-xs text-[#ff444f] font-medium">Required</span>
                    </label>
                    <input
                      id="profile-pin-2fa-input"
                      type="text"
                      required
                      maxLength={6}
                      placeholder="000000"
                      value={pin2faCode}
                      onChange={(e) => onSetPin2faCode(e.target.value.replace(/\D/g, ''))}
                      className="w-full min-h-[44px] px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono text-base tracking-[0.3em] text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#ff444f]/20 focus:border-[#ff444f]"
                    />
                  </div>
                )}

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    id="submit-pin-btn"
                    type="submit"
                    disabled={pinSaving}
                    className="flex-1 min-h-[44px] px-4 py-2.5 bg-[#ff444f] hover:bg-[#ea3943] disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold rounded-xl text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    {pinSaving ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <span>Save Security PIN</span>
                    )}
                  </button>
                  {isConfigured && (
                    <button
                      id="cancel-pin-edit-btn"
                      type="button"
                      onClick={() => {
                        onSetIsChangingPin(false);
                        onSetNewPin('');
                        onSetConfirmPin('');
                        onSetPin2faCode('');
                        onClearPinMessage();
                      }}
                      className="min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>

          <aside className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-2.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">PIN Security Guidelines</h3>
            <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
              <li>Required before binding or updating your USDT BEP20 withdrawal address.</li>
              <li>Avoid predictable combinations such as 0000 or 1234.</li>
              <li>Pair with Google Authenticator (2FA) for two-layer approval.</li>
            </ul>
          </aside>
        </div>
      </div>
    );
  }

  if (mode === 'withdrawal_address') {
    const isBound = Boolean(profile?.bep20WithdrawalAddress);
    const isAddressValid = validateBep20Address(bep20AddressInput);

    return (
      <div id="bep20-address-security-card" className="space-y-4 sm:space-y-6 text-left">
        <div className="bg-[#131722] text-white rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center justify-between sm:justify-start gap-2">
              <p className="text-xs font-semibold text-[#ff5963]">BNB Smart Chain · BEP20</p>
              <span
                className={`sm:hidden text-xs font-semibold inline-flex items-center gap-1 ${
                  isBound ? 'text-emerald-400' : 'text-[#ff5963]'
                }`}
              >
                {isBound ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                {isBound ? 'Bound' : 'Unbound'}
              </span>
            </div>
            <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
              USDT Withdrawal Address
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
              Bind a verified USDT BEP20 wallet so payouts route cleanly without network mismatches.
            </p>
          </div>
          <div className="hidden sm:block shrink-0 text-sm font-semibold">
            {isBound ? (
              <span className="text-emerald-400 inline-flex items-center gap-1.5">
                <CheckCircle2 size={16} />
                Verified & Bound
              </span>
            ) : (
              <span className="text-[#ff5963] inline-flex items-center gap-1.5">
                <AlertCircle size={16} />
                Unbound
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-6 items-start">
          <div className="lg:col-span-3">
            {isBound && !isChangingAddress ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    Current Payout Wallet
                  </h3>
                  <span className="text-xs font-mono font-semibold text-emerald-700 shrink-0">
                    BEP20
                  </span>
                </div>

                <div className="p-3 sm:p-4 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between gap-2.5">
                  <span className="font-mono text-xs sm:text-sm font-semibold text-slate-900 break-all select-all min-w-0">
                    {profile?.bep20WithdrawalAddress}
                  </span>
                  <button
                    type="button"
                    id="copy-bound-address-btn"
                    onClick={onCopyBoundAddress}
                    aria-label="Copy bound BEP20 withdrawal address"
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                  >
                    {addressCopied ? (
                      <Check size={16} className="text-emerald-600" />
                    ) : (
                      <Copy size={16} />
                    )}
                  </button>
                </div>

                <p className="text-xs text-slate-600">
                  Status: <strong className="text-emerald-700">Active & Locked</strong> · All USDT payouts route here.
                </p>

                <div className="pt-2 border-t border-slate-100">
                  <button
                    id="change-bep20-address-btn"
                    type="button"
                    onClick={() => {
                      onSetIsChangingAddress(true);
                      onSetBep20AddressInput(profile?.bep20WithdrawalAddress || '');
                      onSetBep20PinInput('');
                      onSetBep202faInput('');
                      onClearAddressMessage();
                    }}
                    className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-[#131722] hover:bg-slate-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    Update BEP20 Address
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={onSaveBep20Address}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    {isBound ? 'Update BEP20 Address' : 'Bind USDT BEP20 Address'}
                  </h3>
                  <span className="text-xs font-mono font-semibold text-slate-500 shrink-0">
                    BEP20
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="bep20-address-input"
                    className="text-xs font-semibold text-slate-700 block"
                  >
                    BNB Smart Chain Address (0x...)
                  </label>
                  <div className="relative">
                    <input
                      id="bep20-address-input"
                      type="text"
                      required
                      placeholder="0x..."
                      value={bep20AddressInput}
                      onChange={(e) => onSetBep20AddressInput(e.target.value.trim())}
                      className="w-full min-h-[44px] px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs sm:text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#ff444f]/20 focus:border-[#ff444f]"
                    />
                    {bep20AddressInput && (
                      <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                        {isAddressValid ? (
                          <CheckCircle2 size={17} className="text-emerald-600" />
                        ) : (
                          <AlertCircle size={17} className="text-[#ff444f]" />
                        )}
                      </div>
                    )}
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-500">
                    42-character address starting with <strong className="font-mono text-slate-700">0x</strong>.
                  </p>
                </div>

                <div className="space-y-1.5 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label
                      htmlFor="bep20-pin-input"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Wallet Security PIN (4 Digits)
                    </label>
                    {!profile?.walletPassword && (
                      <button
                        type="button"
                        onClick={onNavigateToPin}
                        className="text-xs font-semibold text-[#ff444f] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Set PIN First →
                      </button>
                    )}
                  </div>
                  <input
                    id="bep20-pin-input"
                    type="password"
                    required
                    maxLength={4}
                    placeholder="••••"
                    value={bep20PinInput}
                    onChange={(e) => onSetBep20PinInput(e.target.value.replace(/\D/g, ''))}
                    className="w-full min-h-[44px] px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono text-base tracking-[0.35em] text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#ff444f]/20 focus:border-[#ff444f]"
                  />
                </div>

                {profile?.twoFactorEnabled && (
                  <div className="space-y-1.5 pt-3 border-t border-slate-100">
                    <label
                      htmlFor="bep20-2fa-input"
                      className="text-xs font-semibold text-slate-700 block"
                    >
                      Google Authenticator (2FA) Code
                    </label>
                    <input
                      id="bep20-2fa-input"
                      type="text"
                      required
                      maxLength={6}
                      placeholder="000000"
                      value={bep202faInput}
                      onChange={(e) => onSetBep202faInput(e.target.value.replace(/\D/g, ''))}
                      className="w-full min-h-[44px] px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono text-base tracking-[0.3em] text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#ff444f]/20 focus:border-[#ff444f]"
                    />
                  </div>
                )}

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    id="submit-bep20-address-btn"
                    type="submit"
                    disabled={
                      addressSaving ||
                      !bep20AddressInput ||
                      !isAddressValid ||
                      (profile?.walletPassword ? bep20PinInput.length !== 4 : false)
                    }
                    className="flex-1 min-h-[44px] px-4 py-2.5 bg-[#ff444f] hover:bg-[#ea3943] disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold rounded-xl text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    {addressSaving ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Binding...</span>
                      </>
                    ) : (
                      <span>Lock & Bind Address</span>
                    )}
                  </button>
                  {isBound && (
                    <button
                      id="cancel-bep20-edit-btn"
                      type="button"
                      onClick={() => {
                        onSetIsChangingAddress(false);
                        onSetBep20AddressInput('');
                        onSetBep20PinInput('');
                        onSetBep202faInput('');
                        onClearAddressMessage();
                      }}
                      className="min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>

          <aside className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-2">
            <div className="flex items-center gap-2 text-slate-900">
              <ShieldCheck size={17} className="text-emerald-600 shrink-0" />
              <h3 className="text-xs sm:text-sm font-bold">Network Mismatch Protection</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              USDT payouts run strictly over BNB Smart Chain (BEP20). Confirm your wallet deposit network is BEP20 before binding.
            </p>
          </aside>
        </div>
      </div>
    );
  }

  // mode === '2fa'
  return (
    <div id="two-factor-auth-card" className="space-y-4 sm:space-y-6 text-left">
      <div className="bg-[#131722] text-white rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <p className="text-xs font-semibold text-[#ff5963]">Two-Factor Authentication</p>
            <span
              className={`sm:hidden text-xs font-semibold inline-flex items-center gap-1 ${
                profile?.twoFactorEnabled ? 'text-emerald-400' : 'text-slate-400'
              }`}
            >
              {profile?.twoFactorEnabled ? <CheckCircle2 size={13} /> : <Shield size={13} />}
              {profile?.twoFactorEnabled ? 'Active' : 'Disabled'}
            </span>
          </div>
          <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
            Google Authenticator
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
            Add a rotating 6-digit verification code for withdrawals, PIN changes, and security updates.
          </p>
        </div>
        <div className="hidden sm:block shrink-0 text-sm font-semibold">
          {profile?.twoFactorEnabled ? (
            <span className="text-emerald-400 inline-flex items-center gap-1.5">
              <CheckCircle2 size={16} />
              Active
            </span>
          ) : (
            <span className="text-slate-400 inline-flex items-center gap-1.5">
              <Shield size={16} />
              Disabled
            </span>
          )}
        </div>
      </div>

      {profile?.twoFactorEnabled ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4 max-w-2xl">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 size={18} />
            </div>
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Two-Factor Protection Enabled
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Withdrawals and security changes now require your 6-digit authenticator code.
              </p>
            </div>
          </div>

          {showDeactivateInput ? (
            <div className="space-y-3 pt-3 border-t border-slate-100">
              {deactivateError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-start gap-2">
                  <AlertCircle size={14} className="mt-0.5 shrink-0" />
                  <span>{deactivateError}</span>
                </div>
              )}
              <div className="space-y-1">
                <label
                  htmlFor="deactivate-2fa-code-input"
                  className="text-xs font-semibold text-slate-700 block"
                >
                  Enter 6-Digit Code to Confirm
                </label>
                <input
                  id="deactivate-2fa-code-input"
                  type="text"
                  maxLength={6}
                  placeholder="000000"
                  value={deactivateCode}
                  onChange={(e) => onSetDeactivateCode(e.target.value.replace(/\D/g, ''))}
                  className="w-full min-h-[44px] px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono text-base tracking-[0.3em] text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                />
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={onDisable2fa}
                  disabled={deactivating}
                  className="flex-1 min-h-[44px] px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold rounded-xl text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  {deactivating ? 'Deactivating...' : 'Confirm Deactivate'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSetShowDeactivateInput(false);
                    onClearDeactivateError();
                  }}
                  className="min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onSetShowDeactivateInput(true)}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 font-semibold rounded-xl text-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Power size={15} />
                <span>Disable Authenticator</span>
              </button>
            </div>
          )}
        </div>
      ) : !is2faSetupOpen ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
              <Smartphone size={18} />
            </div>
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900">Ready to Activate 2FA</h3>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md leading-relaxed">
                Install Google Authenticator or Authy, then generate your QR key to link your account.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGenerate2faSecret}
            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-[#ff444f] hover:bg-[#ea3943] text-white font-semibold rounded-xl text-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <QrCode size={16} />
            <span>Set Up Authenticator</span>
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Link Authenticator in 3 Steps
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Scan the QR code or copy the key, then verify with a 6-digit code.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSetIs2faSetupOpen(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
            >
              Cancel
            </button>
          </div>

          {verificationError && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-start gap-2">
              <AlertCircle size={14} className="mt-0.5 shrink-0" />
              <span>{verificationError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
            <div className="space-y-2.5 text-center md:text-left">
              <span className="text-xs font-bold text-slate-900 block">01. Scan QR Code</span>
              <div className="inline-flex p-3 bg-white border border-slate-200 rounded-2xl">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                    `otpauth://totp/LONGPAY:${profile?.email || user.email}?secret=${temp2faSecret}&issuer=LONGPAY`
                  )}`}
                  alt="Google Authenticator 2FA QR Code"
                  className="w-32 h-32 sm:w-40 sm:h-40"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-900 block">
                  02. Or Copy 16-Character Key
                </span>
                <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-mono text-xs sm:text-sm">
                  <span className="text-slate-900 font-bold tracking-wider select-all truncate flex-1">
                    {temp2faSecret}
                  </span>
                  <button
                    type="button"
                    onClick={onCopySecret}
                    aria-label="Copy 2FA secret key"
                    className="min-h-[36px] min-w-[36px] rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    {copiedSecret ? (
                      <Check size={15} className="text-emerald-600" />
                    ) : (
                      <Copy size={15} />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-100">
                <label
                  htmlFor="profile-2fa-verify-code"
                  className="text-xs font-bold text-slate-900 block"
                >
                  03. Enter 6-Digit Code
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="profile-2fa-verify-code"
                    type="text"
                    maxLength={6}
                    placeholder="000000"
                    value={verificationCode}
                    onChange={(e) => onSetVerificationCode(e.target.value.replace(/\D/g, ''))}
                    className="flex-1 min-h-[44px] px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-center font-mono text-base tracking-[0.3em] text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#ff444f]/20 focus:border-[#ff444f]"
                  />
                  <button
                    type="button"
                    onClick={onVerifyAndEnable2fa}
                    className="min-h-[44px] px-5 py-2.5 bg-[#ff444f] hover:bg-[#ea3943] text-white font-semibold rounded-xl text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Verify & Activate
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
