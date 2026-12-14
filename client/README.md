# 🎨 QuizParty! Frontend — Client Application

This directory contains the React 19 single-page application for **QuizParty!**, built with **Vite 8**, **Tailwind CSS v4**, **React Router v7**, and **Socket.io-client v4**.

---

## 📁 Directory Structure

```text
client/
├── public/                     # Static assets (favicons, public images)
├── src/
│   ├── assets/                 # App images (hero.png, logos)
│   ├── components/             # Reusable UI Components
│   │   ├── ChatBox.jsx         # Live room chatbox component with auto-scroll
│   │   ├── FriendsDropdown.jsx # Friend list, requests, presence & in-app invites
│   │   ├── Navbar.jsx          # Navigation bar with user badge & friend menu trigger
│   │   ├── PickUsernameModal.jsx # Initial username setup modal
│   │   ├── PlayerMenu.jsx      # Contextual player menu (View Profile, Add Friend)
│   │   ├── PublicProfileModal.jsx # Public profile stats & achievement modal
│   │   └── Toast.jsx           # Global notification toast context
│   ├── pages/                  # Main Application Views
│   │   ├── Home.jsx            # Landing hero view
│   │   ├── Login.jsx           # Account login view
│   │   ├── Register.jsx        # Account registration view
│   │   ├── VerifyOTP.jsx       # 6-digit OTP verification view
│   │   ├── Lobby.jsx           # Dashboard, room creation/joining & waiting lobby
│   │   ├── QuizRoom.jsx        # Live match engine, countdown, reveal & victory screen
│   │   └── Profile.jsx         # User stats, XP progress & paginated match history
│   ├── utils/                  # Helper utilities (audio playback)
│   ├── App.css                 # Custom glassmorphism & Tailwind utilities
│   ├── App.jsx                 # App routing & context providers
│   ├── config.js               # Centralized API Base URL config
│   ├── index.css               # Tailwind directives & base styles
│   ├── main.jsx                # React DOM entry point
│   └── socket.js               # Centralized Socket.io client instance
├── index.html                  # HTML template
├── eslint.config.js            # ESLint 10 flat configuration
├── vite.config.js              # Vite bundler configuration
└── package.json
```

---

## ✨ Component & Page Breakdown

### **1. Dashboard & Waiting Lobby (`Lobby.jsx`)**
- **Dashboard View:** Allows users to host a game or join via a 6-character room code.
- **Game Mode Selection:**
  - **Standard Mode:** Select from predefined single-category trivia quizzes.
  - **Battle Royale Mode:** Enforces selecting **exactly 3 categories** (or "🎲 Surprise Me") to create a dynamic 15-question mashup quiz.
- **Waiting Room UI:** Aligning 2-row grid featuring Room Code, Live Chatbox, Player List (with **HOST** badge), and Room Settings.
- **Host Migration:** Automatically updates `isHost` state when leadership migrates to the next player upon host departure.

### **2. Live Match Engine & Mode-Aware Victory Screen (`QuizRoom.jsx`)**
- **Question Phase:** Synchronized 10-second countdown timer, question text, dynamic round counter (`Question X of Y`), short match indicators, lives indicators (Battle Royale), option choices, or fill-in-the-blank input.
- **Reveal Phase:** Shows correct answer highlights, point gains (`+XP`), and streak multipliers.
- **Scores Phase:** Live leaderboard ranking with real-time score updates.
- **Mode-Aware Game Over View:**
  - **Standard Mode:** Classic #1 score champion podium.
  - **Battle Royale Mode:** Features a dedicated **⚔️ Winner / Survivor Spotlight** banner, rank #1 survivor highlight, and explicit `❤️ X lives` (green) or `💀 Eliminated` (red faded) row badges.
  - **Rematch Engine:** Interactive ready-up panel (`readyMap`) allowing players to vote for a rematch. When all players are ready, the host automatically triggers a clean room reset.

### **3. Real-Time Features & Components**
- **`ChatBox.jsx`:** Real-time WebSocket messaging scoped to room codes with per-socket rate limiting.
- **`FriendsDropdown.jsx`:** Real-time online/offline status tracking, incoming friend requests, and direct room invite dispatching.
- **`Toast.jsx`:** Global toast notifications for room events, copy actions, and error messages.

---

## 🛠️ Available Scripts

In the `client` directory, you can run:

- `npm run dev` — Starts local Vite development server (defaults to `http://localhost:5173`)
- `npm run build` — Builds production-ready static assets to the `dist/` directory
- `npm run lint` — Runs ESLint checks across all `.js` and `.jsx` files
- `npm run preview` — Previews the production build locally

---

## ⚙️ Environment Variables Setup

Create a `.env` file in the `client/` directory (see `.env.example`):

```env
VITE_API_BASE_URL=http://localhost:5005
```
