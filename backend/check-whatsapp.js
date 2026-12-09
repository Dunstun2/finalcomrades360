#!/usr/bin/env node
/**
 * Simple WhatsApp Status Check
 * Run: node backend/check-whatsapp.js
 */
const http = require('http');

function checkStatus() {
  const req = http.get('http://127.0.0.1:5005/status', (res) => {
    let data = '';
    res.on('data', d => data += d);
    res.on('end', () => {
      try {
        const status = JSON.parse(data);
        console.log('\n✅ WhatsApp Worker Connected\n');
        console.log('Status:', status.status);
        console.log('Ready:', status.isReady ? '✅ Yes' : '❌ No');
        if (status.isReady) {
          console.log('\n✅ WhatsApp is ready to send messages');
        } else {
          console.log('\n⚠️  WhatsApp is NOT ready');
          if (status.status === 'qr_ready') {
            console.log('Action: Scan QR code to authenticate');
          }
        }
        process.exit(0);
      } catch (e) {
        console.log('Error parsing response:', e.message);
        process.exit(1);
      }
    });
  });

  req.on('error', (e) => {
    console.log('\n❌ Cannot connect to WhatsApp worker');
    console.log('Error:', e.message);
    console.log('\nFix: Run pm2 start backend/whatsapp-worker.js --name comrades-whatsapp');
    process.exit(1);
  });

  req.setTimeout(5000, () => {
    req.destroy();
    console.log('\n⏱️  Timeout connecting to worker');
    process.exit(1);
  });
}

console.log('🔍 Checking WhatsApp Worker Status...');
checkStatus();
