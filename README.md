# 🚗 LNMIIT Carpool - Scalable Architecture

A comprehensive carpool application designed to handle **10-15k users with 5k concurrent connections**, built with Node.js, Express, Socket.IO, Redis, and React Native.

## 🏗️ Architecture Overview

### **Scalable Backend (Node.js + Express)**

- **Multi-instance clustering** with load balancing
- **Redis-based session management** and caching
- **Socket.IO with Redis adapter** for real-time features
- **Rate limiting and security** middleware
- **Comprehensive logging and monitoring**
- **Database connection pooling** with Supabase

### **Mobile App (React Native)**

- Cross-platform iOS/Android support
- Real-time chat and notifications
- Offline-first architecture
- Push notifications

### **Infrastructure**

- **Docker containerization**
- **Nginx load balancer**
- **Redis cluster for sessions**
- **Railway/DigitalOcean deployment**

## 📊 Performance Targets

| Metric                 | Target | Implementation                     |
| ---------------------- | ------ | ---------------------------------- |
| **Concurrent Users**   | 5,000+ | Load balancing + clustering        |
| **Response Time**      | <200ms | Redis caching + DB optimization    |
| **Uptime**             | 99.9%  | Multiple instances + health checks |
| **Socket Connections** | 5,000+ | Redis adapter + connection pooling |

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- Docker & Docker Compose
- Redis (or use Docker)
- Supabase account

### 1. Clone and Setup

```bash
git clone <repository-url>
cd carpool-lnmiit-work

# Setup backend
cd backend
cp env.example .env
npm install

# Setup mobile app
cd ../mobile
npm install
```

### 2. Environment Configuration

Create `backend/.env` with your credentials:

```env
# Database
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_KEY=your_supabase_service_key

# Security
JWT_SECRET=your_32_character_jwt_secret_here
SESSION_SECRET=your_32_character_session_secret

# Redis (optional for local dev)
REDIS_URL=redis://localhost:6379
```

### 3. Development Setup

#### Option A: Docker Compose (Recommended)

```bash
cd infrastructure
docker-compose up --build
```

#### Option B: Manual Setup

```bash
# Terminal 1: Start Redis
redis-server

# Terminal 2: Start Backend
cd backend
npm run dev

# Terminal 3: Start Mobile App
cd mobile
npm start
```

## 🏭 Production Deployment

### **Railway (Recommended for Backend)**

1. **Create Railway Account** and install CLI
2. **Setup environment variables** in Railway dashboard
3. **Deploy with one command:**

```bash
cd backend
railway login
railway link
railway up
```

### **DigitalOcean Alternative**

1. **Create App Platform application**
2. **Configure environment variables**
3. **Enable Redis add-on**
4. **Deploy from GitHub**

### **Load Balancing Setup**

For 5k+ concurrent users, deploy multiple instances:

```yaml
# railway.json
{ "deploy": {
      "numReplicas": 3, # 3 backend instances
    } }
```

## 📱 Mobile App Deployment

### **EAS Build (Expo)**

```bash
cd mobile
eas build --platform android
eas build --platform ios
```

### **App Store Distribution**

```bash
eas submit --platform android
eas submit --platform ios
```

## 🔧 Key Features for Scale

### **1. Load Balancing**

- **Clustering**: Auto-scale based on CPU cores
- **Session Persistence**: Redis-based sessions
- **Health Checks**: Automatic failover

### **2. Real-time Communication**

- **Socket.IO Redis Adapter**: Scales across instances
- **Rate Limiting**: Prevents abuse
- **Connection Management**: Automatic cleanup

### **3. Caching Strategy**

- **API Response Caching**: 5-minute TTL for searches
- **User Session Caching**: 24-hour TTL
- **Database Query Optimization**: Connection pooling

### **4. Security Features**

- **Rate Limiting**: User and IP-based limits
- **JWT Authentication**: Session-based tokens
- **Input Validation**: Comprehensive request validation
- **CORS Protection**: Configured origins

## 📊 Monitoring & Analytics

### **Built-in Monitoring**

- **Winston Logging**: Structured JSON logs
- **Health Check Endpoints**: `/health`
- **Performance Metrics**: Request duration tracking
- **Error Tracking**: Comprehensive error handling

### **Recommended External Tools**

- **Uptime Monitoring**: UptimeRobot
- **Error Tracking**: Sentry
- **Analytics**: PostHog
- **Performance**: New Relic

## 🔗 API Documentation

### **Authentication**

```bash
# Register
POST /api/auth/register
{
  "email": "user@lnmiit.ac.in",
  "password": "password123",
  "name": "John Doe",
  "phone": "+91xxxxxxxxxx",
  "branch": "CSE",
  "year": 3
}

# Login
POST /api/auth/login
{
  "email": "user@lnmiit.ac.in",
  "password": "password123"
}
```

### **Rides**

```bash
# Create Ride
POST /api/rides
Authorization: Bearer <token>
{
  "from_location": "LNMIIT",
  "to_location": "Jaipur Airport",
  "departure_time": "14:30",
  "date": "2024-01-15",
  "available_seats": 3,
  "total_seats": 4,
  "price_per_seat": 200,
  "vehicle_info": {
    "make": "Honda",
    "model": "City",
    "color": "White",
    "licensePlate": "RJ01AB1234"
  },
  "route": ["LNMIIT", "Tonk Road", "Airport"],
  "preferences": {
    "smokingAllowed": false,
    "musicAllowed": true,
    "petsAllowed": false
  },
  "instant_booking": true
}

# Search Rides
GET /api/rides/search?from=LNMIIT&to=Airport&date=2024-01-15
```

## 🛠️ Development Guide

### **Project Structure**

```
carpool-lnmiit/
├── backend/               # Node.js API Server
│   ├── src/
│   │   ├── controllers/   # Route handlers
│   │   ├── middleware/    # Auth, validation, etc.
│   │   ├── models/        # Database models
│   │   ├── routes/        # API routes
│   │   ├── services/      # Business logic
│   │   ├── socket/        # Socket.IO handlers
│   │   ├── config/        # Configuration
│   │   └── utils/         # Helper functions
│   ├── Dockerfile
│   └── package.json
│
├── mobile/                # React Native App
│   ├── app/              # Expo Router
│   ├── components/       # UI components
│   ├── services/         # API clients
│   └── package.json
│
├── shared/               # Shared TypeScript types
├── infrastructure/       # Docker, Nginx configs
└── docs/                # Documentation
```

### **Adding New Features**

1. **Backend API Endpoint**

   - Add route in `backend/src/routes/`
   - Add validation middleware
   - Add rate limiting
   - Update database service

2. **Real-time Feature**

   - Add Socket.IO event handler
   - Add rate limiting for socket events
   - Update mobile app socket service

3. **Mobile Feature**
   - Add new screen/component
   - Connect to API service
   - Add navigation

## 🔒 Security Considerations

### **Rate Limiting Configuration**

- **Authentication**: 5 requests/minute
- **API Calls**: 100 requests/15 minutes
- **Socket Events**: 30 events/minute
- **File Uploads**: 5 uploads/hour

### **Data Protection**

- **JWT Tokens**: 7-day expiry
- **Session Management**: Redis-based
- **Input Validation**: Comprehensive sanitization
- **CORS**: Restricted origins

## 📈 Scaling Guidelines

### **Current → 1K Users**

- Single backend instance
- Basic Redis setup
- Monitoring setup

### **1K → 5K Users**

- Multiple backend instances (3+)
- Load balancer (Nginx)
- Redis cluster
- Enhanced monitoring

### **5K+ Users**

- Microservices architecture
- Message queues
- CDN implementation
- Database read replicas

## 🤝 Contributing

1. Fork the repository
2. Create feature branch: `git checkout -b feature/amazing-feature`
3. Commit changes: `git commit -m 'Add amazing feature'`
4. Push to branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

- **Documentation**: Check `/docs` folder
- **Issues**: GitHub Issues
- **Discord**: [Join our Discord](discord-link)
- **Email**: support@lnmiitcarpool.com

---

**Built with ❤️ for LNMIIT Community**
