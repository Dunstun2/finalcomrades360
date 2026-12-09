#!/usr/bin/env node
/**
 * WhatsApp Connection Monitor
 * Run: node backend/scripts/monitor-whatsapp.js
 * 
 * Continuously monitors WhatsApp worker connection and alerts on issues
 * Logs connection changes to whatsapp-monitor.log
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');

const WHATSAPP_WORKER_URL = process.env.WHATSAPP_WORKER_URL || 'http://127.0.0.1:5005';
const LOG_FILE = path.join(__dirname, '..', 'whatsapp-monitor.log');
const CHECK_INTERVAL = 30000; // Check every 30 seconds

let previousStatus = null;
let previousReady = null;
let lastAlert = null;

console.log('🔔 WhatsApp Connection Monitor Started');
console.log(`📝 Logging to: ${LOG_FILE}`);
console.log(`⏱️  Checking every 30 seconds\n`);

function log(message) {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${message}`;
  
  console.log(logMessage);
  
  try {
    fs.appendFileSync(LOG_FILE, logMessage + '\n');
  } catch (err) {
    console.error('Failed to write to log:', err.message);
  }
}

async function checkStatus() {
  try {
    const response = await axios.get(`${WHATSAPP_WORKER_URL}/status`, { 
      timeout: 5000 
    });
    
    const status = response.data.status;
    const isReady = response.data.isReady;
    
    // Status change detected
    if (status !== previousStatus) {
      log(`🔄 STATUS CHANGED: ${previousStatus || 'unknown'} → ${status}`);
      previousStatus = status;
    }
    
    // Ready state changed
    if (isReady !== previousReady) {
      if (isReady) {
        log('✅ CONNECTED - WhatsApp is ready and authenticated');
      } else {
        log('⚠️  NOT READY - WhatsApp connected but not authenticated');
      }
      previousReady = isReady;
    }
    
    // Alert on critical states
    if (status === 'disconnected' || status === 'error') {
      const now = Date.now();
      if (!lastAlert || now - lastAlert > 60000) { // Alert every 60 seconds max
        log('🚨 ALERT: WhatsApp disconnected! Auto-reconnecting...');
        lastAlert = now;
      }
    }
    
    return { status, isReady };
    
  } catch (error) {
    if (previousStatus !== 'offline') {
      log(`❌ WORKER OFFLINE - ${error.message}`);
      previousStatus = 'offline';
      previousReady = false;
    }
    return { status: 'offline', isReady: false };
  }
}

async function monitor() {
  while (true) {
    try {
      await checkStatus();
    } catch (err) {
      log(`Monitor error: ${err.message}`);
    }
    
    // Wait before next check
    await new Promise(resolve => setTimeout(resolve, CHECK_INTERVAL));
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  log('📴 Monitor stopped');
  process.exit(0);
});

process.on('SIGTERM', () => {
  log('📴 Monitor terminated');
  process.exit(0);
});

// Start monitoring
log('🟢 Monitoring started');
monitor().catch(err => {
  log(`💥 FATAL ERROR: ${err.message}`);
  process.exit(1);
});
