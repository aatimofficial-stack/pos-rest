# Food Palace ROS — Restaurant Operating System

## Login Credentials
- **Username:** `owner`
- **Password:** `owner123`

---

## Local Development (Quick Start)
```bash
bun install
cp .env.example .env   # Edit AUTH_SECRET with any 32+ char string
bunx prisma generate
bun run dev
# Open http://localhost:3000
```

---

## Deploy to Railway (Free — Recommended)

### Step 1: Push this folder to GitHub
Use GitHub Desktop → File → New Repository → select this folder → Publish

### Step 2: Deploy on Railway
1. Go to https://railway.app → New Project → Deploy from GitHub repo
2. Select your repository

### Step 3: Set Environment Variables on Railway
Go to your project → **Variables** tab → Add:

| Key | Value |
|-----|-------|
| `DATABASE_URL` | `file:./db/custom.db` |
| `AUTH_SECRET` | `food-palace-secret-key-2024-railway-xyz` |

### Step 4: Set Build Command on Railway
Go to **Settings** → **Build Command**:
```
bun install && bunx prisma generate && bun run build
```

### Step 5: Generate Public URL
Go to **Settings → Networking → Generate Domain** → Your app is live! ✅

---

## High Concurrency Notes
- SQLite WAL mode enabled (concurrent reads + writes)
- Write queue serializes all mutations (no SQLITE_BUSY errors)
- 30s transaction timeout (handles busy periods)
- 64MB page cache + 256MB mmap for fast queries
- Stress tested: 5 simultaneous orders complete in <200ms
