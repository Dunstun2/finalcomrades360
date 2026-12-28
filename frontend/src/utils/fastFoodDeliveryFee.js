/**
 * Get the correct delivery fee for a FastFood item based on preparation type
 * @param {Object} item - FastFood item object
 * @param {String} preparationChoice - 'ready' or 'made_to_order' (customer's section choice)
 * @returns {Number} - Delivery fee amount
 */
export const getFastFoodDeliveryFee = (item, preparationChoice = null) => {
  if (!item) return 0;

  const prepType = String(item.preparationType || '').toLowerCase();
  
  // Determine which fee to use based on preparation type and customer choice
  const isReady = prepType === 'ready' || prepType === 'ready_to_order';
  const isMadeToOrder = prepType === 'made_to_order' || prepType === 'prepare_on_order';
  const isBoth = prepType === 'both' || prepType === 'flexible';

  // If customer made a specific choice (from section click)
  if (preparationChoice) {
    if (preparationChoice === 'ready' && item.readyToOrderDeliveryFee != null) {
      return parseFloat(item.readyToOrderDeliveryFee);
    }
    if (preparationChoice === 'made_to_order' && item.prepareOnOrderDeliveryFee != null) {
      return parseFloat(item.prepareOnOrderDeliveryFee);
    }
  }

  // Auto-determine based on item's preparation type
  if (isReady && item.readyToOrderDeliveryFee != null) {
    return parseFloat(item.readyToOrderDeliveryFee);
  }
  
  if (isMadeToOrder && item.prepareOnOrderDeliveryFee != null) {
    return parseFloat(item.prepareOnOrderDeliveryFee);
  }

  // For 'both' type items, prefer the lower fee or show the prepare fee as default
  if (isBoth) {
    if (item.prepareOnOrderDeliveryFee != null) {
      return parseFloat(item.prepareOnOrderDeliveryFee);
    }
    if (item.readyToOrderDeliveryFee != null) {
      return parseFloat(item.readyToOrderDeliveryFee);
    }
  }

  // Fallback: try any available fee
  if (item.prepareOnOrderDeliveryFee != null) {
    return parseFloat(item.prepareOnOrderDeliveryFee);
  }
  if (item.readyToOrderDeliveryFee != null) {
    return parseFloat(item.readyToOrderDeliveryFee);
  }

  return 0; // No fee set
};

/**
 * Get delivery fee display text
 * @param {Object} item - FastFood item object
 * @param {String} preparationChoice - 'ready' or 'made_to_order'
 * @returns {String} - Formatted delivery fee text
 */
export const getDeliveryFeeText = (item, preparationChoice = null) => {
  const fee = getFastFoodDeliveryFee(item, preparationChoice);
  
  if (fee === 0) {
    return 'Free Delivery';
  }
  
  return `Delivery: KSh ${fee.toFixed(0)}`;
};
