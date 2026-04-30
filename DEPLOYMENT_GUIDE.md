# 🚀 LNMIIT Carpool - Production Deployment Guide

This guide covers deploying a scalable carpool application that can handle **10-15k users with 5k concurrent connections**.

## 📋 Pre-Deployment Checklist

### **Environment Setup**

- [ ] **Supabase Database** configured with proper schema
- [ ] **Redis instance** (Railway/Upstash/Redis Cloud)
- [ ] **Environment variables** configured
- [ ] **Domain name** registered (optional)
- [ ] **SSL certificates** (auto-provided by Railway/DO)

### **Security Checklist**

- [ ] **JWT secrets** are 32+ characters
- [ ] **Session secrets** are unique
- [ ] **CORS origins** are properly configured
- [ ] **Rate limiting** is enabled
- [ ] **Input validation** is in place

## 🎯 Deployment Strategies

### **Phase 1: Single Instance (0-1K users)**

**Railway Deployment** (Recommended)

```bash
# 1. Install Railway CLI
npm install -g @railway/cli

# 2. Login and create project
railway login
railway init

# 3. Set environment variables
railway variables set SUPABASE_URL=your_url
railway variables set SUPABASE_ANON_KEY=your_key
railway variables set JWT_SECRET=your_32_char_secret
railway variables set SESSION_SECRET=your_32_char_secret

# 4. Deploy
railway up
```

**DigitalOcean App Platform**

```yaml
# .do/app.yaml
name: lnmiit-carpool
services:
  - name: backend
    source_dir: backend
    dockerfile_path: Dockerfile
    instance_count: 1
    instance_size_slug: basic-xxs
    envs:
      - key: NODE_ENV
        value: production
      - key: SUPABASE_URL
        value: ${SUPABASE_URL}
databases:
  - engine: REDIS
    name: carpool-redis
    version: "6"
```

### **Phase 2: Load Balanced (1K-5K users)**

**Multiple Backend Instances**

```yaml
# railway.json
{
  "deploy":
    {
      "numReplicas": 3,
      "healthcheckPath": "/health",
      "healthcheckTimeout": 30,
    },
}
```

**External Load Balancer Setup**

```nginx
# nginx.conf
upstream backend {
    ip_hash;  # Sticky sessions
    server backend-1.railway.app;
    server backend-2.railway.app;
    server backend-3.railway.app;
}

server {
    listen 443 ssl;
    server_name your-domain.com;

    location / {
        proxy_pass http://backend;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

### **Phase 3: High Scale (5K+ users)**

**Microservices Architecture**

```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│   API       │    │   Socket    │    │   Worker    │
│  Gateway    │    │   Service   │    │   Service   │
│             │    │             │    │             │
└─────────────┘    └─────────────┘    └─────────────┘
        │                   │                   │
        └───────────────────┼───────────────────┘
                            │
                    ┌─────────────┐
                    │    Redis    │
                    │   Cluster   │
                    └─────────────┘
```

## 🚧 Step-by-Step Production Deployment

### **Step 1: Database Setup (Supabase)**

1. **Create Supabase Project**

   ```bash
   # Install Supabase CLI
   npm install -g supabase

   # Login and create project
   supabase login
   supabase init
   ```

2. **Create Database Schema**

   ```sql
   -- Create tables (run in Supabase SQL editor)
   CREATE TABLE users (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     email VARCHAR UNIQUE NOT NULL,
     name VARCHAR NOT NULL,
     phone VARCHAR NOT NULL,
     branch VARCHAR NOT NULL,
     year INTEGER NOT NULL,
     rating DECIMAL DEFAULT 5.0,
     photo_url VARCHAR,
     is_verified BOOLEAN DEFAULT false,
     created_at TIMESTAMP DEFAULT NOW(),
     updated_at TIMESTAMP DEFAULT NOW()
   );

   CREATE TABLE rides (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     driver_id UUID REFERENCES users(id),
     from_location VARCHAR NOT NULL,
     to_location VARCHAR NOT NULL,
     departure_time TIME NOT NULL,
     date DATE NOT NULL,
     available_seats INTEGER NOT NULL,
     total_seats INTEGER NOT NULL,
     price_per_seat DECIMAL NOT NULL,
     vehicle_info JSONB NOT NULL,
     route TEXT[] NOT NULL,
     preferences JSONB DEFAULT '{}',
     status VARCHAR DEFAULT 'active',
     instant_booking BOOLEAN DEFAULT false,
     estimated_duration VARCHAR,
     created_at TIMESTAMP DEFAULT NOW(),
     updated_at TIMESTAMP DEFAULT NOW()
   );

   -- Add indexes for performance
   CREATE INDEX idx_rides_status ON rides(status);
   CREATE INDEX idx_rides_date ON rides(date);
   CREATE INDEX idx_rides_driver ON rides(driver_id);
   ```

3. **Configure Row Level Security**

   ```sql
   -- Enable RLS
   ALTER TABLE users ENABLE ROW LEVEL SECURITY;
   ALTER TABLE rides ENABLE ROW LEVEL SECURITY;

   -- Create policies
   CREATE POLICY "Users can view own profile" ON users
     FOR SELECT USING (auth.uid() = id);

   CREATE POLICY "Authenticated users can view rides" ON rides
     FOR SELECT USING (auth.role() = 'authenticated');
   ```

### **Step 2: Redis Setup**

**Option A: Railway Redis**

```bash
railway add redis
railway variables set REDIS_URL=${REDIS_URL}
```

**Option B: Upstash Redis**

```bash
# Get connection string from Upstash dashboard
railway variables set REDIS_URL=redis://...
```

**Option C: Redis Cloud**

```bash
# Enterprise option for high scale
railway variables set REDIS_URL=rediss://...
```

### **Step 3: Backend Deployment**

1. **Prepare Environment Variables**

   ```bash
   # Essential variables
   export SUPABASE_URL="https://xxx.supabase.co"
   export SUPABASE_ANON_KEY="eyJ..."
   export SUPABASE_SERVICE_KEY="eyJ..."
   export JWT_SECRET="your-32-character-secret-here"
   export SESSION_SECRET="your-32-character-session-secret"
   export REDIS_URL="redis://..."
   export NODE_ENV="production"
   export PORT="3001"

   # Performance variables
   export CLUSTER_WORKERS="auto"
   export RATE_LIMIT_MAX_REQUESTS="100"
   export LOG_LEVEL="info"
   ```

2. **Deploy to Railway**

   ```bash
   cd backend
   railway up

   # Check deployment status
   railway status
   railway logs
   ```

3. **Verify Deployment**
   ```bash
   curl https://your-app.railway.app/health
   ```

### **Step 4: Load Balancer Configuration**

**For 1K+ concurrent users, setup Nginx:**

```nginx
# /etc/nginx/sites-available/carpool
upstream backend {
    least_conn;
    server backend-1.railway.app weight=3;
    server backend-2.railway.app weight=3;
    server backend-3.railway.app weight=3;
}

# Rate limiting
limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;
limit_req_zone $binary_remote_addr zone=auth:10m rate=5r/m;

server {
    listen 443 ssl http2;
    server_name api.your-domain.com;

    # SSL configuration
    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    # Security headers
    add_header X-Frame-Options DENY;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";

    # Authentication endpoints
    location ~ ^/api/auth/ {
        limit_req zone=auth burst=3 nodelay;
        proxy_pass http://backend;
        include proxy_params;
    }

    # API endpoints
    location /api/ {
        limit_req zone=api burst=20 nodelay;
        proxy_pass http://backend;
        include proxy_params;
    }

    # WebSocket support
    location /socket.io/ {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        include proxy_params;
    }
}
```

### **Step 5: Mobile App Deployment**

1. **Configure API Endpoint**

   ```javascript
   // mobile/config/api.js
   export const API_BASE_URL = __DEV__
     ? "http://localhost:3001"
     : "https://your-app.railway.app";
   ```

2. **Build and Deploy**

   ```bash
   cd mobile

   # Configure EAS
   eas build:configure

   # Build for both platforms
   eas build --platform all

   # Submit to stores
   eas submit --platform ios
   eas submit --platform android
   ```

## 📊 Monitoring & Performance

### **Essential Monitoring**

1. **Health Checks**

   ```bash
   # Setup uptime monitoring
   curl https://your-app.railway.app/health
   ```

2. **Performance Monitoring**

   ```javascript
   // Add to backend
   const newrelic = require("newrelic");
   // Or use built-in Winston logging
   ```

3. **Error Tracking**
   ```javascript
   // Add Sentry
   const Sentry = require("@sentry/node");
   Sentry.init({ dsn: "your-dsn" });
   ```

### **Key Metrics to Monitor**

| Metric               | Target | Alert Threshold |
| -------------------- | ------ | --------------- |
| Response Time        | <200ms | >500ms          |
| Error Rate           | <1%    | >5%             |
| CPU Usage            | <80%   | >90%            |
| Memory Usage         | <80%   | >90%            |
| Redis Connections    | <1000  | >5000           |
| Database Connections | <50    | >80             |

## 🔧 Performance Optimization

### **Database Optimization**

```sql
-- Add indexes for common queries
CREATE INDEX CONCURRENTLY idx_rides_search
ON rides(from_location, to_location, date, status);

CREATE INDEX CONCURRENTLY idx_messages_ride
ON chat_messages(ride_id, created_at DESC);

-- Analyze query performance
EXPLAIN ANALYZE SELECT * FROM rides
WHERE from_location ILIKE '%LNMIIT%'
AND date = CURRENT_DATE;
```

### **Redis Optimization**

```javascript
// Use Redis clustering for high scale
const Redis = require("ioredis");
const cluster = new Redis.Cluster([
  { host: "redis-1.com", port: 6379 },
  { host: "redis-2.com", port: 6379 },
  { host: "redis-3.com", port: 6379 },
]);
```

### **Node.js Optimization**

```javascript
// Enable clustering
const cluster = require("cluster");
const numCPUs = require("os").cpus().length;

if (cluster.isMaster) {
  for (let i = 0; i < numCPUs; i++) {
    cluster.fork();
  }
} else {
  require("./server");
}
```

## 🚨 Troubleshooting

### **Common Issues**

1. **Memory Leaks**

   ```bash
   # Monitor memory usage
   railway logs --tail

   # Check for memory leaks
   node --inspect server.js
   ```

2. **Redis Connection Issues**

   ```javascript
   // Add connection retry logic
   const redis = new Redis({
     retryDelayOnFailover: 100,
     enableReadyCheck: false,
     maxRetriesPerRequest: null,
   });
   ```

3. **Database Connection Pool**
   ```javascript
   // Optimize Supabase connections
   const supabase = createClient(url, key, {
     db: { schema: "public" },
     global: { headers: { "x-application-name": "carpool" } },
   });
   ```

## 📈 Scaling Roadmap

### **0-1K Users**

- [ ] Single Railway instance
- [ ] Basic Redis setup
- [ ] Supabase free tier
- [ ] Manual monitoring

### **1K-5K Users**

- [ ] 3+ Railway instances
- [ ] Redis clustering
- [ ] Supabase Pro plan
- [ ] Automated monitoring
- [ ] CDN setup

### **5K+ Users**

- [ ] Microservices architecture
- [ ] Message queues (Redis/RabbitMQ)
- [ ] Database read replicas
- [ ] Advanced caching (CloudFlare)
- [ ] Dedicated DevOps team

## 🔒 Security Hardening

### **Production Security Checklist**

- [ ] **HTTPS only** - Force SSL redirect
- [ ] **HSTS headers** - Prevent downgrade attacks
- [ ] **Rate limiting** - Per user and IP
- [ ] **Input validation** - All endpoints
- [ ] **SQL injection protection** - Parameterized queries
- [ ] **XSS protection** - Content Security Policy
- [ ] **CSRF protection** - Token validation
- [ ] **Secrets rotation** - Regular JWT/session secrets update

## 📞 Support & Maintenance

### **Maintenance Schedule**

- **Daily**: Monitor health checks and error rates
- **Weekly**: Review performance metrics and logs
- **Monthly**: Update dependencies and security patches
- **Quarterly**: Performance optimization and scaling review

### **Emergency Response**

1. **High Error Rate**: Scale up instances immediately
2. **Database Issues**: Check connection pools and queries
3. **Memory Leaks**: Restart affected instances
4. **Security Breach**: Rotate secrets and review access logs

---

**Production-Ready Deployment** ✅  
_This guide ensures your carpool app can handle thousands of concurrent users with high availability and performance._
