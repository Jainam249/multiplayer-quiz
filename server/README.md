# ⚙️ QuizParty! Backend — Server Application

This directory contains the Node.js / Express backend service, pure game engine, and Socket.io real-time engine for **QuizParty!**, integrated with **MongoDB** (Mongoose ORM).

---

## 📁 Directory Structure

```text
server/
├── config/                     # System Configuration
│   ├── db.js                   # Mongoose MongoDB connection, event monitoring & periodic room cleanup
│   └── socket.js               # Socket.io setup, JWT auth middleware & presence tracking
├── controllers/                # REST API Controllers
│   ├── authController.js       # Auth, registration, login & OTP logic
│   ├── friendController.js     # Friend requests, presence & invites
│   ├── quizController.js       # Trivia quiz queries & mashup creation
│   ├── roomController.js       # Room creation, joining, leaving & settings
│   └── userController.js       # User profile queries & match history
├── game/                       # Pure Game Engine Logic (Zero DB / Transport Dependencies)
│   ├── battleRoyale.js         # Life deduction, elimination rules, survivor resolution & deterministic ranking
│   ├── gameEngine.js           # Session prep, answer evaluation & processAnswerSubmission
│   └── scoring.js              # Speed decay scoring math & streak multipliers
├── middleware/                 # Middleware Functions
│   ├── authMiddleware.js       # Express JWT authentication guard
│   └── rateLimiter.js          # Express Rate Limit rules for auth & OTP routes
├── models/                     # Mongoose Schemas & Models
│   ├── Match.js                # Match history schema
│   ├── Quiz.js                 # Trivia quiz & mashup schema with TTL
│   ├── Room.js                 # Room state, players & game mode schema
│   └── User.js                 # User profile, stats & XP schema
├── routes/                     # Express API Routes
│   ├── authRoutes.js           # Auth & OTP endpoints
│   ├── friendRoutes.js         # Friend endpoints
│   ├── quizRoutes.js           # Quiz endpoints
│   ├── roomRoutes.js           # Room endpoints
│   └── userRoutes.js           # User profile & match history endpoints
├── services/                   # Domain & Persistence Services
│   ├── matchService.js         # Match history recording & placement calculation
│   ├── progressionService.js   # XP calculations, leveling math & achievement awards
│   └── roomService.js          # Room membership verification, DB updates & host migration
├── sockets/                    # Real-time WebSocket Transport Handlers
│   ├── chatSocket.js           # Real-time chat & rate-limiting handlers
│   ├── gameSocket.js           # Quiz lifecycle (start, submit-answer with requireRoomMember, reveal, game over)
│   ├── quizSocket.js           # Main coordinator registering domain socket handlers
│   ├── rematchSocket.js        # Rematch ready state & room reset handlers
│   ├── roomSocket.js           # Join, leave, and 10s disconnect grace period handlers
│   └── state.js                # Shared in-memory session states & timers
├── tests/                      # Automated Test Suite (Node.js Native Test Runner)
│   ├── auth.test.js            # Registration, validation, OTP expiry, login tests
│   ├── gameEngine.test.js      # Scoring, round progression, BR survival, multi-survivor tie-breaks, concurrency
│   ├── health.test.js          # GET /health monitoring endpoint unit test
│   ├── multiplayerIntegration.test.js # Multi-session Socket.io integration tests (reconnect, rematch, BR)
│   ├── rooms.test.js           # Room lifecycle, host migration, room deletion tests
│   └── testHelper.js           # Test DB connection and cleanup utilities
├── utils/                      # Helper Utilities
│   ├── generateToken.js        # JWT token sign utility
│   └── sendEmail.js            # Nodemailer OTP email dispatch utility
├── .env                        # Server environment variables
├── package.json
└── server.js                   # Express app entry point & GET /health monitoring route
```

---

## 📡 REST API Reference

### **1. System & Monitoring Routes**
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | System status (`ok`/`degraded`) & MongoDB connection state |
| `GET` | `/` | Public | API root status check |

### **2. Authentication Routes (`/api/auth`)**
| Method | Endpoint | Access | Description | Rate Limit |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register new user & dispatch OTP email | 10 req / 15m |
| `POST` | `/api/auth/login` | Public | Authenticate user & return JWT token | 10 req / 15m |
| `POST` | `/api/auth/verify-otp` | Public | Verify 6-digit OTP code | 5 req / 15m |
| `POST` | `/api/auth/resend-otp` | Public | Resend new OTP code to email | 5 req / 15m |

### **3. Room Routes (`/api/rooms`)**
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/rooms/create` | Private | Create new room (Standard or 3-Category Battle Royale Mashup) |
| `POST` | `/api/rooms/join` | Private | Join waiting room via 6-character code |
| `POST` | `/api/rooms/leave` | Private | Leave room & trigger host migration if host |
| `PUT` | `/api/rooms/:code/settings` | Private | Update room quiz topic or categories (Host only) |
| `GET` | `/api/rooms/:code` | Private | Fetch details for a specific room |

---

## 🔌 Socket.io Real-Time Event Catalog

### **Client Events (Sent to Server)**
- `join-room`: Subscribes socket to room channel and handles reconnection grace period cancellations.
- `leave-room`: Explicitly removes player from room and triggers host migration or room deletion.
- `start-quiz`: Host triggers quiz match start; initializes in-memory game loop.
- `submit-answer`: Submits answer choice for current question (guarded with defense-in-depth `requireRoomMember` check).
- `next-question`: Host manually advances question if stuck.
- `toggle-rematch-ready`: Toggles rematch ready state (`readyMap`).
- `rematch-room`: Host resets room status to `waiting` when all players are ready.
- `update-room-settings`: Host broadcasts updated quiz topic/categories.
- `send-message`: Sends real-time chat message to room members (rate limited).

### **Server Events (Broadcast to Clients)**
- `player-joined`: Notifies room members of a new joined player.
- `room-updated`: Broadcasts updated room data, players list, and new `hostId`.
- `quiz-started`: Signals match start; client navigates to QuizRoom view.
- `new-question`: Dispatches next question data with synchronized timer.
- `answer-reveal`: Reveals correct answer and individual results.
- `game-over`: Sends final leaderboard placements, XP earned, level ups, achievements, and `gameMode`.
- `rematch-status-updated`: Broadcasts live ready state map during rematch voting.
- `room-rematched`: Signals all clients that rematch has started and navigates to lobby.
- `host-left`: Signals remaining members if room was closed due to host departure.

---

## 🔒 Security, Reliability & Performance

1. **Defense-in-Depth Room Authorization:** All socket events (including `submit-answer`) perform an explicit `requireRoomMember(socket, roomCode)` check before processing, preventing unauthorized socket interactions.
2. **Pure Game Engine (`gameEngine.js`):** Extracted `processAnswerSubmission` handles answer evaluation, speed decay calculation, and reveal triggers independently of socket transports.
3. **Deterministic Battle Royale Rules (`battleRoyale.js`):** Ranking is strictly ordered by **Survivors $\rightarrow$ Highest Score $\rightarrow$ Most Lives $\rightarrow$ Fastest Time $\rightarrow$ User ID**.
4. **Host Migration Engine:** Automatically reassigns room leadership to the next joined player (`room.hostId = room.players[0].userId`) when the host exits, broadcasting populated room updates via `room-updated`.
5. **Smart Room Cleanup (`db.js`):** Blind TTL fields removed from active rooms. Idle waiting rooms (>1h) and old finished rooms (>24h) are pruned on a 15-minute background schedule without ever interrupting live matches.
6. **10-Second Grace Period:** Handles temporary network dropouts without immediately kicking active players.
7. **Rate Limiting:** Auth endpoints and socket chat handlers enforce rate limits to protect against brute-force attacks and spam.

---

## 🧪 Automated Testing

Run the test suite using Node.js native runner:

```bash
npm test
```

This runs **54 tests** with `--test-concurrency=1` to ensure sequential MongoDB test database operations:
- `Auth Unit Suite` (registration, validation, email delivery rollback, OTP verification, bcrypt matching, JWT sign)
- `Game Engine Suite` (scoring math, streak multipliers, round progression, Battle Royale elimination, multi-survivor tie-breakers, concurrent `Promise.all` submissions, quiz session preparation & minimum length enforcement)
- `Monitoring Suite` (`GET /health` endpoint & `GET /` real HTTP request verification)
- `Multiplayer Integration Suite` (real Socket.io multi-session room flow, synchronized questions, duplicate answer rejection, 10s disconnect grace period, rematch ready-up loop, and Battle Royale early victory resolution)
- `Rooms Unit Suite` (creation, duplicate join prevention, host migration, room deletion)

---

## ⚙️ Environment Setup

Create a `.env` file in the `server/` directory (see `.env.example`):

```env
PORT=5005
MONGO_URI=mongodb://127.0.0.1:27017/multiplayer-quiz
JWT_SECRET=your_production_jwt_secret_key_here
NODE_ENV=development
CLIENT_URL=http://localhost:5173,http://localhost:5174
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_16_char_app_password
```
