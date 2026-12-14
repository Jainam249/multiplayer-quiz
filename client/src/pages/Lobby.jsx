import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { socket } from '../socket';
import { API_BASE_URL } from '../config';
import ChatBox from '../components/ChatBox';
import PlayerMenu from '../components/PlayerMenu';
import PublicProfileModal from '../components/PublicProfileModal';
import { useToast } from '../components/Toast';

const Lobby = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [user, setUser] = useState(null);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [currentRoom, setCurrentRoom] = useState(null);
  const [players, setPlayers] = useState([]);
  const [error, setError] = useState('');
  const [isHost, setIsHost] = useState(false);
  const [availableQuizzes, setAvailableQuizzes] = useState([]);
  const [selectedQuizId, setSelectedQuizId] = useState('');
  const [menuTarget, setMenuTarget] = useState(null);
  const [profileTarget, setProfileTarget] = useState(null);

  useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem('user'));
    if (!storedUser) {
      navigate('/login');
      return;
    }
    setUser(storedUser);
    
    // Socket Event Listeners
    socket.on('player-joined', (data) => {
      if (data.user) {
        setPlayers((prev) => {
          if(!prev.find(p => p.userId === data.user._id)) {
            return [...prev, { userId: data.user._id, name: data.user.name, score: 0 }];
          }
          return prev;
        });
      }
    });

    socket.on('room-updated', (data) => {
      if (data.players) setPlayers(data.players);
      setCurrentRoom(prev => prev ? { ...prev, ...data } : data);
      const storedUser = JSON.parse(localStorage.getItem('user'));
      if (data.hostId && storedUser) {
        setIsHost(data.hostId === storedUser._id);
      }
    });

    socket.on('quiz-started', (data) => {
      const roomCode = data?.roomCode || localStorage.getItem('currentRoomCode');
      if (roomCode) navigate(`/room/${roomCode}`);
    });

    socket.on('host-left', () => {
      showToast('The room was closed.', 'info');
      setCurrentRoom(null);
      setPlayers([]);
      setIsHost(false);
      localStorage.removeItem('currentRoomCode');
    });

    return () => {
      socket.off('player-joined');
      socket.off('room-updated');
      socket.off('quiz-started');
      socket.off('host-left');
    };
  }, [navigate]);

  // Fetch predefined quizzes for the dashboard
  useEffect(() => {
    if (user) {
      axios.get(`${API_BASE_URL}/api/quizzes`)
        .then(res => {
          const filtered = res.data.filter(q => q.category !== 'Mashup');
          setAvailableQuizzes(filtered);
          if (filtered.length > 0) setSelectedQuizId(filtered[0]._id);
        })
        .catch(err => console.error('Failed to load quizzes', err));
    }
  }, [user]);

  const [gameMode, setGameMode] = useState('standard');
  const [selectedCategories, setSelectedCategories] = useState([]);

  // Sync selected categories when currentRoom is loaded/updated
  useEffect(() => {
    if (currentRoom && currentRoom.gameMode === 'battle_royale' && currentRoom.quizId?.title) {
      const title = currentRoom.quizId.title;
      if (title.includes('Random Mashup')) {
        setSelectedCategories(['Random']);
      } else {
        const cats = title.replace('Battle Royale: ', '').split(', ');
        setSelectedCategories(cats);
      }
    }
  }, [currentRoom]);

  // Extract unique categories for Battle Royale
  const uniqueCategories = [...new Set(availableQuizzes.map(q => q.category))];

  const handleCreateRoom = async () => {
    try {
      let payload = { gameMode };
      if (gameMode === 'standard') {
        const targetQuizId = selectedQuizId || (availableQuizzes.length > 0 ? availableQuizzes[0]._id : null);
        if (!targetQuizId) return setError('Please select a quiz to host');
        const chosen = availableQuizzes.find(q => q._id === targetQuizId);
        if (chosen && (!chosen.questions || chosen.questions.length === 0)) {
          return setError('Selected quiz contains no questions. Please pick another topic.');
        }
        payload.quizId = targetQuizId;
      } else {
        if (!selectedCategories.includes('Random') && selectedCategories.length !== 3) {
          return setError('Battle Royale requires selecting 3 categories or "Random"');
        }
        payload.categories = selectedCategories;
      }
      
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const res = await axios.post(`${API_BASE_URL}/api/rooms/create`, payload, config);
      
      setCurrentRoom(res.data);
      setIsHost(true);
      setPlayers(res.data.players);
      localStorage.setItem('currentRoomCode', res.data.roomCode);
      
      socket.emit('join-room', { roomCode: res.data.roomCode });
    } catch (err) {
      setError(err.response?.data?.message || 'Error creating room');
    }
  };

  const handleCategoryToggle = (cat) => {
    if (cat === 'Random') {
      setSelectedCategories(['Random']);
      return;
    }
    // Remove 'Random' if standard category clicked
    let current = selectedCategories.filter(c => c !== 'Random');
    
    if (current.includes(cat)) {
      setSelectedCategories(current.filter(c => c !== cat));
    } else {
      if (current.length < 3) {
        setSelectedCategories([...current, cat]);
      } else {
        setError('You can select a maximum of 3 categories');
      }
    }
  };

  const location = useLocation();

  // Helper to actually join a room via API
  const joinRoomByCode = async (code) => {
    if (!code) return;
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const res = await axios.post(`${API_BASE_URL}/api/rooms/join`, { roomCode: code }, config);
      
      setCurrentRoom(res.data);
      setIsHost(res.data.hostId === user._id);
      setPlayers(res.data.players);
      localStorage.setItem('currentRoomCode', res.data.roomCode);

      socket.emit('join-room', { roomCode: res.data.roomCode });

      // If the game has already started, jump straight into the action!
      if (res.data.status === 'live') {
        navigate(`/room/${res.data.roomCode}`);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error joining room');
    }
  };

  // Auto-join if navigated here with a joinRoomCode from an invite
  useEffect(() => {
    if (user && location.state?.joinRoomCode) {
      const code = location.state.joinRoomCode;
      // Clear the state in React Router so it doesn't re-trigger on subsequent re-renders
      navigate(location.pathname, { replace: true, state: {} });
      joinRoomByCode(code);
    }
  }, [user, location.state, navigate, location.pathname]);

  const handleJoinRoom = async (e) => {
    e.preventDefault();
    await joinRoomByCode(roomCodeInput);
  };

  const handleStartQuiz = () => {
    socket.emit('start-quiz', currentRoom.roomCode);
  };

  const handleLeaveRoom = async () => {
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      await axios.post(`${API_BASE_URL}/api/rooms/leave`, { roomCode: currentRoom.roomCode }, config);
      
      socket.emit('leave-room', { roomCode: currentRoom.roomCode });
      
      setCurrentRoom(null);
      setPlayers([]);
      setIsHost(false);
      localStorage.removeItem('currentRoomCode');
      window.history.replaceState({}, document.title);
    } catch (err) {
      console.error('Error leaving room', err);
    }
  };

  if (!user) return null;

  // View 1: Select Action
  if (!currentRoom) {
    return (
      <div className="relative min-h-[calc(100vh-64px)] flex flex-col items-center py-12 px-4 bg-gradient-to-br from-sky-100 to-indigo-100">
        <h2 className="text-5xl font-black mb-10 text-indigo-900 drop-shadow-sm">Welcome to your <span className="text-pink-500">Dashboard!</span> 🎉</h2>
        {error && <div className="bg-red-100 border-2 border-red-400 text-red-700 font-bold rounded-xl p-4 mb-6 shadow-sm">{error}</div>}
        
        <div className="flex flex-col md:flex-row gap-8 w-full max-w-4xl">
          <div className="flex-1 glass-card p-8 rounded-3xl flex flex-col items-center transform transition-transform hover:-translate-y-1 hover:shadow-2xl border-4 border-white">
            <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mb-4 text-4xl shadow-inner">👑</div>
            <h3 className="text-3xl font-black mb-2 text-indigo-900">Host a Game</h3>
            <p className="text-slate-600 font-medium text-center mb-6">Select a game mode and invite friends!</p>
            
            <div className="w-full flex bg-indigo-100 p-1 rounded-xl mb-6">
              <button 
                onClick={() => {setGameMode('standard'); setError('');}} 
                className={`flex-1 py-2 font-bold rounded-lg transition-colors ${gameMode === 'standard' ? 'bg-white text-indigo-700 shadow' : 'text-indigo-400 hover:text-indigo-600'}`}
              >
                Standard
              </button>
              <button 
                onClick={() => {setGameMode('battle_royale'); setError('');}} 
                className={`flex-1 py-2 font-bold rounded-lg transition-colors ${gameMode === 'battle_royale' ? 'bg-pink-500 text-white shadow' : 'text-indigo-400 hover:text-indigo-600'}`}
              >
                Battle Royale
              </button>
            </div>
            
            {gameMode === 'standard' ? (
              <div className="w-full mb-8">
                <label className="block text-indigo-800 font-bold text-sm mb-2 uppercase tracking-wide" htmlFor="quizSelect">Choose Quiz Topic</label>
                <select 
                  id="quizSelect"
                  value={selectedQuizId}
                  onChange={(e) => setSelectedQuizId(e.target.value)}
                  className="w-full px-4 py-4 bg-indigo-50 border-2 border-indigo-200 rounded-xl focus:outline-none focus:border-indigo-500 text-indigo-900 font-bold cursor-pointer transition-colors shadow-inner"
                >
                  {availableQuizzes.length === 0 && <option value="">Loading awesome quizzes...</option>}
                  {availableQuizzes.map(q => {
                    const count = q.questions?.length || 0;
                    const roundCount = Math.min(count, 5);
                    const isShort = count > 0 && count < 5;
                    const countLabel = count === 0 ? 'No questions' : `${roundCount} Round${roundCount === 1 ? '' : 's'}${isShort ? ' (Short)' : ''}`;
                    return (
                      <option key={q._id} value={q._id} disabled={count === 0}>
                        {q.category} - {q.title} ({q.difficulty}) • {countLabel}
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : (
              <div className="w-full mb-8">
                <label className="block text-pink-800 font-bold text-sm mb-2 uppercase tracking-wide">Select 3 Categories (Mashup)</label>
                <div className="flex flex-wrap gap-2">
                  <button 
                    onClick={() => handleCategoryToggle('Random')}
                    className={`px-4 py-2 rounded-xl text-sm font-bold border-2 transition-colors ${selectedCategories.includes('Random') ? 'bg-pink-500 text-white border-pink-500 shadow-md' : 'bg-pink-50 text-pink-700 border-pink-200 hover:bg-pink-100'}`}
                  >
                    🎲 Surprise Me (Random)
                  </button>
                  {uniqueCategories.map(cat => (
                    <button 
                      key={cat}
                      onClick={() => handleCategoryToggle(cat)}
                      className={`px-4 py-2 rounded-xl text-sm font-bold border-2 transition-colors ${selectedCategories.includes(cat) ? 'bg-indigo-500 text-white border-indigo-500 shadow-md' : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'}`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button onClick={handleCreateRoom} className="btn-primary w-full mt-auto text-xl">
              Create Room!
            </button>
          </div>
          
          <div className="flex-1 glass-card p-8 rounded-3xl flex flex-col items-center transform transition-transform hover:-translate-y-1 hover:shadow-2xl border-4 border-white">
            <div className="w-20 h-20 bg-pink-100 rounded-full flex items-center justify-center mb-4 text-4xl shadow-inner">🚀</div>
            <h3 className="text-3xl font-black mb-2 text-pink-600">Join a Game</h3>
            <p className="text-slate-600 font-medium text-center mb-8">Got a room code? Jump right into the action!</p>
            
            <form onSubmit={handleJoinRoom} className="w-full flex flex-col gap-4 mt-auto">
              <input 
                type="text" 
                placeholder="ENTER CODE" 
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                className="w-full px-4 py-4 bg-pink-50 border-2 border-pink-200 rounded-xl focus:outline-none focus:border-pink-500 focus:ring-4 focus:ring-pink-200 text-center text-3xl font-black text-pink-600 tracking-widest uppercase shadow-inner placeholder-pink-300 transition-all"
                maxLength="6"
              />
              <button type="submit" className="btn-secondary w-full text-xl mt-4">
                Join Room!
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // View 2: Waiting Room (Lobby)
  return (
    <div className="relative min-h-[calc(100vh-64px)] flex justify-center py-12 px-4 bg-gradient-to-br from-teal-100 to-emerald-100">
      <div className="max-w-7xl w-full z-10 flex flex-col gap-8">
        
        {/* Row 1: Room Code (Left) & Room Chat (Right) */}
        <div className="flex flex-col lg:flex-row gap-8 items-stretch">
          {/* Room Code Card */}
          <div className="flex-1 glass-card rounded-3xl p-8 shadow-2xl text-center relative overflow-hidden border-4 border-white animate-bounce-slight flex flex-col items-center justify-center">
            <div className="inline-block px-4 py-1 bg-teal-100 text-teal-800 rounded-full font-black text-xs uppercase tracking-widest mb-3">Room Code</div>
            <div className="flex items-center justify-center gap-4 mb-3">
              <span className="text-6xl md:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-r from-teal-500 to-emerald-500 tracking-[0.1em]">
                {currentRoom.roomCode}
              </span>
              <button 
                onClick={() => {
                  navigator.clipboard.writeText(currentRoom.roomCode);
                  showToast('Room code copied!', 'success');
                }}
                title="Copy Room Code"
                className="p-3 bg-teal-50 hover:bg-teal-100 text-teal-600 hover:text-teal-800 rounded-2xl border-2 border-teal-200 shadow-sm transition-all hover:scale-105 active:scale-95 flex items-center justify-center"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
              </button>
            </div>
            <p className="text-slate-500 font-bold text-base mb-4">Tell your friends to join using this code!</p>
            <button 
              onClick={handleLeaveRoom}
              className="text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 font-bold px-6 py-2 rounded-xl transition-colors border-2 border-rose-200 shadow-sm text-sm"
            >
              ← Exit Lobby
            </button>
          </div>

          {/* Room Chat */}
          <div className="w-full lg:w-[420px] h-[340px]">
            <ChatBox roomCode={currentRoom.roomCode} user={user} />
          </div>
        </div>

        {/* Row 2: Players (Left) & Room Settings (Right) */}
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          
          {/* Players Card */}
          <div className="flex-1 glass-card rounded-3xl p-8 shadow-xl border-4 border-white flex flex-col w-full">
            <div className="flex flex-col sm:flex-row justify-between items-center mb-8 gap-4">
              <h3 className="text-3xl font-black text-slate-800">Players <span className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-xl">{players.length}</span></h3>
              {isHost ? (
                <button 
                  onClick={handleStartQuiz} 
                  className={`btn-success w-full sm:w-auto ${players.length < 2 ? 'opacity-50 cursor-not-allowed' : ''}`} 
                  disabled={players.length < 2}
                >
                  {players.length < 2 ? "Need 2+ Players to Start 🏁" : "Start Game! 🏁"}
                </button>
              ) : (
                <span className="text-orange-600 animate-pulse font-black bg-orange-100 px-6 py-3 rounded-2xl border-2 border-orange-200 shadow-sm flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-orange-500 animate-ping"></span> Waiting for host...
                </span>
              )}
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {players.map((p, index) => {
                const colors = ['bg-pink-400', 'bg-blue-400', 'bg-yellow-400', 'bg-purple-400', 'bg-emerald-400', 'bg-orange-400'];
                const color = colors[index % colors.length];
                return (
                  <div key={index} className="relative">
                    <button 
                      onClick={() => setMenuTarget(menuTarget?.userId === p.userId ? null : p)}
                      className="w-full bg-white border-2 border-slate-100 p-3 rounded-2xl flex items-center gap-3 shadow-sm hover:shadow-md transition-shadow transform hover:-translate-y-1 text-left"
                    >
                      <div className={`w-12 h-12 rounded-full ${color} flex items-center justify-center font-black text-white text-xl shadow-inner border-2 border-white overflow-hidden shrink-0`}>
                        {p.profilePhoto ? (
                          <img src={p.profilePhoto} alt={p.name} className="w-full h-full object-cover bg-white" />
                        ) : (
                          p.name.charAt(0).toUpperCase()
                        )}
                      </div>
                      <span className="font-bold text-slate-700 truncate flex-1">{p.name}</span>
                      {p.userId === currentRoom.hostId && (
                        <span className="text-[10px] bg-amber-100 text-amber-700 font-black px-2 py-1 rounded-lg uppercase">Host</span>
                      )}
                    </button>
                    
                    {menuTarget?.userId === p.userId && (
                      <PlayerMenu 
                        targetUserId={p.userId}
                        targetUserName={p.name}
                        currentUserId={user._id}
                        token={user.token}
                        onClose={() => setMenuTarget(null)}
                        onViewProfile={(id) => setProfileTarget(id)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Room Settings Card */}
          <div className="w-full lg:w-[420px] glass-card rounded-3xl p-8 shadow-xl border-4 border-white">
            <h3 className="text-2xl font-black text-slate-800 mb-4 flex items-center gap-2">
              ⚙️ Room Settings 
              <span className="text-xs bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full font-black uppercase tracking-widest">
                {currentRoom.gameMode?.toLowerCase() === 'battle_royale' ? 'Battle Royale' : 'Standard'}
              </span>
            </h3>

            {currentRoom.gameMode?.toLowerCase() !== 'battle_royale' ? (
              <div>
                <label className="block text-indigo-800 font-bold text-sm mb-2 uppercase tracking-wide">
                  Quiz Topic
                </label>
                {isHost ? (
                  <select 
                    value={currentRoom.quizId?._id || currentRoom.quizId}
                    onChange={async (e) => {
                      const selectedId = e.target.value;
                      try {
                        const config = { headers: { Authorization: `Bearer ${user.token}` } };
                        const res = await axios.put(`${API_BASE_URL}/api/rooms/${currentRoom.roomCode}/settings`, { quizId: selectedId }, config);
                        setCurrentRoom(res.data);
                        socket.emit('update-room-settings', { roomCode: currentRoom.roomCode });
                        showToast('Quiz topic updated!', 'success');
                      } catch (err) {
                        console.error('Failed to update room quiz:', err);
                        showToast('Failed to update quiz topic', 'error');
                      }
                    }}
                    className="w-full px-4 py-3 bg-indigo-50 border-2 border-indigo-200 rounded-xl focus:outline-none focus:border-indigo-500 text-indigo-900 font-bold cursor-pointer transition-colors shadow-inner"
                  >
                    {availableQuizzes.map(q => {
                      const count = q.questions?.length || 0;
                      const roundCount = Math.min(count, 5);
                      const isShort = count > 0 && count < 5;
                      const countLabel = count === 0 ? 'No questions' : `${roundCount} Round${roundCount === 1 ? '' : 's'}${isShort ? ' (Short)' : ''}`;
                      return (
                        <option key={q._id} value={q._id} disabled={count === 0}>
                          {q.category} - {q.title} ({q.difficulty}) • {countLabel}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <div className="px-4 py-3 bg-indigo-50 border-2 border-indigo-200 rounded-xl text-indigo-950 font-bold shadow-inner">
                    <div>{currentRoom.quizId?.category} - {currentRoom.quizId?.title} ({currentRoom.quizId?.difficulty})</div>
                    {currentRoom.quizId?.questions && (
                      <span className="inline-block text-xs text-indigo-600 font-black mt-1">
                        {Math.min(currentRoom.quizId.questions.length, 5)} Rounds
                        {currentRoom.quizId.questions.length < 5 ? ' (Short Match)' : ''}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <label className="block text-pink-800 font-bold text-sm mb-2 uppercase tracking-wide">
                  Quiz Categories
                </label>
                {isHost ? (
                  <div className="flex flex-wrap gap-2">
                    <button 
                      onClick={async () => {
                        const updated = ['Random'];
                        setSelectedCategories(updated);
                        try {
                          const config = { headers: { Authorization: `Bearer ${user.token}` } };
                          const res = await axios.put(`${API_BASE_URL}/api/rooms/${currentRoom.roomCode}/settings`, { categories: updated }, config);
                          setCurrentRoom(res.data);
                          socket.emit('update-room-settings', { roomCode: currentRoom.roomCode });
                          showToast('Categories updated!', 'success');
                        } catch (err) {
                          console.error(err);
                        }
                      }}
                      className={`px-4 py-2 rounded-xl text-sm font-bold border-2 transition-colors ${selectedCategories.includes('Random') ? 'bg-pink-500 text-white border-pink-500 shadow-md' : 'bg-pink-50 text-pink-700 border-pink-200 hover:bg-pink-100'}`}
                    >
                      🎲 Surprise Me (Random)
                    </button>
                    {uniqueCategories.map(cat => {
                      const isSelected = selectedCategories.includes(cat);
                      return (
                        <button 
                          key={cat}
                          onClick={async () => {
                            let current = selectedCategories.filter(c => c !== 'Random');
                            let updated = [];
                            if (current.includes(cat)) {
                              updated = current.filter(c => c !== cat);
                            } else {
                              if (current.length < 3) {
                                updated = [...current, cat];
                              } else {
                                showToast('You can select a maximum of 3 categories', 'error');
                                return;
                              }
                            }
                            setSelectedCategories(updated);
                            if (updated.includes('Random') || updated.length === 3) {
                              try {
                                const config = { headers: { Authorization: `Bearer ${user.token}` } };
                                const res = await axios.put(`${API_BASE_URL}/api/rooms/${currentRoom.roomCode}/settings`, { categories: updated }, config);
                                setCurrentRoom(res.data);
                                socket.emit('update-room-settings', { roomCode: currentRoom.roomCode });
                                showToast('Categories updated!', 'success');
                              } catch (err) {
                                console.error(err);
                                showToast(err.response?.data?.message || 'Failed to update categories', 'error');
                              }
                            } else {
                              showToast(`Selected ${updated.length}/3 categories. Select 3 to apply.`, 'info');
                            }
                          }}
                          className={`px-4 py-2 rounded-xl text-sm font-bold border-2 transition-colors ${isSelected ? 'bg-indigo-500 text-white border-indigo-500 shadow-md' : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'}`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="px-4 py-3 bg-pink-50 border-2 border-pink-200 rounded-xl text-pink-950 font-bold shadow-inner uppercase tracking-wider text-sm">
                    {currentRoom.quizId?.title?.replace('Battle Royale: ', '') || 'Random Categories'}
                  </div>
                )}
              </div>
            )}

            {/* Battle Royale Explicit Rules Banner */}
            {currentRoom.gameMode?.toLowerCase() === 'battle_royale' && (
              <div className="mt-6 p-4 bg-gradient-to-br from-rose-500 via-pink-600 to-amber-500 rounded-2xl text-white shadow-xl border-2 border-rose-300">
                <div className="flex items-center gap-2 font-black text-sm uppercase tracking-wider mb-2 border-b border-white/30 pb-2">
                  <span>⚔️ Battle Royale Rules</span>
                </div>
                <div className="space-y-1.5 text-xs font-bold tracking-wide">
                  <div className="flex items-center gap-2">
                    <span className="text-base">❤️❤️❤️</span> <span><strong>3 Lives</strong> to start</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-base">❌</span> <span>Wrong answer = <strong>-1 life</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-base">⏰</span> <span>Timeout = <strong>-1 life</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-base">💀</span> <span>0 lives = <strong>Eliminated</strong></span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

      </div>
      
      {profileTarget && (
        <PublicProfileModal 
          userId={profileTarget} 
          token={user.token} 
          onClose={() => setProfileTarget(null)} 
        />
      )}
    </div>
  );
};

export default Lobby;
