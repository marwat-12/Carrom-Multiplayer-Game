module.exports = {
  apps: [
    {
      name: 'carrom-royal',
      script: 'server/index.js',
      instances: 1, // Keep 1 for zero-overhead in-memory Socket.IO room state on 2vCPU/4GB RAM
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '512M',
      node_args: '--max-old-space-size=512',
      env: {
        NODE_ENV: 'production',
        PORT: 3000
      }
    }
  ]
};
