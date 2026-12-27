import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { getSocket, joinUserRoom, joinAdminRoom } from '@/shared/services/socket';

// Scope to query keys mapping - only invalidate relevant caches
const SCOPE_TO_KEYS = {
  orders: ['orders', 'my-orders', 'order-details'],
  payments: ['payments', 'payment-history', 'order-details'],
  products: ['products', 'product-details', 'search'],
  inventory: ['inventory', 'stock', 'reservations'],
  cart: ['cart'],
  wishlist: ['wishlist'],
  notifications: ['notifications', 'unread-count'],
  vouchers: ['vouchers', 'my-vouchers', 'voucher-analytics'],
  wallet: ['wallet', 'wallet-transactions'],
  users: ['users', 'profiles'],
  delivery: ['delivery', 'delivery-tasks'],
  marketing: ['marketing', 'analytics', 'commissions'],
  categories: ['categories', 'subcategories'],
  services: ['services', 'service-details'],
  fastfood: ['fastfood', 'fast-food', 'fastfood-details'],
  'fast-food': ['fastfood', 'fast-food', 'fastfood-details'],
  verification: ['verification-status', 'pending-verifications'],
  'role-applications': ['role-applications'],
  'role-management': ['roles'],
  admin: ['admin-stats', 'admin-overview'],
};

const HOME_CACHE_SCOPES = new Set(['fastfood', 'fast-food', 'products', 'services', 'categories', 'hero-promotions', 'system']);

function invalidatePersistentLocalCaches(scope) {
  if (typeof window === 'undefined' || !scope) return;
  try {
    if (HOME_CACHE_SCOPES.has(scope)) {
      localStorage.removeItem('home_data_v20_critical_refresh_personal');
      localStorage.removeItem('home_data_v20_critical_refresh_marketing');
    }
    const detailPrefixes = [];
    if (scope === 'fastfood' || scope === 'fast-food' || scope === 'system') detailPrefixes.push('fastfood_detail_');
    if (scope === 'products' || scope === 'system') detailPrefixes.push('product_detail_');
    if (scope === 'services' || scope === 'system') detailPrefixes.push('service_detail_');
    if (detailPrefixes.length > 0) {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && detailPrefixes.some(prefix => k.startsWith(prefix))) {
          localStorage.removeItem(k);
        }
      }
    }
  } catch (e) {
    // Ignore storage access errors
  }
}

// Global real-time bridge with SELECTIVE invalidation:
// - ensures socket room joins
// - converts server socket events to browser events pages can subscribe to
// - invalidates only related cache entries (not global)
export default function RealtimeSync() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    // Note: We NOT return early if !user?.id anymore, 
    // because guests also need maintenance updates.
    
    const socket = getSocket();

    // Only join private rooms if logged in
    if (user?.id) {
      joinUserRoom(user.id);

      if (['admin', 'superadmin', 'super_admin'].includes(user.role)) {
        joinAdminRoom();
      }
    }

    let invalidateTimer = null;

    const selectiveInvalidate = (scope) => {
      // Clear matching localStorage caches immediately even when target pages are unmounted
      invalidatePersistentLocalCaches(scope);

      // Clear existing timer
      clearTimeout(invalidateTimer);

      // Debounce invalidation to avoid rapid bursts
      invalidateTimer = setTimeout(() => {
        const keysToInvalidate = SCOPE_TO_KEYS[scope] || [scope];
        console.log(`[RealtimeSync] Invalidating cache for scope: ${scope}`, keysToInvalidate);

        // Only invalidate queries related to this scope
        keysToInvalidate.forEach(key => {
          queryClient.invalidateQueries({
            queryKey: [key],
            exact: false // Also invalidate derived queries
          });
        });
      }, 300); // Slightly longer debounce for batch updates
    };

    const relay = (eventName, scope) => (payload) => {
      const normalizedScope = (scope || eventName) === 'fast-food' ? 'fastfood' : (scope || eventName);
      window.dispatchEvent(new CustomEvent('realtime:data-updated', {
        detail: { eventName, payload, scope: normalizedScope }
      }));

      // Selectively invalidate based on scope
      selectiveInvalidate(normalizedScope);
    };

    const onOrderStatus = relay('orderStatusUpdate', 'orders');
    const onRealtimeUpdate = (payload) => {
      const scope = payload?.scope || 'system';
      
      // Special Handling for Maintenance Updates
      if (scope === 'maintenance' && payload.settings) {
        console.log('[RealtimeSync] Maintenance settings updated via socket:', payload.settings);
        localStorage.setItem('maintenance_settings', JSON.stringify(payload.settings));
        window.dispatchEvent(new CustomEvent('maintenance-settings-updated', { detail: payload.settings }));
      }

      relay('realtime:update', scope)(payload);
    };
    const onPaymentStatus = relay('paymentStatusUpdate', 'payments');
    const onInventoryReservation = relay('inventory:reservation', 'inventory');
    const onRefundStatus = relay('refund:status', 'payments');
    const onDisputeStatus = relay('dispute:status', 'payments');
    const onNotification = relay('notification', 'notifications');
    const onNotificationNew = relay('notification:new', 'notifications');

    socket.on('orderStatusUpdate', onOrderStatus);
    socket.on('realtime:update', onRealtimeUpdate);
    socket.on('paymentStatusUpdate', onPaymentStatus);
    socket.on('inventory:reservation', onInventoryReservation);
    socket.on('refund:status', onRefundStatus);
    socket.on('dispute:status', onDisputeStatus);
    socket.on('notification', onNotification);
    socket.on('notification:new', onNotificationNew);

    return () => {
      clearTimeout(invalidateTimer);
      socket.off('orderStatusUpdate', onOrderStatus);
      socket.off('realtime:update', onRealtimeUpdate);
      socket.off('paymentStatusUpdate', onPaymentStatus);
      socket.off('inventory:reservation', onInventoryReservation);
      socket.off('refund:status', onRefundStatus);
      socket.off('dispute:status', onDisputeStatus);
      socket.off('notification', onNotification);
      socket.off('notification:new', onNotificationNew);
    };
  }, [user?.id, user?.role, queryClient]);

  return null;
}
