import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { API_BASE_URL } from '../config';

const Profile = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isEditingPhoto, setIsEditingPhoto] = useState(false);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [activeTab, setActiveTab] = useState('stats'); // 'stats', 'history', 'friends', 'requests'
  const [matches, setMatches] = useState([]);
  const [matchPage, setMatchPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [renameError, setRenameError] = useState('');

  // Awesome predefined avatars from DiceBear
  const predefinedAvatars = [
    'https://api.dicebear.com/9.x/bottts/svg?seed=Felix&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
    'https://api.dicebear.com/9.x/bottts/svg?seed=Aneka&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
    'https://api.dicebear.com/9.x/bottts/svg?seed=Mimi&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
    'https://api.dicebear.com/9.x/bottts/svg?seed=Jack&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
    'https://api.dicebear.com/9.x/bottts/svg?seed=Luna&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
    'https://api.dicebear.com/9.x/bottts/svg?seed=Jasper&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf',
  ];

  const fetchMatches = async (token, page) => {
    setMatchesLoading(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/api/users/matches?page=${page}&limit=5`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setMatches(res.data.matches || []);
      setTotalPages(res.data.totalPages || 1);
      setMatchesLoading(false);
    } catch (err) {
      console.error('Failed to load match history', err);
      setMatchesLoading(false);
    }
  };

  const fetchProfile = async (token) => {
    try {
      const res = await axios.get(`${API_BASE_URL}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setProfile(res.data);
      setPhotoUrlInput(res.data.profilePhoto || '');
      setLoading(false);
    } catch (err) {
      setError('Failed to load profile data');
      setLoading(false);
    }
  };

  useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem('user'));
    if (!storedUser) {
      navigate('/login');
      return;
    }
    setUser(storedUser);
    fetchProfile(storedUser.token);
  }, [navigate]);

  useEffect(() => {
    if (user && activeTab === 'history') {
      fetchMatches(user.token, matchPage);
    }
  }, [activeTab, matchPage, user]);

  const updateProfilePhoto = async (newUrl) => {
    try {
      const res = await axios.put(`${API_BASE_URL}/api/auth/profile`, 
        { profilePhoto: newUrl },
        { headers: { Authorization: `Bearer ${user.token}` } }
      );
      setProfile(res.data);
      setIsEditingPhoto(false);
    } catch (err) {
      setError('Failed to update profile photo');
    }
  };

  const handleRename = async (e) => {
    e.preventDefault();
    setRenameError('');
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const res = await axios.put(`${API_BASE_URL}/api/users/username`, { username: newUsername }, config);
      
      setProfile(prev => ({ 
        ...prev, 
        username: res.data.username, 
        uniqueCode: res.data.uniqueCode, 
        renamesLeft: res.data.renamesLeft 
      }));
      
      const updatedUser = { 
        ...user, 
        username: res.data.username, 
        uniqueCode: res.data.uniqueCode, 
        renamesLeft: res.data.renamesLeft 
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setShowRenameModal(false);
    } catch (err) {
      setRenameError(err.response?.data?.message || 'Error updating username');
    }
  };

  const handleAcceptRequest = async (id) => {
    try {
      await axios.post(`${API_BASE_URL}/api/users/${id}/accept-request`, {}, {
        headers: { Authorization: `Bearer ${user.token}` }
      });
      fetchProfile(user.token);
    } catch (err) {
      setError('Failed to accept request');
    }
  };

  const handleDeclineRequest = async (id) => {
    try {
      await axios.post(`${API_BASE_URL}/api/users/${id}/decline-request`, {}, {
        headers: { Authorization: `Bearer ${user.token}` }
      });
      fetchProfile(user.token);
    } catch (err) {
      setError('Failed to decline request');
    }
  };

  const handleRemoveFriend = async (id) => {
    try {
      await axios.delete(`${API_BASE_URL}/api/users/${id}/friend`, {
        headers: { Authorization: `Bearer ${user.token}` }
      });
      fetchProfile(user.token);
    } catch (err) {
      setError('Failed to remove friend');
    }
  };

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-gradient-to-br from-indigo-100 to-purple-100">
        <div className="w-16 h-16 border-8 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-gradient-to-br from-indigo-100 to-purple-100 p-4">
        <div className="glass-card p-8 rounded-3xl max-w-md w-full text-center shadow-xl border-4 border-white">
          <h2 className="text-2xl font-black text-slate-800 mb-2">Unable to load profile</h2>
          <p className="text-slate-600 font-medium mb-6">{error || 'Please log in again to continue.'}</p>
          <div className="flex gap-3 justify-center">
            <button onClick={() => navigate('/lobby')} className="btn-secondary px-5 py-2.5">Back to Lobby</button>
            <button onClick={() => { localStorage.removeItem('user'); navigate('/login'); }} className="btn-primary px-5 py-2.5">Log In</button>
          </div>
        </div>
      </div>
    );
  }

  const winRate = profile.gamesPlayed > 0 
    ? Math.round((profile.gamesWon / profile.gamesPlayed) * 100) 
    : 0;

  // Progression Calcs
  const currentLevel = profile.level || 1;
  const currentXp = profile.xp || 0;
  const xpForCurrent = 100 * Math.pow(currentLevel - 1, 2);
  const xpForNext = 100 * Math.pow(currentLevel, 2);
  const xpProgress = currentXp - xpForCurrent;
  const xpRequired = xpForNext - xpForCurrent;
  const progressPercent = Math.min(100, Math.max(0, (xpProgress / xpRequired) * 100));

  const ALL_ACHIEVEMENTS = [
    { id: 'FIRST_GAME', icon: '🎮', name: 'First Match', desc: 'Play your first match' },
    { id: 'VETERAN', icon: '🎖️', name: 'Veteran', desc: 'Play 10 matches' },
    { id: 'FIRST_WIN', icon: '👑', name: 'First Victory', desc: 'Win your first match' },
    { id: 'CHAMPION', icon: '🏆', name: 'Champion', desc: 'Win 5 matches' },
    { id: 'STREAK_MASTER', icon: '🔥', name: 'Streak Master', desc: 'Achieve a 5x streak' },
    { id: 'SPEED_DEMON', icon: '⚡', name: 'Speed Demon', desc: 'Answer under 2 seconds' },
    { id: 'FLAWLESS', icon: '🎯', name: 'Flawless', desc: '100% accuracy in a match' },
    { id: 'HIGH_ROLLER', icon: '💎', name: 'High Roller', desc: 'Score 1000+ points in one match' }
  ];

  return (
    <div className="min-h-[calc(100vh-64px)] py-12 px-4 bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100 flex justify-center">
      <div className="max-w-4xl w-full flex flex-col gap-8">
        
        {/* Navigation */}
        <div className="flex animate-fade-in-up">
          <button 
            onClick={() => navigate('/lobby')}
            className="flex items-center gap-2 text-indigo-600 hover:text-pink-600 font-black text-xl transition-colors bg-white/60 backdrop-blur-sm px-6 py-3 rounded-2xl shadow-sm hover:shadow-md border-2 border-indigo-100 hover:border-pink-200"
          >
            ← Back to Dashboard
          </button>
        </div>

        {/* Header Section */}
        <div className="glass-card p-10 rounded-[3rem] shadow-2xl flex flex-col md:flex-row items-center gap-8 border-4 border-white animate-fade-in-up">
          
          {/* Avatar Section */}
          <div className="relative group">
            <div className="w-48 h-48 rounded-full bg-white border-8 border-indigo-200 shadow-xl overflow-hidden flex items-center justify-center">
              {profile.profilePhoto ? (
                <img src={profile.profilePhoto} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <span className="text-6xl font-black text-indigo-300">{profile.name.charAt(0).toUpperCase()}</span>
              )}
            </div>
            <button 
              onClick={() => setIsEditingPhoto(!isEditingPhoto)}
              className="absolute bottom-2 right-2 bg-pink-500 hover:bg-pink-600 text-white p-3 rounded-full shadow-lg transform transition-transform hover:scale-110 active:scale-95"
            >
              ✏️
            </button>
          </div>

          {/* User Info */}
          <div className="flex-1 text-center md:text-left">
            <div className="flex flex-col md:flex-row items-center gap-4 mb-2">
              <h1 className="text-5xl font-black text-indigo-900 drop-shadow-sm">{profile.name}</h1>
              {profile.uniqueCode && (
                <div className="flex items-center gap-2 bg-indigo-50 border-2 border-indigo-200 px-4 py-2 rounded-2xl shadow-sm">
                  <span className="font-bold text-indigo-500 text-lg">@{profile.username}</span>
                  <span className="bg-indigo-200 text-indigo-700 font-black px-2 py-1 rounded-lg text-sm">{profile.uniqueCode}</span>
                  <button 
                    onClick={() => navigator.clipboard.writeText(profile.uniqueCode)}
                    className="text-indigo-400 hover:text-indigo-600 transition-colors"
                    title="Copy Code"
                  >
                    📋
                  </button>
                </div>
              )}
            </div>
            <p className="text-xl font-bold text-slate-500 uppercase tracking-widest mb-4">{profile.email}</p>
            
            <div className="flex flex-wrap items-center gap-4 justify-center md:justify-start">
              <div className="inline-block bg-indigo-100 text-indigo-800 font-black px-4 py-2 rounded-xl border-2 border-indigo-200 shadow-sm">
                Joined {new Date(profile.createdAt).toLocaleDateString()}
              </div>
              
              {profile.renamesLeft > 0 && (
                <button 
                  onClick={() => {setNewUsername(profile.username || ''); setShowRenameModal(true);}}
                  className="bg-pink-100 hover:bg-pink-200 text-pink-700 font-black px-4 py-2 rounded-xl border-2 border-pink-200 transition-colors shadow-sm flex items-center gap-2"
                >
                  ✏️ Rename ({profile.renamesLeft} left)
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Edit Photo Section */}
        {isEditingPhoto && (
          <div className="glass-card p-8 rounded-3xl shadow-xl border-4 border-white animate-fade-in-up">
            <h3 className="text-2xl font-black text-slate-800 mb-6">Choose an Avatar</h3>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-4 mb-6">
              {predefinedAvatars.map((url, idx) => (
                <button 
                  key={idx}
                  onClick={() => updateProfilePhoto(url)}
                  className={`rounded-2xl border-4 overflow-hidden transform transition-transform hover:scale-105 hover:shadow-lg ${profile.profilePhoto === url ? 'border-pink-500 scale-105 shadow-xl' : 'border-transparent'}`}
                >
                  <img src={url} alt={`Avatar ${idx}`} className="w-full h-full object-cover bg-white" />
                </button>
              ))}
            </div>
            <div className="flex items-center gap-4">
              <span className="font-bold text-slate-400 uppercase">OR PASTE URL:</span>
              <input 
                type="text" 
                value={photoUrlInput}
                onChange={(e) => setPhotoUrlInput(e.target.value)}
                placeholder="https://..."
                className="flex-1 px-4 py-3 rounded-xl border-2 border-slate-200 text-slate-900 bg-white focus:outline-none focus:border-indigo-500 font-medium"
              />
              <button 
                onClick={() => updateProfilePhoto(photoUrlInput)}
                className="btn-primary py-3"
              >
                Save
              </button>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap bg-white/50 backdrop-blur-md p-2 rounded-3xl shadow-sm border-2 border-white gap-2 animate-fade-in-up">
          <button 
            onClick={() => setActiveTab('stats')}
            className={`flex-1 min-w-[120px] py-3 rounded-2xl font-black text-lg transition-colors ${activeTab === 'stats' ? 'bg-indigo-500 text-white shadow-md' : 'text-indigo-500 hover:bg-white/50'}`}
          >
            📊 My Stats
          </button>
          <button 
            onClick={() => setActiveTab('history')}
            className={`flex-1 min-w-[150px] py-3 rounded-2xl font-black text-lg transition-colors ${activeTab === 'history' ? 'bg-purple-500 text-white shadow-md' : 'text-purple-600 hover:bg-white/50'}`}
          >
            📜 Match History
          </button>
          <button 
            onClick={() => setActiveTab('friends')}
            className={`flex-1 min-w-[120px] py-3 rounded-2xl font-black text-lg transition-colors ${activeTab === 'friends' ? 'bg-pink-500 text-white shadow-md' : 'text-pink-500 hover:bg-white/50'}`}
          >
            👥 Friends ({profile.friends?.length || 0})
          </button>
          <button 
            onClick={() => setActiveTab('requests')}
            className={`flex-1 min-w-[120px] py-3 rounded-2xl font-black text-lg transition-colors relative ${activeTab === 'requests' ? 'bg-yellow-500 text-white shadow-md' : 'text-yellow-600 hover:bg-white/50'}`}
          >
            🔔 Requests
            {(profile.friendRequests?.length > 0) && (
              <span className="absolute top-2 right-2 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
              </span>
            )}
          </button>
        </div>

        {/* Tab Content */}
        <div className="animate-fade-in-up">
          {activeTab === 'history' && (
            <div className="glass-card p-8 rounded-3xl shadow-xl border-4 border-white flex flex-col gap-6">
              <h3 className="text-3xl font-black text-slate-800 mb-2">Match History</h3>
              {matchesLoading ? (
                <div className="flex justify-center py-10">
                  <div className="w-12 h-12 border-8 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : matches.length === 0 ? (
                <div className="text-center py-10 bg-white/50 rounded-2xl border-2 border-dashed border-slate-300">
                  <span className="text-4xl mb-4 block">⚔️</span>
                  <p className="text-xl font-bold text-slate-500">No matches played yet.</p>
                  <p className="text-slate-400">Host or join a room to get started!</p>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {matches.map(match => {
                    const myEntry = match.players.find(p => p.user === profile._id);
                    const winner = match.players.find(p => p.isWinner);
                    const otherPlayers = match.players.filter(p => p.user !== profile._id);
                    
                    return (
                      <div key={match._id} className="bg-white p-6 rounded-2xl border-2 border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <span className={`text-xs font-black px-2 py-1 rounded-lg uppercase ${match.gameMode === 'battle_royale' ? 'bg-pink-100 text-pink-700' : 'bg-indigo-100 text-indigo-700'}`}>
                              {match.gameMode === 'battle_royale' ? 'Battle Royale' : 'Standard'}
                            </span>
                            <span className="text-slate-400 font-bold text-xs">{new Date(match.playedAt).toLocaleDateString()}</span>
                          </div>
                          <h4 className="font-black text-xl text-slate-800 mb-1">{match.quizTitle}</h4>
                          <p className="text-sm font-bold text-slate-400 truncate">
                            {otherPlayers.length > 0 ? `Played with: ${otherPlayers.map(p => p.name).join(', ')}` : 'Singleplayer practice'}
                          </p>
                        </div>

                        <div className="flex items-center gap-6">
                          <div className="text-right">
                            <p className="text-xs font-bold text-slate-400 uppercase">Your Score</p>
                            <p className="text-2xl font-black text-slate-800">{myEntry ? myEntry.score : 0} pts</p>
                          </div>
                          <div className="text-right border-l-2 border-slate-100 pl-6">
                            <p className="text-xs font-bold text-slate-400 uppercase">Winner</p>
                            <p className="font-black text-lg text-emerald-600 truncate max-w-[120px]">
                              {winner ? (winner.user === profile._id ? 'You 👑' : winner.name) : 'No Winner'}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {totalPages > 1 && (
                    <div className="flex justify-between items-center mt-6">
                      <button 
                        disabled={matchPage === 1 || matchesLoading}
                        onClick={() => setMatchPage(prev => prev - 1)}
                        className="bg-indigo-100 hover:bg-indigo-200 disabled:opacity-50 text-indigo-700 font-bold px-4 py-2 rounded-xl transition-colors border-2 border-indigo-200"
                      >
                        ← Previous
                      </button>
                      <span className="font-bold text-slate-500">
                        Page {matchPage} of {totalPages}
                      </span>
                      <button 
                        disabled={matchPage === totalPages || matchesLoading}
                        onClick={() => setMatchPage(prev => prev + 1)}
                        className="bg-indigo-100 hover:bg-indigo-200 disabled:opacity-50 text-indigo-700 font-bold px-4 py-2 rounded-xl transition-colors border-2 border-indigo-200"
                      >
                        Next →
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {activeTab === 'stats' && (
            <div className="flex flex-col gap-6">
              
              {/* Level & XP Bar */}
              <div className="glass-card p-8 rounded-[3rem] shadow-xl border-4 border-white flex flex-col gap-4">
                <div className="flex justify-between items-end">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 bg-gradient-to-br from-yellow-400 to-orange-500 rounded-2xl flex items-center justify-center shadow-lg border-2 border-white transform -rotate-6">
                      <span className="text-3xl font-black text-white">{currentLevel}</span>
                    </div>
                    <div>
                      <h3 className="text-2xl font-black text-slate-800">Level {currentLevel}</h3>
                      <p className="font-bold text-slate-400">{currentXp} Total XP</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-indigo-500">{xpProgress}</span>
                    <span className="font-bold text-slate-400"> / {xpRequired} XP</span>
                  </div>
                </div>
                
                <div className="w-full bg-slate-100 rounded-full h-8 border-4 border-white shadow-inner p-1 relative overflow-hidden">
                  <div className="bg-gradient-to-r from-indigo-500 to-purple-500 h-full rounded-full transition-all duration-1000 shadow-md" style={{ width: `${progressPercent}%` }}></div>
                </div>
              </div>

              {/* Advanced Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div className="glass-card p-6 rounded-3xl shadow-md border-2 border-white flex flex-col items-center text-center">
                  <span className="text-3xl mb-2">🎮</span>
                  <p className="text-xs font-bold text-slate-400 uppercase">Played</p>
                  <h2 className="text-2xl font-black text-slate-800">{profile.gamesPlayed}</h2>
                </div>
                <div className="glass-card p-6 rounded-3xl shadow-md border-2 border-white flex flex-col items-center text-center">
                  <span className="text-3xl mb-2">🏆</span>
                  <p className="text-xs font-bold text-slate-400 uppercase">Won</p>
                  <h2 className="text-2xl font-black text-slate-800">{profile.gamesWon}</h2>
                </div>
                <div className="glass-card p-6 rounded-3xl shadow-md border-2 border-white flex flex-col items-center text-center">
                  <span className="text-3xl mb-2">📈</span>
                  <p className="text-xs font-bold text-slate-400 uppercase">Win Rate</p>
                  <h2 className="text-2xl font-black text-pink-500">{winRate}%</h2>
                </div>
                <div className="glass-card p-6 rounded-3xl shadow-md border-2 border-white flex flex-col items-center text-center">
                  <span className="text-3xl mb-2">⭐</span>
                  <p className="text-xs font-bold text-slate-400 uppercase">Highest Score</p>
                  <h2 className="text-2xl font-black text-yellow-500">{profile.highestScore || 0}</h2>
                </div>
                <div className="glass-card p-6 rounded-3xl shadow-md border-2 border-white flex flex-col items-center text-center">
                  <span className="text-3xl mb-2">🔥</span>
                  <p className="text-xs font-bold text-slate-400 uppercase">Best Streak</p>
                  <h2 className="text-2xl font-black text-orange-500">{profile.longestStreak || 0}</h2>
                </div>
                <div className="glass-card p-6 rounded-3xl shadow-md border-2 border-white flex flex-col items-center text-center">
                  <span className="text-3xl mb-2">⚡</span>
                  <p className="text-xs font-bold text-slate-400 uppercase">Fastest</p>
                  <h2 className="text-2xl font-black text-blue-500">{profile.fastestAnswer ? `${profile.fastestAnswer}s` : '--'}</h2>
                </div>
              </div>

              {/* Achievements Grid */}
              <div className="glass-card p-8 rounded-[3rem] shadow-xl border-4 border-white">
                <h3 className="text-2xl font-black text-slate-800 mb-6 flex items-center gap-3">
                  🎖️ Badges
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
                  {ALL_ACHIEVEMENTS.map(ach => {
                    const isUnlocked = profile.achievements?.includes(ach.id);
                    return (
                      <div 
                        key={ach.id} 
                        className={`p-4 rounded-2xl border-4 flex flex-col items-center text-center transition-all ${isUnlocked ? 'bg-yellow-50 border-yellow-300 shadow-md transform hover:scale-105' : 'bg-slate-50 border-slate-200 opacity-60 grayscale'}`}
                      >
                        <span className="text-4xl mb-2 drop-shadow-sm">{isUnlocked ? ach.icon : '🔒'}</span>
                        <h4 className={`font-black text-sm leading-tight mb-1 ${isUnlocked ? 'text-yellow-700' : 'text-slate-500'}`}>{ach.name}</h4>
                        <p className="text-[10px] font-bold text-slate-400 leading-tight">{ach.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>
          )}

          {activeTab === 'friends' && (
            <div className="glass-card p-8 rounded-3xl shadow-xl border-4 border-white">
              <h3 className="text-3xl font-black text-slate-800 mb-6">Your Friends</h3>
              {profile.friends?.length === 0 ? (
                <div className="text-center py-10 bg-white/50 rounded-2xl border-2 border-dashed border-slate-300">
                  <span className="text-4xl mb-4 block">😢</span>
                  <p className="text-xl font-bold text-slate-500">You don't have any friends yet.</p>
                  <p className="text-slate-400">Join a game to meet people!</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {profile.friends.map(friend => (
                    <div key={friend._id} className="bg-white p-4 rounded-2xl border-2 border-slate-100 flex items-center gap-4 shadow-sm hover:shadow-md transition-shadow">
                      <div className="w-16 h-16 rounded-full overflow-hidden bg-slate-100 border-4 border-indigo-50">
                        {friend.profilePhoto ? <img src={friend.profilePhoto} alt={friend.name} className="w-full h-full object-cover" /> : <span className="flex items-center justify-center w-full h-full text-xl font-black text-indigo-300">{friend.name.charAt(0)}</span>}
                      </div>
                      <div className="flex-1 truncate">
                        <h4 className="font-black text-xl text-slate-700 truncate">{friend.name}</h4>
                      </div>
                      <button 
                        onClick={() => handleRemoveFriend(friend._id)}
                        className="bg-rose-50 hover:bg-rose-500 text-rose-500 hover:text-white px-4 py-2 rounded-xl font-bold transition-colors"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'requests' && (
            <div className="glass-card p-8 rounded-3xl shadow-xl border-4 border-white">
              <h3 className="text-3xl font-black text-slate-800 mb-6">Pending Requests</h3>
              {profile.friendRequests?.length === 0 ? (
                <div className="text-center py-10 bg-white/50 rounded-2xl border-2 border-dashed border-slate-300">
                  <span className="text-4xl mb-4 block">👻</span>
                  <p className="text-xl font-bold text-slate-500">No pending requests.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {profile.friendRequests.map(req => (
                    <div key={req._id} className="bg-white p-4 rounded-2xl border-2 border-slate-100 flex items-center gap-4 shadow-sm">
                      <div className="w-16 h-16 rounded-full overflow-hidden bg-slate-100 border-4 border-indigo-50">
                        {req.profilePhoto ? <img src={req.profilePhoto} alt={req.name} className="w-full h-full object-cover" /> : <span className="flex items-center justify-center w-full h-full text-xl font-black text-indigo-300">{req.name.charAt(0)}</span>}
                      </div>
                      <div className="flex-1 truncate">
                        <h4 className="font-black text-xl text-slate-700 truncate">{req.name}</h4>
                        <p className="text-sm font-bold text-slate-400">wants to be your friend!</p>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => handleAcceptRequest(req._id)}
                          className="bg-emerald-50 hover:bg-emerald-500 text-emerald-600 hover:text-white px-4 py-2 rounded-xl font-bold transition-colors"
                        >
                          Accept
                        </button>
                        <button 
                          onClick={() => handleDeclineRequest(req._id)}
                          className="bg-slate-100 hover:bg-slate-500 text-slate-500 hover:text-white px-4 py-2 rounded-xl font-bold transition-colors"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {error && (
          <div className="bg-red-100 border-2 border-red-400 text-red-700 font-bold rounded-xl p-4 text-center shadow-sm">
            {error}
          </div>
        )}
      </div>

      {/* Rename Modal */}
      {showRenameModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl border-4 border-indigo-100 animate-fade-in-up relative">
            <button onClick={() => setShowRenameModal(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 text-xl font-bold">✕</button>
            <h3 className="text-2xl font-black text-indigo-900 mb-4">Change Username</h3>
            <p className="text-slate-500 font-medium mb-6 text-sm">You have {profile.renamesLeft} rename(s) left. Choose wisely!</p>
            {renameError && <div className="bg-red-100 text-red-700 p-3 rounded-xl mb-4 font-bold text-sm text-center">{renameError}</div>}
            <form onSubmit={handleRename} className="flex flex-col gap-4">
              <div>
                <input 
                  type="text" 
                  value={newUsername}
                  onChange={(e) => {setNewUsername(e.target.value.trim()); setRenameError('');}}
                  className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 font-bold text-slate-900"
                  placeholder="New Username"
                />
              </div>
              <button type="submit" className="btn-primary w-full text-lg py-3">Update Username</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Profile;
