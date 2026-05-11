# DBCreate Self-Hosting Guide

Bu kılavuz; DBCreate Studio (backend + frontend + api-runtime) projesinin tek
bir Linux sunucuda **PM2** ile süreç yönetimi, **nginx** ile reverse-proxy ve
**otomatik SQLite yedeklemesi** ile production'da nasıl çalıştırılacağını
adım adım anlatır.

Aynı talimatlar Windows Server + IIS veya Docker üzerinde de minik değişiklikle
çalışır. PowerShell üzerinde geliştirme için `npm run dev` yeterlidir.

---

## 1. Hızlı bakış

DBCreate üç bağımsız Node servisten oluşur:

| Servis            | Varsayılan port | Görev                                                 |
| ----------------- | --------------- | ----------------------------------------------------- |
| `backend`         | `3000`          | Studio REST API (proje/şema/satır yönetimi, auth)     |
| `api-runtime`     | `3100`          | Yayınlanan projelerin public REST API'si              |
| `frontend` (vite) | statik          | Build sonrası `frontend/dist/` altına çıkar           |

İkisi de **aynı SQLite** veritabanını okur/yazar (`SQLITE_PATH`).

---

## 2. Sistem gereksinimleri

- Linux (Ubuntu 22.04 / 24.04 LTS) veya benzeri
- **Node.js 20 LTS veya 22 LTS** (`node --version`)
- npm 10+
- nginx 1.24+ (reverse-proxy için)
- 512 MB RAM minimum (1 GB önerilir)
- Disk: SQLite dosyası + günlük yedek için 1-2 GB

---

## 3. Kurulum

```bash
# Sistem güncel paketleri ve gereksinimler
sudo apt update
sudo apt install -y curl git nginx

# Node 22 LTS (NodeSource)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# PM2
sudo npm install -g pm2
```

```bash
# Kodu çek
sudo mkdir -p /opt/dbcreate
sudo chown $USER:$USER /opt/dbcreate
cd /opt/dbcreate
git clone <repo-url> .

# Bağımlılıklar
npm run install:all

# Build
npm run build
```

---

## 4. Ortam değişkenleri

`/opt/dbcreate/.env.production` oluştur:

```env
# --- Studio backend ---
NODE_ENV=production
PORT=3000
HOST=127.0.0.1
API_KEY=__rastgele-uretilen-uzun-string__
SQLITE_PATH=/var/lib/dbcreate/nocode.db
TOKEN_TTL_SECONDS=2592000        # 30 gün, JWT-benzeri token
LOG_LEVEL=info                   # silent | error | warn | info | debug | trace

# --- api-runtime (public API) ---
API_RUNTIME_PORT=3100
API_RUNTIME_HOST=127.0.0.1
API_RUNTIME_TOKEN_TTL=3600       # 1 saat — access token
API_RUNTIME_REFRESH_TTL=2592000  # 30 gün
```

| Değişken                   | Servis      | Anlamı                                                                       |
| -------------------------- | ----------- | ---------------------------------------------------------------------------- |
| `NODE_ENV`                 | her ikisi   | `production` iken pino JSON çıktı; aksi takdirde `pino-pretty` renkli format |
| `PORT` / `HOST`            | backend     | Listen adresi                                                                |
| `API_KEY`                  | backend     | Global API anahtarı (geriye dönük). Boş bırakıldığında sadece DB key'ler.    |
| `SQLITE_PATH`              | her ikisi   | Aynı dosyayı paylaşırlar. **Mutlaka mutlak yol verin**.                      |
| `TOKEN_TTL_SECONDS`        | backend     | Studio bearer token süresi                                                   |
| `LOG_LEVEL`                | her ikisi   | pino seviyesi. `silent` → tüm log'lar kapanır                                |
| `API_RUNTIME_PORT/HOST`    | api-runtime | Dinleme adresi                                                               |
| `API_RUNTIME_TOKEN_TTL`    | api-runtime | Public API access token süresi                                               |
| `API_RUNTIME_REFRESH_TTL`  | api-runtime | Public API refresh token süresi                                              |

Güvenli bir `API_KEY` üretmek için:

```bash
openssl rand -base64 48 | tr -d '=+/'
```

Veritabanı dizinini oluşturup yazma izni ver:

```bash
sudo mkdir -p /var/lib/dbcreate
sudo chown $USER:$USER /var/lib/dbcreate
```

---

## 5. PM2 ile süreçleri başlat

`/opt/dbcreate/ecosystem.config.cjs`:

```js
module.exports = {
  apps: [
    {
      name: "dbcreate-backend",
      cwd: "/opt/dbcreate/backend",
      script: "dist/server.js",
      env_file: "/opt/dbcreate/.env.production",
      instances: 1,
      autorestart: true,
      max_memory_restart: "512M",
    },
    {
      name: "dbcreate-runtime",
      cwd: "/opt/dbcreate/api-runtime",
      script: "dist/server.js",
      env_file: "/opt/dbcreate/.env.production",
      instances: 1,
      autorestart: true,
      max_memory_restart: "512M",
    },
  ],
};
```

Başlat ve sistem servisi olarak kaydet:

```bash
cd /opt/dbcreate
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup systemd       # çıkan komutu kopyalayıp sudo ile çalıştır
```

Durumu izle:

```bash
pm2 status
pm2 logs dbcreate-backend --lines 100
pm2 logs dbcreate-runtime --lines 100
```

> **Not**: SQLite tek bir process'ten yazılır, multi-cluster mode (`instances: "max"`)
> kullanmayın — yazma çakışmalarına yol açar. Yük artarsa yatay ölçek
> için Postgres'e geçmek daha uygundur.

---

## 6. nginx reverse-proxy

`/etc/nginx/sites-available/dbcreate.conf`:

```nginx
# Frontend (static)
server {
  listen 80;
  server_name studio.example.com;

  root /opt/dbcreate/frontend/dist;
  index index.html;

  # SPA fallback
  location / {
    try_files $uri $uri/ /index.html;
  }

  # Studio API'yi backend'e proxyle
  location /api/ {
    proxy_pass         http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header   Host              $host;
    proxy_set_header   X-Real-IP         $remote_addr;
    proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header   X-Forwarded-Proto $scheme;
    proxy_set_header   X-Request-ID      $request_id;
    proxy_pass_request_headers on;
    proxy_read_timeout 120s;
    client_max_body_size 30M;
  }
}

# Public API runtime (ayrı subdomain)
server {
  listen 80;
  server_name api.example.com;

  location / {
    proxy_pass         http://127.0.0.1:3100;
    proxy_http_version 1.1;
    proxy_set_header   Host              $host;
    proxy_set_header   X-Real-IP         $remote_addr;
    proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header   X-Forwarded-Proto $scheme;
    proxy_set_header   X-Request-ID      $request_id;
    proxy_read_timeout 120s;
  }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/dbcreate.conf /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### HTTPS (Let's Encrypt)

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d studio.example.com -d api.example.com
```

certbot config'i otomatik günceller; sertifikalar 90 günde bir yenilenir.

---

## 7. Otomatik SQLite yedekleme

SQLite WAL ile bile **soğuk kopyalama yerine `sqlite3 .backup`** kullanın —
yazma sırasında bile tutarlıdır.

`/usr/local/bin/dbcreate-backup.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

SRC="/var/lib/dbcreate/nocode.db"
DEST_DIR="/var/backups/dbcreate"
KEEP_DAYS=14

mkdir -p "$DEST_DIR"
ts=$(date +%Y%m%d-%H%M%S)
out="$DEST_DIR/nocode-$ts.db"

sqlite3 "$SRC" ".backup '$out'"
gzip "$out"

# Eski yedekleri temizle
find "$DEST_DIR" -name "nocode-*.db.gz" -mtime +$KEEP_DAYS -delete

echo "[$(date -Is)] Backup written: $out.gz"
```

```bash
sudo chmod +x /usr/local/bin/dbcreate-backup.sh

# cron (her gün 03:15)
echo "15 3 * * * root /usr/local/bin/dbcreate-backup.sh >> /var/log/dbcreate-backup.log 2>&1" \
  | sudo tee /etc/cron.d/dbcreate-backup
```

Yedeklerin off-site kopyası için:

```bash
# s3
aws s3 sync /var/backups/dbcreate s3://your-bucket/dbcreate/

# rsync uzak sunucu
rsync -az /var/backups/dbcreate/ backup-host:/srv/dbcreate-backups/
```

### Geri yükleme

```bash
# Servisleri durdur
pm2 stop dbcreate-backend dbcreate-runtime

# Hedef dosyayı değiştir
gunzip -c /var/backups/dbcreate/nocode-20260511-031500.db.gz > /var/lib/dbcreate/nocode.db
chown $USER:$USER /var/lib/dbcreate/nocode.db

# Tekrar başlat
pm2 start dbcreate-backend dbcreate-runtime
```

---

## 8. Sağlık kontrolü ve gözlemlenebilirlik

- **Backend health**: `curl http://127.0.0.1:3000/health` → `{"ok":true,"db":"connected"}`
- **Runtime health**: `curl http://127.0.0.1:3100/health` → `{"ok":true,"runtime":"ok"}`
- **Request id**: Her yanıtta `x-request-id` header'ı vardır. Client'ın gönderdiği
  `x-request-id` header'ını koruyarak echo eder; trace toplama sistemleri (Datadog,
  OpenTelemetry collector vb.) buradan kullanabilir.
- **Loglar**: pino JSON satırları üretir. `pm2 logs --json` veya doğrudan
  `tail -F ~/.pm2/logs/dbcreate-backend-out.log`. Vector/Fluent Bit benzeri
  shipper'lar `json` parser ile direkt tüketir.

Örnek log satırı:

```json
{
  "level": 30,
  "time": 1716412345678,
  "service": "dbcreate-backend",
  "req": { "id": "8f1a...", "method": "GET", "url": "/api/projects" },
  "res": { "statusCode": 200 },
  "responseTime": 8,
  "msg": "GET /api/projects -> 200"
}
```

---

## 9. Güncelleme akışı

```bash
cd /opt/dbcreate
git pull
npm run install:all
npm run build
pm2 reload dbcreate-backend
pm2 reload dbcreate-runtime
```

Migration'lar otomatik koşar (`backend/src/db/migrations/`). Önce yedek almanız
önerilir.

---

## 10. Güvenlik kontrol listesi

- [ ] `API_KEY` en az 32 byte rastgele üretildi
- [ ] SQLite dosyası başka kullanıcılar tarafından okunamıyor (`chmod 600`)
- [ ] HTTPS (Let's Encrypt) zorunlu
- [ ] `frontend/dist` static dosyaları CDN/nginx üzerinden gzip + cache header'lı
- [ ] PM2 `max_memory_restart` aktif (memory-leak guard)
- [ ] Yedekleme + off-site kopya planı çalışıyor
- [ ] Rate limit'ler default (600/dakika); yüksek trafikte revize edin
- [ ] Production'da `LOG_LEVEL=info` (debug bilgi sızıntısına yol açabilir)
- [ ] Studio kullanıcılarına **Multi-API key** sayfasından kişisel anahtar
      ürettirin — paylaşılan global `API_KEY` kullanmaktan kaçının
