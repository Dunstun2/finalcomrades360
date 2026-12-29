const { FastFood, FastFoodReview, User, Category, Subcategory, Cart, DeletedFastFood, sequelize } = require('../../../database/models.registry');
const { Subscription, Plan, Benefit, Feature } = require('../../../database/models.registry');
const cacheService = require('../../../scripts/services/cacheService');

const normalizeRoleValue = (r) => String(r || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const getPrivilegeFlags = (user = null) => {
    const userRole = normalizeRoleValue(user?.role);
    const userRoles = Array.isArray(user?.roles)
        ? user.roles.map(normalizeRoleValue)
        : [userRole];
    const isSuperAdmin = userRole === 'superadmin' || userRoles.includes('superadmin');
    const isPrivileged = isSuperAdmin || userRole === 'admin' || userRoles.includes('admin');
    return { userRole, userRoles, isSuperAdmin, isPrivileged };
};

const invalidateHomepageBatchCache = async () => {
    try {
        await Promise.all([
            cacheService.delPattern('homepage:*'),
            cacheService.delPattern('fastfood:*')
        ]);
    } catch (e) {
        console.error('[FastFoodController] Cache invalidation failed:', e.message);
    }
};

const { Op } = require('sequelize');
const fs = require('fs');
const path = require('path');
const { optimizeImage } = require('../../../utils/imageValidation');
const { normalizeItemName } = require('../../../utils/itemNamePolicy');
const { deleteFiles } = require('../../../utils/fileCleanup');
const { isFastFoodOpen } = require('../../../utils/fastFoodUtils');
const {
    getVendorFastFoodFeesMap,
    applyVendorFastFoodFeesToItem,
    normalizeOptionalFee
} = require('../../../utils/fastfoodWorkerNotifier');

// Helper function to calculate distance using Haversine formula
const calculateDistance = (lat1, lon1, lat2, lon2) => {
    if (!lat1 || !lon1 || !lat2 || !lon2) return null;
    const R = 6371; // Radius of the earth in km
    const dLat = deg2rad(lat2 - lat1);
    const dLon = deg2rad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2)
        ;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const d = R * c; // Distance in km
    return parseFloat(d.toFixed(2));
};

const deg2rad = (deg) => {
    return deg * (Math.PI / 180);
};

const normalizeDeliveryFee = (rawValue) => {
    if (rawValue === undefined || rawValue === null || rawValue === '') {
        return null;
    }

    const parsed = parseFloat(rawValue);
    if (Number.isNaN(parsed) || parsed < 0) {
        return null;
    }

    return Number(parsed.toFixed(2));
};

const syncApprovedSellerDeliveryFee = async ({ vendorId, deliveryFee, sourceItemId = null, fastFoodId = null }) => {
    const targetId = fastFoodId || sourceItemId;
    if (!targetId || deliveryFee === null) {
        return;
    }

    try {
        // FastFood items have independent delivery fees (especially prepare-on-order vs ready-to-order).
        // Only sync the delivery fee for this specific fast food item into active cart items.
        await Cart.update(
            { deliveryFee },
            {
                where: {
                    itemType: 'fastfood',
                    fastFoodId: targetId
                }
            }
        );
    } catch (error) {
        console.error('[syncApprovedSellerDeliveryFee] Cart fee update failed:', error.message);
    }
};

const READY_PREP_TYPES = ['ready', 'ready_to_order', 'ready_food'];
const BOTH_PREP_TYPES = ['both', 'flexible'];

const getPrepFilterCondition = (preparationType) => {
    const normPrep = String(preparationType || '').toLowerCase().trim();
    if (normPrep === 'ready') {
        return {
            [Op.or]: [
                { preparationType: { [Op.in]: READY_PREP_TYPES } },
                { preparationType: { [Op.in]: BOTH_PREP_TYPES } },
                {
                    preparationType: { [Op.notIn]: READY_PREP_TYPES },
                    readyQuantity: { [Op.gt]: 0 }
                }
            ]
        };
    }
    if (normPrep === 'both') {
        return {
            [Op.or]: [
                { preparationType: { [Op.in]: BOTH_PREP_TYPES } },
                {
                    preparationType: { [Op.notIn]: READY_PREP_TYPES },
                    readyQuantity: { [Op.gt]: 0 }
                }
            ]
        };
    }
    if (normPrep === 'made_to_order') {
        return {
            [Op.or]: [
                { preparationType: null },
                { preparationType: { [Op.notIn]: READY_PREP_TYPES } }
            ]
        };
    }
    return null;
};

// Helper to build standardized where clause for FastFood queries
const buildFastFoodWhereClause = (query = {}, user = null) => {
    const { category, subcategoryId, vendor, search, minPrice, maxPrice, isFeatured, includeInactive, preparationType } = query;

    // Check if user is admin/superadmin across both role and roles[]
    const { isPrivileged } = getPrivilegeFlags(user);

    // Check if explicit public view is requested
    const isPublicView = query.view === 'public';
    const isPublicBrowse = !isPrivileged || isPublicView;

    // browseAll=true: show all approved items regardless of isAvailable (includes closed shops)
    const isBrowseAll = query.browseAll === 'true';
    const isMarketing = query.marketing === 'true';

    const where = {};

    if (query.includeDeleted !== 'true') {
        where.deletedAt = null;
    }

    if (isPublicBrowse) {
        if (!isMarketing) {
            where.isActive = true;
        }
        where.status = { [Op.ne]: 'suspended' };

        where[Op.or] = [
            { approved: true },
            { status: { [Op.in]: ['approved', 'active'] } },
            { reviewStatus: { [Op.in]: ['approved', 'active'] } }
        ];

        if (!isMarketing && !isBrowseAll) {
            where.isAvailable = true;
        }
    } else {
        if (includeInactive === 'false') {
            where.isActive = true;
            where.isAvailable = true;
        }
    }

    if (category && category !== 'all') where.category = category;
    if (subcategoryId && subcategoryId !== 'all') where.subcategoryId = subcategoryId;
    if (vendor) where.vendor = vendor;
    if (isFeatured) where.isFeatured = isFeatured === 'true';
    if (preparationType) {
        const prepCondition = getPrepFilterCondition(preparationType);
        if (prepCondition) {
            where[Op.and] = [...(where[Op.and] || []), prepCondition];
        }
    }

    if (isMarketing) {
        where.marketingEnabled = true;
        where.marketingCommission = { [Op.gt]: 1 };
    }

    if (search) {
        const searchCondition = {
            [Op.or]: [
                { name: { [Op.like]: `%${search}%` } },
                { shortDescription: { [Op.like]: `%${search}%` } }
            ]
        };

        if (where[Op.or]) {
            const existingOr = where[Op.or];
            delete where[Op.or];
            where[Op.and] = [
                ...(where[Op.and] || []),
                { [Op.or]: existingOr },
                searchCondition
            ];
        } else {
            where[Op.or] = searchCondition[Op.or];
        }
    }

    if (minPrice || maxPrice) {
        where.basePrice = {};
        if (minPrice) where.basePrice[Op.gte] = minPrice;
        if (maxPrice) where.basePrice[Op.lte] = maxPrice;
    }

    return where;
};

// Helper to calculate total, ready, and made-to-order meal counts directly from database
const getFastFoodCountsHelper = async (baseWhere = {}) => {
    const countsWhere = { ...baseWhere };
    delete countsWhere.preparationType;

    const [total, ready, madeToOrder] = await Promise.all([
        FastFood.count({ where: countsWhere }),
        FastFood.count({
            where: {
                [Op.and]: [
                    countsWhere,
                    getPrepFilterCondition('ready')
                ]
            }
        }),
        FastFood.count({
            where: {
                [Op.and]: [
                    countsWhere,
                    getPrepFilterCondition('made_to_order')
                ]
            }
        })
    ]);

    return {
        total,
        ready,
        madeToOrder
    };
};

// @route   GET /api/fastfood/counts
// @desc    Get true database meal counts (total, ready, made_to_order)
exports.getFastFoodCounts = async (req, res) => {
    try {
        const { isPrivileged } = getPrivilegeFlags(req.user);
        const cacheKey = `fastfood:counts:${isPrivileged ? 'admin' : 'public'}:${req.query.view || 'default'}:${req.query.browseAll || 'false'}:${req.query.category || 'all'}:${req.query.subcategoryId || 'none'}:${req.query.vendor || 'none'}:${req.query.marketing || 'false'}:${req.query.search || ''}`;

        if (!isPrivileged || req.query.view === 'public') {
            const cachedCounts = await cacheService.get(cacheKey);
            if (cachedCounts) {
                res.set('X-Cache', 'HIT');
                return res.status(200).json({ success: true, counts: cachedCounts });
            }
        }

        const whereClause = buildFastFoodWhereClause({ ...req.query, preparationType: undefined }, req.user);
        const counts = await getFastFoodCountsHelper(whereClause);

        if (!isPrivileged || req.query.view === 'public') {
            await cacheService.set(cacheKey, counts, 60);
            res.set('X-Cache', 'MISS');
        }

        res.status(200).json({
            success: true,
            counts
        });
    } catch (error) {
        console.error('❌ [getFastFoodCounts] CRASH:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// Get all fast food items
exports.getAllFastFoods = async (req, res) => {
    try {
        const { limit, page, userLat, userLng, sortBy = 'createdAt' } = req.query;

        // Sanitize sortBy to prevent SQL/SQLite errors
        let dbSortBy = sortBy;
        if (dbSortBy === 'soldCount') {
            dbSortBy = 'orderCount';
        }

        // Validate that dbSortBy is a valid FastFood attribute or 'distance' to prevent crash
        const validSortFields = Object.keys(FastFood.rawAttributes);
        if (dbSortBy !== 'distance' && !validSortFields.includes(dbSortBy)) {
            dbSortBy = 'createdAt';
        }

        const { isPrivileged } = getPrivilegeFlags(req.user);
        const isPublicView = req.query.view === 'public';
        const isPublicBrowse = !isPrivileged || isPublicView;

        const cacheKey = isPublicBrowse
            ? `fastfood:raw:${req.query.browseAll || 'false'}:${req.query.includeAllCounts || 'false'}:${req.query.marketing || 'false'}:${req.query.category || 'all'}:${req.query.subcategoryId || 'none'}:${req.query.vendor || 'none'}:${req.query.preparationType || 'all'}:${dbSortBy}:${req.query.search || ''}`
            : null;

        let cachedRaw = cacheKey ? await cacheService.get(cacheKey) : null;
        let counts, count, fastFoodsPlain;

        if (cachedRaw) {
            counts = cachedRaw.counts;
            count = cachedRaw.count;
            fastFoodsPlain = cachedRaw.items;
            res.set('X-Cache', 'HIT');
        } else {
            const whereClause = buildFastFoodWhereClause(req.query, req.user);
            const countsWhereClause = buildFastFoodWhereClause({
                ...req.query,
                preparationType: undefined,
                browseAll: req.query.includeAllCounts === 'true' ? 'true' : req.query.browseAll
            }, req.user);

            const isLite = req.query.lite === 'true';
            const queryOptions = {
                where: whereClause,
                order: [[dbSortBy === 'distance' ? 'createdAt' : dbSortBy, 'DESC']],
                attributes: (isPublicBrowse || isLite)
                    ? { exclude: ['description', 'ingredients', 'galleryImages'] }
                    : { include: ['reviewStatus', 'hasBeenApproved'] },
                include: [
                    {
                        model: User,
                        as: 'vendorDetail',
                        attributes: ['id', 'name', 'email', 'phone', 'businessName', 'businessNames']
                    }
                ]
            };

            if (limit && page && !isPublicBrowse) {
                queryOptions.limit = parseInt(limit);
                queryOptions.offset = (parseInt(page) - 1) * parseInt(limit);
            }

            const [fetchedCounts, dbRes] = await Promise.all([
                getFastFoodCountsHelper(countsWhereClause),
                FastFood.findAndCountAll(queryOptions)
            ]);
            counts = fetchedCounts;
            count = dbRes.count;
            fastFoodsPlain = dbRes.rows.map(item => item.get({ plain: true }));

            if (cacheKey) {
                await cacheService.set(cacheKey, { counts, count, items: fastFoodsPlain }, 60);
                res.set('X-Cache', 'MISS');
            }
        }

        // Convert cached plain rows and compute live distance + open status in memory
        const vendorFeesMap = await getVendorFastFoodFeesMap();
        let fastFoods = fastFoodsPlain.map(item => {
            const plain = applyVendorFastFoodFeesToItem({ ...item }, vendorFeesMap);

            // Add distance if coordinates provided
            if (userLat && userLng && plain.vendorLat && plain.vendorLng) {
                plain.distance = calculateDistance(
                    parseFloat(userLat),
                    parseFloat(userLng),
                    parseFloat(plain.vendorLat),
                    parseFloat(plain.vendorLng)
                );
            } else {
                plain.distance = null;
            }

            // Add open status
            plain.isOpen = isFastFoodOpen(plain);

            return plain;
        });

        // Apply Sorting
        fastFoods.sort((a, b) => {
            // 1. Open items first
            if (a.isOpen && !b.isOpen) return -1;
            if (!a.isOpen && b.isOpen) return 1;

            // 2. Boosted items second
            if (a.isBoosted && !b.isBoosted) return -1;
            if (!a.isBoosted && b.isBoosted) return 1;

            // 3. Featured items third
            if (a.isFeatured && !b.isFeatured) return -1;
            if (!a.isFeatured && b.isFeatured) return 1;

            // 3. User-requested sort (default distance if coords provided, else createdAt)
            if (sortBy === 'distance' && a.distance !== null && b.distance !== null) {
                return a.distance - b.distance;
            }

            // Fallback to createdAt DESC
            const dateA = new Date(a.createdAt || 0);
            const dateB = new Date(b.createdAt || 0);
            return dateB - dateA;
        });

        // 4. In-Memory Pagination
        // We only do in-memory pagination if limit/page were provided and we are in public browse mode
        // (If not in public browse, the DB query already handled pagination)
        let paginatedData = fastFoods;
        const totalCount = count;
        const requestedLimit = limit ? parseInt(limit) : null;
        const requestedPage = page ? parseInt(page) : 1;

        const requestedOffset = req.query.offset !== undefined && req.query.offset !== ''
            ? Math.max(0, parseInt(req.query.offset, 10) || 0)
            : null;

        if (requestedLimit) {
            const start = requestedOffset !== null ? requestedOffset : (requestedPage - 1) * requestedLimit;
            const end = start + requestedLimit;
            paginatedData = fastFoods.slice(start, end);
        }

        const totalPages = requestedLimit ? Math.ceil(totalCount / requestedLimit) : 1;

        console.log(`📦 [getAllFastFoods] Returning ${paginatedData.length} items (Page ${requestedPage} of ${totalPages})`);

        res.status(200).json({
            success: true,
            count: paginatedData.length,
            totalCount: totalCount,
            totalPages: totalPages,
            currentPage: requestedPage,
            counts: counts,
            data: paginatedData
        });
    } catch (error) {
        console.error('❌ [getAllFastFoods] CRASH:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// Get single fast food item
exports.getFastFoodById = async (req, res) => {
    try {
        const fastFood = await FastFood.findByPk(req.params.id, {
            include: [
                {
                    model: User,
                    as: 'vendorDetail',
                    attributes: ['id', 'name', 'email', 'phone', 'businessName', 'businessNames']
                }
            ]
        });
        if (!fastFood) {
            return res.status(404).json({ success: false, message: 'Fast food item not found' });
        }

        // Check visibility: only approved, non-deleted, non-suspended, active items are public
        // Admin/superadmin and the vendor themselves can view it regardless of approval
        const { isPrivileged } = getPrivilegeFlags(req.user);

        const isOwner = req.user && String(req.user.id) === String(fastFood.vendor);
        if (fastFood.deletedAt && !isPrivileged) {
            return res.status(404).json({ success: false, message: 'Fast food item not found' });
        }

        const isLive = !fastFood.deletedAt && fastFood.status !== 'suspended' && (
            fastFood.approved ||
            ['approved', 'active'].includes(fastFood.status) ||
            ['approved', 'active'].includes(fastFood.reviewStatus)
        ) && fastFood.isActive && fastFood.isAvailable;

        if (!isLive && !isPrivileged && !isOwner) {
            return res.status(404).json({ success: false, message: 'Fast food item not found or not currently active' });
        }

        const [vendorFeesMap, approvedReviews] = await Promise.all([
            getVendorFastFoodFeesMap(),
            FastFoodReview
                ? FastFoodReview.findAll({
                    where: { fastFoodId: fastFood.id, status: 'approved' },
                    include: [{ model: User, attributes: ['id', 'name', 'username', 'profileImage'] }],
                    order: [['createdAt', 'DESC']],
                    limit: 50
                }).catch(() => [])
                : Promise.resolve([])
        ]);

        const plainFastFood = applyVendorFastFoodFeesToItem(
            fastFood.get ? fastFood.get({ plain: true }) : { ...fastFood },
            vendorFeesMap
        );
        plainFastFood.reviews = (approvedReviews || []).map((r) => {
            const raw = r.get ? r.get({ plain: true }) : r;
            return {
                id: raw.id,
                rating: raw.rating,
                comment: raw.comment,
                createdAt: raw.createdAt,
                userName: raw.User?.name || raw.User?.username || 'Verified Buyer',
                profileImage: raw.User?.profileImage || null
            };
        });

        res.status(200).json({ success: true, data: plainFastFood });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Create new fast food item
exports.createFastFood = async (req, res, next) => {
    try {
        const createData = { ...req.body };
        if (createData.name) {
            createData.name = normalizeItemName(createData.name);
        }

        // CRITICAL FIX: Always delete ID from create requests
        // If ID is present (even if null/undefined), Sequelize will use it instead of auto-incrementing
        delete createData.id;

        // Parse numeric fields properly
        ['basePrice', 'displayPrice', 'discountPrice', 'discountPercentage', 'preparationTimeMinutes', 'deliveryTimeEstimateMinutes', 'minOrderQty', 'maxOrderQty', 'marketingCommission', 'marketingDuration', 'vendorLat', 'vendorLng', 'dailyLimit', 'readyQuantity'].forEach(field => {
            if (createData[field] !== undefined && createData[field] !== '' && createData[field] !== null) {
                createData[field] = (field === 'discountPrice' || field === 'displayPrice') ? Math.round(parseFloat(createData[field])) : parseFloat(createData[field]);
            } else if (createData[field] === '' || createData[field] === undefined) {
                createData[field] = null;
            }
        });

        const normalizedCreatePrep = String(createData.preparationType || '').toLowerCase().trim();
        if (normalizedCreatePrep === 'ready' || normalizedCreatePrep === 'ready_to_order' || normalizedCreatePrep === 'ready_food') {
            createData.preparationType = 'ready';
        } else if (normalizedCreatePrep === 'both' || normalizedCreatePrep === 'flexible') {
            createData.preparationType = 'both';
            if (createData.readyQuantity === null || createData.readyQuantity === undefined || Number(createData.readyQuantity) <= 0) {
                createData.readyQuantity = 5;
            }
        } else {
            createData.preparationType = 'made_to_order';
            if (createData.readyQuantity === '' || createData.readyQuantity === undefined) {
                createData.readyQuantity = null;
            }
        }
        if (createData.preparationType === 'ready' && (createData.preparationTimeMinutes === null || createData.preparationTimeMinutes === undefined || createData.preparationTimeMinutes === '')) {
            createData.preparationTimeMinutes = 5;
        }
        if (createData.preparationType === 'both' && (createData.preparationTimeMinutes === null || createData.preparationTimeMinutes === undefined || createData.preparationTimeMinutes === '')) {
            createData.preparationTimeMinutes = 20;
        }

        // Ensure subcategoryId is an integer or null
        if (createData.subcategoryId && createData.subcategoryId !== '') {
            createData.subcategoryId = parseInt(createData.subcategoryId, 10);
        } else {
            createData.subcategoryId = null;
        }

        // Parse JSON fields
        ['sizeVariants', 'comboOptions', 'availabilityDays', 'ingredients', 'deliveryAreaLimits', 'tags', 'dietaryTags', 'galleryImages', 'deliveryCoverageZones', 'nutritionalInfo'].forEach(field => {
            if (createData[field]) {
                if (typeof createData[field] === 'string') {
                    try {
                        let parsed = JSON.parse(createData[field]);
                        // Handle potential double-stringification
                        if (typeof parsed === 'string' && (parsed.startsWith('[') || parsed.startsWith('{'))) {
                            parsed = JSON.parse(parsed);
                        }
                        createData[field] = parsed;
                    } catch (e) {
                        if (['ingredients', 'deliveryAreaLimits', 'tags', 'dietaryTags', 'deliveryCoverageZones'].includes(field) && typeof createData[field] === 'string') {
                            createData[field] = createData[field].split(',').map(s => s.trim()).filter(Boolean);
                        } else {
                            createData[field] = [];
                        }
                    }
                }
            }
        });

        // Ensure boolean parsing for multipart/form-data
        ['isActive', 'isAvailable', 'isFeatured', 'pickupAvailable', 'isComboOption', 'marketingEnabled'].forEach(field => {
            if (createData[field] !== undefined) {
                createData[field] = createData[field] === 'true' || createData[field] === true;
            }
        });

        // Handle empty strings for dates
        if (createData.marketingStartDate === '') createData.marketingStartDate = null;
        if (createData.marketingEndDate === '') createData.marketingEndDate = null;

        // 1. Handle Main Image
        if (req.files && req.files.mainImage && req.files.mainImage[0]) {
            const file = req.files.mainImage[0];
            // Compression middleware already optimized it to JPEG on disk
            createData.mainImage = `/uploads/other/${file.filename}`;
        } else if (!createData.mainImage) {
            createData.mainImage = '/uploads/default-food.jpg'; // Default
        }

        // 2. Handle Gallery Images
        if (req.files && req.files.galleryImages) {
            createData.galleryImages = req.files.galleryImages.map(file => `/uploads/products/${file.filename}`).slice(0, 3);
        } else if (createData.galleryImages && typeof createData.galleryImages === 'string') {
            try {
                createData.galleryImages = JSON.parse(createData.galleryImages);
            } catch (e) {
                console.error('Error parsing galleryImages:', e);
            }
        }

        // Status & Approval Workflow logic
        const { userRole, isPrivileged } = getPrivilegeFlags(req.user);
        const isDraft = ['1', 'true', true].includes((req.body.draft ?? '').toString().toLowerCase());

        if (isPrivileged) {
            if (!isDraft) {
                // VALIDATION: displayPrice must be set before approval
                const displayPriceValue = parseFloat(createData.displayPrice || 0);
                const basePriceValue = parseFloat(createData.basePrice || 0);

                if (!createData.displayPrice || displayPriceValue <= 0) {
                    return res.status(400).json({
                        success: false,
                        message: 'Display Price is required before approval. Please set a display price greater than 0.'
                    });
                }

                // VALIDATION: displayPrice must be >= basePrice
                if (displayPriceValue < basePriceValue) {
                    return res.status(400).json({
                        success: false,
                        message: `Display Price (${displayPriceValue} KES) cannot be less than Base Price (${basePriceValue} KES)`
                    });
                }

                // VALIDATION: discountPrice must be set before approval
                const discountPriceValue = parseFloat(createData.discountPrice || 0);
                if (!createData.discountPrice || discountPriceValue <= 0) {
                    // Try to calculate it if displayPrice is present
                    const calculatedDiscount = Math.round(displayPriceValue * (1 - parseFloat(createData.discountPercentage || 0) / 100));
                    if (calculatedDiscount <= 0) {
                        return res.status(400).json({
                            success: false,
                            message: 'Discount Price is required before approval. Please ensure Display Price and Discount Percentage are valid.'
                        });
                    }
                    createData.discountPrice = calculatedDiscount;
                }

                // AUTO-FILL: If location is missing, attempt to pull from Vendor's Business Profile
                if (!createData.vendorLocation || !createData.vendorLat || !createData.vendorLng) {
                    const vendorProfile = await User.findByPk(createData.vendor);
                    if (vendorProfile) {
                        createData.vendorLocation = createData.vendorLocation || vendorProfile.businessAddress;
                        createData.vendorLat = createData.vendorLat || vendorProfile.businessLat;
                        createData.vendorLng = createData.vendorLng || vendorProfile.businessLng;
                        console.log(`[createFastFood] Auto-filled location for vendor ${createData.vendor} from business profile.`);
                    }
                }

                // FINAL VALIDATION: Vendor Location (Mandatory for Smart Filtering)
                if (!createData.vendorLocation || !createData.vendorLat || !createData.vendorLng) {
                    return res.status(400).json({
                        success: false,
                        message: 'Vendor Location and Coordinates (Lat/Lng) are required for smart menu filtering. Vendor profile must be complete.'
                    });
                }

                // Prefer admin-configured per-seller dual delivery fees when present
                const targetVendorId = createData.vendor || req.user.id;
                const [feeVendorProfile, vendorFeesMap] = await Promise.all([
                    User.findByPk(targetVendorId, { attributes: ['id', 'fastFoodDeliveryFee'] }),
                    getVendorFastFoodFeesMap()
                ]);
                const sellerFeeEntry = vendorFeesMap?.[String(targetVendorId)] || null;
                if (createData.prepareOnOrderDeliveryFee == null || createData.prepareOnOrderDeliveryFee === '') {
                    const inheritedMto = normalizeOptionalFee(sellerFeeEntry?.prepareOnOrderDeliveryFee);
                    if (inheritedMto !== null) createData.prepareOnOrderDeliveryFee = inheritedMto;
                } else {
                    createData.prepareOnOrderDeliveryFee = normalizeOptionalFee(createData.prepareOnOrderDeliveryFee);
                }
                if (createData.readyToOrderDeliveryFee == null || createData.readyToOrderDeliveryFee === '') {
                    const inheritedRto = normalizeOptionalFee(sellerFeeEntry?.readyToOrderDeliveryFee);
                    if (inheritedRto !== null) createData.readyToOrderDeliveryFee = inheritedRto;
                } else {
                    createData.readyToOrderDeliveryFee = normalizeOptionalFee(createData.readyToOrderDeliveryFee);
                }

                const sellerProfileFee = normalizeDeliveryFee(feeVendorProfile?.fastFoodDeliveryFee);
                const resolvedDualFee = normalizeOptionalFee(createData.prepareOnOrderDeliveryFee) ?? normalizeOptionalFee(createData.readyToOrderDeliveryFee);
                if (sellerProfileFee !== null && createData.deliveryFee == null) {
                    createData.deliveryFee = sellerProfileFee;
                } else if (resolvedDualFee !== null && (createData.deliveryFee === undefined || createData.deliveryFee === null || createData.deliveryFee === '')) {
                    createData.deliveryFee = resolvedDualFee;
                }

                const deliveryFeeValue = normalizeDeliveryFee(createData.deliveryFee);
                if (deliveryFeeValue !== null) {
                    createData.deliveryFee = deliveryFeeValue;
                    createData.deliveryFeeType = deliveryFeeValue === 0 ? 'free' : 'flat';
                }

                createData.approved = true;
                createData.reviewStatus = 'approved';
                createData.status = 'approved'; // SYNC: Set status to approved when approved
                createData.isActive = true;
                createData.hasBeenApproved = true;
            } else {
                createData.reviewStatus = 'draft';
                createData.status = 'pending'; // SYNC: Set status to pending for drafts
            }
            // If vendor not specified by admin, default to themselves
            if (!createData.vendor) {
                createData.vendor = req.user.id;
            }
        } else {
            // Regular Sellers / Vendors cannot set deliveryFee directly; inherit admin-assigned seller fees if set
            delete createData.deliveryFee;
            delete createData.deliveryFeeType;
            delete createData.prepareOnOrderDeliveryFee;
            delete createData.readyToOrderDeliveryFee;
            const [sellerProfile, vendorFeesMap] = await Promise.all([
                User.findByPk(req.user.id, { attributes: ['id', 'fastFoodDeliveryFee', 'businessAddress', 'businessLat', 'businessLng'] }),
                getVendorFastFoodFeesMap()
            ]);
            if (sellerProfile) {
                createData.vendorLocation = createData.vendorLocation || sellerProfile.businessAddress || null;
                createData.vendorLat = createData.vendorLat || sellerProfile.businessLat || null;
                createData.vendorLng = createData.vendorLng || sellerProfile.businessLng || null;
            }
            const sellerFeeEntry = vendorFeesMap?.[String(req.user.id)] || null;
            if (sellerFeeEntry) {
                if (normalizeOptionalFee(sellerFeeEntry.prepareOnOrderDeliveryFee) !== null) {
                    createData.prepareOnOrderDeliveryFee = normalizeOptionalFee(sellerFeeEntry.prepareOnOrderDeliveryFee);
                }
                if (normalizeOptionalFee(sellerFeeEntry.readyToOrderDeliveryFee) !== null) {
                    createData.readyToOrderDeliveryFee = normalizeOptionalFee(sellerFeeEntry.readyToOrderDeliveryFee);
                }
            }
            const sellerProfileFee = normalizeDeliveryFee(sellerProfile?.fastFoodDeliveryFee);
            if (sellerProfileFee !== null) {
                createData.deliveryFee = sellerProfileFee;
                createData.deliveryFeeType = sellerProfileFee === 0 ? 'free' : 'flat';
            }
            createData.approved = false;
            createData.reviewStatus = 'pending';
            createData.status = 'pending'; // SYNC: Set status to pending
            // Force vendor ID to be the authenticated user for non-privileged users
            createData.vendor = req.user.id;
        }

        // Audit Trail: explicit creator ID
        createData.addedBy = req.user.id;

        // Auto-populate kitchenVendor from seller's businessNames.kitchen if not provided
        if (!createData.kitchenVendor) {
            const vendorForName = await User.findByPk(createData.vendor || req.user.id, { attributes: ['businessNames', 'businessName'] });
            if (vendorForName) {
                const names = vendorForName.businessNames;
                createData.kitchenVendor = names?.kitchen || vendorForName.businessName || null;
            }
        }

        // --- Subscription Limit Check: max_products (applies to meals too) ---
        if (!isPrivileged && !isDraft) {
            try {
                const vendorId = createData.vendor;
                const activeSubs = await Subscription.findAll({
                    where: { userId: vendorId, status: ['Active', 'Trial'] },
                    include: [{ model: Plan, as: 'plan', include: [{ model: Benefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }] }]
                });

                let maxProductsLimit = null;
                for (const sub of activeSubs) {
                    if (sub.plan?.type !== 'seller') continue;
                    const maxProdBenefit = (sub.plan.benefits || []).find(b => b.feature?.code === 'max_products');
                    if (maxProdBenefit) {
                        const limitVal = maxProdBenefit.value?.limit;
                        if (limitVal && limitVal > 0) {
                            maxProductsLimit = Math.max(maxProductsLimit || 0, limitVal);
                        }
                    }
                }

                if (maxProductsLimit !== null) {
                    const currentCount = await FastFood.count({ where: { vendor: vendorId, reviewStatus: { [Op.ne]: 'deleted' } } });
                    if (currentCount >= maxProductsLimit) {
                        return res.status(403).json({
                            success: false,
                            code: 'PRODUCT_LIMIT_REACHED',
                            message: `Your subscription plan allows a maximum of ${maxProductsLimit} items. You currently have ${currentCount}. Please upgrade your plan.`
                        });
                    }
                }
                // --- Subscription Limit Check: max_categories ---
                let maxCategoriesLimit = null;
                for (const sub of activeSubs) {
                    if (sub.plan?.type !== 'seller') continue;
                    const maxCatBenefit = (sub.plan.benefits || []).find(b => b.feature?.code === 'max_categories');
                    if (maxCatBenefit) {
                        const limitVal = maxCatBenefit.value?.limit;
                        if (limitVal && limitVal > 0) {
                            maxCategoriesLimit = Math.max(maxCategoriesLimit || 0, limitVal);
                        }
                    }
                }

                if (maxCategoriesLimit !== null && createData.categoryId) {
                    const distinctCats = await Product.findAll({
                        where: { sellerId: vendorId, status: { [Op.ne]: 'deleted' } },
                        attributes: [[sequelize.fn('DISTINCT', sequelize.col('categoryId')), 'categoryId']],
                        raw: true
                    });
                    const distinctFoodCats = await FastFood.findAll({
                        where: { vendor: vendorId, reviewStatus: { [Op.ne]: 'deleted' } },
                        attributes: [[sequelize.fn('DISTINCT', sequelize.col('categoryId')), 'categoryId']],
                        raw: true
                    });

                    const activeCategories = new Set([
                        ...distinctCats.map(c => c.categoryId),
                        ...distinctFoodCats.map(c => c.categoryId)
                    ].filter(Boolean));

                    if (!activeCategories.has(Number(createData.categoryId)) && activeCategories.size >= maxCategoriesLimit) {
                        return res.status(403).json({
                            success: false,
                            code: 'CATEGORY_LIMIT_REACHED',
                            message: `Your subscription plan allows a maximum of ${maxCategoriesLimit} categories. You are already listing items in ${activeCategories.size} categories. Please upgrade your plan.`
                        });
                    }
                }
            } catch (limitCheckErr) {
                console.warn('[createFastFood] Subscription limit checks failed (non-blocking):', limitCheckErr.message);
            }
        }

        // Price Standardization Logic
        if (createData.discountPercentage === undefined) createData.discountPercentage = 0;
        let displayPriceValue = parseFloat(createData.displayPrice || 0);

        // For non-privileged users (sellers), we no longer force displayPrice = basePrice
        // This allows displayPrice to remain null until an admin sets it.
        if (displayPriceValue > 0) {
            createData.displayPrice = displayPriceValue;
            if (parseFloat(createData.discountPercentage) === 0) {
                createData.discountPrice = Math.round(displayPriceValue);
            } else if (!createData.discountPrice) {
                createData.discountPrice = Math.round(displayPriceValue * (1 - parseFloat(createData.discountPercentage) / 100));
            }
        } else if (isPrivileged) {
            // Admins must have a display price if they aren't saving a draft (already validated above)
            // If they are saving a draft, we can allow it to be null or default it if they provided one
            if (displayPriceValue > 0) createData.displayPrice = displayPriceValue;
        }

        // Final check for discountPrice before DB save
        if (!createData.discountPrice || parseFloat(createData.discountPrice) <= 0) {
            createData.discountPrice = Math.round(displayPriceValue);
        }

        // Calculate absolute commission if type is percentage
        if (createData.marketingEnabled) {
            const type = createData.marketingCommissionType || 'flat';
            const rate = parseFloat(createData.marketingCommission || 0);

            if (type === 'percentage') {
                createData.marketingCommissionPercentage = rate;
                // Hook in model will also handle this, but let's be explicit for the response
                const price = parseFloat(createData.discountPrice || createData.displayPrice || 0);
                const basePrice = parseFloat(createData.basePrice || 0);
                const markup = Math.max(0, price - basePrice);
                createData.marketingCommission = (markup * rate) / 100;
            } else {
                createData.marketingCommissionPercentage = 0.00;
                createData.marketingCommission = rate;
            }
        }

        const newItem = await FastFood.create(createData);

        if (newItem.approved || newItem.reviewStatus === 'approved') {
            await invalidateHomepageBatchCache();
        }

        // Respond after cache bust so realtime listeners fetch fresh data immediately
        res.status(201).json({ success: true, data: newItem });

        // Background: sync delivery fee across all vendor items
        if (newItem.approved || newItem.reviewStatus === 'approved') {
            setImmediate(async () => {
                try {
                    const canonicalDeliveryFee = normalizeDeliveryFee(newItem.deliveryFee);
                    await syncApprovedSellerDeliveryFee({
                        vendorId: newItem.vendor,
                        deliveryFee: canonicalDeliveryFee,
                        fastFoodId: newItem.id
                    });
                } catch (e) {
                    console.error('[createFastFood] Background delivery-fee sync failed:', e.message);
                }
            });
        }
    } catch (error) {
        next(error);
    }
};

// Update fast food item
exports.updateFastFood = async (req, res, next) => {
    try {
        console.log(`[updateFastFood] Starting update for item ID: ${req.params.id} by user: ${req.user.id}`);

        // Prepare update data early to avoid TDZ (Temporal Dead Zone) in production
        const updateData = { ...req.body };

        const fastFood = await FastFood.findByPk(req.params.id, {
            attributes: { exclude: ['deliveryFee'] }
        });
        if (!fastFood) {
            return res.status(404).json({ success: false, message: 'Fast food item not found' });
        }

        // Check ownership or privileged role (check both role and roles array)
        const { userRole, isPrivileged } = getPrivilegeFlags(req.user);
        if (!isPrivileged && fastFood.vendor !== req.user.id) {
            return res.status(403).json({ success: false, message: 'Not authorized to update this item' });
        }


        // Handle file uploads if they exist (processed by multer middleware)

        // CRITICAL: Protect vendor ownership
        if (updateData.vendorId || updateData.vendor) {
            if (isPrivileged) {
                const targetVendor = parseInt(updateData.vendorId || updateData.vendor, 10);
                if (targetVendor && targetVendor !== fastFood.vendor) {
                    // Prevent accidental overwriting of seller's food item by admin's user ID during general edits
                    if (targetVendor === req.user.id && !req.body.reassignVendor) {
                        console.log(`ℹ️ [updateFastFood] Preserving original vendor ${fastFood.vendor} (ignoring default fallback to admin ID ${req.user.id})`);
                        updateData.vendor = fastFood.vendor;
                    } else {
                        console.log(`👤 [updateFastFood] Admin modifying vendor (current: ${fastFood.vendor}, new: ${targetVendor})`);
                        updateData.vendor = targetVendor;
                    }
                } else if (targetVendor) {
                    updateData.vendor = targetVendor;
                }
            } else {
                console.warn(`⚠️ [updateFastFood] Unauthorized attempt to modify vendor detected! Ignoring.`);
                delete updateData.vendorId;
                delete updateData.vendor;
            }
        }

        if (updateData.name) {
            updateData.name = normalizeItemName(updateData.name);
        }

        // Parse numeric fields properly
        ['basePrice', 'displayPrice', 'discountPrice', 'discountPercentage', 'preparationTimeMinutes', 'deliveryTimeEstimateMinutes', 'minOrderQty', 'maxOrderQty', 'marketingCommission', 'marketingDuration', 'vendorLat', 'vendorLng', 'dailyLimit', 'readyQuantity'].forEach(field => {
            if (updateData[field] !== undefined && updateData[field] !== '' && updateData[field] !== null) {
                const parsed = (field === 'discountPrice' || field === 'displayPrice') ? Math.round(parseFloat(updateData[field])) : parseFloat(updateData[field]);
                updateData[field] = Number.isNaN(parsed) ? null : parsed;
            } else if (updateData[field] === '' || updateData[field] === null) {
                updateData[field] = null;
            }
        });

        if (updateData.preparationType !== undefined) {
            const normalizedPrep = String(updateData.preparationType || '').toLowerCase().trim();
            if (normalizedPrep === 'ready' || normalizedPrep === 'ready_to_order' || normalizedPrep === 'ready_food') {
                updateData.preparationType = 'ready';
            } else if (normalizedPrep === 'both' || normalizedPrep === 'flexible') {
                updateData.preparationType = 'both';
                const hasIncomingQty = updateData.readyQuantity !== undefined && updateData.readyQuantity !== null && Number(updateData.readyQuantity) > 0;
                const hasExistingQty = Number(fastFood.readyQuantity || 0) > 0;
                if (!hasIncomingQty && !hasExistingQty) {
                    updateData.readyQuantity = 5;
                } else if (!hasIncomingQty && hasExistingQty && updateData.readyQuantity === undefined) {
                    updateData.readyQuantity = fastFood.readyQuantity;
                }
            } else if (normalizedPrep === 'made_to_order' || normalizedPrep === 'cook_on_order' || normalizedPrep === 'prepare_on_order') {
                updateData.preparationType = 'made_to_order';
                if (updateData.readyQuantity === undefined) {
                    updateData.readyQuantity = null;
                }
            } else {
                delete updateData.preparationType;
            }
        }

        if (updateData.preparationTimeMinutes === null || ((updateData.preparationType === 'ready' || updateData.preparationType === 'both') && updateData.preparationTimeMinutes === undefined && !fastFood.preparationTimeMinutes)) {
            updateData.preparationTimeMinutes = fastFood.preparationTimeMinutes || (updateData.preparationType === 'ready' ? 5 : 20);
        }

        if (updateData.marketingDuration !== undefined && (!updateData.marketingDuration || Number(updateData.marketingDuration) < 1)) {
            updateData.marketingDuration = fastFood.marketingDuration && fastFood.marketingDuration >= 1 ? fastFood.marketingDuration : 30;
        }

        // Ensure subcategoryId is an integer or null
        if (updateData.subcategoryId && updateData.subcategoryId !== '') {
            updateData.subcategoryId = parseInt(updateData.subcategoryId, 10);
        } else if (updateData.subcategoryId === '') {
            updateData.subcategoryId = null;
        }

        // Parse JSON fields if they are strings (Multipart/form-data sends them as strings)
        ['sizeVariants', 'comboOptions', 'availabilityDays', 'ingredients', 'deliveryAreaLimits', 'tags', 'dietaryTags', 'existingGalleryImages', 'deliveryCoverageZones', 'nutritionalInfo'].forEach(field => {
            if (updateData[field] && typeof updateData[field] === 'string') {
                try {
                    let parsed = JSON.parse(updateData[field]);
                    // Handle potential double-stringification from frontend/axios
                    if (typeof parsed === 'string' && (parsed.startsWith('[') || parsed.startsWith('{'))) {
                        parsed = JSON.parse(parsed);
                    }
                    updateData[field] = parsed;
                } catch (e) {
                    if (['ingredients', 'deliveryAreaLimits', 'tags', 'dietaryTags', 'deliveryCoverageZones'].includes(field) && typeof updateData[field] === 'string') {
                        updateData[field] = updateData[field].split(',').map(s => s.trim()).filter(Boolean);
                    } else if (['sizeVariants', 'comboOptions', 'availabilityDays', 'existingGalleryImages'].includes(field)) {
                        updateData[field] = [];
                    }
                }
            }
        });

        // Ensure boolean parsing for multipart/form-data
        ['isActive', 'isAvailable', 'isFeatured', 'pickupAvailable', 'isComboOption', 'marketingEnabled'].forEach(field => {
            if (updateData[field] !== undefined) {
                updateData[field] = updateData[field] === 'true' || updateData[field] === true;
            }
        });

        // Handle empty strings for dates
        if (updateData.marketingStartDate === '') updateData.marketingStartDate = null;
        if (updateData.marketingEndDate === '') updateData.marketingEndDate = null;

        // 1. Handle Main Image
        if (req.files && req.files.mainImage && req.files.mainImage[0]) {
            const file = req.files.mainImage[0];
            // Compression middleware already optimized it to JPEG on disk
            updateData.mainImage = `/uploads/other/${file.filename}`;
        }

        // 2. Handle Gallery Images (Merging existing + new)
        let finalGalleryImages = [];
        let galleryUpdated = false;

        // Check if existingGalleryImages was PROVIDED (even if empty)
        if (updateData.existingGalleryImages !== undefined) {
            galleryUpdated = true;
            if (Array.isArray(updateData.existingGalleryImages)) {
                finalGalleryImages = [...updateData.existingGalleryImages];
            }
        } else if (fastFood.galleryImages) {
            // If not provided in request, keep what we have in DB
            const currentGallery = Array.isArray(fastFood.galleryImages) ? fastFood.galleryImages : [];
            finalGalleryImages = [...currentGallery];
        }

        // Add new uploaded files if any
        if (req.files && req.files.galleryImages) {
            galleryUpdated = true;
            const newImagePaths = req.files.galleryImages.map(file => `/uploads/products/${file.filename}`);
            finalGalleryImages = [...finalGalleryImages, ...newImagePaths];
        }

        // Assign to galleryImages only if there was an update attempt
        if (galleryUpdated) {
            // ENFORCE LIMIT: Max 3 gallery images total
            if (finalGalleryImages.length > 3) {
                console.log(`⚠️ [updateFastFood] Truncating gallery from ${finalGalleryImages.length} to 3 images`);
                finalGalleryImages = finalGalleryImages.slice(0, 3);
            }
            updateData.galleryImages = finalGalleryImages;
        }

        // Clean up temporary fields
        delete updateData.existingGalleryImages;

        // Log reason for suspend actions (suspension is now handled by isActive)
        if (updateData.reason) {
            delete updateData.reason; // Don't save reason to database
        }

        // CRITICAL FIX: NEVER allow vendor field to be changed
        // The vendor field represents the original creator/owner and should NEVER be modified
        // Even if provided in the request body, remove it to preserve ownership
        // Even if provided in the request body, remove it to preserve ownership
        if (updateData.vendor !== undefined || updateData.addedBy !== undefined) {
            console.warn(`⚠️ [updateFastFood] Attempt to modify ownership fields detected! Ignoring. Original vendor: ${fastFood.vendor}, Attempted: ${updateData.vendor}`);
            delete updateData.vendor;
            delete updateData.addedBy;
        }

        // Status & Approval Workflow logic for update
        const isDraft = ['1', 'true', true].includes((req.body.draft ?? '').toString().toLowerCase());

        if (!isPrivileged) {
            // Sellers cannot set or alter fast food delivery fee (admin-only on seller profile)
            delete updateData.deliveryFee;
            delete updateData.deliveryFeeType;
            delete updateData.prepareOnOrderDeliveryFee;
            delete updateData.readyToOrderDeliveryFee;
        }

        if (isPrivileged) {
            if (!isDraft) {
                // VALIDATION: displayPrice must be set before approval (only if we are approving or it is already approved)
                // We only run this validation if the item is GOING TO BE approved or IS approved.
                const newApprovalStatus = updateData.approved !== undefined ? updateData.approved : fastFood.approved;

                // Only run full approval location/pricing validation if approving for the first time or if pricing/location actually changed
                const isFirstTimeApproval = updateData.approved === true && fastFood.approved !== true;
                const priceChangedForValidation = (
                    (updateData.basePrice !== undefined && !Number.isNaN(parseFloat(updateData.basePrice)) && parseFloat(updateData.basePrice) !== parseFloat(fastFood.basePrice)) ||
                    (updateData.displayPrice !== undefined && !Number.isNaN(parseFloat(updateData.displayPrice)) && parseFloat(updateData.displayPrice) !== parseFloat(fastFood.displayPrice || 0))
                );
                const locationChangedForValidation = (
                    updateData.vendorLocation !== undefined && String(updateData.vendorLocation || '').trim() !== String(fastFood.vendorLocation || '').trim()
                );
                const isModifyingPricingOrLocation = priceChangedForValidation || locationChangedForValidation;

                if (newApprovalStatus === true && (isFirstTimeApproval || isModifyingPricingOrLocation)) {
                    const finalDisplayPriceForValidation = updateData.displayPrice !== undefined ? parseFloat(updateData.displayPrice) : parseFloat(fastFood.displayPrice || 0);
                    const finalBasePriceForValidation = updateData.basePrice !== undefined ? parseFloat(updateData.basePrice) : parseFloat(fastFood.basePrice || 0);
                    const [feeVendorProfile, vendorFeesMap] = await Promise.all([
                        User.findByPk(fastFood.vendor, { attributes: ['id', 'fastFoodDeliveryFee'] }),
                        getVendorFastFoodFeesMap()
                    ]);
                    const sellerFeeEntry = vendorFeesMap?.[String(fastFood.vendor)] || null;
                    if (fastFood.prepareOnOrderDeliveryFee == null && updateData.prepareOnOrderDeliveryFee == null && sellerFeeEntry?.prepareOnOrderDeliveryFee != null) {
                        updateData.prepareOnOrderDeliveryFee = normalizeOptionalFee(sellerFeeEntry.prepareOnOrderDeliveryFee);
                    }
                    if (fastFood.readyToOrderDeliveryFee == null && updateData.readyToOrderDeliveryFee == null && sellerFeeEntry?.readyToOrderDeliveryFee != null) {
                        updateData.readyToOrderDeliveryFee = normalizeOptionalFee(sellerFeeEntry.readyToOrderDeliveryFee);
                    }
                    const sellerProfileFee = normalizeDeliveryFee(feeVendorProfile?.fastFoodDeliveryFee);
                    const finalDeliveryFeeForValidation = sellerProfileFee !== null
                        ? sellerProfileFee
                        : (updateData.deliveryFee !== undefined
                            ? normalizeDeliveryFee(updateData.deliveryFee)
                            : normalizeDeliveryFee(fastFood.deliveryFee));

                    if (!finalDisplayPriceForValidation || finalDisplayPriceForValidation <= 0) {
                        return res.status(400).json({
                            success: false,
                            message: 'Display Price is required for approved items. Please set a display price greater than 0.'
                        });
                    }

                    if (finalDisplayPriceForValidation < finalBasePriceForValidation) {
                        return res.status(400).json({
                            success: false,
                            message: `Display Price (${finalDisplayPriceForValidation} KES) cannot be less than Base Price (${finalBasePriceForValidation} KES)`
                        });
                    }

                    // Determine final state of location fields (merged with existing data)
                    const currentLoc = updateData.vendorLocation !== undefined ? updateData.vendorLocation : fastFood.vendorLocation;
                    const currentLat = updateData.vendorLat !== undefined ? updateData.vendorLat : fastFood.vendorLat;
                    const currentLng = updateData.vendorLng !== undefined ? updateData.vendorLng : fastFood.vendorLng;

                    // AUTO-FILL: If location info is still missing, attempt to pull from Vendor's Business Profile
                    if (!currentLoc || !currentLat || !currentLng) {
                        const vendorProfile = await User.findByPk(fastFood.vendor);
                        if (vendorProfile) {
                            if (!currentLoc && vendorProfile.businessAddress) updateData.vendorLocation = vendorProfile.businessAddress;
                            if (!currentLat && vendorProfile.businessLat) updateData.vendorLat = vendorProfile.businessLat;
                            if (!currentLng && vendorProfile.businessLng) updateData.vendorLng = vendorProfile.businessLng;
                            console.log(`[updateFastFood] Auto-filled location for vendor ${fastFood.vendor} from business profile.`);
                        }
                    }

                    // FINAL VALIDATION: Re-check merged results after auto-fill
                    const finalLoc = updateData.vendorLocation !== undefined ? updateData.vendorLocation : fastFood.vendorLocation;
                    const finalLat = updateData.vendorLat !== undefined ? updateData.vendorLat : fastFood.vendorLat;
                    const finalLng = updateData.vendorLng !== undefined ? updateData.vendorLng : fastFood.vendorLng;

                    if (!finalLoc || !finalLat || !finalLng) {
                        return res.status(400).json({
                            success: false,
                            message: 'Vendor Location and Coordinates (Lat/Lng) are required for smart menu filtering. Vendor profile must be complete.'
                        });
                    }

                    updateData.deliveryFee = finalDeliveryFeeForValidation;
                    if (finalDeliveryFeeForValidation !== null) {
                        updateData.deliveryFeeType = finalDeliveryFeeForValidation === 0 ? 'free' : 'flat';
                    }
                }

                // CONDITIONAL APPROVAL: Only update these if explicitly provided in the request
                // This prevents "Set to Open" (availabilityMode update) from accidentally approving a pending item
                if (updateData.approved !== undefined) {
                    updateData.approved = updateData.approved; // already set by spread, but being explicit for logic flow
                }

                if (updateData.reviewStatus !== undefined) {
                    updateData.reviewStatus = updateData.reviewStatus;
                }

                // If it becomes approved, ensure hasBeenApproved is true
                if (updateData.approved === true || updateData.reviewStatus === 'approved') {
                    // FORCE SYNC: Ensure status string matches boolean
                    updateData.reviewStatus = 'approved';
                    updateData.approved = true;

                    // VALIDATION: discountPrice must be > 0 for approved items
                    const finalDisplay = updateData.displayPrice !== undefined ? parseFloat(updateData.displayPrice) : parseFloat(fastFood.displayPrice || 0);
                    const finalPct = updateData.discountPercentage !== undefined ? parseFloat(updateData.discountPercentage) : parseFloat(fastFood.discountPercentage || 0);
                    const finalDiscount = updateData.discountPrice !== undefined ? Math.round(parseFloat(updateData.discountPrice)) : (finalPct > 0 ? Math.round(finalDisplay * (1 - finalPct / 100)) : Math.round(finalDisplay));

                    if (finalDiscount <= 0) {
                        return res.status(400).json({
                            success: false,
                            message: 'Discount Price must be greater than 0 before approval.'
                        });
                    }
                    updateData.hasBeenApproved = true;
                    updateData.changes = []; // Clear changes log upon approval
                    // Also ensure it is active if approved
                    if (updateData.isActive === undefined) {
                        updateData.isActive = true;
                    }
                    updateData.status = 'approved'; // SYNC: Set status to approved
                }
            } else {
                updateData.reviewStatus = 'draft';
                updateData.status = 'pending'; // SYNC: Set status to pending for drafts
            }
        }

        // Apply wasAlreadyLive check to protect approved items from demotion
        const wasAlreadyLive = fastFood.approved === true &&
            (fastFood.status === 'approved' || fastFood.status === 'active') &&
            fastFood.reviewStatus === 'approved';

        // Check if any price or discount field has actually changed compared to the database values
        const numChanged = (nextVal, prevVal) => {
            if (nextVal === undefined || nextVal === null || nextVal === '') return false;
            const nNext = parseFloat(nextVal);
            const nPrev = parseFloat(prevVal);
            if (Number.isNaN(nNext)) return false;
            if (Number.isNaN(nPrev)) return true;
            return nNext !== nPrev;
        };
        const hasPriceChanged = (
            numChanged(updateData.basePrice, fastFood.basePrice) ||
            numChanged(updateData.displayPrice, fastFood.displayPrice) ||
            numChanged(updateData.discountPercentage, fastFood.discountPercentage) ||
            numChanged(updateData.discountPrice, fastFood.discountPrice)
        );

        if (isDraft) {
            if (wasAlreadyLive) {
                updateData.status = fastFood.status || 'approved';
                updateData.approved = true;
                updateData.reviewStatus = 'approved';
            } else {
                updateData.reviewStatus = 'draft';
                updateData.status = 'pending';
                updateData.approved = false;
            }
        } else if (!isPrivileged) {
            // Vendors / Sellers updating
            if (wasAlreadyLive) {
                if (hasPriceChanged) {
                    // Keep it live so it doesn't vanish from the storefront,
                    // but set reviewStatus to pending so it shows up in the admin pending queue for re-review!
                    updateData.approved = true;
                    updateData.status = fastFood.status || 'approved';
                    updateData.reviewStatus = 'pending';
                } else {
                    // If the price did NOT change, it stays fully approved directly!
                    updateData.approved = true;
                    updateData.status = fastFood.status || 'approved';
                    updateData.reviewStatus = 'approved';
                }
            } else {
                updateData.approved = false;
                updateData.reviewStatus = 'pending';
                updateData.status = 'pending'; // SYNC: Set status to pending
            }
        }

        // Price Standardization Logic
        const finalDisplayPrice = updateData.displayPrice !== undefined ? parseFloat(updateData.displayPrice) : (fastFood.displayPrice ? parseFloat(fastFood.displayPrice) : 0);
        const finalDiscountPct = updateData.discountPercentage !== undefined ? parseFloat(updateData.discountPercentage) : parseFloat(fastFood.discountPercentage || 0);

        if (finalDisplayPrice > 0) {
            updateData.displayPrice = Math.round(finalDisplayPrice);
            if (finalDiscountPct === 0) {
                updateData.discountPrice = Math.round(finalDisplayPrice);
            } else if (!updateData.discountPrice && finalDiscountPct > 0) {
                updateData.discountPrice = Math.round(finalDisplayPrice * (1 - finalDiscountPct / 100));
            } else if (updateData.discountPrice) {
                updateData.discountPrice = Math.round(updateData.discountPrice);
            }
        }

        // Calculate absolute commission if type is percentage
        const isMarkEnabled = updateData.marketingEnabled !== undefined ? updateData.marketingEnabled : fastFood.marketingEnabled;
        if (isMarkEnabled && (updateData.marketingCommission !== undefined || updateData.marketingType !== undefined)) {
            const type = updateData.marketingCommissionType || fastFood.marketingCommissionType || 'flat';
            const inputComm = updateData.marketingCommission !== undefined ? parseFloat(updateData.marketingCommission) : (type === 'percentage' ? fastFood.marketingCommissionPercentage : fastFood.marketingCommission);

            if (type === 'percentage') {
                updateData.marketingCommissionPercentage = inputComm;
                const price = updateData.discountPrice || updateData.displayPrice || fastFood.discountPrice || fastFood.displayPrice || 0;
                const basePrice = updateData.basePrice || fastFood.basePrice || 0;
                const markup = Math.max(0, parseFloat(price) - parseFloat(basePrice));
                updateData.marketingCommission = (markup * inputComm) / 100;
            } else {
                updateData.marketingCommissionPercentage = 0.00;
                updateData.marketingCommission = inputComm;
            }
        }

        // Synchronize suspension / visibility / rejection status cleanly with FastFood.status ENUM
        if (updateData.status === 'suspended') {
            updateData.isActive = false;
        } else if (updateData.status === 'active' && updateData.isActive === undefined && fastFood.status === 'suspended') {
            updateData.isActive = true;
        } else if (updateData.status === 'rejected' || updateData.reviewStatus === 'rejected') {
            updateData.reviewStatus = 'rejected';
            updateData.status = fastFood.hasBeenApproved ? (fastFood.status || 'approved') : 'pending';
            if (!fastFood.hasBeenApproved) {
                updateData.approved = false;
                updateData.isActive = false;
            }
        }

        // FORCE CONSISTENCY: If reviewStatus is pending, approved MUST be false
        if (updateData.reviewStatus === 'pending') {
            console.log('🔒 [updateFastFood] Status is pending, forcing approved = false');
            updateData.approved = false;
            updateData.status = 'pending'; // SYNC: Force status to pending
        }

        console.log('💾 [updateFastFood] Saving update:', {
            id: fastFood.id,
            approved: updateData.approved,
            reviewStatus: updateData.reviewStatus,
            editorRole: userRole,
            isPrivileged
        });

        // CHANGE TRACKING: Capture differences for approved items edits
        // Track changes if it was previously approved AND (it's not a draft OR it's being sent to pending status)
        if (fastFood.hasBeenApproved && (!isDraft || updateData.reviewStatus === 'pending')) {
            const changes = [];
            // ... (tracking logic implied)
            // ... (tracking logic implied)
            // ...
            const fieldsToTrack = [
                'name', 'shortDescription', 'description', 'category', 'subcategoryId',
                'basePrice', 'displayPrice', 'preparationType', 'readyQuantity', 'preparationTimeMinutes', 'ingredients', 'tags',
                'deliveryTimeEstimateMinutes', 'deliveryFee', 'deliveryFeeType', 'deliveryAreaLimits', 'deliveryCoverageZones',
                'vendorLocation', 'vendorLat', 'vendorLng', 'kitchenVendor',
                'isActive', 'isAvailable', 'availabilityMode', 'availabilityDays',
                'sizeVariants', 'comboOptions', 'dietaryTags', 'allergens', 'nutritionalInfo',
                'spiceLevel', 'minOrderQty', 'maxOrderQty', 'estimatedServings', 'customizations',
                'marketingEnabled', 'marketingCommission', 'marketingCommissionType',
                'marketingStartDate', 'marketingEndDate', 'marketingDuration',
                'isFeatured', 'dailyLimit', 'pickupAvailable', 'pickupLocation'
            ];

            const areDifferent = (a, b) => {
                if (a === null && b === null) return false;
                if (a === undefined || b === undefined) return false; // Ignore undefined updates
                // Handle numbers (decimal strings vs floats)
                if (typeof a === 'number' || typeof b === 'number') {
                    return parseFloat(a) !== parseFloat(b);
                }
                if (typeof a === 'object' || Array.isArray(a)) {
                    return JSON.stringify(a) !== JSON.stringify(b);
                }
                return String(a).trim() !== String(b).trim();
            };

            fieldsToTrack.forEach(field => {
                if (updateData[field] !== undefined) {
                    const oldVal = fastFood[field];
                    const newVal = updateData[field];

                    // Specific check for arrays to avoid false positives on empty vs []
                    if (Array.isArray(oldVal) && Array.isArray(newVal) && oldVal.length === 0 && newVal.length === 0) return;

                    if (areDifferent(oldVal, newVal)) {
                        changes.push({
                            field,
                            oldValue: oldVal,
                            newValue: newVal
                        });
                    }
                }
            });

            // Image tracking
            if (updateData.mainImage && updateData.mainImage !== fastFood.mainImage) {
                changes.push({ field: 'mainImage', oldValue: fastFood.mainImage, newValue: updateData.mainImage });
            }
            if (updateData.galleryImages) {
                if (JSON.stringify(fastFood.galleryImages || []) !== JSON.stringify(updateData.galleryImages)) {
                    changes.push({ field: 'galleryImages', oldValue: fastFood.galleryImages, newValue: updateData.galleryImages });
                }
            }

            if (changes.length > 0) {
                updateData.changes = changes;
            }
        }

        // CLEANUP: Find orphaned images
        const oldFiles = [];
        if (fastFood.mainImage) oldFiles.push(fastFood.mainImage);
        if (fastFood.galleryImages && Array.isArray(fastFood.galleryImages)) {
            oldFiles.push(...fastFood.galleryImages);
        }

        const newFiles = [];
        if (updateData.mainImage) newFiles.push(updateData.mainImage);
        else if (fastFood.mainImage) newFiles.push(fastFood.mainImage);

        if (updateData.galleryImages && Array.isArray(updateData.galleryImages)) {
            newFiles.push(...updateData.galleryImages);
        } else if (fastFood.galleryImages && Array.isArray(fastFood.galleryImages)) {
            newFiles.push(...fastFood.galleryImages);
        }

        const filesToDelete = oldFiles.filter(oldFile => !newFiles.includes(oldFile));

        // Determine if vendor-wide delivery fee sync is needed (compute before update for closure)
        const shouldSyncSellerDeliveryFee =
            (updateData.approved === true || updateData.reviewStatus === 'approved' || fastFood.approved === true || fastFood.reviewStatus === 'approved')
            && updateData.deliveryFee !== undefined;

        await fastFood.update(updateData);

        // Delete orphaned files in background (non-blocking)
        if (filesToDelete.length > 0) {
            deleteFiles(filesToDelete);
        }

        // Clear homepage cache before responding so WebSocket realtime refreshes get live data immediately
        await invalidateHomepageBatchCache();

        res.status(200).json({ success: true, data: fastFood });

        // Background: heavy vendor-wide delivery-fee sync
        setImmediate(async () => {
            try {
                if (shouldSyncSellerDeliveryFee) {
                    await syncApprovedSellerDeliveryFee({
                        vendorId: fastFood.vendor,
                        deliveryFee: normalizeDeliveryFee(updateData.deliveryFee),
                        fastFoodId: fastFood.id
                    });
                }
            } catch (e) {
                console.error('[updateFastFood] Background delivery-fee sync failed:', e.message);
            }
        });
    } catch (error) {
        next(error);
    }
};

// Delete fast food item
exports.deleteFastFood = async (req, res) => {
    try {
        const { reason } = req.body;
        const fastFood = await FastFood.findByPk(req.params.id, {
            attributes: { exclude: ['deliveryFee'] }
        });

        if (!fastFood) {
            return res.status(404).json({ success: false, message: 'Fast food item not found' });
        }

        // Check ownership or privileged role
        const { isPrivileged } = getPrivilegeFlags(req.user);
        if (!isPrivileged && fastFood.vendor !== req.user.id) {
            return res.status(403).json({ success: false, message: 'Not authorized to delete this item' });
        }

        // Move fast food to recycle bin instead of hard delete
        const thirtyDaysFromNow = new Date();
        thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

        console.log('📦 Moving fast food to recycle bin:', fastFood.id);

        if (DeletedFastFood) {
            try {
                await DeletedFastFood.create({
                    originalId: fastFood.id,
                    vendor: fastFood.vendor,
                    name: fastFood.name,
                    category: fastFood.category,
                    categoryId: fastFood.categoryId,
                    subcategoryId: fastFood.subcategoryId,
                    shortDescription: fastFood.shortDescription,
                    description: fastFood.description,
                    mainImage: fastFood.mainImage,
                    galleryImages: fastFood.galleryImages,
                    basePrice: fastFood.basePrice,
                    displayPrice: fastFood.displayPrice,
                    discountPrice: fastFood.discountPrice,
                    discountPercentage: fastFood.discountPercentage,
                    vendorLocation: fastFood.vendorLocation,
                    vendorLat: fastFood.vendorLat,
                    vendorLng: fastFood.vendorLng,
                    preparationTimeMinutes: fastFood.preparationTimeMinutes,
                    deliveryTimeEstimateMinutes: fastFood.deliveryTimeEstimateMinutes,
                    sizeVariants: fastFood.sizeVariants,
                    comboOptions: fastFood.comboOptions,
                    ingredients: fastFood.ingredients,
                    tags: fastFood.tags,
                    dietaryTags: fastFood.dietaryTags,
                    deliveryCoverageZones: fastFood.deliveryCoverageZones,
                    marketingEnabled: fastFood.marketingEnabled,
                    status: fastFood.status,
                    reviewStatus: fastFood.reviewStatus,
                    approved: fastFood.approved,
                    deletionReason: reason || 'Deleted by user/admin',
                    deletedAt: new Date(),
                    autoDeleteAt: thirtyDaysFromNow
                });

                console.log('✅ Fast food moved to recycle bin successfully');
            } catch (recycleError) {
                console.warn('⚠️ Recycle bin archive skipped:', recycleError.message);
            }
        }

        // Soft-delete the original FastFood record to preserve its ID and relationships
        await fastFood.update({
            deletedAt: new Date(),
            status: 'inactive',
            approved: false,
            reviewStatus: 'pending',
            isActive: false,
            isAvailable: false
        });

        await invalidateHomepageBatchCache();

        res.status(200).json({ success: true, message: 'Fast food item moved to recycle bin' });
    } catch (error) {
        console.error('Delete error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// Get vendor's fast food items
exports.getVendorFastFoods = async (req, res) => {
    try {
        console.log('🔍 getVendorFastFoods HIT');
        console.log('User ID:', req.user?.id, 'Role:', req.user?.role, 'ActiveRole:', req.user?.activeRole);

        let vendorId = req.params.vendorId;

        // If route is /vendor/me or vendorId is 'me', use authenticated user's ID
        if (!vendorId || vendorId === 'me' || req.path.includes('/vendor/me')) {
            vendorId = req.user.id;
        }

        console.log('Target Vendor ID:', vendorId);

        // Authorization Check - Check for admin/superadmin including case variations
        const userRole = String(req.user?.role || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const userRoles = Array.isArray(req.user?.roles) ? req.user.roles.map(r => String(r).toLowerCase().replace(/[^a-z0-9]/g, '')) : [userRole];
        const isPrivileged = userRole === 'admin' || userRole === 'superadmin' || userRole === 'super_admin' ||
            userRoles.includes('admin') || userRoles.includes('superadmin') || userRoles.includes('super_admin');

        console.log(`[getVendorFastFoods] userRole: ${userRole}, userRoles: ${JSON.stringify(userRoles)}, isPrivileged: ${isPrivileged}`);

        if (String(vendorId) !== String(req.user.id) && !isPrivileged) {
            console.warn('⛔ Authorization Failed for getVendorFastFoods');
            return res.status(403).json({ success: false, message: 'Not authorized to view these items' });
        }

        console.log(`🔍 [getVendorFastFoods] Executing DB Query for vendor: ${vendorId}...`);

        const page = Math.max(1, parseInt(req.query.page || '1', 10));
        const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize || '1000', 10)));
        const { approved, reviewStatus } = req.query;

        // Admin override: Show ALL fastfood items when admin views seller dashboard
        const where = isPrivileged ? {} : { vendor: vendorId };
        if (approved !== undefined) where.approved = approved === 'true';
        if (reviewStatus) where.reviewStatus = reviewStatus;

        const { count, rows } = await FastFood.findAndCountAll({
            where,
            order: [['createdAt', 'DESC']],
            limit: pageSize,
            offset: (page - 1) * pageSize,
            raw: true
        });

        console.log(`✅ [getVendorFastFoods] DB Query Success: Found ${rows.length} of ${count} items`);

        const vendorFeesMap = await getVendorFastFoodFeesMap();
        const enrichedRows = rows.map(row => applyVendorFastFoodFeesToItem({ ...row }, vendorFeesMap));

        // Return raw preparation-specific fees
        res.status(200).json({
            success: true,
            data: enrichedRows,
            meta: {
                total: count,
                page,
                pageSize,
                totalPages: Math.ceil(count / pageSize)
            }
        });
    } catch (error) {
        console.error('getVendorFastFoods Error:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

// --- RECYCLE BIN MANAGEMENT ---

// Get deleted fast food items
exports.getDeletedFastFoods = async (req, res) => {
    try {
        const userId = req.user.id;
        const { isPrivileged } = getPrivilegeFlags(req.user);

        console.log(`[getDeletedFastFoods] Fetching for user: ${userId}, Admin: ${isPrivileged}`);

        const where = isPrivileged ? {} : { vendor: userId };
        const deletedItems = DeletedFastFood
            ? await DeletedFastFood.findAll({
                where,
                include: [{
                    model: User,
                    as: 'vendorDetail',
                    attributes: ['id', 'name', 'email', 'businessName', 'fastFoodDeliveryFee'],
                    required: false
                }],
                order: [['deletedAt', 'DESC']]
            })
            : await FastFood.findAll({
                where: {
                    ...where,
                    deletedAt: { [Op.not]: null }
                },
                include: [{
                    model: User,
                    as: 'vendorDetail',
                    attributes: ['id', 'name', 'email', 'businessName', 'fastFoodDeliveryFee'],
                    required: false
                }],
                order: [['deletedAt', 'DESC']]
            });

        res.status(200).json({ success: true, data: deletedItems });
    } catch (error) {
        console.error('Error fetching deleted fast foods:', error);
        res.status(500).json({
            success: false,
            message: 'Server error while fetching recycle bin',
            error: error.message
        });
    }
};

// Restore fast food item
exports.restoreFastFood = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { password } = req.body;

        if (!password) {
            return res.status(400).json({ success: false, message: 'Password is required for restoration' });
        }

        // Verify password
        const user = await User.findByPk(userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        const bcrypt = require('bcryptjs');
        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(401).json({ success: false, message: 'Invalid password' });
        }

        // Find the deleted item
        const deletedItem = await DeletedFastFood.findByPk(id);
        if (!deletedItem) {
            return res.status(404).json({ success: false, message: 'Deleted item not found' });
        }

        const { isPrivileged } = getPrivilegeFlags(req.user);

        if (!isPrivileged && deletedItem.vendor !== userId) {
            return res.status(403).json({ success: false, message: 'You can only restore your own items' });
        }

        // Check if an item with the same name already exists for this vendor, excluding the original record
        const existingItem = await FastFood.findOne({
            where: {
                vendor: deletedItem.vendor,
                name: deletedItem.name,
                id: { [Op.ne]: deletedItem.originalId }
            }
        });

        if (existingItem) {
            return res.status(409).json({
                success: false,
                message: 'An active item with this name already exists. Please rename or delete the existing item first.'
            });
        }

        // Restore the original FastFood record if it still exists
        let restoredItem = null;
        const softDeletedItem = await FastFood.findOne({ where: { id: deletedItem.originalId } });
        if (softDeletedItem) {
            restoredItem = await softDeletedItem.update({
                deletedAt: null,
                name: deletedItem.name,
                category: deletedItem.category,
                categoryId: deletedItem.categoryId,
                subcategoryId: deletedItem.subcategoryId,
                shortDescription: deletedItem.shortDescription,
                description: deletedItem.description,
                mainImage: deletedItem.mainImage,
                galleryImages: deletedItem.galleryImages,
                basePrice: deletedItem.basePrice,
                displayPrice: deletedItem.displayPrice,
                discountPrice: deletedItem.discountPrice,
                discountPercentage: deletedItem.discountPercentage,
                vendorLocation: deletedItem.vendorLocation,
                vendorLat: deletedItem.vendorLat,
                vendorLng: deletedItem.vendorLng,
                preparationTimeMinutes: deletedItem.preparationTimeMinutes || 15,
                deliveryTimeEstimateMinutes: deletedItem.deliveryTimeEstimateMinutes || 30,
                sizeVariants: deletedItem.sizeVariants,
                comboOptions: deletedItem.comboOptions,
                ingredients: deletedItem.ingredients,
                tags: deletedItem.tags,
                dietaryTags: deletedItem.dietaryTags,
                deliveryCoverageZones: deletedItem.deliveryCoverageZones,
                marketingEnabled: deletedItem.marketingEnabled,
                vendor: deletedItem.vendor,
                approved: false, // Reset approval status
                reviewStatus: 'pending', // Reset to pending
                isActive: false,
                isAvailable: false,
                status: 'pending'
            });
        } else {
            restoredItem = await FastFood.create({
                name: deletedItem.name,
                category: deletedItem.category,
                categoryId: deletedItem.categoryId,
                subcategoryId: deletedItem.subcategoryId,
                shortDescription: deletedItem.shortDescription,
                description: deletedItem.description,
                mainImage: deletedItem.mainImage,
                galleryImages: deletedItem.galleryImages,
                basePrice: deletedItem.basePrice,
                displayPrice: deletedItem.displayPrice,
                discountPrice: deletedItem.discountPrice,
                discountPercentage: deletedItem.discountPercentage,
                vendorLocation: deletedItem.vendorLocation,
                vendorLat: deletedItem.vendorLat,
                vendorLng: deletedItem.vendorLng,
                preparationTimeMinutes: deletedItem.preparationTimeMinutes || 15,
                deliveryTimeEstimateMinutes: deletedItem.deliveryTimeEstimateMinutes || 30,
                sizeVariants: deletedItem.sizeVariants,
                comboOptions: deletedItem.comboOptions,
                ingredients: deletedItem.ingredients,
                tags: deletedItem.tags,
                dietaryTags: deletedItem.dietaryTags,
                deliveryCoverageZones: deletedItem.deliveryCoverageZones,
                marketingEnabled: deletedItem.marketingEnabled,
                vendor: deletedItem.vendor,
                addedBy: userId,
                approved: false, // Reset approval status
                reviewStatus: 'pending', // Reset to pending
                isActive: false,
                isAvailable: false
            });
        }

        // Remove from recycle bin
        await deletedItem.destroy();

        res.status(200).json({
            success: true,
            message: 'Fast food item restored successfully. It is now pending review.',
            data: restoredItem
        });
    } catch (error) {
        console.error('Error restoring fast food:', error);
        res.status(500).json({
            success: false,
            message: 'Server error while restoring item',
            error: error.message
        });
    }
};

// Permanently delete fast food item
exports.permanentlyDeleteFastFood = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { password } = req.body;

        if (!password) {
            return res.status(400).json({ success: false, message: 'Password is required for permanent deletion' });
        }

        // Verify password
        const user = await User.findByPk(userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        const bcrypt = require('bcryptjs');
        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(401).json({ success: false, message: 'Invalid password' });
        }

        // Find the deleted item
        const deletedItem = await DeletedFastFood.findByPk(id);
        if (!deletedItem) {
            return res.status(404).json({ success: false, message: 'Deleted item not found' });
        }

        const { isPrivileged } = getPrivilegeFlags(req.user);

        if (!isPrivileged && deletedItem.vendor !== userId) {
            return res.status(403).json({ success: false, message: 'You can only permanently delete your own items' });
        }

        // Permanently delete from recycle bin
        const filesToDelete = [];
        try {
            if (deletedItem.mainImage) filesToDelete.push(deletedItem.mainImage);
            if (deletedItem.galleryImages) {
                const images = typeof deletedItem.galleryImages === 'string' ? JSON.parse(deletedItem.galleryImages) : deletedItem.galleryImages;
                if (Array.isArray(images)) filesToDelete.push(...images);
            }
        } catch (e) {
            console.warn('Error parsing deletedItem images for cleanup', e);
        }

        await deletedItem.destroy();

        // Clean up files
        if (filesToDelete.length > 0) {
            deleteFiles(filesToDelete);
        }

        res.status(200).json({
            success: true,
            message: 'Fast food item permanently deleted successfully'
        });
    } catch (error) {
        console.error('Error permanently deleting fast food:', error);
        res.status(500).json({
            success: false,
            message: 'Server error while permanently deleting item',
            error: error.message
        });
    }
};

exports.toggleFastFoodBoost = async (req, res) => {
    try {
        const { id } = req.params;
        const vendorId = req.user.id;
        const { isPrivileged } = getPrivilegeFlags(req.user);

        const fastFood = await FastFood.findByPk(id, {
            attributes: { exclude: ['deliveryFee'] }
        });
        if (!fastFood) return res.status(404).json({ success: false, message: 'Fast food item not found' });

        if (!isPrivileged && fastFood.vendor !== vendorId) {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }

        const currentBoosted = fastFood.isBoosted;
        const newBoostedState = !currentBoosted;

        if (newBoostedState) {
            // Check subscription quota
            const activeSubs = await Subscription.findAll({
                where: { userId: fastFood.vendor, status: ['Active', 'Trial'] },
                include: [{ model: Plan, as: 'plan', include: [{ model: Benefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }] }]
            });

            let boostLimit = null;
            for (const sub of activeSubs) {
                if (sub.plan?.type !== 'seller') continue;
                const benefit = (sub.plan.benefits || []).find(b => b.feature?.code === 'boosted_products');
                if (benefit) {
                    const val = benefit.value?.limit;
                    if (val && val > 0) {
                        boostLimit = Math.max(boostLimit || 0, val);
                    }
                }
            }

            if (boostLimit === null) {
                return res.status(403).json({ success: false, message: 'Your plan does not support boosting items. Please upgrade your subscription.' });
            }

            // Count boosted products/fastfoods
            const count = await Product.count({ where: { sellerId: fastFood.vendor, isBoosted: true } });
            const fastFoodCount = await FastFood.count({ where: { vendor: fastFood.vendor, isBoosted: true, id: { [Op.ne]: fastFood.id } } });
            const totalBoosted = count + fastFoodCount;

            if (totalBoosted >= boostLimit) {
                return res.status(403).json({ success: false, message: `Boosted item limit reached. Your plan allows boosting up to ${boostLimit} items. Currently boosted: ${totalBoosted}.` });
            }
        }

        fastFood.isBoosted = newBoostedState;
        await fastFood.save();

        res.json({ success: true, message: `Fast food boost status updated to ${fastFood.isBoosted}`, isBoosted: fastFood.isBoosted });
    } catch (error) {
        console.error('Error toggling fast food boost:', error);
        res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
};

exports.toggleFastFoodFeature = async (req, res) => {
    try {
        const { id } = req.params;
        const vendorId = req.user.id;
        const { isPrivileged } = getPrivilegeFlags(req.user);

        const fastFood = await FastFood.findByPk(id, {
            attributes: { exclude: ['deliveryFee'] }
        });
        if (!fastFood) return res.status(404).json({ success: false, message: 'Fast food item not found' });

        if (!isPrivileged && fastFood.vendor !== vendorId) {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }

        const currentFeatured = fastFood.isFeatured;
        const newFeaturedState = !currentFeatured;

        if (newFeaturedState) {
            // Check featured_product benefit
            const activeSubs = await Subscription.findAll({
                where: { userId: fastFood.vendor, status: ['Active', 'Trial'] },
                include: [{ model: Plan, as: 'plan', include: [{ model: Benefit, as: 'benefits', include: [{ model: Feature, as: 'feature' }] }] }]
            });

            let hasFeatureBenefit = false;
            for (const sub of activeSubs) {
                if (sub.plan?.type !== 'seller') continue;
                const benefit = (sub.plan.benefits || []).some(b => b.feature?.code === 'featured_product');
                if (benefit) {
                    hasFeatureBenefit = true;
                    break;
                }
            }

            if (!hasFeatureBenefit) {
                return res.status(403).json({ success: false, message: 'Your plan does not support featuring items on the Hero banner. Please upgrade your subscription.' });
            }

            // De-feature all other items
            await Product.update({ isFeatured: false }, { where: { sellerId: fastFood.vendor } });
            await FastFood.update({ isFeatured: false }, { where: { vendor: fastFood.vendor } });
        }

        fastFood.isFeatured = newFeaturedState;
        await fastFood.save();

        res.json({ success: true, message: `Fast food feature status updated to ${fastFood.isFeatured}`, isFeatured: fastFood.isFeatured });
    } catch (error) {
        console.error('Error toggling fast food feature:', error);
        res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
};
