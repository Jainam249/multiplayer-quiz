# ⚡ QuizParty! — Real-Time Multiplayer Quiz & Battle Royale Platform

QuizParty! is a full-stack, real-time multiplayer quiz game platform built with **React 19**, **Node.js**, **Express**, **MongoDB**, and **Socket.io**. Players can host custom quiz lobbies, play against friends in real time, compete in high-stakes **Battle Royale** survival modes, chat live, gain XP/Level progression, track match history, add friends, and monitor system health.

🌐 **Live Demo:** [https://multiplayer-quiz-pink.vercel.app/](https://multiplayer-quiz-pink.vercel.app/)

---

## ✨ Key Features

- **🔐 Secure Authentication & OTP Verification**
  - Email validation and cryptographically secure 6-digit OTP verification via Nodemailer / Gmail SMTP.
  - Express rate-limiting on authentication & OTP resend endpoints (`10 requests / 15 mins` for auth, `5 requests / 15 mins` for OTPs).
  - Unique handles (`@username`) and unique player ID codes (`#A1B2C3`).

- **🎮 Real-Time Multiplayer Game Modes**
  - **Standard Quiz Mode:** 5 trivia rounds featuring real-time speed-decay scoring (max 200 pts/question) + streak multipliers (+10% per consecutive correct answer).
  - **Battle Royale Mode:** 15-round elimination survival mode where players start with 3 lives. Wrong answers deduct lives; last player standing wins!
  - **3-Category Mashup Quizzes:** Host selects exactly 3 categories (or "🎲 Surprise Me (Random)") to generate dynamic 15-question mashup quizzes on the fly using an unbiased **Fisher-Yates Shuffle**.
  - **Deterministic Battle Royale Winner & Ranking:**
    1. Active survivors (`!isEliminated`) strictly rank above eliminated players.
    2. Highest score among survivors wins.
    3. Equal score: player with most remaining lives wins.
    4. Equal score & lives: fastest recorded answer time wins.
    5. Stable user ID string comparison fallback ensures a 100% deterministic ranking.

- **👑 Dynamic Host Migration & Room Lifecycle**
  - **Host Migration:** If the host exits or disconnects, leadership is automatically transferred to the next oldest player in the room (`room.hostId = room.players[0].userId`), reassigning controls instantly.
  - **Automatic Cleanup:** Empty rooms are automatically removed from MongoDB. Idle waiting rooms (>1h inactivity) and old finished rooms (>24h) are pruned by a background cleanup job every 15 minutes, ensuring active/live rooms are never prematurely destroyed.

- **🔄 Resilient Reconnection & Disconnect Grace Period**
  - **10-Second Disconnect Grace Period:** Handles temporary socket drops during active matches:
    - **Temporary socket disconnect:** Player remains in the active game for 10 seconds.
    - **Reconnect within 10 seconds:** Game state (score, streak, lives) is completely restored and the pending removal is cancelled.
    - **Otherwise removed:** If 10 seconds lapse without reconnecting, the player is cleanly removed from the room and standings are recalculated.
  - **Live Catch-Up Sync:** Players rejoining mid-game sync instantly to the exact live question or reveal/leaderboard phase with millisecond-accurate timestamp-driven timer synchronization.

- **💬 Real-Time Chat & Friends Presence System**
  - Live lobby chatbox per room with per-socket rate limiting.
  - Friend requests, online/offline presence tracking, and direct in-app room invitations.

- **📊 Player Progression & Match History**
  - XP, Level progression system, and achievement badges (_First Game_, _Veteran_, _First Win_, _Champion_, _Streak Master_, _Speed Demon_, _Flawless_, _High Roller_, _Survivor_).
  - Match History recording placements, scores, and timestamps.

- **🩺 Production Health Monitoring & Automated Test Suite**
  - **`GET /health` Endpoint:** Returns server status (`ok` / `degraded`) and MongoDB connection state (`connected` / `disconnected`).
  - **MongoDB Event Monitoring:** Active listeners for `disconnected`, `reconnected`, and `error` events.
  - **54-Test Automated Suite (Unit, Integration & Real-Time Multiplayer):** Automated Node.js native test runner (`node --test --test-concurrency=1`) covering auth, email delivery rollback, OTP verification, scoring, game engine, concurrency, quiz session preparation & minimum length enforcement, room lifecycle, real HTTP health monitoring, and real Socket.io multi-session multiplayer gameplay.

---

## 🛠️ Tech Stack

### **Frontend (`/client`)**

- **Framework:** React 19 (Vite 8)
- **Styling:** Tailwind CSS v4 (Custom Glassmorphism UI)
- **State & Routing:** React Router v7, React Context (Toasts)
- **WebSockets:** Socket.io-Client v4

### **Backend (`/server`)**

- **Runtime:** Node.js (Express.js)
- **Database:** MongoDB & Mongoose ORM
- **WebSockets:** Socket.io v4 (JWT Socket Auth Middleware)
- **Security:** Express Rate Limit, Node Crypto module
- **Email Service:** Nodemailer (Gmail SMTP)
- **Testing:** Node.js Native Test Runner (`node:test`, `node:assert`)

---

## 📁 Repository Structure

```text
multiplayer-quiz/
├── client/                     # Frontend React Application (See client/README.md)
│   ├── src/
│   │   ├── components/         # Reusable UI (ChatBox, FriendsDropdown, Navbar, PlayerMenu, Toast, etc.)
│   │   ├── pages/              # Views (Home, Login, Register, VerifyOTP, Lobby, QuizRoom, Profile)
│   │   ├── config.js           # API Base URL configuration
│   │   └── socket.js           # Centralized Socket.io client instance
│   ├── eslint.config.js        # ESLint 10 configuration
│   ├── vite.config.js          # Vite bundler configuration
│   └── package.json
│
└── server/                     # Backend Node.js / Express Application (See server/README.md)
    ├── config/                 # Database (db.js) & Socket.io (socket.js) initialization
    ├── controllers/            # Request logic (auth, rooms, friends, quizzes, users)
    ├── game/                   # Pure Game Logic (battleRoyale.js, gameEngine.js, scoring.js)
    ├── middleware/             # Express JWT authentication & error handling
    ├── models/                 # Mongoose Schemas (User, Quiz, Room, Match)
    ├── routes/                 # Express API routes (auth, friend, quiz, room, user)
    ├── services/               # Match history, progression, & room services
    ├── sockets/                # Real-time WebSocket game loop engine
    ├── tests/                  # Automated test suite (auth, gameEngine, rooms, health, multiplayer)
    ├── utils/                  # JWT generation & Nodemailer email dispatch
    └── server.js               # Express app entry point & health check
```

---

## ⚙️ Environment Variables

### **1. Server Environment (`server/.env`)**

Copy `server/.env.example` to `server/.env`:

```env
PORT=5005
MONGO_URI=mongodb://127.0.0.1:27017/multiplayer-quiz
JWT_SECRET=your_production_jwt_secret_key_here
NODE_ENV=development
CLIENT_URL=http://localhost:5173,http://localhost:5174
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_16_char_app_password
```

### **2. Client Environment (`client/.env`)**

Copy `client/.env.example` to `client/.env`:

```env
VITE_API_BASE_URL=http://localhost:5005
```

---

## 🚀 Getting Started

### **Prerequisites**

- **Node.js** (>= 20.19.0)
- **MongoDB** (Local instance running on `27017` or MongoDB Atlas URI)

### **1. Install Dependencies**

```bash
# Install Server Dependencies
cd server
npm install

# Install Client Dependencies
cd ../client
npm install
```

### **2. Start Development Servers**

**Terminal 1 — Backend Server:**

```bash
cd server
npm start
```

_Server will run at `http://localhost:5005`_

**Terminal 2 — Frontend Client:**

```bash
cd client
npm run dev
```

_Client will run at `http://localhost:5173`_

### **3. Run Automated Tests & Builds**

```bash
# Run Backend Test Suite (54 tests)
cd server
npm test

# Run Frontend Linting & Production Build
cd ../client
npm run lint
npm run build
```

---

## 📖 Module Documentation

For detailed architecture, API routes, and component breakdown:

- 🎨 **[Frontend Documentation](client/README.md)**
- ⚙️ **[Backend Documentation](server/README.md)**
