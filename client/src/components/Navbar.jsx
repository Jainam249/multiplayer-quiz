import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { API_BASE_URL } from '../config';
import FriendsDropdown from './FriendsDropdown';
import { socket } from '../socket';

const Navbar = () => {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem('user'));

  const [invite, setInvite] = useState(null);

  useEffect(() => {
    if (user) {
      socket.auth = { token: user.token };
      socket.connect();
      
      const handleConnect = () => {
        socket.emit('user-online');
      };

      const handleInvite = (data) => {
        setInvite(data);
        // Auto-hide after 15 seconds
        setTimeout(() => setInvite(null), 15000);
      };

      socket.on('connect', handleConnect);
      socket.on('room-invite', handleInvite);

      // If already connected when this component mounts/updates
      if (socket.connected) {
        socket.emit('user-online');
      }

      return () => {
        socket.off('connect', handleConnect);
        socket.off('room-invite', handleInvite);
      };
    }
  }, [user]);

  const handleLogout = async () => {
    try {
      await axios.post(`${API_BASE_URL}/api/auth/logout`);
    } catch (err) {
      console.error('Logout error:', err);
    }
    localStorage.removeItem('user');
    socket.disconnect();
    navigate('/');
  };
  
  return (
    <>
      <nav className="bg-white/80 backdrop-blur-lg border-b-2 border-slate-100 p-4 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <Link to="/" className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-pink-500 to-indigo-600 tracking-tight transform hover:scale-105 transition-transform">
            QuizParty!
          </Link>
          <div className="flex gap-6 items-center">
            {user ? (
              <>
                <span className="text-slate-500 font-bold">Hi, <span className="text-indigo-600 font-black text-lg">{user.name}</span>! 👋</span>
                <FriendsDropdown user={user} />
                <Link to="/profile" className="text-indigo-500 font-black hover:text-pink-500 transition-colors">
                  My Profile
                </Link>
                <button 
                  onClick={handleLogout}
                  className="bg-slate-100 hover:bg-rose-100 hover:text-rose-600 text-slate-500 px-5 py-2 rounded-xl font-bold transition-colors shadow-sm"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="text-slate-500 hover:text-indigo-600 font-black transition-colors">Log in</Link>
                <Link to="/register" className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-xl font-black transition-all shadow-[0_4px_0_rgb(67,56,202)] hover:shadow-none hover:translate-y-1">Sign Up</Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Global Invite Notification Popup */}
      {invite && (
        <div className="fixed bottom-8 right-8 bg-indigo-600 text-white p-6 rounded-2xl shadow-2xl border-4 border-indigo-400 z-50 transform transition-all flex flex-col gap-3 min-w-[300px]">
          <div className="flex justify-between items-start">
            <h3 className="font-black text-xl">🎮 Room Invite!</h3>
            <button onClick={() => setInvite(null)} className="text-indigo-200 hover:text-white transition-colors">
              ✕
            </button>
          </div>
          <p className="text-indigo-100"><strong className="text-white">{invite.hostName}</strong> invited you to play!</p>
          <div className="flex gap-2 mt-2">
            <button 
              onClick={() => {
                navigate('/lobby', { state: { joinRoomCode: invite.roomCode } });
                setInvite(null);
              }}
              className="flex-1 bg-white text-indigo-600 font-black py-2 rounded-xl hover:bg-indigo-50 transition-colors"
            >
              Join Room
            </button>
            <button 
              onClick={() => setInvite(null)}
              className="flex-1 bg-indigo-700 text-white font-bold py-2 rounded-xl hover:bg-indigo-800 transition-colors"
            >
              Decline
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default Navbar;
