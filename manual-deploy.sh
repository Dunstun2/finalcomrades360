#!/bin/bash

# Manual deployment script for cPanel when Git deployment button is stuck
# This replicates what .cpanel.yml does

echo "🚀 Starting manual deployment..."

# Create directories
mkdir -p /home/vdranjxy/logs
mkdir -p /home/vdranjxy/public_html
mkdir -p /home/vdranjxy/comrades-master

# Log start
echo "=== Deployment started at $(date) ===" >> /home/vdranjxy/logs/git-deploy.log

# 1. Sync Frontend to public_html
echo "📦 Deploying frontend..."
cp -rf frontend/dist/* /home/vdranjxy/public_html/ >> /home/vdranjxy/logs/git-deploy.log 2>&1
cp -f .htaccess /home/vdranjxy/public_html/.htaccess >> /home/vdranjxy/logs/git-deploy.log 2>&1

# 2. Sync Backend to comrades-master
echo "⚙️  Deploying backend..."
cp -rf backend/* /home/vdranjxy/comrades-master/ >> /home/vdranjxy/logs/git-deploy.log 2>&1
cp -f backend/.sequelizerc /home/vdranjxy/comrades-master/.sequelizerc >> /home/vdranjxy/logs/git-deploy.log 2>&1 || true
mkdir -p /home/vdranjxy/comrades-master/.wwebjs_auth >> /home/vdranjxy/logs/git-deploy.log 2>&1 || true
cp -rf backend/.wwebjs_auth/* /home/vdranjxy/comrades-master/.wwebjs_auth/ >> /home/vdranjxy/logs/git-deploy.log 2>&1 || true

# 3. Copy deploy script and make it executable
cp -f deploy.sh /home/vdranjxy/deploy.sh >> /home/vdranjxy/logs/git-deploy.log 2>&1
chmod +x /home/vdranjxy/deploy.sh >> /home/vdranjxy/logs/git-deploy.log 2>&1

# 4. Run deploy script
echo "🔄 Running deploy script..."
bash /home/vdranjxy/deploy.sh

# Log completion
echo "=== Deployment completed at $(date) ===" >> /home/vdranjxy/logs/git-deploy.log
echo "" >> /home/vdranjxy/logs/git-deploy.log

echo "✅ Deployment complete! Check /home/vdranjxy/logs/git-deploy.log for details"
