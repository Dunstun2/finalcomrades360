#!/bin/bash
# Restart PM2 with proper environment loading

echo "🔄 Stopping PM2 processes..."
npx pm2 stop comrades360 comrades-whatsapp 2>/dev/null || true
npx pm2 delete comrades360 comrades-whatsapp 2>/dev/null || true

echo "📁 Changing to comrades-master directory..."
cd ~/comrades-master

echo "🚀 Starting PM2 apps (API + WhatsApp worker) via ecosystem.config.js..."
npx pm2 start ecosystem.config.js --env production

echo "💾 Saving PM2 configuration..."
npx pm2 save

echo "📋 Checking PM2 status & logs..."
sleep 3
npx pm2 list
npx pm2 logs comrades360 --lines 20 --nostream
npx pm2 logs comrades-whatsapp --lines 20 --nostream

echo ""
echo "✅ PM2 restart complete!"
echo ""
echo "To view live logs, run:"
echo "  npx pm2 logs comrades360"
