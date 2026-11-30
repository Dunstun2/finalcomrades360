const { Op } = require('sequelize');
const { User } = require('../../../database/models.registry');

// Lazy-load Campaign from registry to avoid circular dependency issues
const getCampaignModel = () => {
  try {
    const { Campaign } = require('../../../database/models.registry');
    return Campaign;
  } catch (e) {
    return null;
  }
};

// @desc    Get all campaigns for the current user (or all if admin)
// @route   GET /api/marketing/campaigns
// @access  Private/Marketer,Admin
const getCampaigns = async (req, res) => {
  try {
    const Campaign = getCampaignModel();
    if (!Campaign) return res.status(503).json({ message: 'Campaign feature not yet configured. Run migrations first.' });

    const userId = req.user?.id;
    const isAdmin = ['admin', 'superadmin', 'super_admin'].includes(req.user?.role);

    const where = isAdmin ? {} : { createdBy: userId };
    const { status } = req.query;
    if (status) where.status = status;

    const campaigns = await Campaign.findAll({
      where,
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name', 'email'] },
        { model: User, as: 'approver', attributes: ['id', 'name'], required: false }
      ],
      order: [['createdAt', 'DESC']],
      limit: 50
    });

    res.json({ success: true, campaigns });
  } catch (error) {
    console.error('Error fetching campaigns:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Create a new campaign
// @route   POST /api/marketing/campaigns
// @access  Private/Marketer
const createCampaign = async (req, res) => {
  try {
    const Campaign = getCampaignModel();
    if (!Campaign) return res.status(503).json({ message: 'Campaign feature not yet configured. Run migrations first.' });

    const { name, description, startDate, endDate, budget, targetAudience, platforms, creative } = req.body;

    if (!name || !description || !startDate || !endDate || !targetAudience) {
      return res.status(400).json({ message: 'Missing required fields: name, description, startDate, endDate, targetAudience' });
    }

    if (new Date(startDate) >= new Date(endDate)) {
      return res.status(400).json({ message: 'End date must be after start date' });
    }

    const campaign = await Campaign.create({
      name: name.trim(),
      description: description.trim(),
      startDate,
      endDate,
      budget: parseFloat(budget) || 0,
      targetAudience: targetAudience.trim(),
      platforms: Array.isArray(platforms) ? platforms : [],
      creative: creative || {},
      createdBy: req.user.id,
      status: 'pending_approval'
    });

    res.status(201).json({ success: true, campaign });
  } catch (error) {
    console.error('Error creating campaign:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Update a campaign
// @route   PUT /api/marketing/campaigns/:id
// @access  Private/Marketer
const updateCampaign = async (req, res) => {
  try {
    const Campaign = getCampaignModel();
    if (!Campaign) return res.status(503).json({ message: 'Campaign feature not yet configured. Run migrations first.' });

    const campaign = await Campaign.findByPk(req.params.id);
    if (!campaign) return res.status(404).json({ message: 'Campaign not found' });

    const isAdmin = ['admin', 'superadmin', 'super_admin'].includes(req.user?.role);
    if (!isAdmin && campaign.createdBy !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to edit this campaign' });
    }

    if (!isAdmin && ['active', 'completed'].includes(campaign.status)) {
      return res.status(400).json({ message: 'Cannot edit an active or completed campaign' });
    }

    const allowedFields = ['name', 'description', 'startDate', 'endDate', 'budget', 'targetAudience', 'platforms', 'creative'];
    const updates = {};
    allowedFields.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });

    // Reset to pending_approval if marketer edits a rejected campaign
    if (!isAdmin && campaign.status === 'rejected') updates.status = 'pending_approval';

    await campaign.update(updates);
    res.json({ success: true, campaign });
  } catch (error) {
    console.error('Error updating campaign:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Delete a campaign
// @route   DELETE /api/marketing/campaigns/:id
// @access  Private/Marketer
const deleteCampaign = async (req, res) => {
  try {
    const Campaign = getCampaignModel();
    if (!Campaign) return res.status(503).json({ message: 'Campaign feature not yet configured. Run migrations first.' });

    const campaign = await Campaign.findByPk(req.params.id);
    if (!campaign) return res.status(404).json({ message: 'Campaign not found' });

    const isAdmin = ['admin', 'superadmin', 'super_admin'].includes(req.user?.role);
    if (!isAdmin && campaign.createdBy !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized to delete this campaign' });
    }

    if (!isAdmin && !['draft', 'rejected'].includes(campaign.status)) {
      return res.status(400).json({ message: 'Cannot delete an active or pending campaign' });
    }

    await campaign.destroy();
    res.json({ success: true, message: 'Campaign deleted' });
  } catch (error) {
    console.error('Error deleting campaign:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Get campaigns pending approval (for admin)
// @route   GET /api/marketing/campaigns/pending-approvals
// @access  Private/Admin
const getPendingApprovals = async (req, res) => {
  try {
    const Campaign = getCampaignModel();
    if (!Campaign) return res.status(503).json({ message: 'Campaign feature not yet configured. Run migrations first.' });

    const campaigns = await Campaign.findAll({
      where: { status: 'pending_approval' },
      include: [{ model: User, as: 'creator', attributes: ['id', 'name', 'email'] }],
      order: [['createdAt', 'DESC']]
    });

    res.json({ success: true, campaigns });
  } catch (error) {
    console.error('Error fetching pending approvals:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

// @desc    Approve or reject a campaign (admin only)
// @route   PUT /api/marketing/campaigns/:id/review
// @access  Private/Admin
const reviewCampaign = async (req, res) => {
  try {
    const Campaign = getCampaignModel();
    if (!Campaign) return res.status(503).json({ message: 'Campaign feature not yet configured. Run migrations first.' });

    const { status, feedback } = req.body;
    if (!['active', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Status must be "active" or "rejected"' });
    }

    const campaign = await Campaign.findByPk(req.params.id);
    if (!campaign) return res.status(404).json({ message: 'Campaign not found' });

    if (campaign.status !== 'pending_approval') {
      return res.status(400).json({ message: 'Campaign is not pending approval' });
    }

    await campaign.update({
      status,
      approvedBy: req.user.id,
      feedback: feedback || null
    });

    res.json({ success: true, campaign });
  } catch (error) {
    console.error('Error reviewing campaign:', error);
    res.status(500).json({ message: error.message || 'Server error' });
  }
};

module.exports = {
  getCampaigns,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  getPendingApprovals,
  reviewCampaign
};
