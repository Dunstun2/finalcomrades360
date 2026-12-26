module.exports = {
  apps: [
    {
      name: 'comrades360',
      script: 'server.js',
      // Increase heap from 256MB — the app carries 35+ modules, cron jobs, in-memory cache,
      // and Socket.IO all in one process. 256MB caused frequent restarts under load which
      // wiped the in-memory cache and caused cold-start DB bursts.
      node_args: '--max-old-space-size=460',
      max_memory_restart: '512M',
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      env: {
        NODE_ENV: 'production',
        PORT: 5000
      }
    },
    {
      name: 'comrades-whatsapp',
      script: 'whatsapp-worker.js',
      // Baileys uses memory for crypto operations - expose GC and allow sufficient heap for handshake
      node_args: '--max-old-space-size=300 --expose-gc',
      max_memory_restart: '400M',
      autorestart: true,
      max_restarts: 10,
      // Back off longer between restarts so rapid-restart loops don't hammer WhatsApp servers
      restart_delay: 15000,
      // Give Baileys enough time to complete the full handshake before PM2 considers it failed.
      // 30s was too short — slow DNS or WA server lag can push handshake past 30s.
      min_uptime: '90s',
      // Separate log files so WhatsApp output doesn't pollute the main server error.log
      out_file: './logs/whatsapp-out.log',
      error_file: './logs/whatsapp-error.log',
      merge_logs: false,
      env: {
        NODE_ENV: 'production',
        WHATSAPP_WORKER_PORT: 5005
      }
    }
  ]
};
