import { useEffect, useCallback, useRef } from 'react';
import { getSocket } from '@/shared/services/socket';

/**
 * Wallet-specific real-time notification hook.
 *
 * Listens on the user's private socket room (`user_<id>`) for `notification:new`
 * events whose title contains deposit or withdrawal keywords, and fires the
 * supplied callbacks so each wallet page can react immediately (refresh balances,
 * show a toast, etc.).
 *
 * @param {object} options
 * @param {function} [options.onDepositUpdate]   - Called when a deposit notification arrives.
 * @param {function} [options.onWithdrawalUpdate] - Called when a withdrawal notification arrives.
 * @param {function} [options.onAny]             - Called for ANY wallet notification.
 * @param {boolean}  [options.enabled=true]       - Set false to skip wiring (e.g. not logged in).
 */
export function useWalletNotifications({
  onDepositUpdate,
  onWithdrawalUpdate,
  onAny,
  enabled = true,
} = {}) {
  // Keep callbacks stable across renders without requiring the caller to memoize them
  const onDepositRef = useRef(onDepositUpdate);
  const onWithdrawalRef = useRef(onWithdrawalUpdate);
  const onAnyRef = useRef(onAny);

  useEffect(() => { onDepositRef.current = onDepositUpdate; }, [onDepositUpdate]);
  useEffect(() => { onWithdrawalRef.current = onWithdrawalUpdate; }, [onWithdrawalUpdate]);
  useEffect(() => { onAnyRef.current = onAny; }, [onAny]);

  const handleNotification = useCallback((notification) => {
    const title = (notification?.title || '').toLowerCase();
    const isDeposit =
      title.includes('deposit') ||
      title.includes('top-up') ||
      title.includes('topup') ||
      title.includes('credited') ||
      title.includes('wallet credit');

    const isWithdrawal =
      title.includes('withdrawal') ||
      title.includes('payout') ||
      title.includes('withdraw');

    if (isDeposit && onDepositRef.current) {
      onDepositRef.current(notification);
    }
    if (isWithdrawal && onWithdrawalRef.current) {
      onWithdrawalRef.current(notification);
    }
    if ((isDeposit || isWithdrawal) && onAnyRef.current) {
      onAnyRef.current(notification);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const socket = getSocket();
    socket.on('notification:new', handleNotification);

    return () => {
      socket.off('notification:new', handleNotification);
    };
  }, [enabled, handleNotification]);
}
