const { User, Product, FastFood, Service, ServiceImage, Order, OrderItem, Transaction, Wallet } = require('../../../database/models.registry');
const { Op } = require('sequelize');
const { sequelize } = require('../../../database/database');

/**
 * GET /api/admin/sellers
 * Get all sellers with filtering and pagination
 */
exports.getAllSellers = async (req, res) => {
  try {
    const {
      search,
      status,
      tier,
      verified,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'DESC'
    } = req.query;

    const where = {
      [Op.or]: [
        { role: 'seller' },
        sequelize.where(
          sequelize.cast(sequelize.col('roles'), 'CHAR'),
          { [Op.like]: '%"seller"%' }
        )
      ]
    };

    // Search filter
    if (search) {
      where[Op.and] = where[Op.and] || [];
      where[Op.and].push({
        [Op.or]: [
          { name: { [Op.like]: `%${search}%` } },
          { email: { [Op.like]: `%${search}%` } },
          { phone: { [Op.like]: `%${search}%` } },
          { businessName: { [Op.like]: `%${search}%` } }
        ]
      });
    }

    // Status filter
    if (status === 'active') {
      where.isDeactivated = false;
      where.isSellerSuspended = false;
    } else if (status === 'suspended') {
      where[Op.or] = [
        { isSellerSuspended: true },
        sequelize.where(
          sequelize.cast(sequelize.col('suspendedRoles'), 'CHAR'),
          { [Op.like]: '%"seller"%' }
        )
      ];
    } else if (status === 'deactivated') {
      where.isDeactivated = true;
    }

    // Pagination
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 20;
    const offset = (pageNum - 1) * limitNum;

    // Fetch sellers with their profiles
    const { count, rows: sellers } = await User.findAndCountAll({
      where,
      attributes: [
        'id', 'name', 'email', 'phone', 'role', 'roles',
        'businessName', 'businessNames', 'businessAddress', 'businessCounty', 'businessTown',
        'isVerified', 'isDeactivated', 'isSellerSuspended', 'suspendedRoles',
        'nationalIdStatus', 'emailVerified', 'phoneVerified',
        'createdAt', 'lastLogin', 'walletBalance',
        'sellsProducts', 'sellsFastFood', 'offersServices'
      ],
      include: [
        {
          model: Wallet,
          as: 'wallet',
          attributes: ['balance', 'pendingBalance', 'successBalance']
        }
      ],
      order: [[sortBy, sortOrder.toUpperCase()]],
      limit: limitNum,
      offset: offset
    });

    // Enrich sellers with calculated metrics
    const enrichedSellers = await Promise.all(sellers.map(async (seller) => {
      const sellerData = seller.toJSON();

      // Get total sales
      const salesData = await Order.findOne({
        attributes: [
          [sequelize.fn('COUNT', sequelize.col('Order.id')), 'totalOrders'],
          [sequelize.fn('SUM', sequelize.col('total')), 'totalSales']
        ],
        where: {
          sellerId: seller.id,
          status: { [Op.in]: ['delivered', 'completed'] }
        },
        raw: true
      });

      // Get total products
      const productsCount = await Product.count({
        where: {
          sellerId: seller.id,
          status: 'active'
        }
      });

      // Get pending earnings
      const pendingEarnings = await Transaction.sum('amount', {
        where: {
          userId: seller.id,
          type: 'credit',
          status: 'pending'
        }
      }) || 0;

      return {
        ...sellerData,
        metrics: {
          totalOrders: parseInt(salesData?.totalOrders) || 0,
          totalSales: parseFloat(salesData?.totalSales) || 0,
          totalProducts: productsCount || 0,
          pendingEarnings: parseFloat(pendingEarnings) || 0,
          availableBalance: parseFloat(sellerData.wallet?.balance) || 0
        }
      };
    }));

    const totalPages = Math.ceil(count / limitNum);

    res.json({
      success: true,
      sellers: enrichedSellers,
      pagination: {
        total: count,
        page: pageNum,
        limit: limitNum,
        totalPages
      }
    });
  } catch (error) {
    console.error('Error fetching sellers:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch sellers',
      error: error.message
    });
  }
};

/**
 * GET /api/admin/sellers/:sellerId
 * Get detailed seller information
 */
exports.getSellerDetails = async (req, res) => {
  try {
    const { sellerId } = req.params;

    const seller = await User.findByPk(sellerId, {
      attributes: { exclude: ['password', 'dashboardPassword', 'twoFactorSecret'] },
      include: [
        {
          model: Wallet,
          as: 'wallet'
        }
      ]
    });

    if (!seller) {
      return res.status(404).json({
        success: false,
        message: 'Seller not found'
      });
    }

    // Check if user is a seller
    const isSeller = seller.role === 'seller' || (seller.roles && seller.roles.includes('seller'));
    if (!isSeller) {
      return res.status(400).json({
        success: false,
        message: 'User is not a seller'
      });
    }

    // Get comprehensive sales data
    const salesData = await Order.findAll({
      attributes: [
        [sequelize.fn('COUNT', sequelize.col('Order.id')), 'totalOrders'],
        [sequelize.fn('SUM', sequelize.col('total')), 'totalSales'],
        [sequelize.fn('AVG', sequelize.col('total')), 'averageOrderValue'],
        'status'
      ],
      where: { sellerId: seller.id },
      group: ['status'],
      raw: true
    });

    // Get products data
    const productsData = await Product.findAll({
      attributes: [
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        'status'
      ],
      where: { sellerId: seller.id },
      group: ['status'],
      raw: true
    });

    // Get financial summary
    const financialData = await Transaction.findAll({
      attributes: [
        [sequelize.fn('SUM', sequelize.col('amount')), 'total'],
        'status'
      ],
      where: {
        userId: seller.id,
        type: 'credit'
      },
      group: ['status'],
      raw: true
    });

    // Get recent orders
    const recentOrders = await Order.findAll({
      where: { sellerId: seller.id },
      order: [['createdAt', 'DESC']],
      limit: 10,
      attributes: ['id', 'orderId', 'status', 'total', 'createdAt']
    });

    // Calculate metrics
    const metrics = {
      sales: {
        total: salesData.reduce((sum, item) => sum + parseFloat(item.totalSales || 0), 0),
        completed: salesData.find(s => s.status === 'completed')?.totalSales || 0,
        delivered: salesData.find(s => s.status === 'delivered')?.totalSales || 0,
        cancelled: salesData.find(s => s.status === 'cancelled')?.totalOrders || 0,
        averageOrderValue: salesData.find(s => s.status === 'completed')?.averageOrderValue || 0
      },
      orders: {
        total: salesData.reduce((sum, item) => sum + parseInt(item.totalOrders || 0), 0),
        byStatus: salesData.reduce((acc, item) => {
          acc[item.status] = parseInt(item.totalOrders);
          return acc;
        }, {})
      },
      products: {
        total: productsData.reduce((sum, item) => sum + parseInt(item.count || 0), 0),
        byStatus: productsData.reduce((acc, item) => {
          acc[item.status] = parseInt(item.count);
          return acc;
        }, {})
      },
      financial: {
        totalEarnings: financialData.reduce((sum, item) => sum + parseFloat(item.total || 0), 0),
        pending: parseFloat(financialData.find(f => f.status === 'pending')?.total || 0),
        completed: parseFloat(financialData.find(f => f.status === 'completed')?.total || 0),
        availableBalance: parseFloat(seller.wallet?.balance || 0)
      }
    };

    res.json({
      success: true,
      seller: seller.toJSON(),
      metrics,
      recentOrders
    });
  } catch (error) {
    console.error('Error fetching seller details:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch seller details',
      error: error.message
    });
  }
};

/**
 * GET /api/admin/sellers/:sellerId/products
 * Get all products for a seller
 */
exports.getSellerProducts = async (req, res) => {
  try {
    const { sellerId } = req.params;
    const { status, page = 1, limit = 20 } = req.query;

    const where = { sellerId };
    if (status) where.status = status;

    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 20;
    const offset = (pageNum - 1) * limitNum;

    const { count, rows: products } = await Product.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: limitNum,
      offset
    });

    res.json({
      success: true,
      products,
      pagination: {
        total: count,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(count / limitNum)
      }
    });
  } catch (error) {
    console.error('Error fetching seller products:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch seller products',
      error: error.message
    });
  }
};

/**
 * GET /api/admin/sellers/:sellerId/orders
 * Get all orders for a seller
 */
exports.getSellerOrders = async (req, res) => {
  try {
    const { sellerId } = req.params;
    const { status, page = 1, limit = 20 } = req.query;

    const where = { sellerId };
    if (status) where.status = status;

    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 20;
    const offset = (pageNum - 1) * limitNum;

    const { count, rows: orders } = await Order.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: limitNum,
      offset,
      include: [
        {
          model: User,
          as: 'buyer',
          attributes: ['id', 'name', 'email', 'phone']
        }
      ]
    });

    res.json({
      success: true,
      orders,
      pagination: {
        total: count,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(count / limitNum)
      }
    });
  } catch (error) {
    console.error('Error fetching seller orders:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch seller orders',
      error: error.message
    });
  }
};

/**
 * GET /api/admin/sellers/:sellerId/transactions
 * Get all transactions/earnings for a seller
 */
exports.getSellerTransactions = async (req, res) => {
  try {
    const { sellerId } = req.params;
    const { status, type, page = 1, limit = 20 } = req.query;

    const where = { userId: sellerId };
    if (status) where.status = status;
    if (type) where.type = type;

    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 20;
    const offset = (pageNum - 1) * limitNum;

    const { count, rows: transactions } = await Transaction.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: limitNum,
      offset,
      include: [
        {
          model: Order,
          as: 'order',
          attributes: ['id', 'orderId', 'status']
        }
      ]
    });

    res.json({
      success: true,
      transactions,
      pagination: {
        total: count,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(count / limitNum)
      }
    });
  } catch (error) {
    console.error('Error fetching seller transactions:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch seller transactions',
      error: error.message
    });
  }
};

/**
 * PATCH /api/admin/sellers/:sellerId/suspend
 * Suspend/unsuspend a seller
 */
exports.suspendSeller = async (req, res) => {
  try {
    const { sellerId } = req.params;
    const { suspend, reason } = req.body;

    const seller = await User.findByPk(sellerId);
    if (!seller) {
      return res.status(404).json({
        success: false,
        message: 'Seller not found'
      });
    }

    // Update suspension status
    let suspendedRoles = seller.suspendedRoles || [];
    if (suspend) {
      if (!suspendedRoles.includes('seller')) {
        suspendedRoles.push('seller');
      }
    } else {
      suspendedRoles = suspendedRoles.filter(r => r !== 'seller');
    }

    await seller.update({
      isSellerSuspended: suspend,
      suspendedRoles,
      banReason: suspend ? reason : null
    });

    res.json({
      success: true,
      message: `Seller ${suspend ? 'suspended' : 'unsuspended'} successfully`,
      seller: {
        id: seller.id,
        name: seller.name,
        isSellerSuspended: seller.isSellerSuspended,
        suspendedRoles: seller.suspendedRoles
      }
    });
  } catch (error) {
    console.error('Error suspending seller:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to suspend seller',
      error: error.message
    });
  }
};

/**
 * PATCH /api/admin/sellers/:sellerId/verify
 * Mark seller as verified
 */
exports.verifySeller = async (req, res) => {
  try {
    const { sellerId } = req.params;
    const { verified } = req.body;

    const seller = await User.findByPk(sellerId);
    if (!seller) {
      return res.status(404).json({
        success: false,
        message: 'Seller not found'
      });
    }

    await seller.update({
      isVerified: verified,
      emailVerified: verified,
      phoneVerified: verified,
      nationalIdStatus: verified ? 'approved' : seller.nationalIdStatus
    });

    res.json({
      success: true,
      message: `Seller ${verified ? 'verified' : 'unverified'} successfully`,
      seller: {
        id: seller.id,
        name: seller.name,
        isVerified: seller.isVerified
      }
    });
  } catch (error) {
    console.error('Error verifying seller:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to verify seller',
      error: error.message
    });
  }
};

/**
 * GET /api/admin/sellers/analytics
 * Get overall seller analytics
 */
exports.getSellerAnalytics = async (req, res) => {
  try {
    // Total sellers count
    const totalSellers = await User.count({
      where: {
        [Op.or]: [
          { role: 'seller' },
          sequelize.where(
            sequelize.cast(sequelize.col('roles'), 'CHAR'),
            { [Op.like]: '%"seller"%' }
          )
        ]
      }
    });

    // Active sellers
    const activeSellers = await User.count({
      where: {
        [Op.or]: [
          { role: 'seller' },
          sequelize.where(
            sequelize.cast(sequelize.col('roles'), 'CHAR'),
            { [Op.like]: '%"seller"%' }
          )
        ],
        isDeactivated: false,
        isSellerSuspended: false
      }
    });

    // Suspended sellers
    const suspendedSellers = await User.count({
      where: {
        [Op.or]: [
          { isSellerSuspended: true },
          sequelize.where(
            sequelize.cast(sequelize.col('suspendedRoles'), 'CHAR'),
            { [Op.like]: '%"seller"%' }
          )
        ]
      }
    });

    // Verified sellers
    const verifiedSellers = await User.count({
      where: {
        [Op.or]: [
          { role: 'seller' },
          sequelize.where(
            sequelize.cast(sequelize.col('roles'), 'CHAR'),
            { [Op.like]: '%"seller"%' }
          )
        ],
        isVerified: true
      }
    });

    // Top sellers by sales
    const topSellers = await Order.findAll({
      attributes: [
        'sellerId',
        [sequelize.fn('COUNT', sequelize.col('Order.id')), 'totalOrders'],
        [sequelize.fn('SUM', sequelize.col('total')), 'totalSales']
      ],
      where: {
        status: { [Op.in]: ['completed', 'delivered'] }
      },
      group: ['sellerId'],
      order: [[sequelize.literal('totalSales'), 'DESC']],
      limit: 10,
      include: [
        {
          model: User,
          as: 'seller',
          attributes: ['id', 'name', 'businessName', 'email']
        }
      ],
      raw: false
    });

    res.json({
      success: true,
      analytics: {
        totalSellers,
        activeSellers,
        suspendedSellers,
        verifiedSellers,
        topSellers: topSellers.map(item => ({
          seller: item.seller,
          totalOrders: parseInt(item.get('totalOrders')),
          totalSales: parseFloat(item.get('totalSales'))
        }))
      }
    });
  } catch (error) {
    console.error('Error fetching seller analytics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch seller analytics',
      error: error.message
    });
  }
};

/**
 * GET /api/admin/sellers/:sellerId/history
 * Unified Seller Inventory & Earnings endpoint (products, fastFood, services, earnings, stats)
 */
exports.getSellerInventoryHistory = async (req, res) => {
  try {
    const sellerIdNum = parseInt(req.params.sellerId, 10);
    if (!sellerIdNum || Number.isNaN(sellerIdNum)) {
      return res.status(400).json({ success: false, message: 'Invalid seller ID.' });
    }

    const seller = await User.findByPk(sellerIdNum, {
      attributes: ['id', 'name', 'email', 'sellsProducts', 'sellsFastFood', 'offersServices', 'businessName', 'businessNames'],
      include: [
        {
          model: Wallet,
          as: 'wallet',
          attributes: ['balance', 'pendingBalance', 'successBalance']
        }
      ]
    });

    if (!seller) {
      return res.status(404).json({ success: false, message: 'Seller not found.' });
    }

    const parseJsonArray = (val) => {
      if (Array.isArray(val)) return val;
      if (typeof val === 'string') {
        try {
          const p = JSON.parse(val);
          return Array.isArray(p) ? p : [];
        } catch (_) {
          return [];
        }
      }
      return [];
    };

    const [productRows, fastFoodRows, serviceRows] = await Promise.all([
      Product.findAll({
        where: { sellerId: sellerIdNum, deletedAt: null },
        order: [['createdAt', 'DESC']],
        limit: 200
      }),
      FastFood.findAll({
        where: { vendor: sellerIdNum, deletedAt: null },
        order: [['createdAt', 'DESC']],
        limit: 200
      }),
      Service.findAll({
        where: { userId: sellerIdNum },
        include: [{ model: ServiceImage, as: 'images', attributes: ['id', 'imageUrl'] }],
        order: [['createdAt', 'DESC']],
        limit: 200
      })
    ]);

    const products = productRows.map((p) => {
      const plain = p.get ? p.get({ plain: true }) : p;
      const gallery = parseJsonArray(plain.galleryImages);
      const images = [plain.coverImage, ...gallery, ...parseJsonArray(plain.images)].filter(Boolean);
      return { ...plain, images };
    });

    const fastFood = fastFoodRows.map((f) => {
      const plain = f.get ? f.get({ plain: true }) : f;
      const gallery = parseJsonArray(plain.galleryImages);
      const images = [plain.mainImage, ...gallery].filter(Boolean);
      return { ...plain, images };
    });

    const services = serviceRows.map((s) => {
      const plain = s.get ? s.get({ plain: true }) : s;
      const imgs = Array.isArray(plain.images)
        ? plain.images.map((im) => im?.imageUrl || im).filter(Boolean)
        : [];
      return {
        ...plain,
        name: plain.title || plain.name,
        images: imgs,
        price: plain.discountPrice ?? plain.displayPrice ?? plain.basePrice ?? 0,
        duration: plain.deliveryTime || plain.duration || null
      };
    });

    const productIds = products.map((p) => p.id);
    const fastFoodIds = fastFood.map((f) => f.id);
    const serviceIds = services.map((s) => s.id);

    const ownershipClauses = [{ sellerId: sellerIdNum }];
    if (productIds.length > 0) ownershipClauses.push({ productId: { [Op.in]: productIds } });
    if (fastFoodIds.length > 0) ownershipClauses.push({ fastFoodId: { [Op.in]: fastFoodIds } });
    if (serviceIds.length > 0) ownershipClauses.push({ serviceId: { [Op.in]: serviceIds } });

    const orderItems = await OrderItem.findAll({
      where: { [Op.or]: ownershipClauses },
      include: [
        {
          model: Order,
          attributes: ['id', 'status', 'createdAt']
        }
      ]
    });

    const cancelledStatuses = new Set(['cancelled', 'rejected', 'refunded', 'failed']);
    const completedStatuses = new Set(['delivered', 'completed']);

    const orderIdsAll = new Set();
    const orderIdsCompleted = new Set();
    const orderIdsByCategory = {
      products: new Set(),
      fastfood: new Set(),
      services: new Set()
    };
    const earnings = { products: 0, fastfood: 0, services: 0 };

    for (const item of orderItems) {
      const ord = item.Order;
      const status = String(ord?.status || '').toLowerCase();
      if (!ord || cancelledStatuses.has(status)) continue;

      const qty = Math.max(0, Number(item.quantity || 0) - Number(item.returnedQuantity || 0));
      if (qty <= 0) continue;

      const unitAmount = Number(item.basePrice) > 0 ? Number(item.basePrice) : Number(item.price || 0);
      const lineAmount = unitAmount * qty;

      const rawType = String(item.itemType || (item.fastFoodId ? 'fastfood' : item.serviceId ? 'service' : 'product')).toLowerCase();
      const catKey = rawType === 'fastfood' ? 'fastfood' : rawType === 'service' ? 'services' : 'products';

      orderIdsAll.add(ord.id);
      orderIdsByCategory[catKey].add(ord.id);

      if (completedStatuses.has(status)) {
        orderIdsCompleted.add(ord.id);
        earnings[catKey] += lineAmount;
      }
    }

    const totalOrders = orderIdsAll.size;
    const totalEarned = earnings.products + earnings.fastfood + earnings.services;
    const completedCount = orderIdsCompleted.size;

    const stats = {
      totalOrders,
      completedOrders: completedCount,
      productsOrders: orderIdsByCategory.products.size,
      fastfoodOrders: orderIdsByCategory.fastfood.size,
      servicesOrders: orderIdsByCategory.services.size,
      avgOrderValue: completedCount > 0 ? Math.round(totalEarned / completedCount) : 0,
      completionRate: totalOrders > 0 ? (completedCount / totalOrders) * 100 : 0,
      totalItems: products.length + fastFood.length + services.length
    };

    res.json({
      success: true,
      products,
      fastFood,
      services,
      earnings,
      stats,
      wallet: seller.wallet || null
    });
  } catch (error) {
    console.error('Error fetching seller inventory history:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch seller inventory history',
      error: error.message
    });
  }
};
