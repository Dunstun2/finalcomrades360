#!/bin/bash

# Deploy Cart Controller Fix for Dropped DeliveryFee Column
# This script pulls the latest changes and restarts the backend

echo "🚀 Deploying Cart Controller Fix..."
echo "=================================="

# Navigate to project directory
cd /home/vdranjxy/comrades-master || { echo "❌ Failed to navigate to project directory"; exit 1; }

echo ""
echo "📥 Step 1: Pulling latest changes from GitHub..."
git pull origin main || { echo "❌ Git pull failed"; exit 1; }

echo ""
echo "🔄 Step 2: Restarting backend with PM2..."
pm2 restart comrades360 || { echo "❌ PM2 restart failed"; exit 1; }

echo ""
echo "⏳ Waiting 5 seconds for backend to start..."
sleep 5

echo ""
echo "🧪 Step 3: Testing FastFood API..."
curl -s http://localhost:5000/api/fastfood | head -n 20

echo ""
echo ""
echo "✅ Deployment complete!"
echo "=================================="
echo ""
echo "📋 Summary of changes:"
echo "   - Fixed cart.controller.js: Added attributes to exclude deliveryFee"
echo "   - Fixed MealSubscriptionService.js: Added attributes for price lookup"
echo "   - Fixed workerController.js: Added attributes for FastFood query"
echo "   - Fixed controller.js: Added exclude deliveryFee for update/delete ops"
echo ""
echo "🌐 Test the homepage FastFood section to verify it loads correctly"
echo ""
