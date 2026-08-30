module.exports = {
  apps: [
    {
      name: "dbcreate-backend",
      cwd: "./backend",
      script: "dist/server.js",
      instances: 1,
      autorestart: true,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
      },
    },
    {
      name: "dbcreate-runtime",
      cwd: "./api-runtime",
      script: "dist/server.js",
      instances: 1,
      autorestart: true,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
      },
    },
    {
      name: "dbcreate-admin",
      cwd: "./admin-runtime",
      script: "node_modules/vite/bin/vite.js",
      args: "preview --host 127.0.0.1 --port 3200",
      instances: 1,
      autorestart: true,
      max_memory_restart: "256M",
      env: {
        NODE_ENV: "production",
      },
    },
    {
      name: "dbcreate-web",
      cwd: ".",
      script: "e2e/serve-static.mjs",
      interpreter: "node",
      instances: 1,
      autorestart: true,
      env: {
        PORT: "5173",
      },
    },
  ],
};
