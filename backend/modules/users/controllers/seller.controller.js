const { Op } = require('sequelize');
const { Product, Category, Order, OrderItem, User, FastFood, DeliveryTask, Warehouse, PickupStation, Batch, sequelize } = require('../../../database/models.registry');

const getMyProducts = async (req, res, next) => {
  console.log(`[getMyProducts] User: ${req?.user?.id} Query: ${JSON.stringify(req.query)}`);
  console.log(`[getMyProducts] User role: ${req.user?.role}, activeRole: ${req.user?.activeRole}, roles array: ${JSON.stringify(req.user?.roles)}`);
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize || '1000', 10)));
    const { approved, reviewStatus } = req.query;

    // Check if user is admin - if so, they can see ALL products, not just their own
    const isAdmin = req.user?.role === 'admin' ||
      req.user?.role === 'superadmin' ||
      req.user?.role === 'super_admin' ||
      req.user?.role === 'Super Admin' ||
      (Array.isArray(req.user?.roles) &&
        (req.user.roles.includes('admin') ||
          req.user.roles.includes('superadmin') ||
          req.user.roles.includes('super_admin') ||
          req.user.roles.includes('Super Admin')));

    // Admin override: See all products. Regular sellers: Only their own products
    const where = isAdmin ? {} : { sellerId: req.user.id };

    if (approved !== undefined) where.approved = approved === 'true';
    if (reviewStatus) where.reviewStatus = reviewStatus;

    console.log(`[getMyProducts] Admin mode: ${isAdmin}, Where clause:`, where);

    const { count, rows } = await Product.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
      attributes: [
        'id', 'name', 'basePrice', 'displayPrice', 'discountPrice', 'price',
        'coverImage', 'galleryImages', 'stock', 'approved', 'hasBeenApproved', 'reviewStatus',
        'reviewNotes', 'isActive', 'isFeatured', 'featured',
        'categoryId', 'subcategoryId', 'sellerId', 'createdAt', 'updatedAt',
        'keyFeatures', 'specifications', 'deliveryFee'
      ],
      raw: true
    });

    const sanitized = rows.map((plain) => {
      // Build images array
      const images = [];
      if (plain.coverImage) images.push(plain.coverImage);
      if (plain.galleryImages) {
        try {
          const gallery = typeof plain.galleryImages === 'string'
            ? JSON.parse(plain.galleryImages)
            : plain.galleryImages;
          if (Array.isArray(gallery)) images.push(...gallery);
        } catch (e) { }
      }
      plain.images = images;

      // Normalize keyFeatures - Single-pass efficient parsing
      if (plain.keyFeatures) {
        try {
          let kf = plain.keyFeatures;
          if (typeof kf === 'string') {
            try { kf = JSON.parse(kf); } catch { }
          }
          if (Array.isArray(kf)) {
            plain.keyFeatures = kf
              .map(item => {
                let v = item;
                if (typeof v === 'string' && (v.startsWith('[') || v.startsWith('"'))) {
                  try { v = JSON.parse(v); } catch { }
                }
                return Array.isArray(v) ? v : [v];
              })
              .flat(Infinity)
              .map(x => String(x).replace(/^["[\]]+|["[\]]+$/g, '').trim())
              .filter(Boolean);
          }
        } catch (e) { }
      }
      return plain;
    });

    console.log(`[getMyProducts] Sending ${sanitized.length} of ${count} products`);
    res.json({
      data: sanitized,
      meta: {
        total: count,
        page,
        pageSize,
        totalPages: Math.ceil(count / pageSize)
      }
    });
  } catch (e) {
    next(e);
  }
};

// GET /api/seller/kpis
const getMyKpis = async (req, res, next) => {
  const start = Date.now();
  console.log(`[getMyKpis] Start for user: ${req?.user?.id}`);
  try {
    const userId = req.user.id;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const pendingStatuses = ['order_placed', 'seller_confirmed', 'en_route_to_warehouse', 'at_warehouse', 'processing', 'at_warehouse', 'super_admin_confirmed', 'ready_for_pickup', 'in_transit'];
    const paidStatuses = ['paid', 'delivered', 'completed'];

    // FAST PATH: Use indexed Order.sellerId for direct queries — no OrderItem join needed for KPI counts
    const [
      lowStockCount,
      awaitingProducts,
      rejectedProducts,
      awaitingMeals,
      rejectedMeals,
      pendingOrdersCount,
      todayPaidOrders
    ] = await Promise.all([
      Product.count({ where: { sellerId: userId, stock: { [Op.lte]: 3 } } }),
      Product.count({ where: { sellerId: userId, approved: false, reviewStatus: { [Op.or]: ['pending', 'awaiting_approval'] } } }),
      Product.count({ where: { sellerId: userId, reviewStatus: 'rejected' } }),
      FastFood.count({ where: { vendor: userId, approved: false, reviewStatus: { [Op.or]: ['pending', 'awaiting_approval'] } } }),
      FastFood.count({ where: { vendor: userId, reviewStatus: 'rejected' } }),
      // Direct indexed query on Order.sellerId — immediate
      Order.count({ where: { sellerId: userId, status: { [Op.in]: pendingStatuses } } }),
      // Today's paid orders via indexed sellerId + status + date
      Order.findAll({
        where: {
          sellerId: userId,
          status: { [Op.in]: paidStatuses },
          createdAt: { [Op.between]: [todayStart, todayEnd] }
        },
        attributes: ['id', 'total'],
        raw: true
      })
    ]);

    const todayEarnings = todayPaidOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

    console.log(`[getMyKpis] Done in ${Date.now() - start}ms (Pending: ${pendingOrdersCount}, Today: ${todayEarnings})`);
    res.json({
      todayEarnings,
      pendingOrdersCount,
      lowStockCount,
      awaitingApprovalCount: awaitingProducts + awaitingMeals,
      rejectedCount: rejectedProducts + rejectedMeals
    });
  } catch (e) {
    next(e);
  }
};

// GET /api/seller/products/:id
const getMyProductById = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      console.error('Invalid product ID:', req.params.id);
      return res.status(400).json({ message: 'Invalid product id' });
    }

    console.log('Fetching product:', { id, sellerId: req.user.id });

    const row = await Product.findOne({
      where: { id, sellerId: req.user.id },
      include: [
        {
          model: Category,
          as: 'category',
          required: false
        }
      ]
    });

    console.log('Product query result:', row ? 'Found' : 'Not found');

    if (!row) {
      console.log('Product not found or not owned by seller:', { id, sellerId: req.user.id });
      return res.status(404).json({ message: 'Product not found' });
    }

    const plain = row.get({ plain: true });

    // Construct images array for frontend compatibility
    const images = [];
    if (plain.coverImage) images.push(plain.coverImage);
    if (plain.galleryImages) {
      try {
        const gallery = typeof plain.galleryImages === 'string' ? JSON.parse(plain.galleryImages) : plain.galleryImages;
        if (Array.isArray(gallery)) images.push(...gallery);
      } catch (e) {
        console.warn('Failed to parse galleryImages', e);
      }
    }
    plain.images = images;

    // Normalize keyFeatures: deeply unwrap any nested JSON stringification
    const deepUnwrapArray = (val) => {
      let current = val;
      for (let i = 0; i < 10; i++) {
        if (typeof current !== 'string') break;
        const t = current.trim();
        if (!(t.startsWith('[') || t.startsWith('"'))) break;
        try { current = JSON.parse(t); } catch { break; }
      }
      return current;
    };

    const normalizeKeyFeatures = (raw) => {
      let unwrapped = deepUnwrapArray(raw);
      if (Array.isArray(unwrapped)) {
        return unwrapped
          .map(item => deepUnwrapArray(item))
          .flat(Infinity)
          .map(item => String(item).replace(/^["\[\]]+|["\[\]]+$/g, '').trim())
          .filter(Boolean);
      }
      if (typeof unwrapped === 'string' && unwrapped.trim()) {
        return [unwrapped.replace(/^["\[\]]+|["\[\]]+$/g, '').trim()];
      }
      return [];
    };

    plain.keyFeatures = normalizeKeyFeatures(plain.keyFeatures);

    res.json(plain);
  } catch (e) {
    next(e);
  }
};

// PATCH /api/seller/products/:id
const updateMyProduct = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10)
    if (isNaN(id)) return res.status(400).json({ message: 'Invalid product id' })
    const row = await Product.findOne({ where: { id, sellerId: req.user.id } })
    if (!row) return res.status(404).json({ message: 'Product not found' })

    const body = req.body || {}
    const updates = {}
    if (body.name !== undefined) updates.name = body.name
    if (body.description !== undefined) updates.description = body.description
    if (body.basePrice !== undefined) updates.basePrice = parseFloat(body.basePrice)
    if (body.stock !== undefined) updates.stock = parseInt(body.stock, 10)
    if (body.categoryId !== undefined) updates.categoryId = parseInt(body.categoryId, 10)
    // We'll merge tags later to include media

    // Images handling:
    // - If client sends existingImages (JSON array), start from that list.
    // - If files uploaded, append new images to that list.
    // - If neither existingImages nor files provided, keep current images unchanged.
    const files = req.files || {}
    let existingImages
    if (body.existingImages !== undefined) {
      try { existingImages = JSON.parse(body.existingImages) } catch { existingImages = undefined }
    }
    const coverFiles = Array.isArray(files.cover) ? files.cover : []
    const galleryFiles = Array.isArray(files.gallery) ? files.gallery : []
    const newImageUrls = [
      ...coverFiles.map(f => `/uploads/products/${f.filename}`),
      ...galleryFiles.map(f => `/uploads/products/${f.filename}`)
    ]
    if (existingImages && Array.isArray(existingImages)) {
      updates.images = [...existingImages, ...newImageUrls]
    } else if (newImageUrls.length > 0) {
      updates.images = newImageUrls
    }

    // Before saving, block duplicates if name/categoryId would collide
    const nextName = updates.name ?? row.name
    const nextCategoryId = updates.categoryId ?? row.categoryId
    if (nextName && nextCategoryId) {
      const exists = await Product.findOne({
        where: {
          sellerId: req.user.id,
          categoryId: nextCategoryId,
          id: { [Op.ne]: row.id },
          [Op.and]: [
            sequelize.where(
              sequelize.fn('LOWER', sequelize.col('name')),
              'LIKE',
              `%${String(nextName).toLowerCase()}%`
            )
          ]
        }
      })
      if (exists) {
        return res.status(409).json({ code: 'DUPLICATE_PRODUCT', message: 'You already have a product with this name in the selected category.' })
      }
    }

    // Merge tags and add media info (video)
    let currentTags = {}
    try { currentTags = (row.tags && typeof row.tags === 'object') ? row.tags : {} } catch { }
    if (body.tags !== undefined) {
      try {
        const incoming = JSON.parse(body.tags)
        if (incoming && typeof incoming === 'object') currentTags = { ...currentTags, ...incoming }
      } catch { /* ignore */ }
    }
    const videoFiles = Array.isArray(files.video) ? files.video : []
    const media = { ...(currentTags.media || {}) }
    if (videoFiles.length > 0) media.videoPath = `/uploads/products/${videoFiles[0].filename}`
    if (body.videoUrl) media.videoUrl = String(body.videoUrl)
    if (Object.keys(media).length > 0) currentTags.media = media
    updates.tags = currentTags

    // Flags to control status
    const isDraft = ['1', 'true', true].includes((body.draft ?? '').toString().toLowerCase())

    const wasAlreadyLive = row.approved === true && row.status === 'active' && row.reviewStatus === 'approved';
    const hasPriceChanged = updates.basePrice !== undefined && parseFloat(updates.basePrice) !== parseFloat(row.basePrice);

    if (isDraft) {
      // If it's a draft autosave request, ALWAYS preserve the existing live status!
      if (wasAlreadyLive) {
        updates.status = 'active';
        updates.approved = true;
        updates.reviewStatus = 'approved';
      } else {
        updates.status = 'draft';
        updates.reviewStatus = 'pending';
        updates.approved = false;
      }
    } else {
      // Seller submitting final edits or updating live product
      if (wasAlreadyLive) {
        if (hasPriceChanged) {
          // If price changed, pull offline
          updates.status = 'pending';
          updates.approved = false;
          updates.reviewStatus = 'pending';
        } else {
          // Keep live
          updates.status = 'active';
          updates.approved = true;
          updates.reviewStatus = 'approved';
        }
      } else {
        updates.status = 'pending';
        updates.approved = false;
        updates.reviewStatus = 'pending';
      }
    }

    await row.update(updates)
    res.json({ message: 'Product updated. Await admin review.', product: row })
  } catch (e) {
    next(e);
  }
};

// Helper to find all order IDs where a user has at least one item
const getSellersItemOrderIds = async (userId) => {
  try {
    // Single-query approach using subqueries for legacy products/fastfoods
    // This is significantly faster than the previous multi-step ID fetching
    const items = await OrderItem.findAll({
      attributes: [[sequelize.fn('DISTINCT', sequelize.col('orderId')), 'orderId']],
      where: {
        [Op.or]: [
          { sellerId: userId },
          { productId: { [Op.in]: sequelize.literal(`(SELECT id FROM Product WHERE sellerId = ${userId})`) } },
          { fastFoodId: { [Op.in]: sequelize.literal(`(SELECT id FROM FastFoods WHERE vendor = ${userId})`) } }
        ]
      },
      raw: true
    });

    return items.map(it => it.orderId);
  } catch (err) {
    console.error('[getSellersItemOrderIds] Error:', err);
    // Fallback to the slow but safe way if subqueries fail (e.g. SQLite compatibility issues)
    try {
      const directItems = await OrderItem.findAll({
        attributes: ['orderId'],
        where: { sellerId: userId },
        raw: true
      });
      return Array.from(new Set(directItems.map(it => it.orderId)));
    } catch (fallbackErr) {
      return [];
    }
  }
};

// Build balanced seller ownership + optional search/return filters without raw SQL keyword collisions
const buildSellerOrderWhere = async (userId, myItemOrderIds, { status, tab, q, from, to, itemType } = {}) => {
  const andConditions = [
    {
      [Op.or]: myItemOrderIds.length > 0
        ? [{ sellerId: userId }, { id: { [Op.in]: myItemOrderIds } }]
        : [{ sellerId: userId }]
    }
  ];

  if (tab === 'returns') {
    andConditions.push({
      [Op.or]: [
        { status: { [Op.in]: ['returned', 'return_in_progress'] } },
        { returnStatus: { [Op.in]: ['requested', 'approved', 'rejected', 'partially_returned', 'returned', 'returning_to_seller'] } }
      ]
    });
  } else if (status) {
    const statusArray = Array.isArray(status)
      ? status
      : String(status).split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    if (statusArray.length > 0) {
      andConditions.push({ status: { [Op.in]: statusArray } });
    }
  }

  if (from || to) {
    const dateFilter = {};
    if (from) dateFilter[Op.gte] = new Date(from);
    if (to) {
      const end = new Date(to);
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(to))) end.setHours(23, 59, 59, 999);
      dateFilter[Op.lte] = end;
    }
    andConditions.push({ createdAt: dateFilter });
  }

  if (itemType && ['product', 'fastfood', 'service'].includes(String(itemType).toLowerCase())) {
    const safeType = String(itemType).toLowerCase();
    const typedItems = await OrderItem.findAll({
      where: {
        itemType: safeType,
        ...(myItemOrderIds.length > 0 ? { orderId: { [Op.in]: myItemOrderIds } } : { sellerId: userId })
      },
      attributes: [[sequelize.fn('DISTINCT', sequelize.col('orderId')), 'orderId']],
      raw: true
    });
    const typedOrderIds = typedItems.map(i => i.orderId);
    andConditions.push({ id: { [Op.in]: typedOrderIds.length > 0 ? typedOrderIds : [-1] } });
  }

  if (q && String(q).trim()) {
    const search = String(q).trim().replace(/^#/, '');
    const matchingItems = await OrderItem.findAll({
      where: {
        [Op.or]: [
          { name: { [Op.like]: `%${search}%` } },
          { itemLabel: { [Op.like]: `%${search}%` } }
        ],
        ...(myItemOrderIds.length > 0 ? { orderId: { [Op.in]: myItemOrderIds } } : { sellerId: userId })
      },
      attributes: [[sequelize.fn('DISTINCT', sequelize.col('orderId')), 'orderId']],
      raw: true
    });
    const matchingOrderIds = matchingItems.map(i => i.orderId);
    andConditions.push({
      [Op.or]: [
        { orderNumber: { [Op.like]: `%${search}%` } },
        { checkoutOrderNumber: { [Op.like]: `%${search}%` } },
        { customerName: { [Op.like]: `%${search}%` } },
        ...(matchingOrderIds.length > 0 ? [{ id: { [Op.in]: matchingOrderIds } }] : [])
      ]
    });
  }

  return { [Op.and]: andConditions };
};

// Helper: compute seller base earning per item accurately (frozen OrderItem.basePrice -> Product/FastFood basePrice -> price)
const computeSellerOrderMetrics = (plainOrder, ownerId) => {
  const items = plainOrder.OrderItems || [];
  let sellerTotal = 0;

  const myItems = items.filter(it => {
    const isMyByItemSeller = String(it.sellerId || '') === String(ownerId);
    const isMyProduct = it.Product && (String(it.Product.sellerId || '') === String(ownerId) || String(it.Product.addedBy || '') === String(ownerId));
    const isMyMeal = it.FastFood && (String(it.FastFood.vendor || '') === String(ownerId) || String(it.FastFood.addedBy || '') === String(ownerId));
    if (isMyByItemSeller || isMyProduct || isMyMeal) {
      const unitBase = Number(
        (it.basePrice !== null && it.basePrice !== undefined && Number(it.basePrice) > 0)
          ? it.basePrice
          : (it.Product?.basePrice || it.FastFood?.basePrice || it.price || 0)
      );
      const lineTotal = unitBase * Number(it.quantity || 0);
      it.sellerUnitBasePrice = unitBase;
      it.sellerLineTotal = Number(lineTotal.toFixed(2));
      sellerTotal += lineTotal;
      return true;
    }
    return false;
  });

  return { myItems, sellerTotal: Number(sellerTotal.toFixed(2)) };
};

// GET /api/seller/orders
const getMyOrders = async (req, res, next) => {
  console.log(`[getMyOrders] User: ${req?.user?.id} Query: ${JSON.stringify(req.query)}`);
  const startTime = Date.now();
  try {
    const userId = req.user.id;
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize || '15', 10)));
    const { status, tab, q, from, to, itemType } = req.query;

    const myItemOrderIds = await getSellersItemOrderIds(userId);
    const baseOwnerWhere = await buildSellerOrderWhere(userId, myItemOrderIds, {});
    const orderWhere = await buildSellerOrderWhere(userId, myItemOrderIds, { status, tab, q, from, to, itemType });

    const startIdFetch = Date.now();
    const PENDING_TAB_STATUSES = [
      'order_placed', 'paid', 'super_admin_confirmed', 'seller_confirmed',
      'en_route_to_warehouse', 'at_warehouse', 'en_route_to_pick_station',
      'at_pick_station', 'awaiting_delivery_assignment', 'processing',
      'ready_for_pickup', 'in_transit'
    ];
    const FINALIZED_TAB_STATUSES = ['completed', 'failed', 'cancelled'];

    const [totalCount, pendingCount, deliveredCount, finalizedCount, returnsCount, actionNeededCount] = await Promise.all([
      Order.count({ where: orderWhere }),
      Order.count({ where: { [Op.and]: [baseOwnerWhere, { status: { [Op.in]: PENDING_TAB_STATUSES } }] } }),
      Order.count({ where: { [Op.and]: [baseOwnerWhere, { status: 'delivered' }] } }),
      Order.count({ where: { [Op.and]: [baseOwnerWhere, { status: { [Op.in]: FINALIZED_TAB_STATUSES } }] } }),
      Order.count({
        where: {
          [Op.and]: [
            baseOwnerWhere,
            {
              [Op.or]: [
                { status: { [Op.in]: ['returned', 'return_in_progress'] } },
                { returnStatus: { [Op.in]: ['requested', 'approved', 'rejected', 'partially_returned', 'returned', 'returning_to_seller'] } }
              ]
            }
          ]
        }
      }),
      Order.count({
        where: {
          [Op.and]: [
            baseOwnerWhere,
            {
              [Op.or]: [
                { status: 'super_admin_confirmed', sellerConfirmed: false },
                { status: 'seller_confirmed', shippingType: 'shipped_from_seller' }
              ]
            }
          ]
        }
      })
    ]);

    const tabCounts = {
      pending: pendingCount,
      delivered: deliveredCount,
      finalized: finalizedCount,
      returns: returnsCount,
      actionNeeded: actionNeededCount
    };

    console.log(`[getMyOrders] Found ${totalCount} orders in ${Date.now() - startIdFetch}ms`);

    if (totalCount === 0) {
      return res.json({ data: [], meta: { total: 0, page, pageSize, totalPages: 0, tabCounts } });
    }

    const rows = await Order.findAll({
      where: orderWhere,
      order: [['createdAt', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
      include: [
        {
          model: OrderItem,
          as: 'OrderItems',
          include: [
            {
              model: Product,
              required: false,
              attributes: ['id', 'name', 'coverImage', 'basePrice', 'sellerId', 'addedBy'],
              include: [{ model: User, as: 'seller', attributes: ['id', 'name', 'businessName'] }]
            },
            {
              model: FastFood,
              required: false,
              attributes: ['id', 'name', 'mainImage', 'basePrice', 'vendor', 'addedBy'],
              include: [{ model: User, as: 'vendorDetail', attributes: ['id', 'name', 'businessName'] }]
            }
          ]
        },
        { model: User, as: 'seller', attributes: ['id', 'name', 'email', 'phone', 'businessName'] },
        { model: User, as: 'user', attributes: ['id', 'name', 'email', 'phone', 'businessName'] },
        {
          model: DeliveryTask,
          as: 'deliveryTasks',
          required: false,
          attributes: ['id', 'status', 'deliveryType', 'orderId', 'deliveryAgentId'],
          include: [{ model: User, as: 'deliveryAgent', attributes: ['id', 'name', 'phone', 'businessName'] }]
        },
        { model: Warehouse, as: 'Warehouse', attributes: ['id', 'name', 'address', 'contactPhone'] },
        { model: PickupStation, as: 'PickupStation', attributes: ['id', 'name', 'location', 'contactPhone'] },
        // Admin routing destinations
        { model: Warehouse, as: 'DestinationWarehouse', attributes: ['id', 'name', 'address', 'landmark', 'contactPhone'] },
        { model: PickupStation, as: 'DestinationPickStation', attributes: ['id', 'name', 'location', 'contactPhone'] },
        { model: require('../../../database/models.registry').FastFoodPickupPoint, as: 'DestinationFastFoodPickupPoint', attributes: ['id', 'name', 'address', 'contactPhone'], required: false },
        { model: Batch, as: 'batch' }
      ]
    });

    console.log(`[getMyOrders] Query completed in ${Date.now() - startTime}ms`);

    const result = rows.map(o => {
      const json = o.toJSON();
      const { myItems, sellerTotal } = computeSellerOrderMetrics(json, userId);

      json.OrderItems = myItems;
      json.sellerTotal = sellerTotal;

      // Privacy scrubbing
      if (json.deliveryTasks) {
        json.deliveryTasks = json.deliveryTasks.map(task => {
          const isSellerLeg = ['seller_to_warehouse', 'seller_to_customer', 'seller_to_pickup_station', 'warehouse_to_seller', 'customer_to_seller'].includes(task.deliveryType);
          if (!isSellerLeg && task.deliveryAgent) {
            return { ...task, deliveryAgent: { id: task.deliveryAgent.id, name: 'System Agent', role: 'delivery_agent' } };
          }
          return task;
        });
      }

      if (json.user && json.deliveryType !== 'seller_to_customer' && json.adminRoutingStrategy !== 'direct_delivery') {
        const scrubbed = { ...json.user };
        delete scrubbed.email;
        delete scrubbed.phone;
        json.user = scrubbed;
      }

      return json;
    });

    res.json({
      data: result,
      meta: {
        total: totalCount,
        page,
        pageSize,
        totalPages: Math.ceil(totalCount / pageSize),
        tabCounts
      }
    });
  } catch (e) {
    next(e);
  }
};

// GET /api/seller/products/duplicate-check?name=...&categoryId=...
const duplicateCheck = async (req, res, next) => {
  try {
    const name = String(req.query.name || '').trim();
    const categoryId = parseInt(req.query.categoryId, 10);
    const excludeId = req.query.excludeId ? parseInt(req.query.excludeId, 10) : undefined;
    if (!name || isNaN(categoryId)) {
      return res.status(400).json({ message: 'Missing name or categoryId' });
    }
    const where = {
      sellerId: req.user.id,
      categoryId,
      ...(excludeId ? { id: { [Op.ne]: excludeId } } : {}),
      [Op.and]: [
        sequelize.where(
          sequelize.fn('LOWER', sequelize.col('name')),
          'LIKE',
          `%${String(name).toLowerCase()}%`
        )
      ]
    }
    const exists = await Product.findOne({ where });
    res.json({ duplicate: !!exists });
  } catch (e) {
    next(e);
  }
};

// GET /api/sellers/overview - Admin Override: Shows ALL products/fastfood for admins
const getOverview = async (req, res, next) => {
  const start = Date.now();
  const userId = req.user.id;
  console.log(`[getOverview] Start for user: ${userId}`);
  console.log(`[getOverview] User role: ${req.user?.role}, activeRole: ${req.user?.activeRole}, roles: ${JSON.stringify(req.user?.roles)}`);

  try {
    const previewSize = 6;
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(); todayEnd.setHours(23, 59, 59, 999);
    const pendingStatuses = ['order_placed', 'seller_confirmed', 'en_route_to_warehouse', 'at_warehouse', 'processing', 'at_warehouse', 'super_admin_confirmed', 'ready_for_pickup', 'in_transit'];
    const paidStatuses = ['paid', 'delivered', 'completed'];

    // Check if user is admin - if so, show ALL items
    const isAdmin = req.user?.role === 'admin' ||
      req.user?.role === 'superadmin' ||
      req.user?.role === 'super_admin' ||
      req.user?.role === 'Super Admin' ||
      (Array.isArray(req.user?.roles) &&
        (req.user.roles.includes('admin') ||
          req.user.roles.includes('superadmin') ||
          req.user.roles.includes('super_admin') ||
          req.user.roles.includes('Super Admin')));

    console.log(`[getOverview] isAdmin: ${isAdmin}`);

    // 1. Find limited order IDs for overview
    const myItemOrderIds = await getSellersItemOrderIds(userId);

    const todayRange = { [Op.between]: [todayStart, todayEnd] };

    const [
      products,
      fastFoods,
      recentOrders,
      lowStockCount,
      awaitingProducts,
      rejectedProducts,
      awaitingMeals,
      rejectedMeals,
      pendingOrdersCount,
      todayPaidItems
    ] = await Promise.all([
      Product.findAll({
        where: isAdmin ? {} : { sellerId: userId },  // Admin override: show all products
        limit: previewSize,
        order: [['createdAt', 'DESC']],
        attributes: ['id', 'name', 'stock', 'approved', 'reviewStatus', 'basePrice', 'discountPrice', 'displayPrice', 'coverImage', 'galleryImages', 'createdAt', 'reviewNotes'],
        raw: true
      }),
      FastFood.findAll({
        where: isAdmin ? {} : { vendor: userId },  // Admin override: show all fastfood
        limit: previewSize,
        order: [['createdAt', 'DESC']],
        attributes: ['id', 'name', 'approved', 'reviewStatus', 'basePrice', 'displayPrice', 'mainImage', 'createdAt', 'reviewNotes'],
        raw: true
      }),
      Order.findAll({
        where: {
          [Op.or]: [
            { sellerId: userId },
            { id: { [Op.in]: myItemOrderIds } }
          ]
        },
        limit: previewSize,
        order: [['createdAt', 'DESC']],
        include: [
          {
            model: OrderItem,
            as: 'OrderItems',
            where: { sellerId: userId },
            required: false,
            include: [
              {
                model: Product,
                required: false,
                attributes: ['id', 'name', 'coverImage', 'basePrice', 'sellerId'],
                include: [{ model: User, as: 'seller', attributes: ['id', 'name', 'businessName'] }]
              },
              {
                model: FastFood,
                required: false,
                attributes: ['id', 'name', 'mainImage', 'basePrice', 'vendor'],
                include: [{ model: User, as: 'vendorDetail', attributes: ['id', 'name', 'businessName'] }]
              }
            ]
          },
          { model: User, as: 'user', attributes: ['id', 'name', 'email', 'phone', 'businessName'] },
          { model: User, as: 'seller', attributes: ['id', 'name', 'email', 'phone', 'businessName'] },
          {
            model: DeliveryTask,
            as: 'deliveryTasks',
            required: false,
            attributes: ['id', 'status', 'deliveryType', 'orderId', 'deliveryAgentId'],
            include: [{ model: User, as: 'deliveryAgent', attributes: ['id', 'name', 'phone', 'businessName'] }]
          },
          { model: Warehouse, as: 'Warehouse', attributes: ['id', 'name', 'address', 'contactPhone'] },
          { model: PickupStation, as: 'PickupStation', attributes: ['id', 'name'] },
          { model: Batch, as: 'batch' }
        ]
      }),
      Product.count({ where: isAdmin ? { stock: { [Op.lte]: 3 } } : { sellerId: userId, stock: { [Op.lte]: 3 } } }),
      Product.count({ where: isAdmin ? { approved: false, reviewStatus: { [Op.or]: ['pending', 'awaiting_approval'] } } : { sellerId: userId, approved: false, reviewStatus: { [Op.or]: ['pending', 'awaiting_approval'] } } }),
      Product.count({ where: isAdmin ? { reviewStatus: 'rejected' } : { sellerId: userId, reviewStatus: 'rejected' } }),
      FastFood.count({ where: isAdmin ? { approved: false, reviewStatus: { [Op.or]: ['pending', 'awaiting_approval'] } } : { vendor: userId, approved: false, reviewStatus: { [Op.or]: ['pending', 'awaiting_approval'] } } }),
      FastFood.count({ where: isAdmin ? { reviewStatus: 'rejected' } : { vendor: userId, reviewStatus: 'rejected' } }),
      Order.count({
        where: {
          [Op.or]: [{ sellerId: userId }, { id: { [Op.in]: myItemOrderIds } }],
          status: { [Op.in]: pendingStatuses }
        }
      }),
      OrderItem.findAll({
        attributes: ['basePrice', 'quantity'],
        where: { sellerId: userId },
        include: [{
          model: Order,
          required: true,
          attributes: [],
          where: {
            status: { [Op.in]: paidStatuses },
            createdAt: todayRange
          }
        }],
        raw: true
      })
    ]);

    const todayEarnings = todayPaidItems.reduce((sum, item) => sum + (Number(item.basePrice || 0) * (item.quantity || 0)), 0);

    const ordersWithTotal = recentOrders.map(o => {
      const json = o.toJSON();
      let sellerTotal = 0;
      const myItems = (json.OrderItems || []).filter(it => {
        const isMyProduct = it.Product && String(it.Product.sellerId) === String(userId);
        const isMyMeal = it.FastFood && String(it.FastFood.vendor) === String(userId);
        if (isMyProduct || isMyMeal) {
          sellerTotal += (Number(it.Product?.basePrice || it.FastFood?.basePrice || 0) * (it.quantity || 0));
          return true;
        }
        return false;
      });

      json.OrderItems = myItems;
      json.sellerTotal = sellerTotal;

      // Privacy scrubbing
      if (json.deliveryTasks) {
        json.deliveryTasks = json.deliveryTasks.map(task => {
          const isSellerLeg = ['seller_to_warehouse', 'seller_to_customer', 'warehouse_to_seller', 'customer_to_seller'].includes(task.deliveryType);
          if (!isSellerLeg && task.deliveryAgent) {
            return { ...task, deliveryAgent: { id: task.deliveryAgent.id, name: 'System Agent', role: 'delivery_agent' } };
          }
          return task;
        });
      }

      if (json.user && json.deliveryType !== 'seller_to_customer') {
        const scrubbed = { ...json.user };
        delete scrubbed.email;
        delete scrubbed.phone;
        json.user = scrubbed;
      }
      return json;
    });

    // Calculate today's earnings already done via todayPaidItems above.

    const productsNormalized = products.map(p => {
      const images = [];
      if (p.coverImage) images.push(p.coverImage);
      try {
        const gallery = typeof p.galleryImages === 'string' ? JSON.parse(p.galleryImages) : (p.galleryImages || []);
        if (Array.isArray(gallery)) images.push(...gallery);
      } catch { }
      return { ...p, images };
    });

    console.log(`[getOverview] Done in ${Date.now() - start}ms`);
    res.json({
      products: productsNormalized,
      fastFoods,
      orders: ordersWithTotal,
      kpis: {
        todayEarnings,
        pendingOrdersCount,
        lowStockCount,
        awaitingApprovalCount: awaitingProducts + awaitingMeals,
        rejectedCount: rejectedProducts + rejectedMeals
      }
    });
  } catch (e) {
    next(e);
  }
};

const updateSellerSettings = async (req, res, next) => {
  try {
    console.log('[sellerController] updateSellerSettings received:', req.body);
    const { autoConfirmFastFood, autoConfirmProducts, defaultProductShippingType } = req.body;
    const user = await User.findByPk(req.user.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'fastFoodDeliveryFee')) {
      const rawFee = req.body.fastFoodDeliveryFee;
      const requestedFee = rawFee === '' || rawFee === null || rawFee === undefined ? null : Number(rawFee);
      const currentFee = user.fastFoodDeliveryFee !== null && user.fastFoodDeliveryFee !== undefined
        ? Number(user.fastFoodDeliveryFee)
        : null;
      if (requestedFee !== currentFee) {
        return res.status(403).json({
          success: false,
          error: 'Only administrators can set or modify your fast food delivery fee.'
        });
      }
    }

    const updates = {};
    if (autoConfirmFastFood !== undefined) updates.autoConfirmFastFood = !!autoConfirmFastFood;
    if (autoConfirmProducts !== undefined) updates.autoConfirmProducts = !!autoConfirmProducts;
    if (defaultProductShippingType !== undefined) {
      updates.defaultProductShippingType = defaultProductShippingType === 'seller_to_warehouse'
        ? 'shipped_from_seller'
        : defaultProductShippingType;
    }

    await user.update(updates);

    res.json({
      success: true,
      message: 'Seller settings updated successfully',
      settings: {
        autoConfirmFastFood: user.autoConfirmFastFood,
        autoConfirmProducts: user.autoConfirmProducts,
        defaultProductShippingType: user.defaultProductShippingType,
        fastFoodDeliveryFee: user.fastFoodDeliveryFee !== null && user.fastFoodDeliveryFee !== undefined
          ? Number(user.fastFoodDeliveryFee)
          : null
      }
    });
  } catch (e) {
    next(e);
  }
};

module.exports = {
  getMyProducts,
  getMyKpis,
  getMyProductById,
  updateMyProduct,
  getMyOrders,
  duplicateCheck,
  getOverview,
  updateSellerSettings
};

