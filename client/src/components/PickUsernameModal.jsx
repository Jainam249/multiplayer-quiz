import React, { useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config';

const PickUsernameModal = () => {
  const user = JSON.parse(localStorage.getItem('user'));
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');

  const handleLogout = async () => {
    try {
      await axios.post(`${API_BASE_URL}/api/auth/logout`);
    } catch {
      // Ignore logout network errors when clearing stale local session
    }
    localStorage.removeItem('user');
    localStorage.removeItem('currentRoomCode');
    window.location.href = '/login';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const res = await axios.put(`${API_BASE_URL}/api/users/username`, { username }, config);
      
      const updatedUser = { 
        ...user, 
        username: res.data.username, 
        uniqueCode: res.data.uniqueCode, 
        renamesLeft: res.data.renamesLeft 
      };
      
      localStorage.setItem('user', JSON.stringify(updatedUser));
      window.location.reload();
    } catch (err) {
      if (err.response?.status === 401) {
        await handleLogout();
        return;
      }
      setError(err.response?.data?.message || 'Error updating username');
    }
  };

  if (!user || user.username) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl border-4 border-indigo-100 animate-fade-in-up">
        <div className="text-center mb-6">
          <div className="w-20 h-20 bg-indigo-100 text-indigo-500 rounded-full flex items-center justify-center text-4xl mx-auto mb-4">🏷️</div>
          <h2 className="text-3xl font-black text-slate-800">Pick a Username</h2>
          <p className="text-slate-500 font-medium mt-2">Welcome back! We've introduced usernames. Please pick a unique username to continue.</p>
        </div>
        
        {error && <div className="bg-red-100 text-red-700 p-3 rounded-xl mb-4 font-bold text-sm text-center">{error}</div>}
        
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="block text-slate-700 font-bold mb-2">Username (4-12 chars)</label>
            <input 
              type="text" 
              value={username}
              onChange={(e) => {setUsername(e.target.value.trim()); setError('');}}
              className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 font-bold text-slate-900"
              placeholder="e.g. quiz_king"
            />
          </div>
          <button type="submit" className="btn-primary w-full text-lg py-3">Claim Username</button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2 text-sm font-bold text-slate-500 hover:text-rose-600 transition-colors"
          >
            Log Out
          </button>
        </form>
      </div>
    </div>
  );
};

export default PickUsernameModal;
