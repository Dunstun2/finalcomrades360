const { VoucherPackage, Voucher, sequelize, Op } = require('../../../database/models.registry');
const voucherService = require('../services/voucherService');

class VoucherPackageController {
  /**
   * Public storefront: Get all active voucher packages
   * GET /api/vouchers/packages/active
   */
  async getActivePackages(req, res) {
    try {
      const { scope } = req.query;
      const where = { isActive: true };

      if (scope && scope !== 'all') {
        where[Op.or] = [{ applicableScope: 'all' }, { applicableScope: scope }];
      }

      const packages = await VoucherPackage.findAll({
        where,
        order: [['purchasePrice', 'ASC']]
      });

      const transformed = packages.map(pkg => {
        const p = pkg.toJSON();
        p.isSoldOut = p.totalQuota !== null && p.soldCount >= p.totalQuota;
        p.bonusAmount = Number((p.spendingValue - p.purchasePrice).toFixed(2));
        return p;
      });

      return res.json({
        success: true,
        data: transformed
      });
    } catch (err) {
      console.error('[VoucherPackageController.getActivePackages] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to load voucher packages.' });
    }
  }

  /**
   * Admin: List all voucher packages with performance stats
   * GET /api/vouchers/packages
   */
  async listPackages(req, res) {
    try {
      const packages = await VoucherPackage.findAll({
        order: [['createdAt', 'DESC']]
      });

      let totalVouchersSold = 0;
      let totalCashCollected = 0;
      let totalSpendingCreditIssued = 0;

      const packagesWithMetrics = await Promise.all(packages.map(async (pkg) => {
        const item = pkg.toJSON();
        const vouchers = await Voucher.findAll({
          where: { voucherPackageId: pkg.id, paymentStatus: 'completed' },
          attributes: ['purchasePrice', 'initialValue', 'currentBalance']
        });

        const cash = vouchers.reduce((sum, v) => sum + Number(v.purchasePrice || 0), 0);
        const credit = vouchers.reduce((sum, v) => sum + Number(v.initialValue || 0), 0);
        const remaining = vouchers.reduce((sum, v) => sum + Number(v.currentBalance || 0), 0);

        item.actualSoldCount = vouchers.length;
        item.cashCollected = cash;
        item.spendingCreditIssued = credit;
        item.outstandingLiability = remaining;
        item.bonusAmount = Number((pkg.spendingValue - pkg.purchasePrice).toFixed(2));

        totalVouchersSold += vouchers.length;
        totalCashCollected += cash;
        totalSpendingCreditIssued += credit;

        return item;
      }));

      return res.json({
        success: true,
        data: packagesWithMetrics,
        summary: {
          totalPackages: packages.length,
          totalVouchersSold,
          totalCashCollected,
          totalSpendingCreditIssued
        }
      });
    } catch (err) {
      console.error('[VoucherPackageController.listPackages] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to fetch packages.' });
    }
  }

  /**
   * Admin: Create a new voucher package
   * POST /api/vouchers/packages
   */
  async createPackage(req, res) {
    try {
      const {
        code,
        name,
        description,
        purchasePrice,
        spendingValue,
        validityDays,
        fixedExpiryDate,
        applicableScope,
        minOrderValue,
        maxPurchasePerUser,
        totalQuota,
        badgeText,
        cardTheme,
        isActive
      } = req.body;

      const numPrice = Number(purchasePrice);
      const numValue = Number(spendingValue);

      if (!name || isNaN(numPrice) || numPrice <= 0 || isNaN(numValue) || numValue < numPrice) {
        return res.status(400).json({
          success: false,
          message: 'Valid name, purchase price (> 0), and spending value (>= purchase price) are required.'
        });
      }

      const packageCode = (code || name.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()).slice(0, 30);
      const existing = await VoucherPackage.findOne({ where: { code: packageCode } });
      if (existing) {
        return res.status(400).json({ success: false, message: `Package code "${packageCode}" already exists.` });
      }

      const bonusRate = voucherService.calculateBonusRate(numPrice, numValue);

      const pkg = await VoucherPackage.create({
        code: packageCode,
        name: name.trim(),
        description: description || null,
        purchasePrice: numPrice,
        spendingValue: numValue,
        bonusRate,
        validityDays: validityDays ? Number(validityDays) : 90,
        fixedExpiryDate: fixedExpiryDate ? new Date(fixedExpiryDate) : null,
        applicableScope: applicableScope || 'all',
        minOrderValue: minOrderValue ? Number(minOrderValue) : 0,
        maxPurchasePerUser: maxPurchasePerUser ? Number(maxPurchasePerUser) : null,
        totalQuota: totalQuota ? Number(totalQuota) : null,
        badgeText: badgeText || (bonusRate > 0 ? `+${bonusRate}% Bonus` : null),
        cardTheme: cardTheme || 'emerald',
        isActive: isActive !== undefined ? !!isActive : true,
        createdBy: req.user?.id || null
      });

      return res.status(201).json({
        success: true,
        message: 'Voucher package created successfully.',
        data: pkg
      });
    } catch (err) {
      console.error('[VoucherPackageController.createPackage] Error:', err);
      return res.status(500).json({ success: false, message: err.message || 'Failed to create voucher package.' });
    }
  }

  /**
   * Admin: Update voucher package
   * PUT /api/vouchers/packages/:id
   */
  async updatePackage(req, res) {
    try {
      const { id } = req.params;
      const pkg = await VoucherPackage.findByPk(id);
      if (!pkg) {
        return res.status(404).json({ success: false, message: 'Voucher package not found.' });
      }

      const updates = { ...req.body };
      delete updates.id;
      delete updates.soldCount;

      const price = updates.purchasePrice !== undefined ? Number(updates.purchasePrice) : pkg.purchasePrice;
      const val = updates.spendingValue !== undefined ? Number(updates.spendingValue) : pkg.spendingValue;

      if (price > 0 && val >= price) {
        updates.bonusRate = voucherService.calculateBonusRate(price, val);
      }

      await pkg.update(updates);

      return res.json({
        success: true,
        message: 'Voucher package updated successfully.',
        data: pkg
      });
    } catch (err) {
      console.error('[VoucherPackageController.updatePackage] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to update voucher package.' });
    }
  }

  /**
   * Admin: Delete voucher package
   * DELETE /api/vouchers/packages/:id
   */
  async deletePackage(req, res) {
    try {
      const { id } = req.params;
      const pkg = await VoucherPackage.findByPk(id);
      if (!pkg) {
        return res.status(404).json({ success: false, message: 'Voucher package not found.' });
      }

      const soldVouchersCount = await Voucher.count({ where: { voucherPackageId: id } });
      if (soldVouchersCount > 0) {
        return res.status(400).json({
          success: false,
          message: `Cannot delete package: ${soldVouchersCount} vouchers have already been issued. You can deactivate it instead.`
        });
      }

      await pkg.destroy();

      return res.json({
        success: true,
        message: 'Voucher package deleted successfully.'
      });
    } catch (err) {
      console.error('[VoucherPackageController.deletePackage] Error:', err);
      return res.status(500).json({ success: false, message: 'Failed to delete voucher package.' });
    }
  }
}

module.exports = new VoucherPackageController();

