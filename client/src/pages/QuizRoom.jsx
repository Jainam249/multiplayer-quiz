import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { socket } from '../socket';
import { API_BASE_URL } from '../config';
// import { playTick, playCorrect, playWrong, playScoreUp, playLevelUp } from '../utils/audio';

const QuizRoom = () => {
  const { roomCode } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  
  const [questionData, setQuestionData] = useState(null);
  const [timer, setTimer] = useState(10);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [guessInput, setGuessInput] = useState('');
  const [leaderboard, setLeaderboard] = useState([]);
  const [gameOver, setGameOver] = useState(false);
  const [finalLeaderboard, setFinalLeaderboard] = useState([]);
  const [isHost, setIsHost] = useState(false);
  
  // Phase 1 Additions
  const [gamePhase, setGamePhase] = useState('question'); // 'question', 'reveal', 'scores'
  const [correctAnswer, setCorrectAnswer] = useState(null);
  const [playerResult, setPlayerResult] = useState(null); // stores { lastPoints, streak, lastAnswerCorrect }
  const [readyMap, setReadyMap] = useState({});
  const [finalGameMode, setFinalGameMode] = useState(null);

  useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem('user'));
    if (!storedUser) {
      navigate('/login');
      return;
    }
    setUser(storedUser);

    const checkHost = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/rooms/${roomCode}`, {
          headers: { Authorization: `Bearer ${storedUser.token}` }
        });
        const data = await res.json();
        if (data.hostId === storedUser._id) {
          setIsHost(true);
        }
      } catch (err) {
        console.error("Failed to fetch room details", err);
      }
    };
    checkHost();

    if (!socket.connected) {
      socket.auth = { token: storedUser.token };
      socket.connect();
    }
    // Always emit join-room so the server knows this socket is in the room
    socket.emit('join-room', { roomCode });

    socket.on('new-question', (data) => {
      setQuestionData(data);
      if (data.players) {
        const sorted = [...data.players].sort((a, b) => b.score - a.score);
        setLeaderboard(sorted);
      }
      setSelectedAnswer(null);
      setGuessInput('');
      setCorrectAnswer(null);
      setPlayerResult(null);
      setTimer(data.remainingTime !== undefined ? Math.max(0, Math.ceil(data.remainingTime)) : 10);
      setGamePhase('question');
    });

    socket.on('answer-reveal', (data) => {
      setCorrectAnswer(data.correctAnswer);
      setGamePhase('reveal');
    });

    socket.on('show-reveal', (data) => {
      if (data.question) {
        setQuestionData({
          question: data.question,
          type: data.type,
          options: data.options,
          index: data.questionIndex,
          totalQuestions: data.totalQuestions,
          gameMode: data.gameMode
        });
      }
      if (data.players) {
        const sorted = [...data.players].sort((a, b) => b.score - a.score);
        setLeaderboard(sorted);
      }
      setCorrectAnswer(data.correctAnswer);
      setGamePhase(data.phase || (data.correctAnswer ? 'reveal' : 'scores'));
    });

    socket.on('update-score', (players) => {
      const sorted = [...players].sort((a, b) => b.score - a.score);
      setLeaderboard(sorted);
      setGamePhase('scores');
      // playScoreUp();

      // Find my own result
      const myResult = players.find(p => p.userId === storedUser._id);
      if (myResult) {
        setPlayerResult({
          lastPoints: myResult.lastPoints,
          streak: myResult.streak,
          lastAnswerCorrect: myResult.lastAnswerCorrect
        });
      }
    });

    socket.on('game-over', (data) => {
      setGameOver(true);
      setFinalLeaderboard(data.leaderboard);
      if (data.gameMode) setFinalGameMode(data.gameMode);
    });

    socket.on('rematch-status-updated', (data) => {
      if (data.readyMap) {
        setReadyMap(data.readyMap);
      }
    });

    socket.on('room-rematched', () => {
      setGameOver(false);
      setFinalLeaderboard([]);
      setQuestionData(null);
      setLeaderboard([]);
      setSelectedAnswer(null);
      setGuessInput('');
      setCorrectAnswer(null);
      setPlayerResult(null);
      setTimer(10);
      setReadyMap({});
      setFinalGameMode(null);
      setGamePhase('question');
      navigate('/lobby', { state: { joinRoomCode: roomCode } });
    });

    socket.on('host-left', () => {
      localStorage.removeItem('currentRoomCode');
      navigate('/lobby');
    });

    socket.on('room-updated', (data) => {
      if (data.players) {
        setFinalLeaderboard(prev => prev.filter(p => data.players.some(dp => (dp.userId?.toString() || dp.userId) === (p.userId?.toString() || p.userId))));
      }
    });

    return () => {
      socket.off('new-question');
      socket.off('answer-reveal');
      socket.off('show-reveal');
      socket.off('update-score');
      socket.off('game-over');
      socket.off('rematch-status-updated');
      socket.off('room-rematched');
      socket.off('host-left');
      socket.off('room-updated');
    };
  }, [roomCode, navigate]);

  // Audio effect during reveal
  useEffect(() => {
    if (gamePhase === 'reveal' && correctAnswer) {
      if (selectedAnswer === correctAnswer) {
        // playCorrect();
      } else {
        // playWrong();
      }
    }
  }, [gamePhase, correctAnswer, selectedAnswer]);

  // Precise timestamp-based timer logic (resilient to tab throttling & drift)
  useEffect(() => {
    if (!questionData || gamePhase !== 'question' || gameOver) return;

    const questionStartedAt = questionData.questionStartedAt || Date.now();
    const serverNow = questionData.serverNow || Date.now();
    const duration = (questionData.duration || 10) * 1000;
    const clockOffset = serverNow - Date.now();

    const updateTimer = () => {
      const currentServerTime = Date.now() + clockOffset;
      const elapsedMs = Math.max(0, currentServerTime - questionStartedAt);
      const remainingMs = Math.max(0, duration - elapsedMs);
      const remainingSec = Math.ceil(remainingMs / 1000);

      setTimer(remainingSec);

      if (remainingSec === 0 && selectedAnswer === null && gamePhase === 'question') {
        socket.emit('submit-answer', { roomCode, answer: '', timeTaken: 10 });
      }
    };

    updateTimer();
    const intervalId = setInterval(updateTimer, 200);

    return () => clearInterval(intervalId);
  }, [questionData, gamePhase, gameOver, selectedAnswer, user, roomCode]);

  const handleAnswerSubmit = (answer) => {
    if (selectedAnswer !== null || gamePhase !== 'question') return;
    setSelectedAnswer(answer);
    
    const timeTaken = 10 - timer;
    socket.emit('submit-answer', {
      roomCode,
      answer,
      timeTaken
    });
  };

  const handleBackToHome = async () => {
    try {
      localStorage.removeItem('currentRoomCode');
      socket.emit('leave-room', { roomCode });
      await fetch(`${API_BASE_URL}/api/rooms/leave`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`
        },
        body: JSON.stringify({ roomCode })
      });
    } catch (err) {
      console.error("Error leaving room on back to home:", err);
    }
    navigate('/lobby');
  };

  const handleRematch = () => {
    socket.emit('rematch-room', roomCode);
  };

  if (gameOver) {
    const myResult = finalLeaderboard.find(p => p.userId === user._id);
    
    // Achievement Dictionary for quick UI lookup
    const achievementData = {
      'FIRST_GAME': { icon: '🎮', name: 'First Match' },
      'VETERAN': { icon: '🎖️', name: 'Veteran (10 Games)' },
      'FIRST_WIN': { icon: '👑', name: 'First Victory' },
      'CHAMPION': { icon: '🏆', name: 'Champion (5 Wins)' },
      'STREAK_MASTER': { icon: '🔥', name: 'Streak Master' },
      'SPEED_DEMON': { icon: '⚡', name: 'Speed Demon' },
      'FLAWLESS': { icon: '🎯', name: 'Flawless' },
      'HIGH_ROLLER': { icon: '💎', name: 'High Roller (1000+ pts)' }
    };

    const isBattleRoyale = finalGameMode === 'battle_royale';
    const winner = finalLeaderboard.length > 0 ? finalLeaderboard[0] : null;

    return (
      <div className="min-h-[calc(100vh-64px)] flex flex-col items-center justify-center py-12 bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 px-4 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none opacity-50 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] mix-blend-overlay animate-pulse"></div>
        
        <div className="max-w-4xl w-full flex flex-col lg:flex-row gap-6 relative z-10 animate-fade-in-up">
          
          {/* Main Leaderboard Card */}
          <div className="flex-1 glass-card p-10 rounded-[3rem] shadow-2xl border-8 border-white/20 text-center">
            <div className="text-6xl mb-4">{isBattleRoyale ? '⚔️' : '🎉'}</div>
            <h2 className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 to-orange-400 mb-2 drop-shadow-md">Game Over!</h2>
            {isBattleRoyale && (
              <p className="text-white/80 text-sm font-bold uppercase tracking-widest mb-4">Battle Royale</p>
            )}

            {/* Battle Royale Winner / Survivor Banner */}
            {isBattleRoyale && winner && (
              <div className="mb-6 p-5 rounded-2xl bg-gradient-to-r from-yellow-400/20 to-orange-400/20 border-2 border-yellow-400/50">
                <div className="text-4xl mb-2">🏆</div>
                <p className="text-xs font-black text-yellow-200 uppercase tracking-widest mb-1">
                  {winner.isEliminated ? 'Top Scorer' : 'Survivor'}
                </p>
                <div className="flex items-center justify-center gap-3">
                  {winner.profilePhoto && (
                    <img src={winner.profilePhoto} alt={winner.name} className="w-12 h-12 rounded-full object-cover border-2 border-yellow-400 bg-white" />
                  )}
                  <span className="text-2xl font-black text-white">{winner.name}</span>
                </div>
                <p className="text-yellow-200 font-bold mt-1">{winner.score} pts</p>
              </div>
            )}

            {/* Final Standings */}
            {isBattleRoyale && (
              <h3 className="text-sm font-black text-white/70 uppercase tracking-widest mb-3 text-left">Final Standings</h3>
            )}
            <div className="space-y-4 mb-8">
              {finalLeaderboard.map((p, idx) => {
                const isEliminated = isBattleRoyale && p.isEliminated;
                const isSurvivor = isBattleRoyale && !p.isEliminated;
                const isFirst = idx === 0;

                return (
                  <div key={idx} className={`flex justify-between items-center p-4 rounded-3xl border-4 ${
                    isFirst
                      ? 'bg-yellow-100 border-yellow-400 transform scale-105 shadow-xl'
                      : isEliminated
                        ? 'bg-red-50/80 border-red-200/50 shadow-md opacity-75'
                        : 'bg-white/80 border-white/50 shadow-md'
                  }`}>
                    <div className="flex items-center gap-4">
                      <span className={`text-2xl font-black ${isFirst ? 'text-yellow-500' : 'text-slate-400'}`}>#{idx + 1}</span>
                      {p.profilePhoto && (
                        <img src={p.profilePhoto} alt={p.name} className={`w-10 h-10 rounded-full object-cover border-2 bg-white ${
                          isFirst ? 'border-yellow-400' : isEliminated ? 'border-red-300' : 'border-slate-200'
                        }`} />
                      )}
                      <div className="flex flex-col items-start">
                        <span className={`font-black text-xl ${isFirst ? 'text-slate-800' : isEliminated ? 'text-slate-400' : 'text-slate-600'} truncate max-w-[120px]`}>{p.name}</span>
                        {isBattleRoyale && (
                          <span className={`text-xs font-bold ${isSurvivor ? 'text-emerald-600' : 'text-red-400'}`}>
                            {isSurvivor ? `❤️ ${p.lives ?? '?'} ${p.lives === 1 ? 'life' : 'lives'}` : '💀 Eliminated'}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className={`font-black text-xl ${isFirst ? 'text-indigo-600' : isEliminated ? 'text-indigo-300' : 'text-indigo-400'}`}>{p.score} pts</span>
                  </div>
                );
              })}
            </div>
            
            {/* REMATCH? Interactive Ready Panel */}
            {(() => {
              const readyCount = Object.values(readyMap).filter(Boolean).length;
              const isAllReady = finalLeaderboard.length > 0 && readyCount === finalLeaderboard.length;
              return (
                <div className="mt-8 p-6 bg-white/95 rounded-3xl border-4 border-indigo-200 shadow-xl text-left">
                  <div className="flex justify-between items-center mb-4 border-b border-indigo-100 pb-3">
                    <h3 className="text-xl font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                      🔄 REMATCH?
                    </h3>
                    <span className={`text-xs font-black px-3 py-1 rounded-full ${isAllReady ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-100 text-indigo-700'}`}>
                      {readyCount} / {finalLeaderboard.length} Ready {isAllReady ? '🎉 All Ready!' : ''}
                    </span>
                  </div>

                  <div className="space-y-2.5 mb-6">
                    {finalLeaderboard.map((p) => {
                      const isReady = !!readyMap[p.userId];
                      const isMe = p.userId === user._id;
                      return (
                        <div 
                          key={p.userId} 
                          className={`flex justify-between items-center p-3 rounded-2xl border-2 transition-all ${
                            isReady 
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900 shadow-sm' 
                              : 'bg-slate-50 border-slate-200 text-slate-500'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            {p.profilePhoto ? (
                              <img src={p.profilePhoto} alt={p.name} className="w-8 h-8 rounded-full object-cover border bg-white" />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center font-bold text-slate-600 text-sm">
                                {p.name?.[0]?.toUpperCase()}
                              </div>
                            )}
                            <span className="font-black text-slate-700 text-sm">
                              {p.name} {isMe && <span className="text-indigo-600 font-bold text-xs">(You)</span>}
                            </span>
                          </div>

                          <span className={`text-xs font-black px-3 py-1 rounded-full transition-all ${
                            isReady 
                              ? 'bg-emerald-500 text-white shadow-sm flex items-center gap-1' 
                              : 'bg-slate-200 text-slate-600'
                          }`}>
                            {isReady ? '✓ Ready' : 'Waiting...'}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button 
                      onClick={handleBackToHome}
                      className="btn-secondary py-3 px-5 text-sm font-black flex-1"
                    >
                      Back to Home 🏠
                    </button>

                    <button
                      onClick={() => socket.emit('toggle-rematch-ready', { roomCode })}
                      className={`font-black rounded-2xl py-3 px-5 transition-all text-sm flex-1 ${
                        readyMap[user._id]
                          ? 'bg-amber-100 text-amber-900 border-2 border-amber-300 hover:bg-amber-200'
                          : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-md'
                      }`}
                    >
                      {readyMap[user._id] ? '❌ Cancel Ready' : '✋ Ready Up!'}
                    </button>

                    {isHost && (
                      <button 
                        onClick={handleRematch}
                        disabled={!isAllReady}
                        className={`py-3 px-5 text-sm flex-1 font-black transition-all ${
                          isAllReady
                            ? 'btn-primary shadow-lg cursor-pointer'
                            : 'bg-slate-200 text-slate-400 border-2 border-slate-300 opacity-60 cursor-not-allowed'
                        }`}
                      >
                        {isAllReady ? '🚀 START REMATCH' : `Waiting for All (${readyCount}/${finalLeaderboard.length})`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Progression Card (Right Side) */}
          {myResult && (
            <div className="w-full lg:w-96 flex flex-col gap-6">
              
              {/* XP & Level Panel */}
              <div className="glass-card p-8 rounded-[3rem] shadow-2xl border-4 border-white/40 flex flex-col items-center justify-center text-center relative overflow-hidden bg-white/95">
                {myResult.levelUp && (
                   <div className="absolute top-0 left-0 w-full bg-yellow-400 text-yellow-900 font-black text-xs py-1 uppercase tracking-widest animate-pulse">Level Up!</div>
                )}
                
                <h3 className="text-xl font-bold text-slate-400 uppercase tracking-widest mb-2 mt-4">Match XP</h3>
                <div className="text-6xl font-black text-emerald-500 mb-6 drop-shadow-sm animate-float-up-fade" style={{ animationDelay: '0.5s', animationFillMode: 'both' }}>
                  +{myResult.xpEarned}
                </div>
                
                <div className="w-full bg-slate-100 rounded-full h-6 border-2 border-slate-200 p-1 mb-2 relative overflow-hidden">
                  {/* Fake animated progress bar filling up */}
                  <div className="bg-gradient-to-r from-emerald-400 to-teal-400 h-full rounded-full transition-all duration-[2000ms] ease-out w-0 animate-[fill-bar_2s_ease-out_forwards]" style={{ '--fill-to': '75%' }}></div>
                </div>
                <div className="flex justify-between w-full text-sm font-black text-slate-400 mb-4">
                  <span>Level {myResult.levelUp ? myResult.newLevel - 1 : myResult.newLevel}</span>
                  <span className={myResult.levelUp ? 'text-yellow-500 text-lg animate-bounce' : ''}>
                    Level {myResult.levelUp ? myResult.newLevel : myResult.newLevel + 1}
                  </span>
                </div>
              </div>

              {/* New Achievements Panel */}
              {myResult.newAchievements && myResult.newAchievements.length > 0 && (
                <div className="glass-card p-8 rounded-[3rem] shadow-2xl border-4 border-yellow-300 bg-yellow-50 flex flex-col items-center text-center animate-fade-in-up" style={{ animationDelay: '1s', animationFillMode: 'both' }}>
                  <h3 className="text-xl font-black text-yellow-600 uppercase tracking-widest mb-4">New Badges!</h3>
                  <div className="flex flex-wrap justify-center gap-4">
                    {myResult.newAchievements.map(id => (
                      <div key={id} className="bg-white border-4 border-yellow-200 rounded-2xl p-3 flex flex-col items-center w-24 transform transition hover:scale-110 shadow-sm">
                        <span className="text-3xl mb-1">{achievementData[id]?.icon || '🏆'}</span>
                        <span className="text-[10px] font-black text-yellow-700 leading-tight">{achievementData[id]?.name || id}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!questionData) {
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-slate-50 text-slate-800">
        <div className="animate-pulse flex flex-col items-center">
          <div className="w-20 h-20 border-8 border-indigo-500 border-t-transparent rounded-full animate-spin mb-6"></div>
          <p className="text-2xl font-black tracking-widest text-indigo-500">GET READY...</p>
        </div>
      </div>
    );
  }

  const me = leaderboard.find(p => p.userId === user?._id);
  const isEliminated = me?.isEliminated || false;
  const livesCount = me?.lives !== undefined && me?.lives !== null ? me.lives : null;
  const gameMode = questionData.gameMode || 'standard';

  return (
    <div className="min-h-[calc(100vh-64px)] flex flex-col md:flex-row bg-slate-50 text-slate-800 p-4 gap-6 w-full pt-8 relative overflow-hidden">
      
      {/* Floating Points Animation during Score Phase */}
      {gamePhase === 'scores' && playerResult && playerResult.lastPoints > 0 && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 pointer-events-none animate-float-up-fade">
          <div className="text-7xl font-black text-emerald-400 drop-shadow-xl" style={{ textShadow: '0 4px 0 #047857, 0 10px 20px rgba(0,0,0,0.2)' }}>
            +{playerResult.lastPoints}
          </div>
          {playerResult.streak >= 3 && (
            <div className="text-3xl font-black text-center mt-2 text-orange-500 animate-pulse">
              🔥 x{playerResult.streak} Streak!
            </div>
          )}
        </div>
      )}

      {/* Left Column: Game Area */}
      <div className={`flex-1 flex flex-col gap-6 max-w-5xl mx-auto w-full transition-opacity duration-300 ${gamePhase === 'scores' ? 'opacity-50 blur-sm scale-95' : 'opacity-100'}`}>
        
        {/* Header / Timer */}
        <div className="glass-card p-6 rounded-3xl shadow-lg flex justify-between items-center relative overflow-hidden border-4 border-white">
          <div className="absolute top-0 left-0 h-2 bg-indigo-500 transition-all duration-1000 ease-linear" style={{ width: `${(timer / 10) * 100}%` }}></div>
          <div className="flex gap-3 items-center flex-wrap">
            <span className="inline-block px-4 py-1 bg-indigo-100 text-indigo-800 rounded-full font-black text-xs uppercase tracking-widest shadow-sm">
              Question {questionData.index + 1} of {questionData.totalQuestions || (gameMode === 'battle_royale' ? 15 : 5)}
            </span>
            {questionData.totalQuestions && questionData.totalQuestions < (gameMode === 'battle_royale' ? 15 : 5) && (
              <span className="inline-block px-3 py-1 bg-amber-100 text-amber-800 rounded-full font-bold text-xs uppercase tracking-wider shadow-sm">
                Short Match ({questionData.totalQuestions} Rounds)
              </span>
            )}
            {gameMode === 'battle_royale' && (
              <div className="flex items-center gap-2 bg-rose-50 border-2 border-rose-200 px-3.5 py-1.5 rounded-2xl shadow-sm">
                <span className="text-xs font-black uppercase text-rose-700 tracking-wider">YOU</span>
                <span className="flex gap-1 text-xl">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <span key={i} className={i < (livesCount ?? 3) ? "opacity-100 drop-shadow" : "opacity-25 grayscale"}>
                      {i < (livesCount ?? 3) ? '❤️' : '🖤'}
                    </span>
                  ))}
                </span>
                <span className="text-xs font-black text-rose-900 ml-1">({livesCount ?? 0} / 3 lives)</span>
              </div>
            )}
          </div>
          <div className={`text-5xl md:text-6xl font-black ${timer <= 3 && gamePhase === 'question' && !isEliminated ? 'text-rose-500 animate-pulse scale-110' : 'text-indigo-900'} drop-shadow-sm transition-transform`}>
            {gamePhase === 'question' ? timer : '⏳'}
          </div>
        </div>

        {/* Question Card */}
        <div className="glass-card p-8 rounded-3xl shadow-2xl flex-1 flex flex-col border-4 border-white bg-white/95 relative">
          
          {/* Phase Banner */}
          {gamePhase === 'reveal' && (
            <div className={`absolute -top-6 left-1/2 -translate-x-1/2 px-8 py-2 rounded-full font-black text-2xl text-white shadow-xl animate-bounce-slight z-20 ${selectedAnswer === correctAnswer ? 'bg-emerald-500' : 'bg-rose-500'}`}>
              {selectedAnswer === correctAnswer ? 'Correct! 🎉' : 'Incorrect! 😢'}
            </div>
          )}

          <h2 className="text-3xl md:text-5xl font-black mb-10 text-center leading-tight text-slate-800 drop-shadow-sm py-4">
            {questionData.question}
          </h2>

          {isEliminated ? (
            <div className="flex flex-col items-center justify-center flex-1 h-full animate-fade-in-up">
              <div className="text-8xl mb-6 animate-bounce-slight" style={{ animationDuration: '3s' }}>💀</div>
              <h1 className="text-5xl md:text-6xl font-black text-rose-600 drop-shadow-md tracking-widest text-center">ELIMINATED</h1>
              <p className="text-rose-400 font-bold mt-4 text-xl">You are out of lives. Spectating...</p>
              
              {/* Show Correct Answer during reveal if they are spectating */}
              {gamePhase === 'reveal' && correctAnswer && (
                <div className="mt-8 text-2xl font-black text-emerald-600 bg-emerald-50 px-8 py-4 rounded-2xl border-4 border-emerald-200 animate-pulse">
                  Correct Answer: {correctAnswer}
                </div>
              )}
            </div>
          ) : questionData.type === 'GUESS_NUMBER' ? (
            <div className="flex flex-col items-center justify-center gap-6 mt-auto max-w-xl mx-auto w-full">
              <input 
                type="text" 
                value={guessInput}
                onChange={(e) => setGuessInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && selectedAnswer === null && gamePhase === 'question' && guessInput.trim() !== '') {
                    handleAnswerSubmit(guessInput);
                  }
                }}
                disabled={selectedAnswer !== null || gamePhase !== 'question'}
                placeholder="Type your guess..."
                className={`w-full text-center text-4xl md:text-5xl font-black py-8 px-6 rounded-3xl border-8 outline-none transition-all duration-300 ${
                  gamePhase === 'question' 
                    ? selectedAnswer !== null
                      ? 'bg-slate-100 border-slate-300 text-slate-500 opacity-80'
                      : 'bg-white border-indigo-200 focus:border-indigo-500 text-indigo-900 shadow-xl'
                    : selectedAnswer === correctAnswer
                      ? 'bg-emerald-100 border-emerald-500 text-emerald-700 shadow-[0_0_30px_rgb(16,185,129)] ring-4 ring-white'
                      : 'bg-rose-100 border-rose-500 text-rose-700 ring-4 ring-rose-300'
                }`}
              />
              
              {/* Show Correct Answer during reveal if they got it wrong */}
              {gamePhase !== 'question' && selectedAnswer !== correctAnswer && (
                <div className="text-2xl font-black text-rose-600 bg-white px-6 py-2 rounded-2xl border-4 border-rose-200 animate-bounce">
                  Correct Answer: {correctAnswer}
                </div>
              )}

              <button
                onClick={() => handleAnswerSubmit(guessInput)}
                disabled={selectedAnswer !== null || gamePhase !== 'question' || guessInput.trim() === ''}
                className={`w-full text-3xl font-black py-6 rounded-2xl transition-all ${
                  selectedAnswer !== null || gamePhase !== 'question' || guessInput.trim() === ''
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
                    : 'bg-indigo-500 text-white shadow-[0_8px_0_rgb(67,56,202)] hover:-translate-y-1 active:translate-y-2 active:shadow-none'
                }`}
              >
                {selectedAnswer !== null ? 'LOCKED IN ✅' : 'SUBMIT'}
              </button>
            </div>
          ) : (
            <div className={`grid grid-cols-1 gap-4 mt-auto ${questionData.type === 'TRUE_FALSE' ? 'md:grid-cols-2 max-w-3xl mx-auto w-full' : 'md:grid-cols-2'}`}>
              {questionData.options.map((option, idx) => {
                const isSelected = selectedAnswer === option;
                const isCorrect = correctAnswer === option;
                
                let baseColor = '';
                if (questionData.type === 'TRUE_FALSE') {
                  baseColor = option === 'True' 
                    ? 'bg-blue-500 shadow-[0_8px_0_rgb(29,78,216)]' 
                    : 'bg-rose-500 shadow-[0_8px_0_rgb(190,18,60)]';
                } else {
                  const colors = [
                    'bg-rose-500 shadow-[0_8px_0_rgb(190,18,60)]',
                    'bg-blue-500 shadow-[0_8px_0_rgb(29,78,216)]',
                    'bg-amber-400 shadow-[0_8px_0_rgb(217,119,6)]',
                    'bg-emerald-500 shadow-[0_8px_0_rgb(4,120,87)]'
                  ];
                  baseColor = colors[idx % colors.length];
                }
                
                let btnClass = `p-8 rounded-3xl text-left text-xl md:text-2xl font-black transition-all duration-300 text-white flex justify-between items-center relative overflow-hidden `;
                
                // For TRUE_FALSE, center the text and make it massive
                if (questionData.type === 'TRUE_FALSE') {
                  btnClass += `justify-center text-4xl md:text-6xl py-12 `;
                }
                
                if (gamePhase === 'question') {
                  if (selectedAnswer !== null) {
                    btnClass += isSelected 
                      ? `${baseColor} scale-[1.02] ring-4 ring-white` 
                      : `bg-slate-200 text-slate-400 shadow-none opacity-50`;
                  } else {
                    btnClass += `${baseColor} hover:-translate-y-1 active:translate-y-2 active:shadow-none hover:shadow-[0_4px_0_rgba(0,0,0,0.2)]`;
                  }
                } 
                else if (gamePhase === 'reveal' || gamePhase === 'scores') {
                  if (isCorrect) {
                    // Massive green highlight for correct answer
                    btnClass += `bg-emerald-500 shadow-[0_0_30px_rgb(16,185,129)] scale-[1.05] ring-4 ring-white z-10`;
                  } else if (isSelected && !isCorrect) {
                    // Red pulse if they chose wrong
                    btnClass += `bg-rose-500 opacity-80 ring-4 ring-rose-300`;
                  } else {
                    // Dim everything else
                    btnClass += `bg-slate-100 text-slate-300 shadow-none opacity-40`;
                  }
                }

                return (
                  <button
                    key={idx}
                    onClick={() => handleAnswerSubmit(option)}
                    disabled={selectedAnswer !== null || gamePhase !== 'question'}
                    className={btnClass}
                  >
                    <span className="relative z-10">{option}</span>
                    
                    {/* Status Icons during reveal */}
                    {gamePhase !== 'question' && isCorrect && <span className="absolute right-4 text-4xl animate-bounce">✅</span>}
                    {gamePhase !== 'question' && isSelected && !isCorrect && <span className="absolute right-4 text-4xl">❌</span>}
                  </button>
                );
              })}
            </div>
          )}
          
          {selectedAnswer !== null && gamePhase === 'question' && (
             <div className="mt-8 p-4 rounded-2xl bg-amber-100 border-2 border-amber-200 text-center text-amber-700 font-black animate-pulse shadow-inner">
                Answer locked in! Waiting for others... ⏳
             </div>
          )}
        </div>
      </div>

      {/* Right Column: Leaderboard */}
      <div className={`w-full md:w-80 glass-card p-6 rounded-3xl shadow-xl flex flex-col h-fit border-4 border-white transition-all duration-500 ${gamePhase === 'scores' ? 'bg-indigo-50 border-indigo-200 scale-105 z-20 shadow-2xl' : 'bg-white/90'}`}>
        <h3 className="text-xl font-black mb-6 uppercase tracking-widest text-indigo-900 border-b-2 border-indigo-100 pb-4 text-center">🏆 Live Rank</h3>
        <div className="flex flex-col gap-3 relative">
          {leaderboard.map((p, idx) => (
            <div 
              key={p.userId} 
              className={`flex justify-between items-center p-3 rounded-2xl border-2 transition-all duration-500 ease-spring ${
                p.isEliminated 
                  ? 'bg-slate-200 border-slate-300 opacity-60 grayscale' 
                  : gamePhase === 'scores' && p.lastPoints > 0 
                    ? 'bg-emerald-50 border-emerald-200 scale-[1.02]' 
                    : 'bg-white border-slate-100'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className={`font-black text-xl w-8 h-8 flex items-center justify-center rounded-full ${
                  p.isEliminated ? 'bg-slate-400 text-white' :
                  idx === 0 ? 'bg-yellow-400 text-yellow-900 shadow-md' : 
                  idx === 1 ? 'bg-slate-300 text-slate-700' : 
                  idx === 2 ? 'bg-amber-700/50 text-amber-900' : 'text-slate-400'
                }`}>
                  {p.isEliminated ? '💀' : idx + 1}
                </span>
                {p.profilePhoto && (
                  <div className="relative">
                    <img src={p.profilePhoto} alt={p.name} className="w-8 h-8 rounded-full object-cover border-2 border-white shadow-sm bg-white" />
                    {/* Tiny Streak Indicator on Avatar */}
                    {p.streak >= 3 && !p.isEliminated && (
                       <span className="absolute -top-2 -right-2 text-xs bg-orange-500 text-white rounded-full w-5 h-5 flex items-center justify-center font-black border-2 border-white animate-bounce-slight">🔥</span>
                    )}
                  </div>
                )}
                <div className="flex flex-col truncate">
                  <span className={`font-bold truncate max-w-[85px] ${p.isEliminated ? 'text-slate-500 line-through decoration-2' : 'text-slate-700'}`}>
                    {p.name}
                  </span>
                  {gameMode === 'battle_royale' && p.lives !== undefined && p.lives !== null && (
                    <span className="text-[10px] font-black text-rose-600 flex items-center gap-0.5">
                      {p.isEliminated ? '💀 Out' : `❤️ ${p.lives}/3`}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-end">
                <span className={`font-black px-2 py-1 rounded-lg shadow-inner text-sm ${p.isEliminated ? 'bg-slate-300 text-slate-600' : 'text-indigo-600 bg-indigo-50'}`}>
                  {p.score}
                </span>
                {gamePhase === 'scores' && p.lastPoints > 0 && !p.isEliminated && (
                  <span className="text-[10px] text-emerald-600 font-black animate-fade-in-up">+{p.lastPoints}</span>
                )}
              </div>
            </div>
          ))}
          {leaderboard.length === 0 && (
            <span className="text-slate-400 font-bold text-center py-6">No scores yet...</span>
          )}
        </div>
      </div>
      
    </div>
  );
};

export default QuizRoom;
