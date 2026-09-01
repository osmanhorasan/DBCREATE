# DBCreate Self-Hosting Guide

Tek Linux sunucuda **PM2** veya **Docker Compose**, **nginx** reverse-proxy ve
**SQLite yedeklemesi** ile production.

Geliştirme (Windows/macOS/Linux): `npm run install:all` → `.env.example` kopyala →
`npm run build:runtime-core && npm run build:sdk && npm run build:admin-core` →
`npm run dev`. Port/API_KEY kontrolü: `npm run doctor`. İlk kurulum: `npm run doctor -- --init` (eksik `.env`, `API_KEY` / `DATA_KEY`). Windows'ta Node.js `npm.cmd` kullanın (System32 `npm` stub değil).

---

## 1. Hızlı bakış

Dört süreç, **aynı veritabanı** (varsayılan SQLite dosyası; `DATABASE_URL` ile Postgres):

| Servis            | Port | Görev                                      |
| ----------------- | ---- | ------------------------------------------ |
| `backend`         | 3000 | Studio REST (şema, satır, auth, codegen)   |
| `api-runtime`     | 3100 | Public REST + JWT + RBAC                   |
| `admin-runtime`   | 3200 | Dinamik admin SPA                          |
| `frontend`        | 5173 | Studio UI (`frontend/dist`, statik)        |

**Tek writer (SQLite):** WAL + `busy_timeout=5000` iki sürecin aynı dosyaya yazmasına izin verir;
yüksek yazma yükünde `SQLITE_BUSY` görebilirsiniz. Ölçek için tek writer (yalnız backend)
veya `DATABASE_URL` ile Postgres. PM2'de `instances: 1` bırakın — cluster açmayın.

**Postgres:** `DATABASE_URL` backend ve api-runtime `.env` içinde **aynı** olmalı. Harici bağlantılar (Studio External) canlı runtime DB değildir. Codegen ZIP SQLite stack üretir. Yedek: `pg_dump`. `1.0 Postgres` iddiası yok.

Plugin kodu `worker_threads` + `vm` içinde çalışır; `PLUGIN_ENABLED=false` kapalı tutar. Marketplace / çok kiracılı izolasyon yok.

---

## 2. Sistem gereksinimleri

- Ubuntu 22.04 / 24.04 LTS (veya benzeri)
- Node.js 20 veya 22 LTS, npm 10+
- nginx 1.24+ (reverse-proxy)
- 1 GB RAM önerilir
- `sqlite3` CLI (tutarlı `.backup` için; yoksa script dosya kopyası yapar)

---

## 3. Kurulum (PM2)

```bash
sudo apt update && sudo apt install -y curl git nginx sqlite3
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2

sudo mkdir -p /opt/dbcreate /var/lib/dbcreate /var/backups/dbcreate
sudo chown $USER:$USER /opt/dbcreate /var/lib/dbcreate /var/backups/dbcreate
cd /opt/dbcreate
git clone <repo-url> .
npm run install:all
npm run build

cp .env.example /opt/dbcreate/.env.production
# API_KEY, DATA_KEY, CORS_ORIGIN, SQLITE_PATH=/var/lib/dbcreate/nocode.db düzenleyin
openssl rand -base64 48 | tr -d '=+/'   # API_KEY / DATA_KEY
```

`backend/.env` ve `api-runtime/.env` yoksa süreçler kök `.env.production` okumaz;
PM2 `env_file` veya her `cwd` altına kopyalayın:

```bash
cp /opt/dbcreate/.env.production /opt/dbcreate/backend/.env
cp /opt/dbcreate/.env.production /opt/dbcreate/api-runtime/.env
```

---

## 4. Ortam değişkenleri

| Değişken           | Servis      | Anlamı |
| ------------------ | ----------- | ------ |
| `NODE_ENV`         | hepsi       | `production` → pino JSON |
| `API_KEY`          | backend     | Global `x-api-key` |
| `DATA_KEY`         | backend     | Harici bağlantı parolası (AES-256-GCM). Yoksa `API_KEY` |
| `SQLITE_PATH`      | backend + runtime | **Aynı mutlak yol** (DATABASE_URL yoksa) |
| `DATABASE_URL`     | backend + runtime | Opsiyonel Postgres. Set ise Studio metadata + yayınlanmış satırlar PG’de. **Her iki süreçte aynı URL.** SQLite default kalır. |
| `CORS_ORIGIN`      | backend + runtime | Virgüllü origin listesi. Production'da boş = CORS kapalı (aynı origin nginx için yeterli) |
| `METRICS_TOKEN`    | her ikisi   | Set ise `GET /metrics` `x-metrics-token` veya `Bearer` ister; yoksa production'da yalnız loopback |
| `PLUGIN_ENABLED`   | backend     | `false` plugin executor'ı kapatır |
| `HOST`             | backend     | Listen. Docker'da `0.0.0.0` |
| `API_RUNTIME_*`    | runtime     | Port, host, JWT TTL |

---

## 5. PM2

Repodaki [`ecosystem.config.cjs`](../ecosystem.config.cjs):

```bash
cd /opt/dbcreate
# .env.production değerlerini export edin veya her app cwd'sine .env koyun
export $(grep -v '^#' .env.production | xargs)
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup systemd
```

Güncelleme:

```bash
cd /opt/dbcreate
node scripts/backup-sqlite.mjs --src /var/lib/dbcreate/nocode.db --dest /var/backups/dbcreate
git pull
npm run install:all
npm run build
pm2 reload ecosystem.config.cjs
```

Migration checksum **production'da uyuşmazsa süreç ayağa kalkmaz**. Önce yedek.

---

## 6. nginx

Studio aynı origin'den `/api` proxy'lerse tarayıcı CORS'a ihtiyaç duymaz.

```nginx
server {
  listen 80;
  server_name studio.example.com;
  root /opt/dbcreate/frontend/dist;
  index index.html;
  location / { try_files $uri $uri/ /index.html; }
  location /api/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Request-ID $request_id;
    client_max_body_size 30M;
  }
}

server {
  listen 80;
  server_name api.example.com;
  location / {
    proxy_pass http://127.0.0.1:3100;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}

server {
  listen 80;
  server_name admin.example.com;
  location / {
    proxy_pass http://127.0.0.1:3200;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
  }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/dbcreate.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d studio.example.com -d api.example.com -d admin.example.com
```

---

## 7. Docker Compose

```bash
export API_KEY=$(openssl rand -base64 48 | tr -d '=+/')
export DATA_KEY=$API_KEY
export CORS_ORIGIN=http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:3200
docker compose up --build -d
```

Volume `dbdata` → `/data/nocode.db`. Yedek için volume mount veya
`docker compose exec backend node /app/scripts/backup-sqlite.mjs --src /data/nocode.db --dest /data/backups`.

---

## 8. SQLite yedek

Repoda: `scripts/backup-sqlite.sh` ve `scripts/backup-sqlite.mjs` (`npm run backup`).

```bash
export SQLITE_PATH=/var/lib/dbcreate/nocode.db
export BACKUP_DIR=/var/backups/dbcreate
chmod +x scripts/backup-sqlite.sh
# cron 03:15
echo "15 3 * * * root SQLITE_PATH=/var/lib/dbcreate/nocode.db BACKUP_DIR=/var/backups/dbcreate /opt/dbcreate/scripts/backup-sqlite.sh >> /var/log/dbcreate-backup.log 2>&1" \
  | sudo tee /etc/cron.d/dbcreate-backup
```

`sqlite3 .backup` yoksa script dosya kopyalar — mümkünse yazan süreçleri durdurun.

### Felaket kurtarma

Snapshot restore UI **yeni proje** üretir; dosya felaketi için:

```bash
pm2 stop all
# veya docker compose stop
gunzip -c /var/backups/dbcreate/nocode-YYYYMMDD.db.gz > /var/lib/dbcreate/nocode.db
# gzip kullanmadıysanız düz .db kopyalayın
pm2 start ecosystem.config.cjs
```

---

## 9. Sağlık ve gözlem

- Backend: `curl http://127.0.0.1:3000/health` → `{"ok":true,"db":"connected"}` (`SELECT 1`)
- Runtime: `curl http://127.0.0.1:3100/health`
- 503: SQLite açılamıyor
- Her yanıtta `x-request-id`
- `/metrics`: Prometheus. Production'da loopback veya `METRICS_TOKEN`

---

## 10. Güvenlik kontrol listesi

- [ ] `API_KEY` ve `DATA_KEY` rastgele, en az 32 byte
- [ ] `CORS_ORIGIN` tarayıcı origin'leriyle sınırlı (ayrı port/UI varsa)
- [ ] `/metrics` token veya localhost
- [ ] SQLite `chmod 600`
- [ ] HTTPS
- [ ] `PLUGIN_ENABLED=false` veya yalnızca güvendiğiniz plugin kodu (`worker_threads` + vm; çok kiracılı jail değil)
- [ ] Harici DB parolaları `enc:v1:` ile at-rest şifreli
- [ ] Günlük yedek + off-site kopya
- [ ] PM2 `instances: 1`, `max_memory_restart`
- [ ] Production `LOG_LEVEL=info`
- [ ] Global `API_KEY` yerine kullanıcı API key'leri
