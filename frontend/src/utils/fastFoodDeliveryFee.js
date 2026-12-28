const parseOptionalFee = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : null;
};

export const resolveEffectiveFastFoodPrepMode = (item, preparationChoice = null) => {
  const prepType = String(item?.preparationType || '').toLowerCase().trim();
  const choice = String(preparationChoice || '').toLowerCase().trim();

  const isReadyChoice = ['ready', 'ready_to_order', 'ready_food'].includes(choice);
  const isMadeToOrderChoice = ['made_to_order', 'prepare_on_order', 'prepared_on_order'].includes(choice);

  const isReadyOnly = ['ready', 'ready_to_order', 'ready_food'].includes(prepType);
  const isBoth = ['both', 'flexible'].includes(prepType) || (!isReadyOnly && Number(item?.readyQuantity || 0) > 0);

  if (isBoth) {
    if (isReadyChoice) return 'ready';
    if (isMadeToOrderChoice) return 'made_to_order';
    return Number(item?.readyQuantity || 0) > 0 ? 'ready' : 'made_to_order';
  }

  return isReadyOnly ? 'ready' : 'made_to_order';
};

/**
 * Resolve the initial delivery fee for a FastFood item based on preparation mode
 * (seller-configured readyToOrderDeliveryFee vs prepareOnOrderDeliveryFee) and customer choice.
 * Blank (null) falls back to systemFee when provided; 0 means Free Delivery.
 *
 * @param {Object} item - FastFood item object (may include vendorDetail)
 * @param {String|null} preparationChoice - 'ready' or 'made_to_order'
 * @param {Number|null} systemFee - Platform default route fee fallback (optional)
 * @returns {Number} Initial delivery fee amount before incremental quantity scaling
 */
export const getFastFoodDeliveryFee = (item, preparationChoice = null, systemFee = null) => {
  if (!item) return 0;

  const readyFee =
    parseOptionalFee(item.readyToOrderDeliveryFee) ??
    parseOptionalFee(item.vendorDetail?.readyToOrderDeliveryFee);

  const madeToOrderFee =
    parseOptionalFee(item.prepareOnOrderDeliveryFee) ??
    parseOptionalFee(item.vendorDetail?.prepareOnOrderDeliveryFee);

  const fallbackSystemFee = parseOptionalFee(systemFee);
  const legacyFallbackFee =
    parseOptionalFee(item.vendorDetail?.fastFoodDeliveryFee) ??
    parseOptionalFee(item.deliveryFee);

  const effectiveMode = resolveEffectiveFastFoodPrepMode(item, preparationChoice);

  if (effectiveMode === 'ready') {
    if (readyFee !== null) return readyFee;
    if (fallbackSystemFee !== null) return fallbackSystemFee;
    if (legacyFallbackFee !== null) return legacyFallbackFee;
    return 0;
  }

  if (madeToOrderFee !== null) return madeToOrderFee;
  if (fallbackSystemFee !== null) return fallbackSystemFee;
  if (legacyFallbackFee !== null) return legacyFallbackFee;
  return 0;
};

/**
 * Get delivery fee display text
 * @param {Object} item - FastFood item object
 * @param {String} preparationChoice - 'ready' or 'made_to_order'
 * @param {Number|null} systemFee - Platform default route fee fallback (optional)
 * @returns {String} Formatted delivery fee text
 */
export const getDeliveryFeeText = (item, preparationChoice = null, systemFee = null) => {
  const fee = getFastFoodDeliveryFee(item, preparationChoice, systemFee);

  if (fee === 0) {
    return 'Free Delivery';
  }

  return `Delivery: KSh ${fee.toFixed(0)}`;
};
