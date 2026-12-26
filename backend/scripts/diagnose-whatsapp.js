#!/usr/bin/env node
/**
 * WhatsApp Connection Diagnostics
 * Run: node backend/scripts/diagnose-whatsapp.js
 * 
 * Provides detailed analysis of WhatsApp worker connection issues
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');

const WHATSAPP_WORKER_URL = process.env.WHATSAPP_WORKER_URL || 'http://127.0.0.1:5005';

console.log('\n' + '='.repeat(70));
console.log('🔍 WHATSAPP CONNECTION DIAGNOSTICS');
console.log('='.repeat(70));

async function runDiagnostics() {
  try {
    // 1. Check worker process status
    console.log('\n📊 1. WORKER PROCESS STATUS');
    console.log('-'.repeat(70));
    const workerStatus = await checkWorkerProcess();
    
    // 2. Check session files
    console.log('\n📁 2. SESSION FILES');
    console.log('-'.repeat(70));
    checkSessionFiles();
    
    // 3. Check worker connection
    console.log('\n🔗 3. WORKER CONNECTION');
    console.log('-'.repeat(70));
    const connectionStatus = await checkWorkerConnection();
    
    // 4. Check authentication status
    console.log('\n🔐 4. AUTHENTICATION STATUS');
    console.log('-'.repeat(70));
    const authStatus = await checkAuthStatus();
    
    // 5. Memory and resource usage
    console.log('\n💾 5. RESOURCE USAGE');
    console.log('-'.repeat(70));
    const resources = await checkResources();
    
    // 6. Common disconnect reasons
    console.log('\n⚠️  6. COMMON DISCONNECT REASONS');
    console.log('-'.repeat(70));
    analyzeDisconnectReasons(connectionStatus, authStatus);
    
    // 7. Recommendations
    console.log('\n✅ 7. RECOMMENDATIONS');
    console.log('-'.repeat(70));
    provideRecommendations(connectionStatus, authStatus, resources);
    
  } catch (error) {
    console.error('\n❌ Diagnostic error:', error.message);
  }
  
  console.log('\n' + '='.repeat(70) + '\n');
}

async function checkWorkerProcess() {
  try {
    const response = await axios.post('http://127.0.0.1:5005/health', {}, { timeout: 3000 });
    console.log('✅ Worker responding to health check');
    console.log(`   Memory: ${response.data.memory || 'N/A'}`);
    console.log(`   Uptime: ${response.data.uptime || 'N/A'}`);
    return response.data;
  } catch (error) {
    if (error.code === 'ECONNREFUSED') {
      console.log('❌ Worker NOT responding (connection refused)');
      console.log('   Solution: Run pm2 start backend/whatsapp-worker.js --name comrades-whatsapp');
    } else {
      console.log('❌ Worker health check failed:', error.message);
    }
    return null;
  }
}

function checkSessionFiles() {
  const env = process.env.NODE_ENV || 'development';
  const sessionFolder = process.env.WA_SESSION_FOLDER || (
    env === 'production'
      ? '.wwebjs_auth/baileys_session'
      : '.wwebjs_auth/baileys_session_local'
  );
  const sessionDir = path.join(__dirname, '..', '..', sessionFolder);
  
  console.log(`📂 Session folder: ${sessionDir}`);
  console.log(`📝 Environment: ${env}`);
  
  try {
    if (!fs.existsSync(sessionDir)) {
      console.log('⚠️  Session directory does NOT exist (will be created on first login)');
      return;
    }
    
    const files = fs.readdirSync(sessionDir);
    console.log(`✅ Session files found: ${files.length} files`);
    
    // Check for key files
    const hasPreKeys = files.some(f => f.includes('pre-key'));
    const hasAppStateSyncKey = files.some(f => f.includes('app-state-sync-key'));
    const hasSignedPreKey = files.some(f => f.includes('signed-pre-key'));
    
    console.log(`   - PreKeys: ${hasPreKeys ? '✅' : '❌'}`);
    console.log(`   - App State Sync Keys: ${hasAppStateSyncKey ? '✅' : '❌'}`);
    console.log(`   - Signed PreKeys: ${hasSignedPreKey ? '✅' : '❌'}`);
    
    // Check file age
    const stats = files.map(f => ({
      name: f,
      time: fs.statSync(path.join(sessionDir, f)).mtime
    })).sort((a, b) => b.time - a.time);
    
    if (stats.length > 0) {
      const latestFile = stats[0];
      const ageSeconds = (Date.now() - latestFile.time) / 1000;
      const ageMinutes = Math.floor(ageSeconds / 60);
      const ageHours = Math.floor(ageMinutes / 60);
      
      console.log(`   - Latest activity: ${ageHours}h ${ageMinutes % 60}m ago`);
      
      if (ageHours > 24) {
        console.log(`   ⚠️  No activity for ${ageHours} hours - may be disconnected`);
      }
    }
  } catch (error) {
    console.log('❌ Error reading session files:', error.message);
  }
}

async function checkWorkerConnection() {
  try {
    const startTime = Date.now();
    const response = await axios.get(`${WHATSAPP_WORKER_URL}/status`, { timeout: 5000 });
    const duration = Date.now() - startTime;
    
    console.log(`✅ Connected in ${duration}ms`);
    console.log(`   Status: ${response.data.status}`);
    console.log(`   Ready: ${response.data.isReady ? '✅ Yes' : '❌ No'}`);
    
    if (response.data.pairingCode) {
      console.log(`   Pairing Code: ${response.data.pairingCode}`);
    }
    
    return response.data;
  } catch (error) {
    console.log('❌ Cannot reach worker:', error.message);
    if (error.code === 'ECONNREFUSED') {
      console.log('   The worker process is not running on port 5005');
    } else if (error.code === 'ETIMEDOUT') {
      console.log('   Worker is running but not responding (timeout)');
    }
    return null;
  }
}

async function checkAuthStatus() {
  try {
    const response = await axios.get(`${WHATSAPP_WORKER_URL}/status`, { timeout: 5000 });
    
    console.log(`Connection Status: ${response.data.status}`);
    console.log(`Is Ready: ${response.data.isReady}`);
    
    if (response.data.status === 'ready' && response.data.isReady) {
      console.log('✅ AUTHENTICATED - WhatsApp is properly authenticated');
      return 'authenticated';
    } else if (response.data.status === 'qr_ready') {
      console.log('⚠️  NEEDS QR SCAN - Scan QR code to authenticate');
      return 'needs_qr';
    } else if (response.data.status === 'initializing') {
      console.log('⏳ INITIALIZING - Worker is starting up');
      return 'initializing';
    } else if (response.data.status === 'disconnected') {
      console.log('❌ DISCONNECTED - Connection lost');
      return 'disconnected';
    } else {
      console.log(`⚠️  UNKNOWN STATUS: ${response.data.status}`);
      return 'unknown';
    }
  } catch (error) {
    console.log('❌ Cannot check auth status:', error.message);
    return 'error';
  }
}

async function checkResources() {
  try {
    const response = await axios.get(`${WHATSAPP_WORKER_URL}/status`, { timeout: 5000 });
    
    if (response.data.memory) {
      const memMB = typeof response.data.memory === 'string' 
        ? parseInt(response.data.memory) 
        : response.data.memory;
      
      console.log(`Memory Usage: ${memMB}MB`);
      
      if (memMB > 300) {
        console.log('⚠️  HIGH MEMORY - Consider restarting worker');
      } else if (memMB < 100) {
        console.log('✅ Memory usage is normal');
      }
    }
    
    if (response.data.uptime) {
      console.log(`Uptime: ${response.data.uptime}`);
    }
    
    return response.data;
  } catch (error) {
    console.log('⚠️  Cannot check resources:', error.message);
    return null;
  }
}

function analyzeDisconnectReasons(connectionStatus, authStatus) {
  if (!connectionStatus) {
    console.log('🔴 LIKELY CAUSE: Worker process crashed or not running');
    console.log('   - Worker will restart automatically but may take 30-60 seconds');
    console.log('   - Check logs: pm2 logs comrades-whatsapp --lines 50');
    return;
  }
  
  if (authStatus === 'disconnected') {
    console.log('🟡 POSSIBLE CAUSES:');
    console.log('   1. Network interruption on server');
    console.log('   2. WhatsApp blocked the connection (security check)');
    console.log('   3. Session expired (happens every few days)');
    console.log('   4. Too many reconnection attempts');
  }
  
  if (authStatus === 'initializing') {
    console.log('🔵 NORMAL: Worker is starting up or reconnecting');
    console.log('   - Wait 30-60 seconds for automatic reconnection');
    console.log('   - If persists, check logs: pm2 logs comrades-whatsapp');
  }
  
  if (connectionStatus.memory > 300) {
    console.log('🟡 POSSIBLE CAUSE: Memory leak causing worker to slow down/crash');
    console.log('   - Restart worker: pm2 restart comrades-whatsapp');
  }
}

function provideRecommendations(connectionStatus, authStatus, resources) {
  console.log('\n📋 ACTION PLAN:\n');
  
  if (!connectionStatus) {
    console.log('1️⃣  Start the WhatsApp worker:');
    console.log('   pm2 start backend/whatsapp-worker.js --name comrades-whatsapp\n');
  }
  
  if (authStatus === 'needs_qr') {
    console.log('1️⃣  Authenticate WhatsApp:');
    console.log('   - Via QR: Check terminal or admin panel for QR code');
    console.log('   - Via Pairing Code: node backend/scripts/pair-whatsapp.js 254757588395\n');
  }
  
  if (authStatus === 'disconnected') {
    console.log('1️⃣  Restart the worker:');
    console.log('   pm2 restart comrades-whatsapp\n');
    
    console.log('2️⃣  Wait 30 seconds, then check status:');
    console.log('   node backend/test-whatsapp-status.js\n');
    
    console.log('3️⃣  If still disconnected, re-authenticate:');
    console.log('   node backend/scripts/pair-whatsapp.js 254757588395\n');
  }
  
  if (resources && resources.memory > 300) {
    console.log('1️⃣  Restart to free memory:');
    console.log('   pm2 restart comrades-whatsapp\n');
  }
  
  console.log('📊 Continuous Monitoring:');
  console.log('   pm2 logs comrades-whatsapp --lines 50');
  console.log('   pm2 show comrades-whatsapp\n');
  
  console.log('🔄 To re-diagnose:');
  console.log('   node backend/scripts/diagnose-whatsapp.js');
}

// Run diagnostics
runDiagnostics().catch(console.error);
