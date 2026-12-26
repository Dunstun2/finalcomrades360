import React from 'react';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { useWishlist } from '@/contexts/WishlistContext';
import { useToast } from '@/shared/components/use-toast';
import { FaLeaf, FaFire, FaClock, FaLocationArrow, FaHeart } from 'react-icons/fa';
import { resolveImageUrl, getResizedImageUrl } from '@/utils/imageUtils';
import { fastFoodService } from '@/modules/fastfood/services/fastFoodService';
import { formatPrice } from '@/utils/currency';
import { recursiveParse, ensureArray } from '@/utils/parsingUtils';

import { useLocation, useNavigate } from 'react-router-dom';
import api from '@/shared/services/api';

export default function FastFoodCard({
  item,
  navigate: navigateProp,
  renderActions,
  onView,
  clickable = true,
  contentClassName = '',
  className,
  showBasePrice = false,
  hideImageBadges = false,
  imageHeight = '',
  hideTitle = false,
  preparationChoice // NEW: 'ready' or 'made_to_order' based on which section customer clicked from
}) {
  const navigateHook = useNavigate();
  const navigate = navigateProp || navigateHook;
  const { addToCart, cart } = useCart();
  const { user } = useAuth();
  const isMarketing = localStorage.getItem('marketing_mode') === 'true';
  const { toast } = useToast();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const isWishlisted = isInWishlist(item.id, 'fastfood');
  const location = useLocation();

  const availability = fastFoodService.getAvailabilityStatus(item);
  const isOpen = availability.state === 'OPEN';

  const handleView = (e, extraState = {}) => {
    e?.stopPropagation?.();
    e?.preventDefault?.();

    logAction('click');

    // Pass preparationChoice to detail page
    const navigationState = {
      from: location.pathname,
      preparationChoice, // Pass which section user clicked from
      ...extraState
    };

    if (onView) onView(item);
    else if (navigate) navigate(`/fastfood/${item.id}`, { state: navigationState });
  };

  const logAction = async (actionType) => {
    try {
      await api.post('/analytics/log-action', {
        itemId: item.id,
        itemType: 'fastfood',
        actionType,
        sessionId: sessionStorage.getItem('site_session_id'),
        userId: user?.id
      });
    } catch (err) {
      console.warn(`[Analytics] ${actionType} tracking failed:`, err.message);
    }
  };

  const checkCartConflicts = () => {
    const cartItems = Array.isArray(cart?.items) ? cart.items : [];
    if (!cartItems.length) return { ok: true };

    const vendorId = String(item?.vendor || item?.vendorId || item?.sellerId || '');
    const currentVendorName = item?.vendorDetail?.businessNames?.kitchen || item?.kitchenVendor || item?.vendorDetail?.businessName || item?.vendorDetail?.name || 'this vendor';

    const fastFoodItems = cartItems.filter((cartItem) => cartItem.itemType === 'fastfood' || cartItem.fastFoodId);
    if (!fastFoodItems.length) return { ok: true };

    const firstCartVendor = fastFoodItems.find(Boolean);
    const existingVendorId = String(
      firstCartVendor?.fastFood?.vendor ||
      firstCartVendor?.fastFood?.vendorId ||
      firstCartVendor?.fastFood?.sellerId ||
      ''
    );

    if (existingVendorId && vendorId && existingVendorId !== vendorId) {
      return {
        code: 'different-fastfood-seller',
        ok: false,
        reason: `Your cart already has items from another vendor. Fast food checkout must stay with one vendor (${currentVendorName}).`
      };
    }

    return { ok: true };
  };


  const handleBuyNow = async (e) => {
    e?.stopPropagation?.();
    e?.preventDefault?.();

    if (!isOpen) {
      toast({
        title: 'Shop Closed',
        description: availability.reason || 'This vendor is currently not taking orders.',
        variant: 'destructive'
      });
      return;
    }

    // Redirect to details (auto-add removed as per request)
    logAction('conversion'); // Counting "Order Now" as a conversion attempt
    handleView(e);
  };

  const handleAddToCart = handleBuyNow;

  const handleWishlistToggle = async (e) => {
    e.stopPropagation();
    e.preventDefault();

    if (!user) {
      toast({
        title: 'Login Required',
        description: 'Please log in to add items to your wishlist',
        variant: 'destructive'
      });
      return;
    }

    try {
      await toggleWishlist(item.id, 'fastfood');
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to update wishlist.',
        variant: 'destructive'
      });
    }
  };

  const dietaryTags = ensureArray(item.dietaryTags);
  const isSpicy = dietaryTags.includes('Spicy');
  const isVeg = dietaryTags.includes('Vegetarian') || dietaryTags.includes('Vegan');

  const variants = ensureArray(item.sizeVariants);
  const firstVariant = variants.length > 0 ? (variants.find(v => Number(v.stock ?? 1) > 0) || variants[0]) : null;

  const finalPrice = showBasePrice
    ? Number(item.basePrice || 0)
    : Number(
      firstVariant?.discountPrice ||
      firstVariant?.displayPrice ||
      firstVariant?.basePrice ||
      firstVariant?.price ||
      item.discountPrice ||
      item.displayPrice ||
      item.basePrice ||
      item.price ||
      0
    );

  const originalPrice = Number(
    firstVariant?.displayPrice ||
    firstVariant?.basePrice ||
    firstVariant?.price ||
    item.displayPrice ||
    item.basePrice ||
    item.price ||
    0
  );

  const hasDiscount = !showBasePrice && (
    (firstVariant && Number(firstVariant.discountPercentage) > 0) ||
    (!firstVariant && Number(item.discountPercentage) > 0)
  ) && finalPrice < originalPrice;

  const isFixedWidth = className?.includes('w-[') || className?.includes('min-w-[');
  const cardBase = isFixedWidth ? className : `w-full ${className || ''}`;

  const isBannerCard = hideImageBadges && hideTitle;

  return (
    <div
      onClick={(e) => handleView(e)}
      className={`flex-shrink-0 bg-white rounded-lg shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden group flex flex-col border border-gray-100 cursor-pointer ${!isOpen ? 'opacity-90' : ''} ${cardBase} ${isBannerCard ? 'h-full min-h-0' : ''}`}
      style={isBannerCard ? { display: 'flex', flexDirection: 'column', height: '100%' } : {}}
    >
      <div
        className={`relative overflow-hidden bg-gray-100 ${isBannerCard ? 'flex-grow-2 min-h-0' : imageHeight || 'h-28 sm:h-40 md:h-48'}`}
        style={isBannerCard ? { flexBasis: '66.666%' } : {}}
      >
        <img
          src={resolveImageUrl(item.mainImage, null, item.updatedAt)}
          alt={item.name}
          loading="lazy"
          decoding="async"
          width="210"
          height="192"
          className={`w-full h-full object-cover object-center transition-transform duration-300 ${!isOpen ? 'grayscale-[0.4] brightness-90' : ''}`}
          onError={(e) => {
            e.target.onError = null; // prevent infinite retry loop
            e.target.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='210' height='192' viewBox='0 0 210 192'%3E%3Crect width='210' height='192' fill='%23f3f4f6'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' font-family='sans-serif' font-size='14' fill='%239ca3af'%3ENo Image%3C/text%3E%3C/svg%3E";
          }}
        />

        {!hideImageBadges && (
          <div className="absolute top-3 right-3 flex flex-col items-end gap-2 z-[20]">
            {isMarketing && Number(item.marketingCommission || 0) > 1 && (
              <span className="bg-purple-600 text-white text-[10px] font-black px-2.5 py-1 rounded-lg shadow-md border border-purple-500 w-fit">
                KSH {Number(item.marketingCommission).toFixed(2)}
              </span>
            )}

          </div>
        )}

        {!hideImageBadges && !isOpen && availability.reason && (
          <div className="absolute inset-0 z-[10] bg-black/30 flex items-center justify-center p-4">
            <div className="bg-white/90 backdrop-blur px-3 py-1.5 rounded-lg border border-white/50 shadow-xl flex items-center gap-2">
              <FaClock className="text-gray-600" size={12} />
              <span className="text-[10px] font-bold text-gray-800 uppercase tracking-tight">{availability.reason}</span>
            </div>
          </div>
        )}


        {!hideImageBadges && !renderActions && (
          <button
            onClick={handleWishlistToggle}
            className={`absolute top-0 left-0 sm:top-2 sm:left-2 z-[25] transition-colors ${isWishlisted ? 'text-green-600' : 'text-red-700 hover:text-red-600'}`}
            title={isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}
          >
            <FaHeart size={16} />
          </button>
        )}

        {!hideImageBadges && (
          <div className="absolute top-1 left-7 sm:top-2 sm:left-8 z-[20]">
            {(() => {
              const rawPrep = String(item?.preparationType || '').toLowerCase().trim();
              const isBothItem = rawPrep === 'both' || rawPrep === 'flexible' || (rawPrep !== 'ready' && rawPrep !== 'ready_to_order' && rawPrep !== 'ready_food' && Number(item?.readyQuantity || 0) > 0);
              const isReadyItem = rawPrep === 'ready' || rawPrep === 'ready_to_order' || rawPrep === 'ready_food';
              if (preparationChoice === 'ready' || (preparationChoice !== 'made_to_order' && isReadyItem)) {
                return (
                  <span className="bg-emerald-600/95 backdrop-blur-sm text-white text-[9px] sm:text-[10px] font-black px-1.5 sm:px-2 py-0.5 rounded shadow flex items-center gap-0.5" title="Already prepared & ready for instant dispatch">
                    ⚡ Ready Now
                  </span>
                );
              }
              if (preparationChoice !== 'made_to_order' && isBothItem) {
                return (
                  <span className="bg-blue-600/95 backdrop-blur-sm text-white text-[9px] sm:text-[10px] font-black px-1.5 sm:px-2 py-0.5 rounded shadow flex items-center gap-0.5" title="Available both ready now and prepared on order">
                    🔄 Both
                  </span>
                );
              }
              return (
                <span className="bg-orange-500/95 backdrop-blur-sm text-white text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded shadow flex items-center gap-0.5" title="Prepared fresh on order">
                  👨‍🍳 Made on Order
                </span>
              );
            })()}
          </div>
        )}

        {!hideImageBadges && (
          <div className="absolute bottom-3 right-3 flex gap-1">
            {isVeg && (
              <span className="bg-green-100 text-green-700 p-1.5 rounded-full shadow-sm" title="Vegetarian/Vegan">
                <FaLeaf size={12} />
              </span>
            )}
            {isSpicy && (
              <span className="bg-red-100 text-red-700 p-1.5 rounded-full shadow-sm" title="Spicy">
                <FaFire size={12} />
              </span>
            )}
          </div>
        )}
      </div>

      <div
        className={`${contentClassName} px-0 py-0 sm:px-0 flex flex-col ${isBannerCard ? 'flex-grow-1 min-h-0' : ''}`}
        style={isBannerCard ? { flexBasis: '33.333%' } : {}}
      >
        {!hideTitle && (
          <h3
            className="px-2 sm:px-3 font-display font-semibold text-gray-900 mb-1 leading-tight tracking-tight group-hover:text-blue-600 transition-colors text-sm sm:text-base truncate whitespace-nowrap"
            title={item.name}
          >
            {item.name}
          </h3>
        )}

        <div className="px-2 sm:px-3 mb-1 flex flex-col justify-start min-h-[38px] sm:min-h-[42px]">
          <span className={`font-sans text-sm sm:text-base font-black leading-tight ${isOpen ? 'text-gray-900' : 'text-gray-500'}`}>
            {formatPrice(finalPrice)}
          </span>
          <div className="flex items-center -mt-0.5">
            {hasDiscount ? (
              <span className="text-[10px] sm:text-xs text-gray-400 line-through leading-tight">{formatPrice(originalPrice)}</span>
            ) : (
              <span className="text-[10px] sm:text-xs text-gray-400 invisible leading-tight">-</span>
            )}
          </div>
        </div>

        {/* Removed spacer below price */}

        <div>
          {renderActions ? (
            renderActions({ handleAddToCart, handleView, isOpen })
          ) : (
            <div className="flex items-center border-t border-gray-100 p-1">
              <button
                onClick={handleBuyNow}
                className={`w-full px-2 py-2 rounded-md text-xs font-bold transition-all duration-200 flex items-center justify-center gap-2 shadow-sm
                  ${isOpen
                    ? 'bg-orange-600 hover:bg-orange-700 text-white hover:shadow-md'
                    : 'bg-gray-100 text-gray-400 cursor-not-allowed opacity-60'
                  }`}
                title={isOpen ? 'View details and order' : 'Shop is currently closed'}
              >
                {isOpen ? 'Order Now' : 'Shop Closed'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
