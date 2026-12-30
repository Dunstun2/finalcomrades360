const { SupportMessage, ContactMessage, ProductInquiry, Product, FastFood, Notification, User } = require('../../../database/models.registry');
const { Op } = require('sequelize');

const cleanEmailValue = (raw) => {
  const s = String(raw || '').trim();
  if (!s || s.startsWith('noemail_') || s.startsWith('placeholder-') || !s.includes('@')) return '';
  return s;
};

const cleanPhoneValue = (raw) => {
  const s = String(raw || '').trim();
  if (!s || s.startsWith('nophone_') || s.startsWith('placeholder-') || s === 'System') return '';
  return s;
};

exports.sendMessage = async (req, res) => {
  try {
    const { receiverId, subject, message, type } = req.body;
    const senderId = req.user.id;

    if (!receiverId || !message || !type) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
    }

    const newMessage = await SupportMessage.create({
      senderId,
      receiverId,
      subject,
      message,
      type
    });

    res.status(201).json({
      success: true,
      message: 'Message sent successfully',
      data: newMessage
    });
  } catch (error) {
    console.error('Error sending support message:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

exports.getMessages = async (req, res) => {
  try {
    const userId = req.user.id;
    const { otherUserId } = req.query;

    const where = {
      [Op.or]: [
        { senderId: userId, receiverId: otherUserId },
        { senderId: otherUserId, receiverId: userId }
      ]
    };

    const messages = await SupportMessage.findAll({
      where,
      include: [
        { model: User, as: 'sender', attributes: ['id', 'name', 'email', 'phone'] },
        { model: User, as: 'receiver', attributes: ['id', 'name', 'email', 'phone'] }
      ],
      order: [['createdAt', 'ASC']]
    });

    res.status(200).json({
      success: true,
      data: messages
    });
  } catch (error) {
    console.error('Error fetching support messages:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

exports.getMyMessagesSummary = async (req, res) => {
  try {
    const userId = req.user.id;

    const messages = await SupportMessage.findAll({
      where: {
        [Op.or]: [{ senderId: userId }, { receiverId: userId }]
      },
      include: [
        { model: User, as: 'sender', attributes: ['id', 'name'] },
        { model: User, as: 'receiver', attributes: ['id', 'name'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    res.status(200).json({
      success: true,
      data: messages
    });
  } catch (error) {
    console.error('Error fetching messages summary:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const { messageId } = req.params;
    const userId = req.user.id;

    await SupportMessage.update(
      { isRead: true },
      { where: { id: messageId, receiverId: userId } }
    );

    res.status(200).json({ success: true, message: 'Message marked as read' });
  } catch (error) {
    console.error('Error marking message as read:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

exports.sendBulkMessages = async (req, res) => {
  try {
    const { userIds, message, subject } = req.body;
    
    if (!userIds || !Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ success: false, message: 'No recipients selected' });
    }

    if (!message) {
      return res.status(400).json({ success: false, message: 'Message content is required' });
    }

    const messages = userIds.map(id => ({
      senderId: req.user.id,
      receiverId: id,
      message,
      subject: subject || 'Announcement',
      type: 'admin_to_user'
    }));

    await SupportMessage.bulkCreate(messages);

    res.status(201).json({
      success: true,
      message: `Successfully sent messages to ${userIds.length} users`
    });
  } catch (error) {
    console.error('Error sending bulk messages:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
};

exports.submitInquiry = async (req, res) => {
  try {
    const authUser = req.user || null;
    const rawName = String(req.body.name || authUser?.name || authUser?.username || '').trim();
    const rawEmail = cleanEmailValue(req.body.email) || cleanEmailValue(authUser?.email);
    const rawPhone = cleanPhoneValue(req.body.phone) || cleanPhoneValue(authUser?.phone);
    const subject = String(req.body.subject || '').trim();
    const message = String(req.body.message || '').trim();

    const itemType = req.body.itemType || (req.body.productId ? 'product' : 'general');
    const numericItemId = Number(req.body.itemId || req.body.productId || 0);
    let itemName = String(req.body.itemName || req.body.productName || '').trim();

    if (!rawName || !rawEmail || !subject || !message) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, subject, and message are required.'
      });
    }

    let matchedProduct = null;
    if (itemType === 'product' && Number.isFinite(numericItemId) && numericItemId > 0) {
      matchedProduct = await Product.findByPk(numericItemId, { attributes: ['id', 'name'] });
      if (matchedProduct && !itemName) itemName = matchedProduct.name;
    } else if (itemType === 'fastfood' && Number.isFinite(numericItemId) && numericItemId > 0) {
      const matchedFood = await FastFood.findByPk(numericItemId, { attributes: ['id', 'name'] });
      if (matchedFood && !itemName) itemName = matchedFood.name;
    }

    const typeLabel = itemType === 'fastfood' ? 'FastFood' : itemType === 'product' ? 'Product' : 'Item';
    const fullSubject = itemName
      ? `[${typeLabel}: ${itemName}] ${subject}`.slice(0, 250)
      : subject.slice(0, 250);

    const contextLines = [];
    if (itemName || (numericItemId > 0)) {
      contextLines.push(`Item: ${itemName || `#${numericItemId}`} (${typeLabel}${numericItemId > 0 ? ` #${numericItemId}` : ''})`);
    }
    if (rawPhone) {
      contextLines.push(`Phone: ${rawPhone}`);
    }

    const formattedMessage = contextLines.length > 0
      ? `${contextLines.join(' | ')}\n\n${message}`
      : message;

    // 1. Always persist in ContactMessage (works for both guests & logged-in users, products & fastfood)
    const contactMessage = await ContactMessage.create({
      name: rawName,
      email: rawEmail,
      subject: fullSubject,
      message: formattedMessage,
      userId: authUser ? authUser.id : null,
      status: 'pending'
    });

    // 2. If logged-in user inquiring about an existing Product, also log a ProductInquiry ticket
    let productInquiry = null;
    if (authUser?.id && matchedProduct) {
      try {
        productInquiry = await ProductInquiry.create({
          productId: matchedProduct.id,
          userId: authUser.id,
          subject: subject.slice(0, 250),
          message: rawPhone ? `Phone: ${rawPhone}\n\n${message}` : message,
          userAgent: req.headers['user-agent'],
          ipAddress: req.ip || req.socket?.remoteAddress || null,
          sessionId: req.sessionID || 'unknown'
        });
      } catch (piErr) {
        console.warn('[submitInquiry] Optional ProductInquiry log failed:', piErr.message);
      }
    }

    // 3. Notify admin/superadmin users
    try {
      const admins = await User.findAll({
        where: { role: { [Op.in]: ['super_admin', 'superadmin', 'admin'] } },
        attributes: ['id'],
        limit: 5
      });
      if (admins.length > 0) {
        await Notification.bulkCreate(
          admins.map((adminUser) => ({
            userId: adminUser.id,
            title: itemName ? `New ${typeLabel} Inquiry: ${itemName}` : 'New Customer Inquiry',
            message: `${rawName} (${rawPhone || rawEmail}): ${subject}`,
            type: matchedProduct ? 'product_inquiry' : 'support_inquiry',
            metadata: {
              contactMessageId: contactMessage.id,
              productInquiryId: productInquiry?.id || null,
              itemId: numericItemId || null,
              itemType
            }
          }))
        );
      }
    } catch (notifErr) {
      console.warn('[submitInquiry] Admin notification failed:', notifErr.message);
    }

    return res.status(201).json({
      success: true,
      message: 'Your inquiry has been sent to Admin successfully.',
      data: {
        contactMessage,
        productInquiry
      }
    });
  } catch (error) {
    console.error('Error submitting detail-page inquiry:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to submit inquiry. Please try again.'
    });
  }
};
