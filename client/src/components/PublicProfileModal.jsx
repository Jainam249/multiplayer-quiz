import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config';

const PublicProfileModal = ({ userId, token, onClose }) => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const config = { headers: { Authorization: `Bearer ${token}` } };
        const res = await axios.get(`${API_BASE_URL}/api/users/${userId}/public`, config);
        setProfile(res.data);
        setLoading(false);
      } catch (err) {
        console.error(err);
        setLoading(false);
      }
    };
    fetchProfile();
  }, [userId, token]);

  if (loading) return null;
  if (!profile) return null;

  const winRate = profile.gamesPlayed > 0 
    ? Math.round((profile.gamesWon / profile.gamesPlayed) * 100) 
    : 0;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fade-in">
      <div className="glass-card w-full max-w-lg bg-white rounded-[3rem] p-8 shadow-2xl relative border-4 border-white transform transition-all">
        
        {/* Close Button */}
        <button 
          onClick={onClose}
          className="absolute top-6 right-6 w-10 h-10 bg-slate-100 hover:bg-rose-100 hover:text-rose-600 text-slate-500 rounded-full font-black text-xl flex items-center justify-center transition-colors"
        >
          ×
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-32 h-32 rounded-full bg-white border-8 border-indigo-100 shadow-xl overflow-hidden mb-4">
            {profile.profilePhoto ? (
              <img src={profile.profilePhoto} alt={profile.name} className="w-full h-full object-cover" />
            ) : (
              <span className="text-5xl font-black text-indigo-300 flex items-center justify-center w-full h-full">{profile.name.charAt(0).toUpperCase()}</span>
            )}
          </div>
          <h2 className="text-3xl font-black text-indigo-900 drop-shadow-sm">{profile.name}</h2>
          <div className="mt-2 inline-block bg-indigo-50 text-indigo-500 font-bold px-3 py-1 rounded-lg text-sm border-2 border-indigo-100">
            Player Profile
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-blue-50 border-2 border-blue-100 rounded-2xl p-4 flex flex-col items-center text-center">
            <span className="text-2xl mb-1">🎮</span>
            <span className="text-xs font-bold text-blue-500 uppercase tracking-wider mb-1">Played</span>
            <span className="text-2xl font-black text-blue-900">{profile.gamesPlayed}</span>
          </div>
          
          <div className="bg-emerald-50 border-2 border-emerald-100 rounded-2xl p-4 flex flex-col items-center text-center">
            <span className="text-2xl mb-1">🏆</span>
            <span className="text-xs font-bold text-emerald-500 uppercase tracking-wider mb-1">Won</span>
            <span className="text-2xl font-black text-emerald-900">{profile.gamesWon}</span>
          </div>

          <div className="bg-yellow-50 border-2 border-yellow-100 rounded-2xl p-4 flex flex-col items-center text-center">
            <span className="text-2xl mb-1">⭐</span>
            <span className="text-xs font-bold text-yellow-500 uppercase tracking-wider mb-1">Highest Score</span>
            <span className="text-2xl font-black text-yellow-900">{profile.highestScore || 0}</span>
          </div>

          <div className="bg-pink-50 border-2 border-pink-100 rounded-2xl p-4 flex flex-col items-center text-center">
            <span className="text-2xl mb-1">📈</span>
            <span className="text-xs font-bold text-pink-500 uppercase tracking-wider mb-1">Win Rate</span>
            <span className="text-2xl font-black text-pink-900">{winRate}%</span>
          </div>
        </div>

      </div>
    </div>
  );
};

export default PublicProfileModal;
