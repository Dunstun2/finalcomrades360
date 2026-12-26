const { Op } = require('sequelize');
const models = require('../../../database/models.registry');

const getCategories = async (req, res) => {
  try {
    console.log('[CategoryController] Fetching all categories');

    // Fetch categories and subcategories together instead of issuing one query
    // per category.
    const categories = await models.Category.findAll({
      where: { parentId: null },
      include: [{
        model: models.Subcategory,
        as: 'Subcategory',
        separate: true,
        order: [['name', 'ASC']]
      }],
      order: [['name', 'ASC']]
    });

    const categoriesWithSubcategories = categories.map((category) => {
      const data = category.toJSON();
      const subcategories = data.Subcategory || [];
      return {
        ...data,
        Subcategory: subcategories,
        subcategories
      };
    });

    console.log('[CategoryController] Returning categories:', categoriesWithSubcategories.length);

    res.status(200).json(categoriesWithSubcategories);
  } catch (error) {
    console.error('Error in getCategories:', error);
    res.status(500).json({
      message: 'Server error while fetching categories',
      error: error.message
    });
  }
};

const getCategoriesWithProductCounts = async (req, res) => {
  try {
    console.log('[CategoryController] Fetching categories with product counts');

    // Fetch category taxonomy and product counts in three queries rather than
    // issuing count and subcategory queries for every category.
    const categories = await models.Category.findAll({
      where: { parentId: null },
      include: [{
        model: models.Subcategory,
        as: 'Subcategory',
        separate: true,
        order: [['name', 'ASC']]
      }],
      order: [['name', 'ASC']]
    });

    const productCounts = await models.Product.findAll({
      where: {
        approved: true,
        visibilityStatus: { [Op.ne]: 'hidden' },
        stock: { [Op.gt]: 0 }
      },
      attributes: [
        'categoryId',
        'subcategoryId',
        [models.sequelize.fn('COUNT', models.sequelize.col('id')), 'count']
      ],
      group: ['categoryId', 'subcategoryId'],
      raw: true
    });
    const categoryCounts = new Map();
    const subcategoryCounts = new Map();
    productCounts.forEach(({ categoryId, subcategoryId, count }) => {
      if (categoryId !== null) {
        categoryCounts.set(String(categoryId), (categoryCounts.get(String(categoryId)) || 0) + Number(count));
      }
      if (subcategoryId !== null) {
        subcategoryCounts.set(String(subcategoryId), Number(count));
      }
    });

    const categoriesWithCounts = categories.map((category) => {
      const data = category.toJSON();
      const subcategories = (data.Subcategory || []).map((subcategory) => ({
        ...subcategory,
        productCount: subcategoryCounts.get(String(subcategory.id)) || 0
      }));
      return {
        ...data,
        productCount: categoryCounts.get(String(data.id)) || 0,
        subcategories,
        Subcategory: subcategories
      };
    });

    console.log('[CategoryController] Returning categories with counts:', categoriesWithCounts.length);

    res.status(200).json(categoriesWithCounts);
  } catch (error) {
    console.error('Error in getCategoriesWithProductCounts:', error);
    res.status(500).json({
      message: 'Server error while fetching categories with product counts',
      error: error.message
    });
  }
};

const getCategoryByIdWithProducts = async (req, res) => {
  try {
    const { id } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;

    console.log('[CategoryController] Fetching category:', id, 'page:', page, 'limit:', limit);

    // Get category with its subcategories from the Subcategory model
    const category = await models.Category.findByPk(id, {
      include: [{
        model: models.Subcategory,
        as: 'Subcategory',
        order: [['name', 'ASC']]
      }]
    });

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    // Get products in this category
    const { count, rows: products } = await models.Product.findAndCountAll({
      where: {
        categoryId: id,
        approved: true,
        visibilityStatus: { [Op.ne]: 'hidden' },
        stock: { [Op.gt]: 0 }
      },
      include: [{
        model: models.User,
        as: 'seller',
        attributes: ['id', 'name', 'role', 'businessName'],
        required: false
      }],
      order: [['createdAt', 'DESC']],
      limit,
      offset
    });

    // Process products for frontend
    const processedProducts = products.map(product => {
      const plain = product.get({ plain: true });

      // Add super admin flag
      if (plain.seller && ['superadmin', 'super_admin', 'super-admin', 'admin'].includes(String(plain.seller.role || '').toLowerCase())) {
        plain.isSuperAdminProduct = true;
      } else {
        plain.isSuperAdminProduct = false;
      }

      return plain;
    });

    const categoryJSON = category.toJSON();
    categoryJSON.subcategories = categoryJSON.Subcategory || [];

    res.status(200).json({
      category: categoryJSON,
      products: processedProducts,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(count / limit),
        totalProducts: count,
        productsPerPage: limit,
        hasMore: products.length === limit
      }
    });
  } catch (error) {
    console.error('Error in getCategoryByIdWithProducts:', error);
    res.status(500).json({
      message: 'Server error while fetching category products',
      error: error.message
    });
  }
};

const getSubcategoryByIdWithProducts = async (req, res) => {
  try {
    const { id } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;

    console.log('[CategoryController] Fetching subcategory:', id, 'page:', page, 'limit:', limit);

    // Get subcategory from the Subcategory model
    const subcategory = await models.Subcategory.findByPk(id);

    if (!subcategory) {
      return res.status(404).json({ message: 'Subcategory not found' });
    }

    if (!subcategory.categoryId) {
      return res.status(400).json({ message: 'Not a subcategory' });
    }

    // Get products in this subcategory
    const { count, rows: products } = await models.Product.findAndCountAll({
      where: {
        subcategoryId: id,
        approved: true,
        visibilityStatus: { [Op.ne]: 'hidden' },
        stock: { [Op.gt]: 0 }
      },
      include: [{
        model: models.User,
        as: 'seller',
        attributes: ['id', 'name', 'role', 'businessName'],
        required: false
      }],
      order: [['createdAt', 'DESC']],
      limit,
      offset
    });

    // Process products for frontend
    const processedProducts = products.map(product => {
      const plain = product.get({ plain: true });

      // Add super admin flag
      if (plain.seller && ['superadmin', 'super_admin', 'super-admin', 'admin'].includes(String(plain.seller.role || '').toLowerCase())) {
        plain.isSuperAdminProduct = true;
      } else {
        plain.isSuperAdminProduct = false;
      }

      return plain;
    });

    res.status(200).json({
      subcategory: subcategory.toJSON(),
      products: processedProducts,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(count / limit),
        totalProducts: count,
        productsPerPage: limit,
        hasMore: products.length === limit
      }
    });
  } catch (error) {
    console.error('Error in getSubcategoryByIdWithProducts:', error);
    res.status(500).json({
      message: 'Server error while fetching subcategory products',
      error: error.message
    });
  }
};

const getSubcategories = async (req, res) => {
  try {
    const { id } = req.params;
    console.log('[CategoryController] Fetching subcategories for category:', id);

    const subcategories = await models.Subcategory.findAll({
      where: { categoryId: id },
      order: [['name', 'ASC']]
    });

    res.status(200).json(subcategories);
  } catch (error) {
    console.error('Error in getSubcategories:', error);
    res.status(500).json({
      message: 'Server error while fetching subcategories',
      error: error.message
    });
  }
};

module.exports = {
  getCategories,
  getCategoriesWithProductCounts,
  getCategoryByIdWithProducts,
  getSubcategoryByIdWithProducts,
  getSubcategories
};
