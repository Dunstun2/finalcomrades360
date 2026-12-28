const { Cart, Product, FastFood, User } = require('../../../database/models.registry');
const { Op } = require('sequelize');
const { calculateItemCommission } = require('../../../utils/commissionUtils');
const { isFastFoodOpen } = require('../../../utils/fastFoodUtils');
const {
  FASTFOOD_DELIVERY_INCREMENT_RATE,
  getVendorFastFoodFeesMap,
  getSystemFastFoodRouteFee,
  applyVendorFastFoodFeesToItem,
  calculateFastFoodDeliveryFee,
  calculateFastFoodSellerIncrementalFee
} = require('../../../utils/fastfoodWorkerNotifier');

const normalizeNullableText = (val) => {
  if (val === undefined || val === null) return null;
  const str = String(val).trim();
  return str === '' ? null : str;
};

const buildNullableTextMatch = (val) => {
  const normalized = normalizeNullableText(val);
  return normalized === null ? { [Op.or]: [null, ''] } : normalized;
};

const normalizeNullableInt = (val) => {
  const normalized = normalizeNullableText(val);
  if (normalized === null) return null;
  const parsed = parseInt(normalized, 10);
  return Number.isNaN(parsed) ? null : parsed;
};

const buildProductItemTypeMatch = () => ({
  [Op.or]: ['product', '', null]
});

const parseMaybeJson = (value, fallback) => {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'object') return value;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch (_) {
      return fallback;
    }
  }
  return fallback;
};

const getItemVariants = (itemDetails, isFastFood) => {
  if (!itemDetails) return [];
  if (isFastFood) {
    return parseMaybeJson(itemDetails.sizeVariants, []);
  }

  const directVariants = parseMaybeJson(itemDetails.variants, []);
  if (Array.isArray(directVariants) && directVariants.length > 0) return directVariants;

  const tags = parseMaybeJson(itemDetails.tags, {});
  const tagVariants = parseMaybeJson(tags?.variants, []);
  return Array.isArray(tagVariants) ? tagVariants : [];
};

const findVariantById = (variants, variantId) => {
  if (!variantId || !Array.isArray(variants)) return null;
  const target = String(variantId).toLowerCase();
  return variants.find((v) => {
    if (!v || typeof v !== 'object') return false;
    const candidates = [v.id, v.name, v.size, v.sku].filter(Boolean).map((x) => String(x).toLowerCase());
    return candidates.includes(target);
  }) || null;
};

const getVariantDisplayName = (variant, fallbackId) => {
  if (!variant || typeof variant !== 'object') return fallbackId || null;
  return variant.name || variant.size || variant.sku || fallbackId || null;
};

const getFastFoodSellerKey = (item) => {
  const fastFood = item?.fastFood || item;
  return fastFood?.vendor || fastFood?.vendorId || fastFood?.sellerId || fastFood?.userId || fastFood?.id || null;
};

const buildFastFoodSellerQuantityMap = (items = []) => {
  const quantities = new Map();
  items
    .filter((item) => item.itemType === 'fastfood')
    .forEach((item) => {
      const sellerKey = getFastFoodSellerKey(item);
      const sellerToken = sellerKey === null ? `fastfood:${item.fastFoodId || item.id}` : `fastfood:${sellerKey}`;
      const qty = Number(item.quantity || 0);
      quantities.set(sellerToken, (quantities.get(sellerToken) || 0) + qty);
    });
  return quantities;
};

const calculateGroupedDeliveryFee = (items = [], platformConfig = {}) => {
  let totalDeliveryFee = 0;
  const sellerQuantities = buildFastFoodSellerQuantityMap(items);
  const sellerFees = new Map();

  items
    .filter((item) => item.itemType === 'fastfood')
    .forEach((item) => {
      const sellerKey = getFastFoodSellerKey(item);
      const sellerToken = sellerKey === null ? `fastfood:${item.fastFoodId || item.id}` : `fastfood:${sellerKey}`;
      const itemFee = item.fastFood
        ? calculateFastFoodDeliveryFee(item.fastFood, platformConfig, item)
        : Number(item.deliveryFee || 0);

      if (!sellerFees.has(sellerToken)) {
        sellerFees.set(sellerToken, itemFee);
      } else {
        // If mixed prep modes exist for the same seller in one order, use the higher initial mode fee
        sellerFees.set(sellerToken, Math.max(sellerFees.get(sellerToken), itemFee));
      }
    });

  items.forEach((item) => {
    const quantity = Number(item.quantity || 0);

    if (item.itemType === 'fastfood') {
      const sellerKey = getFastFoodSellerKey(item);
      const sellerToken = sellerKey === null ? `fastfood:${item.fastFoodId || item.id}` : `fastfood:${sellerKey}`;

      if (sellerFees.has(sellerToken)) {
        const sellerQty = sellerQuantities.get(sellerToken) || 0;
        // Apply incremental fee based on quantity
        totalDeliveryFee += calculateFastFoodSellerIncrementalFee(sellerFees.get(sellerToken), sellerQty);
        sellerFees.delete(sellerToken);
      }
      return;
    }

    // Regular products and services - use standard calculation
    let unitFee = 0;
    if (item.itemType === 'service' && item.service) {
      unitFee = Number(item.service.deliveryFee || 0);
    } else if (item.product) {
      unitFee = Number(item.product.deliveryFee || 0);
    } else {
      unitFee = (Number(item.deliveryFee || 0) / (quantity || 1));
    }

    totalDeliveryFee += unitFee * quantity;
  });

  return totalDeliveryFee;
};

// Add item to cart
const mergeCart = async (req, res) => {
  const t = await require('../../../database/models.registry').sequelize.transaction();
  try {
    const userId = req.user.id;
    const { items, cartType = 'personal' } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      await t.rollback();
      return res.json({ success: true, message: 'No items to merge' });
    }

    console.log(`🔄 [CART MERGE] Merging ${items.length} items for user ${userId}`);
    const [vendorFeesMap, systemDeliveryFee] = await Promise.all([
      getVendorFastFoodFeesMap(t),
      getSystemFastFoodRouteFee(t)
    ]);

    for (const item of items) {
      // Determine IDs and type (handle both frontend and backend naming conventions)
      const productId = item.productId || (item.itemType === 'product' ? item.id : null);
      const fastFoodId = item.fastFoodId || (item.itemType === 'fastfood' ? item.id : null);
      const serviceId = item.serviceId || (item.itemType === 'service' ? item.id : null);
      const quantity = parseInt(item.quantity) || 1;
      const type = item.itemType || 'product';

      // Skip invalid items
      if (!productId && !fastFoodId && !serviceId) continue;

      // Validate numeric quantity and resolve underlying item to avoid FK/null errors aborting the whole merge
      const safeQty = Math.max(1, quantity);
      let resolvedRecord = null;
      if (type === 'fastfood') {
        resolvedRecord = await FastFood.findByPk(fastFoodId, {
          attributes: ['id', 'vendor', 'displayPrice', 'basePrice', 'discountPrice', 'preparationType', 'readyQuantity', 'prepareOnOrderDeliveryFee', 'readyToOrderDeliveryFee', 'deletedAt'],
          transaction: t
        });
        if (!resolvedRecord || resolvedRecord.deletedAt) continue;
      } else if (type === 'service') {
        // Services are temporarily disabled in cart
        continue;
      } else {
        resolvedRecord = await Product.findByPk(productId, {
          attributes: ['id', 'displayPrice', 'basePrice', 'discountPrice', 'approved', 'deletedAt'],
          transaction: t
        });
        if (!resolvedRecord || resolvedRecord.deletedAt || !resolvedRecord.approved) continue;
      }

      const normalizedVariantId = normalizeNullableText(item.variantId);
      const normalizedComboId = normalizeNullableText(item.comboId);
      const normalizedBatchId = normalizeNullableInt(item.batchId);
      const normalizedPrepChoice = normalizeNullableText(item.preparationChoice);

      const query = { userId, cartType };
      if (type === 'fastfood') {
        query.fastFoodId = fastFoodId;
        query.itemType = 'fastfood';
        query.variantId = buildNullableTextMatch(normalizedVariantId);
        query.comboId = buildNullableTextMatch(normalizedComboId);
        query.batchId = normalizedBatchId;
      } else {
        query.productId = productId;
        query.itemType = buildProductItemTypeMatch();
        query.variantId = buildNullableTextMatch(normalizedVariantId);
      }

      const existingItem = await Cart.findOne({ where: query, transaction: t });

      if (existingItem) {
        // Update quantity safely without NaN propagation
        const prevQty = Math.max(1, parseInt(existingItem.quantity, 10) || 1);
        const newQuantity = prevQty + safeQty;
        const unitPrice = parseFloat(existingItem.price) || 0;
        const rawDeliveryFee = parseFloat(existingItem.deliveryFee) || 0;
        const effectiveChoice = normalizedPrepChoice || existingItem.preparationChoice || null;
        const unitDeliveryFee = type === 'fastfood'
          ? calculateFastFoodDeliveryFee(
            resolvedRecord.get ? resolvedRecord.get({ plain: true }) : resolvedRecord,
            { systemDeliveryFee, vendorFees: vendorFeesMap },
            { preparationChoice: effectiveChoice }
          )
          : rawDeliveryFee / prevQty;
        const unitCommission = (parseFloat(existingItem.itemCommission) || 0) / prevQty;

        await existingItem.update({
          quantity: newQuantity,
          total: unitPrice * newQuantity,
          deliveryFee: type === 'fastfood' ? unitDeliveryFee : unitDeliveryFee * newQuantity,
          itemCommission: unitCommission * newQuantity,
          ...(type === 'fastfood' && effectiveChoice ? { preparationChoice: effectiveChoice } : {})
        }, { transaction: t });
      } else {
        // Resolve valid unit price fallback so missing price in guest storage never rolls back the merge
        const fallbackPrice = parseFloat(
          resolvedRecord.discountPrice || resolvedRecord.displayPrice || resolvedRecord.basePrice || 0
        );
        const unitPrice = Number.isFinite(Number(item.price)) && Number(item.price) > 0
          ? Number(item.price)
          : fallbackPrice;
        const safeDeliveryFee = type === 'fastfood'
          ? calculateFastFoodDeliveryFee(
            resolvedRecord.get ? resolvedRecord.get({ plain: true }) : resolvedRecord,
            { systemDeliveryFee, vendorFees: vendorFeesMap },
            { preparationChoice: normalizedPrepChoice }
          )
          : (Number.isFinite(Number(item.deliveryFee)) ? Number(item.deliveryFee) : 0);
        const safeCommission = Number.isFinite(Number(item.itemCommission)) ? Number(item.itemCommission) : 0;

        await Cart.create({
          userId,
          cartType,
          itemType: type,
          productId: type === 'product' ? productId : null,
          fastFoodId: type === 'fastfood' ? fastFoodId : null,
          serviceId: null,
          variantId: normalizedVariantId,
          comboId: normalizedComboId,
          batchId: normalizedBatchId,
          preparationChoice: type === 'fastfood' ? normalizedPrepChoice : null,
          quantity: safeQty,
          price: unitPrice,
          total: Number.isFinite(Number(item.total)) && Number(item.total) > 0
            ? Number(item.total)
            : (unitPrice * safeQty),
          deliveryFee: safeDeliveryFee,
          itemCommission: safeCommission
        }, { transaction: t });
      }
    }

    await t.commit();

    // Return updated cart
    // Return success - Frontend should refetch if needed
    // const updatedCart = await getCartData(userId, cartType); // Removed undefined function call

    res.json({ success: true, message: 'Cart merged successfully' });

  } catch (error) {
    if (!t.finished) {
      await t.rollback();
    }
    console.error('Cart merge error:', error);
    res.status(500).json({ success: false, message: 'Failed to merge cart' });
  }
};


// Helper to fetch cart data (reused by getCart and addToCart)
const getCartDataInternal = async (userId, cartType = 'personal') => {
  const { Cart, Product, User, FastFood, Service, ServiceImage } = require('../../../database/models.registry');
  const { calculateItemCommission } = require('../../../utils/commissionUtils');

  const cartItems = await Cart.findAll({
    where: { userId, cartType },
    include: [
      {
        model: Product,
        as: 'product',
        required: false,
        attributes: ['id', 'name', 'stock', 'approved', 'deletedAt', 'isActive', 'visibilityStatus', 'suspended', 'displayPrice', 'basePrice', 'discountPrice', 'discountPercentage', 'sellerId', 'deliveryFee', 'marketingEnabled', 'marketingCommission', 'marketingCommissionType', 'coverImage', 'variants', 'tags'],
        include: [
          { model: User, as: 'seller', attributes: ['id', 'name', 'role', 'businessName'] },
          { model: User, as: 'addedByUser', attributes: ['id', 'name', 'role', 'businessName'] }
        ]
      },
      {
        model: FastFood,
        as: 'fastFood',
        required: false,
        attributes: [
          'id', 'name', 'mainImage', 'preparationTimeMinutes', 'displayPrice', 'basePrice', 'discountPrice', 'discountPercentage',
          'vendor', 'isAvailable', 'availabilityMode', 'availableFrom', 'availableTo',
          'availabilityDays', 'isActive', 'approved', 'deletedAt',
          'preparationType', 'readyQuantity', 'prepareOnOrderDeliveryFee', 'readyToOrderDeliveryFee',
          'marketingEnabled', 'marketingCommission', 'marketingCommissionType',
          'sizeVariants', 'comboOptions'
        ],
        include: [
          { model: User, as: 'vendorDetail', attributes: ['id', 'name', 'businessName', 'fastFoodDeliveryFee'] },
          { model: User, as: 'creator', attributes: ['id', 'name', 'businessName'] }
        ]
      },
      {
        model: Service,
        as: 'service',
        required: false,
        attributes: ['id', 'title', 'displayPrice', 'basePrice', 'isAvailable', 'marketingEnabled', 'marketingCommission', 'marketingCommissionType', 'deliveryFee', 'userId', 'status'],
        include: [
          { model: ServiceImage, as: 'images', attributes: ['imageUrl'] },
          { model: User, as: 'provider', attributes: ['id', 'name', 'role', 'businessName'] },
          { model: User, as: 'creator', attributes: ['id', 'name', 'role', 'businessName'] }
        ]
      }
    ],
    order: [['createdAt', 'ASC']]
  });

  // Valid items check
  const validItems = cartItems.filter(item => {
    let isValid = false;
    let reason = 'Unknown';

    if (item.itemType === 'fastfood') {
      isValid = !!item.fastFood && !item.fastFood.deletedAt;
      if (!isValid) reason = 'Missing or deleted FastFood data (ID: ' + item.fastFoodId + ')';
    } else if (item.itemType === 'service') {
      // EXCLUDE SERVICES COMPLETELY
      isValid = false;
      reason = 'Services are temporarily disabled in cart';
    } else {
      // Product
      const hasProduct = !!item.product;
      const isNotDeleted = hasProduct && !item.product.deletedAt;
      const isApproved = hasProduct && item.product.approved;
      isValid = isApproved && isNotDeleted;
      if (!hasProduct) reason = 'Missing Product data (ID: ' + item.productId + ')';
      else if (!isNotDeleted) reason = 'Product deleted (ID: ' + item.productId + ')';
      else if (!isApproved) reason = 'Product not approved (ID: ' + item.productId + ')';
    }

    if (!isValid) {
      // console.warn(`⚠️ [CART FILTER] Excluding item ID ${item.id} (${item.itemType}). Reason: ${reason}`);
    }
    return isValid;
  });

  // Calculate totals & Commission
  const [vendorFeesMap, systemRouteFee] = await Promise.all([
    getVendorFastFoodFeesMap(),
    getSystemFastFoodRouteFee()
  ]);

  let subtotal = 0;
  let totalCommission = 0;
  let totalDeliveryFee = 0;

  validItems.forEach((item) => {
    try {
      if (item.itemType === 'fastfood' && item.fastFood) {
        const plainFood = item.fastFood.get ? item.fastFood.get({ plain: true }) : item.fastFood;
        applyVendorFastFoodFeesToItem(plainFood, vendorFeesMap);
        if (item.fastFood.setDataValue) {
          item.fastFood.setDataValue('prepareOnOrderDeliveryFee', plainFood.prepareOnOrderDeliveryFee ?? null);
          item.fastFood.setDataValue('readyToOrderDeliveryFee', plainFood.readyToOrderDeliveryFee ?? null);
        }
      }
      // Enrich cart item with human-readable variant/combo labels for frontend rendering.
      let resolvedVariantName = null;
      let resolvedComboName = null;

      if (item.variantId) {
        const variants = getItemVariants(item.itemType === 'fastfood' ? item.fastFood : item.product, item.itemType === 'fastfood');
        const matchedVariant = findVariantById(variants, item.variantId);
        resolvedVariantName = getVariantDisplayName(matchedVariant, item.variantId);
      }

      if (item.itemType === 'fastfood' && item.comboId && item.fastFood) {
        const combos = parseMaybeJson(item.fastFood.comboOptions, []);
        const combo = Array.isArray(combos)
          ? combos.find((c) => c && (String(c.id || '').toLowerCase() === String(item.comboId).toLowerCase() || String(c.name || '').toLowerCase() === String(item.comboId).toLowerCase()))
          : null;
        resolvedComboName = combo?.name || item.comboId;
      }

      if (resolvedVariantName) item.setDataValue('variantName', resolvedVariantName);
      if (resolvedComboName) item.setDataValue('comboName', resolvedComboName);

      // RESOLVE ROBUST ITEM NAME & IMAGE
      const itemDetails = item.itemType === 'fastfood' ? item.fastFood : (item.itemType === 'service' ? item.service : item.product);
      if (itemDetails) {
        const itemName = itemDetails.name || itemDetails.title || 'Unknown Item';
        item.setDataValue('itemName', itemName);

        let itemImage = null;
        if (item.itemType === 'fastfood') {
          itemImage = itemDetails.mainImage || (Array.isArray(itemDetails.galleryImages) ? itemDetails.galleryImages[0] : null);
        } else if (item.itemType === 'service') {
          itemImage = itemDetails.coverImage || (Array.isArray(itemDetails.images) ? itemDetails.images[0]?.url : null);
        } else {
          itemImage = itemDetails.coverImage || (Array.isArray(itemDetails.images) ? itemDetails.images[0]?.imageUrl : null) || itemDetails.image;
        }
        item.setDataValue('itemImage', itemImage);
      }

      // ── RESOLVE ROBUST SELLER BUSINESS NAME ───────────────────────────────
      let sellerUser = null;
      const type = (item.itemType || '').toLowerCase().trim();

      // Try mapping based on item type first
      if (type === 'fastfood') {
        sellerUser = item.fastFood?.vendorDetail;
      } else if (type === 'service') {
        sellerUser = item.service?.provider;
      } else if (type === 'product' || !type) {
        sellerUser = item.product?.seller;
      }

      // Exhaustive fallback: if primary mapping failed, try other associations 
      // (safeguard against data mismatches in itemType)
      if (!sellerUser) {
        sellerUser = item.product?.seller ||
          item.fastFood?.vendorDetail ||
          item.service?.provider ||
          item.product?.addedByUser ||
          item.fastFood?.creator ||
          item.service?.creator;
      }

      // Priority: 1. Business Name (non-empty), 2. Personal Name, 3. Default
      const businessName = (sellerUser?.businessName && typeof sellerUser.businessName === 'string')
        ? sellerUser.businessName.trim()
        : null;

      const personalName = (sellerUser?.name && typeof sellerUser.name === 'string')
        ? sellerUser.name.trim()
        : null;

      const sellerBusinessName = businessName || personalName || 'Direct Seller';

      // DIAGNOSTIC LOG (to backend console for user monitoring)
      if (sellerBusinessName === 'Direct Seller') {
        console.warn(`[CART_ENRICH] Failed to resolve business name for item ${item.id} (Type: ${type}). SellerUser found: ${!!sellerUser}`);
      }

      item.setDataValue('sellerBusinessName', sellerBusinessName);

      subtotal += Number(item.total || 0);

      if (!itemDetails) return;

      const price = Number(item.price || 0);
      const quantity = Number(item.quantity || 0);

      // Recalculate commission if stale
      let currentCommission = 0;
      try {
        currentCommission = calculateItemCommission(itemDetails, price, quantity);
      } catch (commError) {
        currentCommission = 0;
      }

      item.setDataValue('itemCommission', currentCommission);
      totalCommission += currentCommission;

      if (item.itemType === 'fastfood') {
        // Resolve initial delivery fee from preparation mode & seller configuration
        const lineDeliveryFee = calculateFastFoodDeliveryFee(
          item.fastFood,
          { systemDeliveryFee: systemRouteFee, vendorFees: vendorFeesMap },
          item
        );
        item.setDataValue('deliveryFee', lineDeliveryFee);
      } else {
        // Derive unit fee from joined data for robustness
        let unitFee = 0;
        if (type === 'service' && item.service) {
          unitFee = Number(item.service.deliveryFee || 0);
        } else if (item.product) {
          unitFee = Number(item.product.deliveryFee || 0);
        } else {
          unitFee = (item.deliveryFee || 0) / (quantity || 1);
        }

        const lineDeliveryFee = unitFee * quantity;
        item.setDataValue('deliveryFee', lineDeliveryFee);
      }
    } catch (itemError) {
      console.error(`⚠️ [CART LOOP] Error processing item ${item.id}:`, itemError);
    }
  });

  totalDeliveryFee = calculateGroupedDeliveryFee(validItems, {
    systemDeliveryFee: systemRouteFee,
    vendorFees: vendorFeesMap
  });

  const summary = {
    subtotal,
    deliveryFee: totalDeliveryFee,
    totalCommission,
    total: subtotal + totalDeliveryFee,
    itemCount: validItems.length // Refined: use unique item count (skus) instead of quantity sum
  };

  return { items: validItems, summary };
};

const addToCart = async (req, res) => {
  try {
    const userId = req.user.id;
    let { productId, fastFoodId, serviceId, quantity = 1, type = 'product', cartType = 'personal', variantId, comboId, batchId, preparationChoice } = req.body;

    console.log('🛒 [CART DEBUG] addToCart Request - VERIFY_CART_FIX_V2_ACTIVE:', {
      userId,
      userRole: req.user.role,
      isVerified: req.user.isVerified,
      body: req.body,
      preparationChoice // Log the customer's section choice
    });

    const isFastFood = type === 'fastfood';
    const isService = type === 'service';

    // Determine item ID based on type
    let itemId;
    if (isFastFood) itemId = fastFoodId;
    else if (isService) itemId = serviceId;
    else itemId = productId;

    const parsedId = parseInt(itemId);
    const parsedQuantity = parseInt(quantity) || 1;

    if (!itemId) {
      console.warn('⚠️ [addToCart] 400 Error: Item ID is required', { body: req.body });
      return res.status(400).json({ success: false, message: 'Item ID is required' });
    }
    if (parsedQuantity < 1) {
      console.warn('⚠️ [addToCart] 400 Error: Quantity must be at least 1', { quantity: parsedQuantity });
      return res.status(400).json({ success: false, message: 'Quantity must be at least 1' });
    }

    let itemDetails;
    let price = 0;
    let stock = 999;

    if (isFastFood) {
      console.log('🍔 [CART DEBUG] Looking for FastFood item:', parsedId);
      const { FastFood } = require('../../../database/models.registry');
      itemDetails = await FastFood.findByPk(parsedId, {
        attributes: [
          'id', 'name', 'mainImage', 'preparationTimeMinutes', 'displayPrice', 'basePrice', 'discountPrice', 'discountPercentage',
          'vendor', 'isAvailable', 'availabilityMode', 'availableFrom', 'availableTo',
          'availabilityDays', 'isActive', 'approved', 'deletedAt',
          'preparationType', 'readyQuantity', 'prepareOnOrderDeliveryFee', 'readyToOrderDeliveryFee',
          'marketingEnabled', 'marketingCommission', 'marketingCommissionType',
          'sizeVariants', 'comboOptions'
        ]
      });
      console.log('🍔 [CART DEBUG] FastFood found:', itemDetails ? { id: itemDetails.id, name: itemDetails.name, price: itemDetails.displayPrice } : 'NOT FOUND');

      if (!itemDetails) {
        return res.status(404).json({ success: false, message: 'Fast Food item not found' });
      }

      // Use new utility to check availability
      const isOpen = isFastFoodOpen(itemDetails);

      if (!isOpen || !itemDetails.isActive || !itemDetails.approved) {
        console.log(`❌ [addToCart] Availability Check Failed for Item ${fastFoodId}:`, {
          isOpen,
          isActive: itemDetails.isActive,
          approved: itemDetails.approved,
          availabilityMode: itemDetails.availabilityMode
        });
      }

      // FastFood must be open, active, and approved
      if (!isOpen) {
        return res.status(400).json({ success: false, message: 'Item is currently closed (check availability hours)' });
      }
      if (!itemDetails.isActive) {
        console.warn('⚠️ [addToCart] 400 Error: FastFood inactive', { id: parsedId });
        return res.status(400).json({ success: false, message: 'Item is currently inactive' });
      }
      if (!itemDetails.approved) {
        console.warn('⚠️ [addToCart] 400 Error: FastFood unapproved', { id: parsedId });
        return res.status(400).json({ success: false, message: 'Item is waiting for approval' });
      }

      price = Number(itemDetails.discountPrice || itemDetails.displayPrice || itemDetails.basePrice || 0);

      // Handle Variant Price (Works for both FastFood 'sizeVariants' and Product 'variants')
      if (variantId) {
        const variantsAttr = itemDetails.sizeVariants || itemDetails.variants;
        const variants = typeof variantsAttr === 'string' ? JSON.parse(variantsAttr || '[]') : (variantsAttr || []);
        if (Array.isArray(variants)) {
          const variant = variants.find(v =>
            (v.id && String(v.id) === String(variantId)) ||
            (v.name && String(v.name).toLowerCase() === String(variantId).toLowerCase()) ||
            (v.size && String(v.size).toLowerCase() === String(variantId).toLowerCase())
          );
          if (variant) {
            price = Number(variant.discountPrice || variant.displayPrice || variant.basePrice || price);
            console.log(`📦 [CART DEBUG] Using Variant Price: ${price} for variant: ${variantId}`);
          } else {
            console.warn(`⚠️ [CART DEBUG] Variant ${variantId} not found in metadata for item ${itemDetails.id}`);
          }
        }
      }

      // Handle Combo Price
      if (comboId) {
        const combosAttr = itemDetails.comboOptions;
        const combos = typeof combosAttr === 'string' ? JSON.parse(combosAttr || '[]') : (combosAttr || []);
        if (Array.isArray(combos)) {
          const combo = combos.find(c =>
            (c.id && String(c.id) === String(comboId)) ||
            (c.name && String(c.name).toLowerCase() === String(comboId).toLowerCase())
          );
          if (combo) {
            price = Number(combo.discountPrice || combo.displayPrice || combo.basePrice || price);
            console.log(`📦 [CART DEBUG] Using Combo Price: ${price} for combo: ${comboId}`);
          } else {
            console.warn(`⚠️ [CART DEBUG] Combo ${comboId} not found in metadata for item ${itemDetails.id}`);
          }
        }
      }

    } else if (isService) {
      // BLOCK SERVICES
      return res.status(400).json({ success: false, message: 'Services cannot be added to cart at this time.' });

      /* 
      console.log('🛠️ [CART DEBUG] Looking for Service item:', parsedId);
      const { Service } = require('../../../database/models.registry');
      itemDetails = await Service.findByPk(parsedId);
      console.log('🛠️ [CART DEBUG] Service found:', itemDetails ? { id: itemDetails.id, name: itemDetails.name, price: itemDetails.price } : 'NOT FOUND');

      if (!itemDetails) {
        return res.status(404).json({ success: false, message: 'Service not found' });
      }
      if (!itemDetails.isAvailable) { // Assuming services have isAvailable flag
        return res.status(400).json({ success: false, message: 'Service is currently unavailable' });
      }

      // Services might use 'price' or 'basePrice' depending on model, defaulting to standard lookup
      price = Number(itemDetails.discountPrice || itemDetails.displayPrice || itemDetails.basePrice || itemDetails.price || 0);

      // Services usually don't track stock in the same way, keeping default 999
      */
    } else {
      itemDetails = await Product.findOne({
        where: { id: parsedId, approved: true }
      });

      if (!itemDetails) {
        return res.status(404).json({ success: false, message: 'Product not found or not available' });
      }

      price = Number(itemDetails.discountPrice || itemDetails.displayPrice || itemDetails.basePrice || itemDetails.price || 0);
      stock = itemDetails.stock;

      // Handle Default Variant Selection if missing
      let effectiveVariantId = variantId;
      if (!effectiveVariantId) {
        const variants = getItemVariants(itemDetails, false);
        if (variants.length > 0) {
          // Pick first variant with stock, or just the first one
          const defaultVariant = variants.find(v => Number(v.stock ?? 1) > 0) || variants[0];
          effectiveVariantId = defaultVariant.id || defaultVariant.name || defaultVariant.size;
          console.log(`📦 [CART DEBUG] Auto-picked default variant: ${effectiveVariantId} for product ${itemDetails.id}`);
        }
      }

      // Support product variants from either product.variants or tags.variants
      if (effectiveVariantId) {
        const variants = getItemVariants(itemDetails, false);
        const variant = findVariantById(variants, effectiveVariantId);
        if (variant) {
          price = Number(variant.discountPrice || variant.displayPrice || variant.basePrice || price);
          // Use the effective variant ID for the cart record
          variantId = effectiveVariantId;
        } else {
          console.warn(`⚠️ [CART DEBUG] Product variant ${effectiveVariantId} not found for product ${itemDetails.id}`);
        }
      }

      if (stock < parsedQuantity) {
        console.warn('⚠️ [addToCart] 400 Error: Insufficient stock', { id: parsedId, stock, quantity: parsedQuantity });
        return res.status(400).json({ success: false, message: `Insufficient stock.Only ${stock} available.` });
      }
    }

    if (price <= 0) {
      console.warn('⚠️ [addToCart] 400 Error: Invalid price', { id: parsedId, price });
      return res.status(400).json({ success: false, message: 'Item has invalid price' });
    }

    const total = price * parsedQuantity;

    // Fastfood initial delivery fee is mode-dependent (ready vs prepared on order), charged once per seller (scaled on qty in summary/checkout).
    let itemDeliveryFee = 0;
    const normalizedPrepChoice = normalizeNullableText(preparationChoice);
    if (isFastFood) {
      const [vendorFeesMap, systemDeliveryFee] = await Promise.all([
        getVendorFastFoodFeesMap(),
        getSystemFastFoodRouteFee()
      ]);
      itemDeliveryFee = calculateFastFoodDeliveryFee(
        itemDetails,
        { systemDeliveryFee, vendorFees: vendorFeesMap },
        { preparationChoice: normalizedPrepChoice }
      );
    } else {
      itemDeliveryFee = Number(itemDetails.deliveryFee || 0);
    }
    const totalDeliveryFee = isFastFood ? itemDeliveryFee : itemDeliveryFee * parsedQuantity;

    // Calculate item commission (total commission for this cart item) using centralized utility
    const itemCommission = calculateItemCommission(itemDetails, price, parsedQuantity);

    console.log('💰 [CART DEBUG] Calculated values:', { price, quantity: parsedQuantity, total, itemDeliveryFee, totalDeliveryFee, itemCommission });

    const normalizedVariantId = normalizeNullableText(variantId);
    const normalizedComboId = normalizeNullableText(comboId);
    const normalizedBatchId = normalizeNullableInt(batchId);

    const query = { userId, cartType };
    if (isFastFood) {
      query.fastFoodId = parsedId;
      query.itemType = 'fastfood';
      query.variantId = buildNullableTextMatch(normalizedVariantId);
      query.comboId = buildNullableTextMatch(normalizedComboId);
      query.batchId = normalizedBatchId;
    } else if (isService) {
      query.serviceId = parsedId;
      query.itemType = 'service';
    } else {
      query.productId = parsedId;
      query.itemType = buildProductItemTypeMatch();
      query.variantId = buildNullableTextMatch(normalizedVariantId);
    }

    const existingCartItem = await Cart.findOne({ where: query });

    if (existingCartItem) {
      // FIX: Increment quantity instead of returning a no-op alreadyInCart response.
      // This ensures that clicking "Add to Cart" multiple times actually adds more items.
      const newQuantity = existingCartItem.quantity + parsedQuantity;
      const unitPrice = Number(existingCartItem.price);

      // Recalculate totals and commissions
      const newTotal = unitPrice * newQuantity;
      const newItemCommission = calculateItemCommission(itemDetails, unitPrice, newQuantity);

      // Re-resolve mode-specific initial delivery fee if customer specified preparationChoice
      const effectivePrepChoice = normalizedPrepChoice || existingCartItem.preparationChoice || null;
      let updatedUnitFee = itemDeliveryFee;
      if (isFastFood && normalizedPrepChoice && normalizedPrepChoice !== existingCartItem.preparationChoice) {
        const [vendorFeesMap, systemDeliveryFee] = await Promise.all([
          getVendorFastFoodFeesMap(),
          getSystemFastFoodRouteFee()
        ]);
        updatedUnitFee = calculateFastFoodDeliveryFee(
          itemDetails,
          { systemDeliveryFee, vendorFees: vendorFeesMap },
          { preparationChoice: effectivePrepChoice }
        );
      }
      const newDeliveryFee = isFastFood ? updatedUnitFee : updatedUnitFee * newQuantity;

      console.log(`ℹ️ [CART DEBUG] Incrementing quantity for item ID ${existingCartItem.id} (Type: ${type}) to ${newQuantity}`);

      await existingCartItem.update({
        quantity: newQuantity,
        total: newTotal,
        deliveryFee: newDeliveryFee,
        itemCommission: newItemCommission,
        ...(isFastFood && effectivePrepChoice ? { preparationChoice: effectivePrepChoice } : {})
      });

      const cartData = await getCartDataInternal(userId, cartType);

      return res.status(200).json({
        success: true,
        message: 'Quantity updated in cart',
        items: cartData.items,
        summary: cartData.summary,
        item: existingCartItem,
        alreadyInCart: true // Keep this flag for frontend awareness if needed
      });
    } else {
      const cartPayload = {
        userId,
        quantity: parsedQuantity,
        price,
        total,
        deliveryFee: totalDeliveryFee,
        itemCommission,
        cartType,
        itemType: isFastFood ? 'fastfood' : (isService ? 'service' : 'product'),
        variantId: normalizedVariantId,
        comboId: normalizedComboId,
        batchId: normalizedBatchId,
        preparationChoice: preparationChoice || null // Store customer's section choice
      };

      if (isFastFood) {
        cartPayload.fastFoodId = parsedId;
      } else if (isService) {
        cartPayload.serviceId = parsedId;
      } else {
        cartPayload.productId = parsedId;
      }

      console.log('✅ [CART DEBUG] Creating new cart item:', cartPayload);
      const cartItem = await Cart.create(cartPayload);
      console.log('✅ [CART DEBUG] Cart item created successfully:', cartItem.id);

      const cartData = await getCartDataInternal(userId, cartType);

      return res.status(200).json({
        success: true,
        message: 'Item added to cart successfully',
        // Return full cart data to update frontend immediately
        items: cartData.items,
        summary: cartData.summary,
        // Also keep 'item' for backward compatibility if needed, but preferably full cart
        item: cartItem
      });
    }

  } catch (error) {
    console.error('❌ [CART DEBUG] Error adding to cart:', error);
    console.error('❌ [CART DEBUG] Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Failed to add item to cart',
      error: error.message
    });
  }
};

// Get user's cart
const getCart = async (req, res) => {
  try {
    const userId = req.user.id;
    const { cartType = 'personal' } = req.query;
    const cartData = await getCartDataInternal(userId, cartType);

    const responseData = {
      success: true,
      items: cartData.items,
      summary: cartData.summary
    };

    console.log(`🛒 [CART DEBUG] Final JSON sent for userId ${userId}:`, JSON.stringify(responseData.summary, null, 2));

    res.json(responseData);
  } catch (error) {
    console.error('Error fetching cart:', error);
    console.error('Error stack:', error.stack);
    console.error('Error details:', { userId: req.user?.id, query: req.query });
    res.status(500).json({
      success: false,
      message: 'Failed to fetch cart',
      error: error.message
    });
  }
};



// Update cart item quantity
const updateCartItem = async (req, res) => {
  try {
    const userId = req.user.id;
    const { productId, quantity, type = 'product', cartType = 'personal', variantId, comboId, batchId } = req.body;

    // productId here is generic ID (either product or fastfood ID)
    if (!productId || quantity < 0) {
      console.warn('⚠️ [updateCartItem] 400 Error: Invalid ID or quantity', { body: req.body });
      return res.status(400).json({
        success: false,
        message: 'Invalid item ID or quantity'
      });
    }

    const isFastFood = type === 'fastfood';
    const isService = type === 'service';
    const query = { userId, cartType };
    if (isFastFood) {
      query.fastFoodId = productId;
      query.itemType = 'fastfood';
      query.variantId = buildNullableTextMatch(variantId);
      query.comboId = buildNullableTextMatch(comboId);
    } else if (isService) {
      query.serviceId = productId;
      query.itemType = 'service';
    } else {
      query.productId = productId;
      query.itemType = buildProductItemTypeMatch();
      query.variantId = buildNullableTextMatch(variantId);
    }

    const { Cart, Product, FastFood, Service } = require('../../../database/models.registry');

    const cartItem = await Cart.findOne({
      where: query,
      include: [
        { model: Product, as: 'product', required: false },
        { model: FastFood, as: 'fastFood', required: false },
        { model: Service, as: 'service', required: false }
      ]
    });

    if (!cartItem) {
      return res.status(404).json({
        success: false,
        message: 'Item not found in cart'
      });
    }

    if (quantity === 0) {
      await cartItem.destroy();
      return res.json({
        success: true,
        message: 'Item removed from cart'
      });
    }

    // Check stock and get price/commission details
    let stock = 9999;
    let price = 0;
    let marketingCommission = 0;
    let marketingCommissionType = 'percentage';

    if (isFastFood) {
      if (cartItem.fastFood) {
        stock = 999; // Unlimited for now
        if (cartItem.fastFood.maxOrderQty) stock = cartItem.fastFood.maxOrderQty;

        price = Number(cartItem.fastFood.discountPrice || cartItem.fastFood.displayPrice || cartItem.fastFood.basePrice || 0);

        // Handle Variant Price
        if (cartItem.variantId) {
          const variants = typeof cartItem.fastFood.sizeVariants === 'string' ? JSON.parse(cartItem.fastFood.sizeVariants) : (cartItem.fastFood.sizeVariants || []);
          if (Array.isArray(variants)) {
            const variant = variants.find(v => (v.id && String(v.id) === String(cartItem.variantId)) || (v.name && String(v.name).toLowerCase() === String(cartItem.variantId).toLowerCase()) || (v.size && String(v.size).toLowerCase() === String(cartItem.variantId).toLowerCase()));
            if (variant) price = Number(variant.discountPrice || variant.displayPrice || variant.basePrice || price);
          }
        }

        // Handle Combo Price
        if (cartItem.comboId) {
          const combos = typeof cartItem.fastFood.comboOptions === 'string' ? JSON.parse(cartItem.fastFood.comboOptions) : (cartItem.fastFood.comboOptions || []);
          if (Array.isArray(combos)) {
            const combo = combos.find(c => (c.id && String(c.id) === String(cartItem.comboId)) || (c.name && String(c.name).toLowerCase() === String(cartItem.comboId).toLowerCase()));
            if (combo) price = Number(combo.discountPrice || combo.displayPrice || combo.basePrice || price);
          }
        }

        marketingCommission = Number(cartItem.fastFood.marketingCommission || 0);
        marketingCommissionType = cartItem.fastFood.marketingCommissionType || 'percentage';
      }
    } else if (isService) {
      if (cartItem.service) {
        stock = 999; // Unlimited for Services
        price = Number(cartItem.service.displayPrice || cartItem.service.basePrice || cartItem.service.price || 0);
        marketingCommission = Number(cartItem.service.marketingCommission || 0);
        marketingCommissionType = cartItem.service.marketingCommissionType || 'percentage';
      }
    } else {
      if (cartItem.product) {
        stock = cartItem.product.stock;
        price = Number(cartItem.product.discountPrice || cartItem.product.displayPrice || cartItem.product.basePrice || 0);

        // Handle Variant Price for Products
        if (cartItem.variantId) {
          const variants = getItemVariants(cartItem.product, false);
          const variant = findVariantById(variants, cartItem.variantId);
          if (variant) price = Number(variant.discountPrice || variant.displayPrice || variant.basePrice || price);
        }

        marketingCommission = Number(cartItem.product.marketingCommission || 0);
        marketingCommissionType = cartItem.product.marketingCommissionType || 'percentage';
      }
    }

    if (stock < quantity) {
      console.warn('⚠️ [updateCartItem] 400 Error: Insufficient stock', { id: productId, stock, quantity });
      return res.status(400).json({
        success: false,
        message: `Only ${stock} items available`
      });
    }

    const total = price * quantity;

    // Recalculate item commission and delivery fee
    const itemDetails = isFastFood ? cartItem.fastFood : (isService ? cartItem.service : cartItem.product);
    const itemCommission = calculateItemCommission(itemDetails, price, quantity);
    let totalDeliveryFee = 0;
    if (isFastFood) {
      const [vendorFeesMap, systemDeliveryFee] = await Promise.all([
        getVendorFastFoodFeesMap(),
        getSystemFastFoodRouteFee()
      ]);
      totalDeliveryFee = calculateFastFoodDeliveryFee(
        itemDetails,
        { systemDeliveryFee, vendorFees: vendorFeesMap },
        cartItem
      );
    } else {
      const itemDeliveryFee = Number(itemDetails?.deliveryFee || 0);
      totalDeliveryFee = itemDeliveryFee * quantity;
    }

    console.log('💰 [CART DEBUG] Recalculated values in updateCartItem:', { price, quantity, total, itemCommission, totalDeliveryFee });

    await cartItem.update({
      quantity,
      price, // Update price in case it changed
      total,
      itemCommission,
      deliveryFee: totalDeliveryFee
    });

    res.json({
      success: true,
      message: 'Cart item updated successfully',
      item: cartItem
    });
  } catch (error) {
    console.error('Error updating cart item:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update cart item',
      error: error.message
    });
  }
};

// Remove item from cart
const removeFromCart = async (req, res) => {
  try {
    const userId = req.user.id;
    const { productId } = req.params; // logic id
    const { type = 'product', cartType = 'personal', variantId, comboId, batchId, cartItemId } = req.query;

    const parsedCartItemId = normalizeNullableInt(cartItemId);
    const parsedItemId = normalizeNullableInt(productId);
    const normalizedType = String(type || 'product').toLowerCase().trim();
    const isFastFood = normalizedType === 'fastfood';

    let cartItem = null;

    // Preferred: remove exact row by Cart primary key (scoped to authenticated user)
    if (parsedCartItemId) {
      cartItem = await Cart.findOne({
        where: { id: parsedCartItemId, userId }
      });
    }

    if (!cartItem && parsedItemId) {
      const query = { userId, cartType };

      if (isFastFood) {
        query.fastFoodId = parsedItemId;
        query.itemType = 'fastfood';
        query.variantId = buildNullableTextMatch(variantId);
        query.comboId = buildNullableTextMatch(comboId);
        query.batchId = normalizeNullableInt(batchId);
      } else if (normalizedType === 'service') {
        query.serviceId = parsedItemId;
        query.itemType = 'service';
      } else {
        query.productId = parsedItemId;
        query.itemType = buildProductItemTypeMatch();
        query.variantId = buildNullableTextMatch(variantId);
      }

      cartItem = await Cart.findOne({ where: query });

      // Fallback: if a product row has a stale/synthetic variantId (e.g. '0-0') and is the only
      // row for that product in the user's cart scope, remove that exact row instead of returning 404.
      if (!cartItem && !isFastFood && normalizedType !== 'service') {
        const sameProductItems = await Cart.findAll({
          where: {
            userId,
            cartType,
            productId: parsedItemId,
            itemType: buildProductItemTypeMatch()
          }
        });
        if (sameProductItems.length === 1) {
          cartItem = sameProductItems[0];
        }
      }
    }

    if (!cartItem) {
      const existingRows = await Cart.findAll({
        where: { userId },
        attributes: ['id', 'productId', 'fastFoodId', 'serviceId', 'itemType', 'cartType', 'variantId', 'comboId', 'batchId']
      });
      console.warn('[removeFromCart] Item not found in cart:', {
        userId,
        productId,
        type,
        cartType,
        variantId,
        comboId,
        batchId,
        cartItemId,
        existingCount: existingRows.length,
        existing: existingRows.map((r) => r.toJSON())
      });
      return res.status(404).json({
        success: false,
        message: 'Item not found in cart'
      });
    }

    await cartItem.destroy();

    res.json({
      success: true,
      message: 'Item removed from cart successfully'
    });
  } catch (error) {
    console.error('Error removing cart item:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to remove item from cart',
      error: error.message
    });
  }
};

// Set one shared batch for all fastfood items in the current cart scope
const setFastFoodOrderBatch = async (req, res) => {
  try {
    const userId = req.user.id;
    const { batchId, cartType = 'personal' } = req.body;

    if (batchId === null || batchId === '') {
      const { Cart } = require('../../../database/models.registry');
      await Cart.update({ batchId: null }, {
        where: { userId, cartType, itemType: 'fastfood' }
      });
      return res.json({
        success: true,
        message: 'Batch selection cleared'
      });
    }

    const parsedBatchId = parseInt(batchId, 10);
    if (!parsedBatchId || Number.isNaN(parsedBatchId)) {
      return res.status(400).json({
        success: false,
        message: 'A valid batchId is required'
      });
    }

    const { Batch } = require('../../../database/models.registry');
    const batch = await Batch.findByPk(parsedBatchId);
    if (!batch) {
      return res.status(404).json({
        success: false,
        message: 'Batch not found'
      });
    }

    const status = String(batch.status || '').toLowerCase();
    if (!['scheduled', 'in progress', 'in_progress'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Selected batch is not active'
      });
    }

    const now = new Date();
    const currentTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    if (batch.startTime && currentTimeStr < batch.startTime) {
      return res.status(400).json({
        success: false,
        message: 'Selected batch has not started yet'
      });
    }

    if (batch.endTime && currentTimeStr > batch.endTime) {
      return res.status(400).json({
        success: false,
        message: 'Selected batch has already ended'
      });
    }

    const [updatedCount] = await Cart.update(
      { batchId: parsedBatchId },
      {
        where: {
          userId,
          cartType,
          itemType: 'fastfood'
        }
      }
    );

    return res.json({
      success: true,
      message: 'Order batch updated for fastfood cart items',
      updatedCount,
      batchId: parsedBatchId
    });
  } catch (error) {
    console.error('Error setting fastfood order batch:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to set order batch',
      error: error.message
    });
  }
};


// Clear entire cart (optionally scoped to 'products' or 'fastfood')
const clearCart = async (req, res) => {
  try {
    const userId = req.user.id;
    const { cartType = 'personal', scope } = req.query;

    const where = { userId, cartType };
    if (scope === 'fastfood') {
      where.itemType = 'fastfood';
    } else if (scope === 'products') {
      where.itemType = {
        [Op.or]: [{ [Op.ne]: 'fastfood' }, null]
      };
    }

    const deletedCount = await Cart.destroy({ where });

    res.json({
      success: true,
      message: 'Cart cleared successfully',
      deletedCount
    });
  } catch (error) {
    console.error('Error clearing cart:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to clear cart',
      error: error.message
    });
  }
};

// Get cart count for navbar
const getCartCount = async (req, res) => {
  try {
    const userId = req.user.id;
    const { cartType = 'personal' } = req.query;

    const cartData = await getCartDataInternal(userId, cartType);
    const totalCount = Array.isArray(cartData?.items) ? cartData.items.length : 0;

    res.json({
      success: true,
      count: totalCount
    });
  } catch (error) {
    console.error('Error getting cart count:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get cart count',
      error: error.message
    });
  }
};

module.exports = {
  addToCart,
  getCart,
  updateCartItem,
  removeFromCart,
  setFastFoodOrderBatch,
  clearCart,
  mergeCart,
  getCartCount
};
