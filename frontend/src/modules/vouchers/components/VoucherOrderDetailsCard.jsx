import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FaBox, FaTruck, FaCheckCircle, FaClock, FaMapMarkerAlt,
  FaCreditCard, FaMotorcycle, FaStore, FaUndo, FaUserTie,
  FaChevronDown, FaChevronUp, FaExternalLinkAlt, FaUser
} from 'react-icons/fa';
import { resolveImageUrl, FALLBACK_IMAGE } from '@/utils/imageUtils';
import { formatPrice } from '@/utils/currency';

const hasActiveFinalCustomerTask = (order) => {
  const tasks = Array.isArray(order?.deliveryTasks) ? order.deliveryTasks : [];
  return tasks.some((task) => {
    const isToCustomer = ['seller_to_customer', 'warehouse_to_customer', 'pickup_station_to_customer'].includes(task.deliveryType);
    const isToStation = order?.deliveryMethod === 'pick_station' && ['seller_to_pickup_station', 'warehouse_to_pickup_station'].includes(task.deliveryType);
    return (isToCustomer || isToStation) && task.status === 'in_progress';
  });
};

const getCustomerStatus = (order) => {
  const actualStatus = (order?.status || '').toLowerCase();
  const finalCustomerTaskActive = hasActiveFinalCustomerTask(order);
  const orderItems = order?.OrderItems || order?.items || [];
  const isFastFood = orderItems.length > 0 && orderItems.every(i => i.itemType === 'fastfood');
  const isPickStation = order?.deliveryMethod === 'pick_station';

  if (order?.returnStatus && order.returnStatus !== 'none') {
    const returnStatusMap = {
      requested: { label: 'Return in Progress', icon: FaUndo, color: 'text-orange-600', bg: 'bg-orange-50' },
      approved: { label: 'Return Approved', icon: FaCheckCircle, color: 'text-indigo-600', bg: 'bg-indigo-50' },
      rejected: { label: 'Return Rejected', icon: FaClock, color: 'text-red-600', bg: 'bg-red-50' },
      item_collected: { label: 'Item Picked Up', icon: FaTruck, color: 'text-orange-600', bg: 'bg-orange-50' },
      item_received: { label: 'Received at WH', icon: FaStore, color: 'text-purple-600', bg: 'bg-purple-50' },
      partially_returned: { label: 'Partially Returned', icon: FaUndo, color: 'text-emerald-600', bg: 'bg-emerald-50' },
      returned: { label: 'Returned', icon: FaCheckCircle, color: 'text-emerald-700', bg: 'bg-emerald-100' }
    };
    if (returnStatusMap[order.returnStatus]) return returnStatusMap[order.returnStatus];
  }

  if (actualStatus === 'return_in_progress') {
    return { label: 'Return in Progress', icon: FaUndo, color: 'text-orange-600', bg: 'bg-orange-100' };
  }
  if (['delivered', 'completed'].includes(actualStatus)) {
    return { label: 'Delivered', icon: FaCheckCircle, color: 'text-emerald-600', bg: 'bg-emerald-100' };
  }
  if (finalCustomerTaskActive || actualStatus === 'in_transit') {
    return { label: 'In Transit', icon: FaTruck, color: 'text-orange-600', bg: 'bg-orange-100' };
  }
  if (actualStatus === 'cancelled') {
    return { label: 'Cancelled', icon: FaClock, color: 'text-red-600', bg: 'bg-red-100' };
  }
  if (['failed', 'returned'].includes(actualStatus)) {
    return { label: actualStatus === 'returned' ? 'Returned' : 'Failed', icon: FaClock, color: 'text-red-600', bg: 'bg-red-100' };
  }
  if (['order_placed', 'placed'].includes(actualStatus)) {
    return { label: 'Order Placed', icon: FaClock, color: 'text-yellow-600', bg: 'bg-yellow-100' };
  }
  if (['seller_confirmed', 'super_admin_confirmed', 'processing'].includes(actualStatus)) {
    if (isFastFood && actualStatus === 'super_admin_confirmed') {
      return { label: 'Preparing', icon: FaClock, color: 'text-orange-600', bg: 'bg-orange-50' };
    }
    return { label: 'Processing', icon: FaBox, color: 'text-blue-600', bg: 'bg-blue-100' };
  }
  if (['at_warehouse', 'en_route_to_warehouse', 'en_route_to_pick_station', 'at_pick_station', 'shipped'].includes(actualStatus)) {
    if (isFastFood) {
      return { label: 'Out for Delivery', icon: FaTruck, color: 'text-orange-600', bg: 'bg-orange-50' };
    }
    return { label: 'Shipped', icon: FaTruck, color: 'text-purple-600', bg: 'bg-purple-100' };
  }
  if (actualStatus === 'ready_for_pickup') {
    return { label: isPickStation ? 'Ready for Pickup' : 'Shipped', icon: FaTruck, color: 'text-purple-600', bg: 'bg-purple-100' };
  }

  return { label: 'Processing', icon: FaBox, color: 'text-blue-600', bg: 'bg-blue-100' };
};

const getOrderItemImage = (item) => {
  const ff = item?.FastFood || item?.fastFood;
  if (ff) {
    return ff.mainImage || ff.image || ff.coverImage;
  }

  const p = item?.Product || item?.product;
  if (p) {
    let galleryFirst = null;
    if (Array.isArray(p.images) && p.images.length > 0) {
      galleryFirst = p.images[0];
    } else if (typeof p.images === 'string' && p.images.startsWith('[')) {
      try {
        const parsed = JSON.parse(p.images);
        if (Array.isArray(parsed) && parsed.length > 0) galleryFirst = parsed[0];
      } catch {
        galleryFirst = null;
      }
    }
    return p.coverImage || p.mainImage || p.image || galleryFirst;
  }

  const svc = item?.Service || item?.service;
  if (svc) {
    return svc.coverImage || svc.image;
  }

  return null;
};

const formatDate = (d) => {
  if (!d) return '';
  return new Date(d).toLocaleString('en-KE', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
};

/**
 * Renders full My Orders-equivalent order details for an order associated with a voucher redemption.
 */
const VoucherOrderDetailsCard = ({ order, fallbackOrderNumber, fallbackOrderId, user, defaultExpanded = true }) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (!order) {
    const trackRef = fallbackOrderNumber || fallbackOrderId;
    return (
      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
          <FaBox className="text-emerald-600" />
          <span>Order #{fallbackOrderNumber || fallbackOrderId}</span>
        </div>
        {trackRef && (
          <Link
            to={`/track/${encodeURIComponent(trackRef)}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] uppercase tracking-wider"
          >
            <span>Track Order</span>
            <FaExternalLinkAlt className="w-2.5 h-2.5" />
          </Link>
        )}
      </div>
    );
  }

  const statusInfo = getCustomerStatus(order);
  const StatusIcon = statusInfo.icon || FaClock;
  const isMealSub = Boolean(order.orderNumber?.startsWith('MEAL-') || order.paymentType === 'subscription' || order.subscriptionId);
  const items = Array.isArray(order.OrderItems) ? order.OrderItems : (Array.isArray(order.items) ? order.items : []);
  const itemsTotal = items.reduce((sum, item) => sum + (Number(item.total) || ((Number(item.price) || 0) * (Number(item.quantity) || 1))), 0);
  const deliveryTotal = (order.deliveryFee != null && Number.isFinite(Number(order.deliveryFee)))
    ? Number(order.deliveryFee)
    : items.reduce((sum, item) => sum + (Number(item.deliveryFee) || 0), 0);
  const voucherTotal = Number(order.voucherAmount || 0);
  const discountTotal = Number(order.discountAmount || 0);
  const orderTotal = order.total != null ? Number(order.total) : Math.max(0, itemsTotal + deliveryTotal - voucherTotal - discountTotal);

  const isPickStation = order.deliveryMethod === 'pick_station';
  const isHome = !isPickStation && (
    order.deliveryMethod === 'home_delivery' ||
    order.deliveryMethod === 'seller_to_customer' ||
    order.deliveryMethod === 'direct_delivery' ||
    Boolean(order.deliveryAddress)
  );
  const DeliveryIcon = isPickStation ? FaStore : FaMotorcycle;
  const pStationName = order.PickupStation?.name || order.pickStation || 'Station pending';
  const pStationLoc = order.PickupStation?.location || order.PickupStation?.address;

  const paymentSettled = Boolean(order.paymentConfirmed) || order.paymentMethod === 'wallet' || order.paymentMethod === 'loyalty_points' || (
    order.paymentType === 'cash_on_delivery' &&
    ['delivered', 'completed'].includes(String(order.status || '').toLowerCase())
  );
  const hasVoucher = Boolean(order.voucherCode || voucherTotal > 0);

  const trackRef = order.trackingNumber || order.orderNumber;
  const assignedTask = Array.isArray(order.deliveryTasks)
    ? order.deliveryTasks.find(t => t.deliveryAgent)
    : null;

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
      {/* Order Header (mirrors My Orders) */}
      <div
        onClick={() => setExpanded(prev => !prev)}
        className="p-3.5 sm:p-4 border-b border-slate-100 dark:border-slate-800 cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className={`p-2.5 rounded-xl ${statusInfo.bg} shrink-0`}>
              <StatusIcon className={`h-4 w-4 sm:h-5 sm:w-5 ${statusInfo.color}`} />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs sm:text-sm font-black text-blue-900 dark:text-blue-300 uppercase tracking-tight">
                  Order #{order.orderNumber}
                </span>
                {isMealSub && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                    Meal Plan {order.deliveryTimePreference ? `• ${order.deliveryTimePreference}` : ''}
                  </span>
                )}
                {(order.isMarketingOrder || order.marketerId) && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-blue-50 text-blue-600 text-[9px] font-black uppercase rounded-md border border-blue-100">
                    <FaUserTie size={9} /> Marketer Order
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-semibold">
                {order.trackingNumber && (
                  <span className="font-mono text-slate-600 dark:text-slate-300">
                    TRK: {order.trackingNumber}
                  </span>
                )}
                {order.estimatedDelivery ? (
                  <span className="text-blue-700 dark:text-blue-400 font-bold">
                    Est. Delivery: {new Date(order.estimatedDelivery).toLocaleDateString('en-KE', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                    {order.deliveryTimePreference ? ` · ${order.deliveryTimePreference}` : ''}
                  </span>
                ) : (
                  <span>Placed {formatDate(order.createdAt)}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-0 border-slate-100 dark:border-slate-800 shrink-0">
            <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider ${statusInfo.bg} ${statusInfo.color}`}>
              <StatusIcon className="h-3 w-3" />
              <span>{statusInfo.label}</span>
            </div>

            <div className="text-right">
              {isMealSub ? (
                <>
                  <p className="text-sm sm:text-base font-black tracking-tight text-emerald-700">Plan Covered</p>
                  <p className="text-[9px] text-slate-400 font-bold uppercase">Subscription</p>
                </>
              ) : hasVoucher && voucherTotal > 0 ? (
                <>
                  <p className="text-sm sm:text-base font-black tracking-tight text-slate-900 dark:text-white">
                    {formatPrice(Number(orderTotal || 0) + voucherTotal)}
                  </p>
                  <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                    🎟️ -{formatPrice(voucherTotal)} •{' '}
                    <span className={paymentSettled || Number(orderTotal || 0) <= 0 ? 'text-emerald-600' : 'text-orange-600'}>
                      {paymentSettled || Number(orderTotal || 0) <= 0 ? 'Paid' : `Due: ${formatPrice(orderTotal)}`}
                    </span>
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm sm:text-base font-black tracking-tight text-slate-900 dark:text-white">
                    {formatPrice(orderTotal)}
                  </p>
                  <p className="text-[9px] text-slate-400 font-bold uppercase">
                    {paymentSettled ? 'Paid' : 'Payable Total'}
                  </p>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded(prev => !prev);
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label={expanded ? 'Collapse order details' : 'Expand order details'}
            >
              {expanded ? <FaChevronUp className="w-3.5 h-3.5" /> : <FaChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Expanded Full Order Details (mirrors CustomerOrders.jsx) */}
      {expanded && (
        <div className="space-y-4">
          {/* Action / Status Strip */}
          <div className="px-3.5 py-3 sm:px-5 bg-blue-50/50 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 text-[10px] text-blue-600 dark:text-blue-400 font-bold uppercase tracking-wider bg-blue-100/60 dark:bg-blue-950/60 px-3 py-1 rounded-full">
                {!['delivered', 'completed', 'cancelled', 'failed', 'returned'].includes((order.status || '').toLowerCase()) && (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-600"></span>
                  </span>
                )}
                <span>
                  {['delivered', 'completed', 'cancelled'].includes((order.status || '').toLowerCase()) ? 'History Only' : 'In Progress'}
                </span>
              </div>

              {trackRef && (
                <Link
                  to={`/track/${encodeURIComponent(trackRef)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-[10px] font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors uppercase tracking-wider"
                >
                  <span>Track Order</span>
                  <FaExternalLinkAlt className="w-2.5 h-2.5" />
                </Link>
              )}

              {user && order.id && (
                <>
                  <Link
                    to={`/customer/orders/${order.id}/track`}
                    className="inline-flex items-center gap-1 px-3 py-1 text-[10px] font-bold text-emerald-700 bg-emerald-100 hover:bg-emerald-200 rounded-lg transition-colors uppercase tracking-wider"
                  >
                    Live Tracking
                  </Link>
                  <Link
                    to="/customer/orders"
                    className="inline-flex items-center gap-1 px-3 py-1 text-[10px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors uppercase tracking-wider"
                  >
                    Open My Orders
                  </Link>
                </>
              )}
            </div>

            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
              {order.actualDelivery
                ? `Delivered ${formatDate(order.actualDelivery)}`
                : `Placed ${formatDate(order.createdAt)}`}
            </div>
          </div>

          <div className="px-3.5 pb-4 sm:px-5 space-y-5">
            {/* Delivery, Payment & Marketer Info Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Delivery Information */}
              <div>
                <h4 className="text-[10px] sm:text-xs font-black text-slate-400 mb-2 uppercase tracking-widest flex items-center">
                  <FaMapMarkerAlt className="mr-1.5" />
                  Delivery Information
                </h4>
                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2 bg-slate-50/70 dark:bg-slate-800/50 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700">
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-400 font-medium">Method</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {isHome ? '🏠 Home Delivery' : '🏪 Pick Station'}
                    </span>
                  </div>

                  {order.customerName && (
                    <div className="flex justify-between items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-700">
                      <span className="text-slate-400 font-medium flex items-center gap-1">
                        <FaUser className="w-2.5 h-2.5" /> Recipient
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 text-right">
                        {order.customerName}{order.customerPhone ? ` (${order.customerPhone})` : ''}
                      </span>
                    </div>
                  )}

                  {isHome ? (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-700">
                      <span className="text-slate-400 font-medium block mb-0.5">Delivery Address</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 break-words">
                        {order.deliveryAddress || 'Address pending'}
                      </span>
                      {order.addressDetails && (
                        <span className="text-[11px] text-slate-500 block mt-0.5">{order.addressDetails}</span>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                      <div>
                        <span className="text-slate-400 font-medium block mb-0.5">Pick Station</span>
                        <span className="font-bold text-blue-600 dark:text-blue-400 block">{pStationName}</span>
                        {pStationLoc && (
                          <span className="text-[11px] text-slate-500 block mt-0.5 italic">{pStationLoc}</span>
                        )}
                      </div>
                      {order.deliveryAddress && (
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700">
                          <span className="text-[10px] text-slate-400 uppercase font-bold block mb-0.5">Billing Address</span>
                          <span className="text-xs text-slate-500 block break-words">{order.deliveryAddress}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {order.deliveryNotes && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-700">
                      <span className="text-slate-400 font-medium block mb-0.5">Delivery Notes</span>
                      <span className="text-[11px] text-slate-600 dark:text-slate-300">{order.deliveryNotes}</span>
                    </div>
                  )}

                  {order.Warehouse && (
                    <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-700">
                      <span className="text-[10px] text-blue-500 font-bold uppercase">
                        Warehouse{order.Warehouse.name ? `: ${order.Warehouse.name}` : ''}
                      </span>
                      <span className="text-[10px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-bold">
                        Distributed
                      </span>
                    </div>
                  )}

                  {order.batch?.expectedDelivery && (
                    <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-700">
                      <span className="text-[10px] text-slate-500 font-bold uppercase flex items-center gap-1">
                        <FaClock className="text-orange-500" /> Expected Delivery
                      </span>
                      <span className="text-[11px] font-black text-orange-600 bg-orange-50 px-2 py-0.5 rounded-lg border border-orange-100">
                        {order.batch.expectedDelivery}
                      </span>
                    </div>
                  )}

                  {assignedTask?.deliveryAgent && (
                    <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-700">
                      <span className="text-slate-400 font-medium">Delivery Agent</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {assignedTask.deliveryAgent.name}{assignedTask.deliveryAgent.phone ? ` · ${assignedTask.deliveryAgent.phone}` : ''}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Information */}
              <div>
                <h4 className="text-[10px] sm:text-xs font-black text-slate-400 mb-2 uppercase tracking-widest flex items-center">
                  <FaCreditCard className="mr-1.5" />
                  Payment Information
                </h4>
                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2 bg-slate-50/70 dark:bg-slate-800/50 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 font-medium">Method</span>
                    <span className="font-black text-slate-900 dark:text-white uppercase">
                      {order.paymentMethod || 'N/A'}
                    </span>
                  </div>

                  {hasVoucher && (
                    <div className="flex justify-between items-center pt-1.5 border-t border-slate-100 dark:border-slate-700 text-emerald-700 dark:text-emerald-400">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Voucher Paid</span>
                      <span className="font-bold">
                        {order.voucherCode || 'Voucher'}: -{formatPrice(voucherTotal)}
                      </span>
                    </div>
                  )}

                  {discountTotal > 0 && (
                    <div className="flex justify-between items-center pt-1.5 border-t border-slate-100 dark:border-slate-700 text-blue-700 dark:text-blue-400">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">
                        Promo{order.promoCode ? ` (${order.promoCode})` : ''}
                      </span>
                      <span className="font-bold">-{formatPrice(discountTotal)}</span>
                    </div>
                  )}

                  <div className="flex justify-between items-center gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-700">
                    <span className="text-slate-400 font-medium">Payment Status</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-tight text-right ${paymentSettled
                        ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-orange-50 text-orange-600 dark:bg-orange-950 dark:text-orange-300'
                      }`}>
                      {paymentSettled
                        ? (hasVoucher && orderTotal > 0 ? 'Fully Paid (Voucher + Prepay)' : hasVoucher ? 'Fully Paid (Voucher)' : 'Paid')
                        : (hasVoucher ? `Partially Paid (Voucher) • ${formatPrice(orderTotal)} Due on Delivery` : 'Pending on Delivery')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Marketer Information (if applicable) */}
              {(order.isMarketingOrder || order.marketerId || order.marketer) && (
                <div className="sm:col-span-2">
                  <h4 className="text-[10px] sm:text-xs font-black text-slate-400 mb-2 uppercase tracking-widest flex items-center">
                    <FaUserTie className="mr-1.5" />
                    Marketer Information
                  </h4>
                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 bg-blue-50/40 dark:bg-blue-950/30 p-3.5 rounded-2xl border border-blue-100/70 dark:border-blue-900/50">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-400 font-medium">Placed By</span>
                      <span className="font-black text-slate-900 dark:text-white uppercase">
                        {order.marketer?.name || (order.isMarketingOrder ? 'Authorized Marketer' : 'System Marketer')}
                      </span>
                    </div>
                    {order.marketer?.phone && (
                      <div className="flex justify-between items-center pt-1 border-t border-blue-100/40 dark:border-blue-900/40">
                        <span className="text-slate-400 font-medium">Contact</span>
                        <span className="font-bold text-blue-600 dark:text-blue-400">{order.marketer.phone}</span>
                      </div>
                    )}
                    {order.marketer?.email && (
                      <div className="flex justify-between items-center pt-1">
                        <span className="text-slate-400 font-medium">Email</span>
                        <span className="italic text-slate-500">{order.marketer.email}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Order Items (mirrors My Orders) */}
            {items.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <h4 className="text-[10px] sm:text-xs font-black text-slate-400 mb-3 uppercase tracking-widest">
                  Order Items ({items.length})
                </h4>
                <div className="space-y-2.5">
                  {items.map((item, idx) => {
                    return (
                      <div
                        key={item.id || idx}
                        className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 bg-slate-50/70 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700"
                      >
                        <div className="flex items-center gap-3 w-full sm:w-auto">
                          <div className="w-14 h-14 sm:w-16 sm:h-16 bg-slate-200 dark:bg-slate-700 rounded-xl flex-shrink-0 overflow-hidden shadow-xs">
                            <img
                              src={resolveImageUrl(getOrderItemImage(item))}
                              alt={item.itemLabel || item.name || 'Order item'}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.currentTarget.src = FALLBACK_IMAGE;
                              }}
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h5 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-tight line-clamp-2">
                              {item.itemLabel || item.name || item.Product?.name || item.FastFood?.name || item.Service?.title || 'Order Item'}
                            </h5>
                            {item.returnStatus && item.returnStatus !== 'none' && (
                              <span className={`inline-block mt-1 text-[9px] px-2 py-0.5 rounded-full font-black uppercase ${item.returnStatus === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'
                                }`}>
                                {item.returnStatus === 'requested'
                                  ? 'Return Requested'
                                  : item.returnStatus === 'approved'
                                    ? 'Return Approved'
                                    : item.returnStatus === 'completed'
                                      ? 'Returned'
                                      : `Return: ${item.returnStatus}`}
                              </span>
                            )}
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider mt-0.5">
                              Qty: {item.quantity}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between w-full sm:w-auto sm:ml-auto pt-2 sm:pt-0 border-t sm:border-0 border-slate-100 dark:border-slate-700">
                          <div className="flex flex-col sm:items-end">
                            <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tracking-tight">
                              {formatPrice(Number(item.total) || (Number(item.price || 0) * Number(item.quantity || 1)))}
                            </p>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                              {formatPrice(item.price)} × {item.quantity}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Order Totals Breakdown */}
                <div className="mt-4 pt-3 border-t border-dashed border-slate-300 dark:border-slate-700">
                  <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 space-y-2 text-xs sm:text-sm">
                    <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                      <span>Items Total</span>
                      <span>{formatPrice(itemsTotal)}</span>
                    </div>
                    <div className="flex justify-between items-center text-slate-600 dark:text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <DeliveryIcon className={isPickStation ? 'text-green-500' : 'text-blue-500'} size={12} />
                        <span>{isPickStation ? 'Pick Station Fee' : 'Delivery Fee'}</span>
                      </span>
                      {deliveryTotal > 0 ? (
                        <span>{formatPrice(deliveryTotal)}</span>
                      ) : (
                        <span className="text-green-600 font-medium">Free</span>
                      )}
                    </div>
                    {discountTotal > 0 && (
                      <div className="flex justify-between items-center text-blue-700 dark:text-blue-400 font-semibold">
                        <span>Promo Discount {order.promoCode ? `(${order.promoCode})` : ''}</span>
                        <span>-{formatPrice(discountTotal)}</span>
                      </div>
                    )}
                    {voucherTotal > 0 ? (
                      <>
                        <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white">
                          <span>Order Amount</span>
                          <span>{formatPrice(Number(orderTotal || 0) + voucherTotal)}</span>
                        </div>
                        <div className="flex justify-between items-center text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-lg">
                          <span>🎟️ Paid by Voucher ({order.voucherCode || 'Voucher Credit'})</span>
                          <span>-{formatPrice(voucherTotal)}</span>
                        </div>
                        <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-700">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {order.paymentConfirmed || Number(orderTotal || 0) <= 0
                              ? 'Balance Paid'
                              : 'Balance Due on Delivery'}
                          </span>
                          <span className={`font-bold text-base ${order.paymentConfirmed || Number(orderTotal || 0) <= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-orange-600 dark:text-orange-400'}`}>
                            {formatPrice(orderTotal)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-700">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {order.paymentConfirmed ? 'Total Paid' : 'Order Total'}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white text-base">
                          {formatPrice(orderTotal)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Deduplicate all orders linked to a voucher (via redemptions or associatedOrders).
 */
export const collectVoucherOrders = (voucher) => {
  if (!voucher) return [];
  const entries = [];
  const seenKeys = new Set();

  const pushEntry = (orderObj, fallbackOrderId = null, fallbackOrderNumber = null, redemptionAmount = null) => {
    const id = orderObj?.id || fallbackOrderId || null;
    const num = orderObj?.orderNumber || fallbackOrderNumber || null;
    const key = id ? `id:${id}` : (num ? `num:${num}` : null);
    if (!key || seenKeys.has(key)) return;
    seenKeys.add(key);
    entries.push({
      key,
      order: orderObj || null,
      fallbackOrderId: id,
      fallbackOrderNumber: num,
      redemptionAmount
    });
  };

  (voucher.redemptions || []).forEach((r) => {
    if (r.order || r.orderId || r.orderNumber) {
      pushEntry(r.order, r.orderId, r.orderNumber, r.amount);
    }
  });

  (voucher.associatedOrders || []).forEach((ord) => {
    pushEntry(ord, ord.id, ord.orderNumber, ord.voucherAmount);
  });

  return entries;
};

/**
 * Shared collapsible voucher expansion panel showing:
 * 1) Orders that used this voucher (each expandable via VoucherOrderDetailsCard)
 * 2) Redemption & Audit Ledger
 */
export const VoucherExpandedDetails = ({ voucher, user }) => {
  const orderEntries = collectVoucherOrders(voucher);
  const redemptions = Array.isArray(voucher?.redemptions) ? voucher.redemptions : [];

  return (
    <div className="space-y-5">
      {/* Orders Using This Voucher */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <FaBox className="w-3.5 h-3.5 text-emerald-600" />
            <span>Orders Using This Voucher ({orderEntries.length})</span>
          </h4>
          {orderEntries.length > 0 && (
            <span className="text-[11px] text-slate-400">Click an order to view full details</span>
          )}
        </div>

        {orderEntries.length === 0 ? (
          <p className="text-xs text-slate-400 py-1">No orders have redeemed this voucher yet.</p>
        ) : (
          <div className="space-y-2.5">
            {orderEntries.map((entry) => (
              <VoucherOrderDetailsCard
                key={entry.key}
                order={entry.order}
                fallbackOrderId={entry.fallbackOrderId}
                fallbackOrderNumber={entry.fallbackOrderNumber}
                user={user}
                defaultExpanded={false}
              />
            ))}
          </div>
        )}
      </div>

      {/* Redemption & Audit Ledger */}
      <div className="space-y-2.5 pt-3 border-t border-slate-200/70 dark:border-slate-800">
        <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
          Redemption & Audit Ledger ({redemptions.length})
        </h4>

        {redemptions.length === 0 ? (
          <p className="text-xs text-slate-400">No ledger transactions recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-200/60 dark:divide-slate-800 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 px-4">
            {redemptions.map((r, i) => (
              <div key={r.id || i} className="py-2.5 flex items-center justify-between text-xs gap-4">
                <div className="space-y-0.5 flex-1 min-w-0">
                  <span className={`font-semibold capitalize ${r.type === 'purchase' ? 'text-emerald-600' :
                      r.type === 'refund_restoration' ? 'text-blue-600' :
                        r.type === 'redemption' ? 'text-rose-600' :
                          'text-slate-900 dark:text-white'
                    }`}>
                    {String(r.type || 'transaction').replace(/_/g, ' ')}
                  </span>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                    {(r.orderNumber || r.orderId) ? (
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        Order #{r.orderNumber || r.orderId}
                      </span>
                    ) : (
                      <span>{r.notes || `Transaction #${r.id || i + 1}`}</span>
                    )}
                    <span>•</span>
                    <span>{formatDate(r.createdAt)}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className={`font-bold ${r.type === 'redemption' ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {r.type === 'redemption' ? '-' : '+'}KES {Number(r.amount || 0).toLocaleString()}
                  </span>
                  <p className="text-[11px] text-slate-400">
                    New Balance: KES {Number(r.newBalance || 0).toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default VoucherOrderDetailsCard;
