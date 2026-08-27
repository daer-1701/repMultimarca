/**
 * Límites conservadores de RAM para Marte (~8 GB compartidos).
 * - 1 proceso (fork): evita duplicar memoria.
 * - Heap Node 640 MB: deja margen para Sharp/SSR sin OOM frecuente.
 * - max_memory_restart 750M: reinicio limpio si se hincha (mejor que matar el VPS).
 * - Pool MySQL 5: suficiente para pocos usuarios concurrentes.
 * No bajar el heap por debajo de ~512 sin probar uploads e impresión.
 */
module.exports = {
  apps: [
    {
      name: "repuestos",
      script: "server.js",
      cwd: "/home/andres/htdocs/repuestosmultimarca.com",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "750M",
      exp_backoff_restart_delay: 1000,
      max_restarts: 80,
      min_uptime: "10s",
      kill_timeout: 5000,
      env: {
        NODE_ENV: "production",
        PORT: "3010",
        HOSTNAME: "127.0.0.1",
        NODE_OPTIONS: "--max-old-space-size=640",
        DATABASE_POOL_LIMIT: "5",
      },
    },
  ],
};
