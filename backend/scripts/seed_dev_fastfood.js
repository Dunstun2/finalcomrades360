/**
 * Development-only FastFood seeder.
 * Populates realistic campus fastfood items across 'ready', 'made_to_order', and 'both' modes.
 *
 * SAFETY: Strictly refuses to run outside development / SQLite.
 */
const path = require('path');

if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') {
  console.error(`❌ Refusing to run dev fastfood seeder when NODE_ENV=${process.env.NODE_ENV}`);
  process.exit(1);
}
process.env.NODE_ENV = 'development';

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { sequelize, FastFood, Category, Subcategory, User } = require('../models');
const { normalizeItemName } = require('../utils/itemNamePolicy');

const DEFAULT_SCHEDULE = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
  'All Days',
].map((day) => ({ day, available: true, from: '07:00', to: '23:00' }));

const SEED_ITEMS = [
  // === READY TO EAT ===
  {
    name: 'Beef Samosas (3 Pcs)',
    subcategoryName: 'Fast Food & Meals',
    preparationType: 'ready',
    readyQuantity: 24,
    preparationTimeMinutes: 5,
    deliveryTimeEstimateMinutes: 15,
    basePrice: 90,
    displayPrice: 120,
    discountPercentage: 10,
    shortDescription: 'Crispy golden pastry pockets stuffed with spiced minced beef, spring onions, and coriander.',
    description: 'Freshly fried crunchy Kenyan beef samosas packed hot in threes with tangy tamarind chili dip. Ready at the counter for instant dispatch.',
    mainImage: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1601050690597-df0568f70950?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['Minced beef', 'Samosa pastry', 'Coriander', 'Onions', 'Cumin & garlic'],
    tags: ['snacks', 'samosa', 'quick-bite', 'ready'],
    dietaryTags: ['High-Protein'],
    spiceLevel: 'mild',
    isFeatured: true,
    vendorId: 1,
    deliveryFee: 15,
  },
  {
    name: 'Kenyan Mandazi Pack (4 Pcs)',
    subcategoryName: 'Bakery & Pastries',
    preparationType: 'ready',
    readyQuantity: 18,
    preparationTimeMinutes: 5,
    deliveryTimeEstimateMinutes: 15,
    basePrice: 80,
    displayPrice: 100,
    discountPercentage: 0,
    shortDescription: 'Soft cardamom-scented coastal mahamri & mandazi, fluffy inside and golden brown outside.',
    description: 'Four pillowy Kenyan mandazis infused with cardamom and coconut milk. Ideal with chai or coffee between classes.',
    mainImage: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1509440159596-0249088772ff?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['Wheat flour', 'Coconut milk', 'Cardamom', 'Sugar', 'Yeast'],
    tags: ['breakfast', 'mandazi', 'pastry', 'campus-favorite'],
    dietaryTags: ['Vegetarian'],
    spiceLevel: 'none',
    isFeatured: false,
    vendorId: 3,
    deliveryFee: 15,
  },
  {
    name: 'Chilled Passion Juice (500ml)',
    subcategoryName: 'Beverages & Soft Drinks',
    preparationType: 'ready',
    readyQuantity: 20,
    preparationTimeMinutes: 5,
    deliveryTimeEstimateMinutes: 15,
    basePrice: 90,
    displayPrice: 120,
    discountPercentage: 0,
    shortDescription: 'Freshly pressed sweet-tart purple passion fruit juice served ice cold with zero artificial syrup.',
    description: 'Pressed daily from ripe Kenyan purple passion fruits, lightly sweetened and bottled chilled for instant campus delivery.',
    mainImage: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1544145945-f90425340c7e?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['Fresh passion fruit', 'Filtered water', 'Cane sugar', 'Mint leaf'],
    tags: ['juice', 'cold-drink', 'refreshing'],
    dietaryTags: ['Vegetarian', 'Vegan', 'Gluten-Free'],
    spiceLevel: 'none',
    isFeatured: true,
    vendorId: 1,
    deliveryFee: 15,
  },
  {
    name: 'Glazed Cinnamon Donuts (2 Pcs)',
    subcategoryName: 'Bakery & Pastries',
    preparationType: 'ready',
    readyQuantity: 15,
    preparationTimeMinutes: 5,
    deliveryTimeEstimateMinutes: 15,
    basePrice: 110,
    displayPrice: 140,
    discountPercentage: 10,
    shortDescription: 'Warm yeast-raised ring donuts coated in vanilla glaze and dusted with sweet cinnamon.',
    description: 'Two bakery-fresh glazed donuts boxed and sealed for quick pickup or hostel drop-off.',
    mainImage: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1551024601-bec78aea704b?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['Pastry flour', 'Vanilla glaze', 'Cinnamon', 'Butter', 'Milk'],
    tags: ['donuts', 'dessert', 'sweet', 'bakery'],
    dietaryTags: ['Vegetarian'],
    spiceLevel: 'none',
    isFeatured: false,
    vendorId: 3,
    deliveryFee: 15,
  },

  // === PREPARED ON ORDER ===
  {
    name: 'Chips Masala Spicy Platter',
    subcategoryName: 'Fast Food & Meals',
    preparationType: 'made_to_order',
    readyQuantity: null,
    preparationTimeMinutes: 20,
    deliveryTimeEstimateMinutes: 25,
    basePrice: 160,
    displayPrice: 200,
    discountPercentage: 10,
    shortDescription: 'Crispy golden fries tossed fresh in tomato-garlic masala glaze, coriander, and green chili.',
    description: 'Made to order from hand-cut potato fries sautéed in a bubbling spiced tomato-garlic reduction and topped with fresh dhania.',
    mainImage: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['Potatoes', 'Tomato paste', 'Garlic', 'Turmeric & paprika', 'Coriander'],
    tags: ['chips-masala', 'fries', 'spicy', 'bestseller'],
    dietaryTags: ['Vegetarian', 'Vegan'],
    spiceLevel: 'medium',
    isFeatured: true,
    vendorId: 1,
    deliveryFee: 20,
    sizeVariants: [
      { label: 'Regular Plate', basePrice: 160, displayPrice: 200, discountPercentage: 10 },
      { label: 'Jumbo Share', basePrice: 250, displayPrice: 300, discountPercentage: 10 },
    ],
  },
  {
    name: 'Chicken Pilau & Kachumbari',
    subcategoryName: 'Fast Food & Meals',
    preparationType: 'made_to_order',
    readyQuantity: null,
    preparationTimeMinutes: 25,
    deliveryTimeEstimateMinutes: 30,
    basePrice: 240,
    displayPrice: 300,
    discountPercentage: 10,
    shortDescription: 'Fragrant coastal basmati rice cooked with tender chicken, whole pilau spices, and fresh kachumbari.',
    description: 'Authentic Swahili chicken pilau slow-simmered with caramelized onions, cloves, cinnamon, cumin, and cardamom. Served hot with fresh onion-tomato salsa.',
    mainImage: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1589302168068-964664d93dc0?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['Basmati rice', 'Chicken pieces', 'Whole pilau masala', 'Red onions', 'Tomato kachumbari'],
    tags: ['pilau', 'rice', 'chicken', 'lunch'],
    dietaryTags: ['Halal', 'Gluten-Free'],
    spiceLevel: 'mild',
    isFeatured: true,
    vendorId: 1,
    deliveryFee: 25,
    isComboOption: true,
    comboOptions: [
      { label: 'Pilau + Kachumbari', basePrice: 240, displayPrice: 300, discountPercentage: 10 },
      { label: 'Pilau + Soda 350ml', basePrice: 300, displayPrice: 360, discountPercentage: 10 },
    ],
  },
  {
    name: 'Nyama Choma & Ugali Combo',
    subcategoryName: 'Fast Food & Meals',
    preparationType: 'made_to_order',
    readyQuantity: null,
    preparationTimeMinutes: 30,
    deliveryTimeEstimateMinutes: 35,
    basePrice: 350,
    displayPrice: 420,
    discountPercentage: 5,
    shortDescription: 'Char-grilled marinated beef choma strips served hot with steaming white ugali, greens, and salsa.',
    description: 'Prime beef seared fresh over hot charcoal upon ordering, paired with firm traditional ugali, sautéed sukuma wiki, and zesty kachumbari.',
    mainImage: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['Char-grilled beef', 'Maize meal ugali', 'Sukuma wiki', 'Tomatoes & onions', 'Sea salt'],
    tags: ['nyama-choma', 'grill', 'ugali', 'dinner'],
    dietaryTags: ['Gluten-Free'],
    spiceLevel: 'mild',
    isFeatured: true,
    vendorId: 3,
    deliveryFee: 25,
  },
  {
    name: 'Creamy Chicken Pasta Bowl',
    subcategoryName: 'Fast Food & Meals',
    preparationType: 'made_to_order',
    readyQuantity: null,
    preparationTimeMinutes: 20,
    deliveryTimeEstimateMinutes: 25,
    basePrice: 270,
    displayPrice: 340,
    discountPercentage: 10,
    shortDescription: 'Al dente penne pasta folded into a rich garlic parmesan cream sauce with pan-seared chicken breast.',
    description: 'Cooked fresh when ordered with seasoned chicken strips, garlic herb cream sauce, sautéed bell peppers, and cracked black pepper.',
    mainImage: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['Penne pasta', 'Grilled chicken breast', 'Heavy cream', 'Garlic', 'Parmesan cheese'],
    tags: ['pasta', 'creamy', 'chicken', 'dinner'],
    dietaryTags: [],
    spiceLevel: 'none',
    isFeatured: false,
    vendorId: 1,
    deliveryFee: 20,
  },
  {
    name: 'Kenyan Masala Chai Flask',
    subcategoryName: 'Beverages & Soft Drinks',
    preparationType: 'made_to_order',
    readyQuantity: null,
    preparationTimeMinutes: 12,
    deliveryTimeEstimateMinutes: 18,
    basePrice: 100,
    displayPrice: 130,
    discountPercentage: 0,
    shortDescription: 'Brewed-to-order Kenyan milky tea simmered with crushed ginger, cinnamon, and green cardamom.',
    description: 'Freshly boiled full-cream milk tea spiced with ginger root and coastal chai masala, sealed hot in a takeaway cup or mini flask.',
    mainImage: 'https://images.unsplash.com/photo-1525351484163-7529414344d8?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1525351484163-7529414344d8?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['Kenyan black tea', 'Whole milk', 'Fresh ginger', 'Cardamom', 'Sugar'],
    tags: ['chai', 'hot-drink', 'tea', 'study-fuel'],
    dietaryTags: ['Vegetarian', 'Gluten-Free'],
    spiceLevel: 'none',
    isFeatured: false,
    vendorId: 2,
    deliveryFee: 15,
  },

  // === BOTH (READY STOCK + PREPARED ON ORDER) ===
  {
    name: 'Double Smokie Smocha Roll',
    subcategoryName: 'Fast Food & Meals',
    preparationType: 'both',
    readyQuantity: 12,
    preparationTimeMinutes: 15,
    deliveryTimeEstimateMinutes: 20,
    basePrice: 110,
    displayPrice: 140,
    discountPercentage: 10,
    shortDescription: 'Two grilled smokies wrapped in soft layered chapati with fresh kachumbari, mustard, and chili sauce.',
    description: 'Campus legend! Grab one hot from our ready batch for instant delivery, or request a freshly rolled custom batch.',
    mainImage: 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['2 beef smokies', 'Soft chapati', 'Tomato kachumbari', 'Tomato sauce', 'Mustard'],
    tags: ['smocha', 'chapati', 'street-food', 'both'],
    dietaryTags: [],
    spiceLevel: 'mild',
    isFeatured: true,
    vendorId: 1,
    deliveryFee: 15,
    isComboOption: true,
    comboOptions: [
      { label: 'Single Smocha Roll', basePrice: 110, displayPrice: 140, discountPercentage: 10 },
      { label: '2x Smocha + Soda', basePrice: 250, displayPrice: 300, discountPercentage: 10 },
    ],
  },
  {
    name: 'Crispy Fried Chicken & Fries',
    subcategoryName: 'Fast Food & Meals',
    preparationType: 'both',
    readyQuantity: 8,
    preparationTimeMinutes: 20,
    deliveryTimeEstimateMinutes: 25,
    basePrice: 300,
    displayPrice: 360,
    discountPercentage: 10,
    shortDescription: 'Crunchy spiced Southern-fried chicken pieces paired with golden potato fries and garlic mayo.',
    description: 'Available both hot in our ready warmer for immediate dispatch and fried fresh to order for customized crispness.',
    mainImage: 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['Fried chicken', 'Potato fries', 'Garlic mayo', 'Paprika seasoning', 'Black pepper'],
    tags: ['fried-chicken', 'fries', 'crispy', 'combo'],
    dietaryTags: ['Halal'],
    spiceLevel: 'mild',
    isFeatured: true,
    vendorId: 1,
    deliveryFee: 20,
    sizeVariants: [
      { label: '2 Pcs + Fries', basePrice: 300, displayPrice: 360, discountPercentage: 10 },
      { label: '4 Pcs + Large Fries', basePrice: 520, displayPrice: 600, discountPercentage: 10 },
    ],
  },
  {
    name: 'BBQ Chicken Wrap & Salad',
    subcategoryName: 'Fast Food & Meals',
    preparationType: 'both',
    readyQuantity: 9,
    preparationTimeMinutes: 15,
    deliveryTimeEstimateMinutes: 20,
    basePrice: 210,
    displayPrice: 260,
    discountPercentage: 10,
    shortDescription: 'Smoky BBQ-glazed chicken breast strips rolled in a warm tortilla wrap with crisp lettuce & slaw.',
    description: 'Protein-packed grilled BBQ chicken wrap kept ready for rush hour and also made fresh on demand.',
    mainImage: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['Grilled chicken', 'Tortilla wrap', 'BBQ glaze', 'Crispy lettuce', 'Sweet corn'],
    tags: ['wrap', 'bbq', 'chicken', 'quick-lunch'],
    dietaryTags: ['High-Protein'],
    spiceLevel: 'mild',
    isFeatured: false,
    vendorId: 3,
    deliveryFee: 15,
  },
  {
    name: 'Creamy Oreo Milkshake',
    subcategoryName: 'Beverages & Soft Drinks',
    preparationType: 'both',
    readyQuantity: 10,
    preparationTimeMinutes: 10,
    deliveryTimeEstimateMinutes: 15,
    basePrice: 170,
    displayPrice: 220,
    discountPercentage: 10,
    shortDescription: 'Thick vanilla ice-cream milkshake blended with crushed Oreo cookies and topped with whipped cream.',
    description: 'Pre-chilled batches stocked for instant grab-and-go or blended fresh with extra cookie crumble.',
    mainImage: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1572490122747-3968b75cc699?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['Vanilla ice cream', 'Oreo cookies', 'Whole milk', 'Whipped cream', 'Chocolate drizzle'],
    tags: ['milkshake', 'oreo', 'dessert', 'cold-drink'],
    dietaryTags: ['Vegetarian'],
    spiceLevel: 'none',
    isFeatured: true,
    vendorId: 1,
    deliveryFee: 15,
  },
  {
    name: 'Fresh Avocado Poke Bowl',
    subcategoryName: 'Groceries & Supplies',
    preparationType: 'both',
    readyQuantity: 7,
    preparationTimeMinutes: 12,
    deliveryTimeEstimateMinutes: 20,
    basePrice: 220,
    displayPrice: 280,
    discountPercentage: 5,
    shortDescription: 'Wholesome campus salad bowl with creamy avocado, sweet cherry tomatoes, greens, and lemon vinaigrette.',
    description: 'Freshly packed salad boxes ready in the chiller or tossed to order with toasted sesame and herb dressing.',
    mainImage: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=900&auto=format&fit=crop',
    galleryImages: [
      'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=900&auto=format&fit=crop',
    ],
    ingredients: ['Hass avocado', 'Mixed baby greens', 'Cherry tomatoes', 'Cucumber', 'Lemon vinaigrette'],
    tags: ['healthy', 'salad', 'avocado', 'vegan'],
    dietaryTags: ['Vegetarian', 'Vegan', 'Gluten-Free'],
    spiceLevel: 'none',
    isFeatured: false,
    vendorId: 3,
    deliveryFee: 15,
  },
];

async function seedDevFastFood() {
  try {
    await sequelize.authenticate();

    const dialect = sequelize.getDialect();
    if (dialect !== 'sqlite') {
      throw new Error(`Safety abort: seed_dev_fastfood.js only runs on SQLite development DB (detected dialect: ${dialect})`);
    }

    const foodCategory = await Category.findOne({
      where: { taxonomyType: 'fast_food' },
      order: [['id', 'ASC']],
    });
    const subcategories = await Subcategory.findAll({
      where: foodCategory ? { categoryId: foodCategory.id } : {},
    });

    const subcatByName = new Map();
    for (const sub of subcategories) {
      subcatByName.set(sub.name.toLowerCase(), sub);
    }

    const vendorMap = new Map();
    const vendors = await User.findAll({
      where: { id: [1, 2, 3] },
      attributes: ['id', 'businessName', 'businessAddress', 'businessLat', 'businessLng', 'name'],
    });
    for (const v of vendors) {
      vendorMap.set(v.id, v);
    }
    const fallbackVendor = vendorMap.get(1) || vendors[0];
    if (!fallbackVendor) {
      throw new Error('No vendor user found in development database.');
    }

    let createdCount = 0;
    let skippedCount = 0;

    for (const item of SEED_ITEMS) {
      const normalizedName = normalizeItemName(item.name);
      const existing = await FastFood.findOne({ where: { name: normalizedName } });
      if (existing) {
        skippedCount++;
        continue;
      }

      const vendorUser = vendorMap.get(item.vendorId) || fallbackVendor;
      const subcat = subcatByName.get(item.subcategoryName.toLowerCase()) || subcategories[0] || null;
      const discountPct = item.discountPercentage || 0;
      const discountPrice = Math.round(item.displayPrice * (1 - discountPct / 100));

      await FastFood.create({
        name: normalizedName,
        category: subcat ? subcat.name : item.subcategoryName,
        categoryId: foodCategory ? foodCategory.id : null,
        subcategoryId: subcat ? subcat.id : null,
        shortDescription: item.shortDescription,
        description: item.description,
        mainImage: item.mainImage,
        galleryImages: item.galleryImages,
        basePrice: item.basePrice,
        displayPrice: item.displayPrice,
        discountPercentage: discountPct,
        discountPrice,
        preparationType: item.preparationType,
        readyQuantity: item.readyQuantity,
        preparationTimeMinutes: item.preparationTimeMinutes,
        deliveryTimeEstimateMinutes: item.deliveryTimeEstimateMinutes,
        availableFrom: '07:00',
        availableTo: '23:00',
        availabilityDays: DEFAULT_SCHEDULE,
        availabilityMode: 'OPEN',
        isActive: true,
        isAvailable: true,
        approved: true,
        hasBeenApproved: true,
        reviewStatus: 'approved',
        status: 'approved',
        vendor: vendorUser.id,
        addedBy: vendorUser.id,
        kitchenVendor: vendorUser.businessName || vendorUser.name || 'Comrades Kitchen',
        vendorLocation: vendorUser.businessAddress || 'KM Campus Hub',
        vendorLat: vendorUser.businessLat || -1.1711566322872864,
        vendorLng: vendorUser.businessLng || 36.92798168713417,
        pickupAvailable: true,
        pickupLocation: `${vendorUser.businessName || 'Comrades'} Counter`,
        deliveryAreaLimits: ['KM', 'Main Campus', 'Hostels', 'Kahawa Sukari'],
        deliveryCoverageZones: ['KM', 'Main Campus', 'Hostels'],
        deliveryFeeType: 'fixed',
        deliveryFee: item.deliveryFee ?? 15,
        ingredients: item.ingredients,
        tags: item.tags,
        dietaryTags: item.dietaryTags || [],
        spiceLevel: item.spiceLevel || 'none',
        allergens: ['none'],
        estimatedServings: '1 person',
        minOrderQty: 1,
        maxOrderQty: 25,
        sizeVariants: item.sizeVariants || [],
        isComboOption: Boolean(item.isComboOption),
        comboOptions: item.comboOptions || [],
        isFeatured: Boolean(item.isFeatured),
        isBoosted: false,
        marketingEnabled: false,
        marketingCommissionType: 'flat',
        marketingCommissionPercentage: 0,
        marketingCommission: 0,
        marketingDuration: 30,
        ratings: { average: 4.8, count: 18 },
        orderCount: 15,
      });

      createdCount++;
    }

    const total = await FastFood.count();
    const byMode = await Promise.all([
      FastFood.count({ where: { preparationType: 'ready', approved: true, isActive: true } }),
      FastFood.count({ where: { preparationType: 'made_to_order', approved: true, isActive: true } }),
      FastFood.count({ where: { preparationType: 'both', approved: true, isActive: true } }),
    ]);

    console.log('✅ Dev FastFood seeding complete:', {
      createdCount,
      skippedCount,
      totalFastFoodInDev: total,
      approvedActiveCountsByMode: {
        ready: byMode[0],
        made_to_order: byMode[1],
        both: byMode[2],
      },
    });
    process.exit(0);
  } catch (err) {
    console.error('❌ Dev FastFood seeding failed:', err.message);
    process.exit(1);
  }
}

seedDevFastFood();
