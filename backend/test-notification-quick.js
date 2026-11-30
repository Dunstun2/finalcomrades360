/**
 * Quick Notification Test Tool
 * Run: node test-notification-quick.js
 * 
 * This will help diagnose why notifications aren't being sent
 */

const { sendMessage } = require('./utils/messageService');

console.log('\n========================================');
console.log('🧪 VOUCHER NOTIFICATION TEST TOOL');
console.log('========================================\n');

// Test Configuration
const TEST_PHONE = '+254712345678'; // Change this to your phone number
const TEST_MESSAGE = `🎉 *Test Message from Comrades360*\n\nThis is a test notification.\n\n🔑 *Test Code:*\n\`\`\`COM-TEST-1234\`\`\`\n\nIf you receive this, notifications are working!`;

console.log('📱 Target Phone:', TEST_PHONE);
console.log('📝 Message Length:', TEST_MESSAGE.length, 'chars\n');

console.log('🚀 Step 1: Testing WhatsApp delivery...\n');

sendMessage(TEST_PHONE, TEST_MESSAGE, 'whatsapp')
  .then((result) => {
    console.log('\n✅ SUCCESS! WhatsApp message sent!');
    console.log('Response:', JSON.stringify(result, null, 2));
    console.log('\n✨ Check your phone for the test message!');
    process.exit(0);
  })
  .catch((whatsappErr) => {
    console.log('\n❌ WhatsApp failed:', whatsappErr.message);
    console.log('\n🚀 Step 2: Trying SMS fallback...\n');
    
    return sendMessage(TEST_PHONE, TEST_MESSAGE, 'sms')
      .then((result) => {
        console.log('\n✅ SUCCESS! SMS message sent!');
        console.log('Response:', JSON.stringify(result, null, 2));
        console.log('\n✨ Check your phone for the test SMS!');
        process.exit(0);
      })
      .catch((smsErr) => {
        console.log('\n❌ SMS also failed:', smsErr.message);
        console.log('\n🔍 DIAGNOSIS:');
        console.log('=====================================');
        console.log('Neither WhatsApp nor SMS is configured correctly.');
        console.log('\nPossible issues:');
        console.log('1. WhatsApp worker is not running');
        console.log('2. Africa\'s Talking credentials are missing/invalid');
        console.log('3. Messaging services not set up');
        console.log('\nSee TROUBLESHOOTING_VOUCHER_NOTIFICATION.md for solutions.');
        console.log('=====================================\n');
        process.exit(1);
      });
  });

// Timeout after 30 seconds
setTimeout(() => {
  console.log('\n⏰ Test timed out after 30 seconds');
  console.log('This usually means the messaging service is not responding.');
  process.exit(1);
}, 30000);
