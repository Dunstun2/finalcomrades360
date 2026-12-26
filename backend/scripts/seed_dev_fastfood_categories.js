/**
 * Development-only FastFood categories (subcategories under Food & Drinks) seeder.
 * Adds 6 additional fastfood subcategories shown in Special Dishes, /fastfood, and FastFoodForm.
 *
 * SAFETY: Strictly refuses to run outside development / SQLite.
 */
const path = require('path');

if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') {
  console.error(`❌ Refusing to run dev fastfood categories seeder when NODE_ENV=${process.env.NODE_ENV}`);
  process.exit(1);
}
process.env.NODE_ENV = 'development';

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { sequelize, Category, Subcategory } = require('../models');

const NEW_FASTFOOD_CATEGORIES = [
  { name: 'Grilled & Nyama Choma', emoji: '🍖', slug: 'grilled-nyama-choma' },
  { name: 'Burgers & Wraps', emoji: '🥪', slug: 'burgers-wraps' },
  { name: 'Pizza & Pasta', emoji: '🍕', slug: 'pizza-pasta' },
  { name: 'Fries & Quick Bites', emoji: '🍟', slug: 'fries-quick-bites' },
  { name: 'Pilau & Local Meals', emoji: '🍚', slug: 'pilau-local-meals' },
  { name: 'Desserts & Shakes', emoji: '🍨', slug: 'desserts-shakes' },
];

async function seedDevFastFoodCategories() {
  try {
    await sequelize.authenticate();

    const dialect = sequelize.getDialect();
    if (dialect !== 'sqlite') {
      throw new Error(`Safety abort: seed_dev_fastfood_categories.js only runs on SQLite development DB (detected dialect: ${dialect})`);
    }

    const foodCategory = await Category.findOne({
      where: { taxonomyType: 'fast_food' },
      order: [['id', 'ASC']],
    });

    if (!foodCategory) {
      throw new Error('Parent fast_food category (Food & Drinks) not found.');
    }

    let createdCount = 0;
    let skippedCount = 0;

    for (const entry of NEW_FASTFOOD_CATEGORIES) {
      const existing = await Subcategory.findOne({
        where: {
          categoryId: foodCategory.id,
          slug: entry.slug,
        },
      });

      if (existing) {
        skippedCount++;
        continue;
      }

      await Subcategory.create({
        name: entry.name,
        emoji: entry.emoji,
        slug: entry.slug,
        categoryId: foodCategory.id,
        taxonomyType: 'fast_food',
      });
      createdCount++;
    }

    const allSubs = await Subcategory.findAll({
      where: { categoryId: foodCategory.id },
      order: [['id', 'ASC']],
      attributes: ['id', 'name', 'emoji', 'slug', 'taxonomyType'],
    });

    console.log('✅ Dev FastFood categories seeding complete:', {
      parentCategory: { id: foodCategory.id, name: foodCategory.name },
      createdCount,
      skippedCount,
      totalSubcategories: allSubs.length,
    });
    console.table(allSubs.map((s) => s.toJSON()));
    process.exit(0);
  } catch (err) {
    console.error('❌ Dev FastFood categories seeding failed:', err.message);
    process.exit(1);
  }
}

seedDevFastFoodCategories();
