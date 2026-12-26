#!/usr/bin/env node
/**
 * Quick WhatsApp Diagnostics (Standalone - No Dependencies)
 * Run: node backend/diagnose-whatsapp-quick.js
 * 
 * Copy to your server and run directly
 */

const http = require('http');

const WHATSAPP_WORKER_URL = process.env.WHATSAPP_WORKER_URL || 'http://127.0.0.1:5005';

console.log('\n' + '='.repeat(70));
console.log('🔍 WHATSAPP QUICK DIAGNOSTICS');
console.log('='.repeat(70) + '\n');

function httpGet(url) {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    const urlObj = new URL(url);
    
    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search,
      method: 'GET',
      timeout: 5000
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        const duration = Date.now() - startTime;
        try {
          resolve({
            status: res.statusCode,
            data: JSON.parse(data),
            duration
          });
        } catch (e) {
          resolve({
            status: res.statusCode,
            data: data,
            duration
          });
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });

    req.end();
  });
}

async function diagnose() {
  try {
    console.log('📊 Checking WhatsApp Worker Status...\n');
    
    const response = await httpGet(`${WHATSAPP_WORKER_URL}/status`);
    
    console.log(`✅ Connected in ${response.duration}ms\n`);
    console.log('Status Details:');
    console.log(JSON.stringify(response.data, null, 2));
    
    console.log('\n' + '-'.repeat(70));
    
    if (response.data.isReady) {
      console.log('\n✅ WHATSAPP IS READY AND AUTHENTICATED');
      console.log('   Messages should deliver successfully');
    } else {
      console.log('\n⚠️  WHATSAPP IS NOT READY');
      console.log(`   Status: ${response.data.status}`);
      
      if (response.data.status === 'qr_ready') {
        console.log('\n📱 ACTION NEEDED: Scan QR code to authenticate');
        console.log('   1. Open WhatsApp → Settings → Linked Devices → Link a Device');
        console.log('   2. Scan the QR code shown in this terminal');
      } else if (response.data.status === 'initializing') {
        console.log('\n⏳ Worker is initializing... Wait 30-60 seconds');
      } else if (response.data.status === 'disconnected') {
        console.log('\n🔴 CONNECTION LOST');
        console.log('   Fix: pm2 restart comrades-whatsapp');
      }
    }
    
    console.log('\n' + '='.repeat(70));
    console.log('✅ Diagnostics Complete\n');
    process.exit(0);
    
  } catch (error) {
    console.log('\n❌ ERROR: Cannot connect to WhatsApp worker\n');
    console.log('Issue:', error.message);
    
    if (error.code === 'ECONNREFUSED' || error.message.includes('ECONNREFUSED')) {
      console.log('\n🔴 Worker is NOT running on port 5005');
      console.log('\nFix:');
      console.log('   pm2 start backend/whatsapp-worker.js --name comrades-whatsapp');
      console.log('   Wait 60 seconds, then run this script again');
    } else if (error.message.includes('Timeout')) {
      console.log('\n⏱️  Worker is running but not responding (timeout)');
      console.log('\nFix:');
      console.log('   pm2 restart comrades-whatsapp');
      console.log('   Wait 60 seconds, then run this script again');
    }
    
    console.log('\n' + '='.repeat(70) + '\n');
    process.exit(1);
  }
}

diagnose();
