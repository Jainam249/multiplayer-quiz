import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import VerifyOTP from './pages/VerifyOTP';
import Lobby from './pages/Lobby';
import QuizRoom from './pages/QuizRoom';
import Profile from './pages/Profile';
import Navbar from './components/Navbar';
import PickUsernameModal from './components/PickUsernameModal';
import { ToastProvider } from './components/Toast';

function App() {
  return (
    <ToastProvider>
      <Router>
        <div className="min-h-screen bg-gray-900 text-white">
          <Navbar />
          <PickUsernameModal />
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/verify-otp" element={<VerifyOTP />} />
            <Route path="/lobby" element={<Lobby />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/room/:roomCode" element={<QuizRoom />} />
          </Routes>
        </div>
      </Router>
    </ToastProvider>
  );
}

export default App;
