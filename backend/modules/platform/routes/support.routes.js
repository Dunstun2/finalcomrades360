const express = require('express');
const router = express.Router();
const { sendMessage, getMessages, getMyMessagesSummary, markAsRead, sendBulkMessages, submitInquiry } = require('../controllers/support.controller');
const { auth, optionalAuth } = require('../../../middleware/auth');

console.log('✅ Support Routes Loaded - Bulk Send Ready');

router.post('/inquiries', optionalAuth, submitInquiry);
router.post('/send', auth, sendMessage);
router.post('/bulk', auth, sendBulkMessages);
router.get('/history', auth, getMessages);
router.get('/summary', auth, getMyMessagesSummary);
router.patch('/:messageId/read', auth, markAsRead);

module.exports = router;
