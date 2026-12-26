# Production Restart Commands

## Quick Restart - Single App
```bash
pm2 restart comrades360
```

## Restart All PM2 Apps (RECOMMENDED)
```bash
pm2 restart all
```

## Full Restart with Ecosystem Config
```bash
pm2 start ecosystem.config.js --env production
```

## Other Useful Commands

### Check Status
```bash
pm2 status
```

### View Logs
```bash
pm2 logs comrades360
```

### Reload Gracefully (no downtime)
```bash
pm2 gracefulReload comrades360
```

### Stop App
```bash
pm2 stop comrades360
```

### Stop All Apps
```bash
pm2 stop all
```

### Delete App from PM2
```bash
pm2 delete comrades360
```

### Monitor CPU/Memory
```bash
pm2 monit
```

## Recent Fixes Applied

### 1. Cart Controller - Import Fix (Commit: 966769b0)
- Added missing `Cart` and `Product` model imports at line 832
- Fixed 404 errors on `/api/cart/*` endpoints

### 2. Cart Status Codes - Response Fix (Commit: a2229aa7)
- Standardized all cart add/update operations to return `200 OK` (was returning `201` for new items)
- Prevents frontend issues with inconsistent status codes
- Both new items and updates now return consistent responses

## Production Deploy Steps

1. **Pull latest code:**
   ```bash
   cd /home/vdranjxy/comrades-master
   git pull origin main
   ```

2. **Restart application:**
   ```bash
   pm2 restart comrades360
   ```

3. **Verify status:**
   ```bash
   pm2 status
   ```

4. **Monitor logs (optional):**
   ```bash
   pm2 logs comrades360 --lines 50
   ```

## Notes
- Use `pm2 restart` for quick restarts (fastest)
- Use `pm2 start ecosystem.config.js --env production` for full restarts or first-time setup
- Always check `pm2 status` after restart to verify app is running
- Use `pm2 logs` to debug any startup issues
