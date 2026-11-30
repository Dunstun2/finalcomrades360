/**
 * Quick diagnostic script to check WhatsApp worker status
 * Run: node backend/test-whatsapp-status.js
 */

const axios = require('axios');

const WHATSAPP_WORKER_URL = process.env.WHATSAPP_WORKER_URL || 'http://127.0.0.1:5005';

async function checkWhatsAppWorker() {
  console.log('🔍 Checking WhatsApp Worker Status...\n');
  console.log(`Worker URL: ${WHATSAPP_WORKER_URL}`);
  console.log('─'.repeat(50));

  try {
    console.log('\n⏱️  Testing connection speed...');
    const startTime = Date.now();
    
    const response = await axios.get(`${WHATSAPP_WORKER_URL}/status`, { 
      timeout: 5000 
    });
    
    const duration = Date.now() - startTime;
    
    console.log(`✅ Connected in ${duration}ms`);
    console.log('\n📊 Worker Status:');
    console.log(JSON.stringify(response.data, null, 2));
    
    if (response.data.isReady) {
      console.log('\n✅ WhatsApp worker is READY and CONNECTED!');
      console.log('   OTP messages should be delivered quickly.');
    } else {
      console.log('\n⚠️  WhatsApp worker is running but NOT READY');
      console.log('   Status:', response.data.status);
      console.log('   Messages may fail or be delayed.');
      
      if (response.data.qr) {
        console.log('\n📱 QR Code available. Scan to authenticate:');
        console.log('   Open WhatsApp → Settings → Linked Devices → Link a Device');
        console.log('   Then scan the QR shown in terminal or admin panel');
      }
    }
    
  } catch (error) {
    console.log('\n❌ Failed to connect to WhatsApp worker!');
    
    if (error.code === 'ECONNREFUSED') {
      console.log('\n🔴 Worker is OFFLINE or not running on port 5005');
      console.log('\n💡 Solution:');
      console.log('   1. Start the worker:');
      console.log('      pm2 start backend/whatsapp-worker.js --name comrades-whatsapp');
      console.log('\n   2. Check if it\'s running:');
      console.log('      pm2 list');
      console.log('\n   3. View logs:');
      console.log('      pm2 logs comrades-whatsapp');
    } else if (error.code === 'ETIMEDOUT') {
      console.log('\n⏱️  Connection TIMEOUT');
      console.log('   Worker is running but not responding.');
      console.log('\n💡 Solution:');
      console.log('   pm2 restart comrades-whatsapp');
    } else {
      console.log('\n   Error:', error.message);
    }
    
    console.log('\n⚠️  While worker is offline:');
    console.log('   - OTP requests will timeout after 15 seconds');
    console.log('   - System will fallback to SMS (if configured)');
    console.log('   - Users will experience delays');
  }
  
  console.log('\n' + '─'.repeat(50));
}

// Run the check
checkWhatsAppWorker()
  .then(() => {
    console.log('\n✅ Diagnostic complete!');
    process.exit(0);
  })
  .catch((err) => {
    console.error('\n❌ Diagnostic failed:', err.message);
    process.exit(1);
  });
