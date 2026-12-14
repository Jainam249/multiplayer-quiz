import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { socket } from '../socket';
import { useNavigate } from 'react-router-dom';
import { useToast } from './Toast';
import { API_BASE_URL } from '../config';

const FriendsDropdown = ({ user }) => {
  const { showToast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [friends, setFriends] = useState([]);
  const [requests, setRequests] = useState([]);
  
  // Search States
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [recentSearches, setRecentSearches] = useState([]);

  const dropdownRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    // Load recent searches from localStorage
    const saved = localStorage.getItem('recentSearches');
    if (saved) {
      setRecentSearches(JSON.parse(saved));
    }
  }, []);

  const fetchFriendsData = async () => {
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const res = await axios.get(`${API_BASE_URL}/api/auth/me`, config);
      setFriends(res.data.friends || []);
      setRequests(res.data.friendRequests || []);
    } catch (err) {
      console.error('Failed to fetch friends data', err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchFriendsData();
    }
  }, [isOpen]);

  useEffect(() => {
    const handleStatusChange = ({ userId, status }) => {
      setFriends(prev => prev.map(f => 
        f._id === userId ? { ...f, isOnline: status === 'online' } : f
      ));
    };

    socket.on('user-status-changed', handleStatusChange);

    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
        setSearchQuery('');
        setSearchResults([]);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    
    return () => {
      socket.off('user-status-changed', handleStatusChange);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const performSearch = async (query) => {
    setIsSearching(true);
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      const res = await axios.get(`${API_BASE_URL}/api/users/search?q=${encodeURIComponent(query)}`, config);
      setSearchResults(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (searchQuery.trim().length > 0) {
        performSearch(searchQuery.trim());
      } else {
        setSearchResults([]);
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  const saveRecentSearch = (targetUser) => {
    const newRecent = [targetUser, ...recentSearches.filter(u => u._id !== targetUser._id)].slice(0, 3);
    setRecentSearches(newRecent);
    localStorage.setItem('recentSearches', JSON.stringify(newRecent));
  };

  const handleSendRequest = async (targetUser) => {
    try {
      saveRecentSearch(targetUser);
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      await axios.post(`${API_BASE_URL}/api/users/${targetUser._id}/friend-request`, {}, config);
      showToast('Friend request sent!', 'success');
    } catch (err) {
      showToast(err.response?.data?.message || 'Error sending request', 'error');
    }
  };

  const handleAccept = async (id) => {
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      await axios.post(`${API_BASE_URL}/api/users/${id}/accept-request`, {}, config);
      fetchFriendsData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleReject = async (id) => {
    try {
      const config = { headers: { Authorization: `Bearer ${user.token}` } };
      await axios.post(`${API_BASE_URL}/api/users/${id}/decline-request`, {}, config);
      fetchFriendsData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleInvite = (friendId) => {
    const currentRoom = localStorage.getItem('currentRoomCode');
    if (!currentRoom) {
      showToast("You need to host a room first before inviting friends!", 'info');
      return;
    }
    socket.emit('invite-friend', {
      targetUserId: friendId,
      roomCode: currentRoom
    });
    showToast("Invite sent!", 'success');
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="text-slate-500 font-bold hover:text-indigo-600 transition-colors flex items-center gap-1"
      >
        Friends
        {requests.length > 0 && (
          <span className="bg-rose-500 text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center">
            {requests.length}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute top-full right-0 mt-4 w-96 bg-white rounded-2xl shadow-xl border-2 border-slate-100 overflow-hidden z-50">
          
          {/* Search Bar */}
          <div className="p-4 bg-slate-50 border-b border-slate-100">
            <input 
              type="text" 
              placeholder="Search by username or #CODE" 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500 font-medium text-sm text-slate-900"
            />
          </div>
          
          <div className="max-h-96 overflow-y-auto">
            
            {/* Search Results */}
            {searchQuery.trim().length > 0 ? (
              <div className="p-4">
                <h4 className="text-xs font-bold text-slate-400 uppercase mb-2">Search Results</h4>
                {isSearching ? (
                  <p className="text-sm text-slate-500 italic">Searching...</p>
                ) : searchResults.length === 0 ? (
                  <p className="text-sm text-slate-500 italic">No players found.</p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {searchResults.map(result => {
                      const isFriend = friends.some(f => f._id === result._id);
                      const isSelf = user._id === result._id;
                      return (
                        <div key={result._id} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <img src={result.profilePhoto} alt={result.name} className="w-8 h-8 rounded-full bg-slate-200" />
                            <div className="flex flex-col">
                              <span className="font-bold text-sm text-slate-700">{result.name}</span>
                              {result.username && (
                                <span className="text-xs text-slate-400">@{result.username} <span className="text-indigo-400">{result.uniqueCode}</span></span>
                              )}
                            </div>
                          </div>
                          {isFriend ? (
                            <span className="text-xs font-bold text-slate-400 px-3">Friend</span>
                          ) : isSelf ? (
                            <span className="text-xs font-bold text-slate-400 px-3">You</span>
                          ) : (
                            <button onClick={() => handleSendRequest(result)} className="bg-indigo-100 hover:bg-indigo-200 text-indigo-600 p-1 rounded-lg text-xs font-bold px-3 transition-colors">
                              Add
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Recent Searches */}
                {recentSearches.length > 0 && (
                  <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                    <h4 className="text-xs font-bold text-slate-400 uppercase mb-2">Recent Searches</h4>
                    <div className="flex flex-col gap-3">
                      {recentSearches.map(recent => {
                        const isFriend = friends.some(f => f._id === recent._id);
                        const isSelf = user._id === recent._id;
                        return (
                          <div key={recent._id} className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <img src={recent.profilePhoto} alt={recent.name} className="w-8 h-8 rounded-full bg-slate-200" />
                              <div className="flex flex-col">
                                <span className="font-bold text-sm text-slate-700">{recent.name}</span>
                                {recent.username && (
                                  <span className="text-xs text-slate-400">@{recent.username}</span>
                                )}
                              </div>
                            </div>
                            {isFriend ? (
                              <span className="text-xs font-bold text-slate-400 px-2">Friend</span>
                            ) : isSelf ? (
                              <span className="text-xs font-bold text-slate-400 px-2">You</span>
                            ) : (
                              <button onClick={() => handleSendRequest(recent)} className="bg-indigo-100 hover:bg-indigo-200 text-indigo-600 p-1 rounded-lg text-xs font-bold px-2 transition-colors">
                                Add
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Friend Requests */}
                {requests.length > 0 && (
                  <div className="p-4 border-b border-slate-100">
                    <h4 className="text-xs font-bold text-slate-400 uppercase mb-2">Pending Requests</h4>
                    <div className="flex flex-col gap-3">
                      {requests.map(req => (
                        <div key={req._id} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <img src={req.profilePhoto} alt={req.name} className="w-8 h-8 rounded-full bg-slate-200" />
                            <span className="font-bold text-sm text-slate-700">{req.name}</span>
                          </div>
                          <div className="flex gap-1">
                            <button onClick={() => handleAccept(req._id)} className="bg-emerald-500 hover:bg-emerald-600 text-white p-1 rounded-lg text-xs font-bold px-2 transition-colors">Accept</button>
                            <button onClick={() => handleReject(req._id)} className="bg-rose-100 hover:bg-rose-200 text-rose-600 p-1 rounded-lg text-xs font-bold px-2 transition-colors">Reject</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Friends List */}
                <div className="p-4">
                  <h4 className="text-xs font-bold text-slate-400 uppercase mb-2">My Friends</h4>
                  {friends.length === 0 ? (
                    <p className="text-sm text-slate-500 italic">No friends yet.</p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {friends.map(friend => (
                        <div key={friend._id} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="relative">
                              <img src={friend.profilePhoto} alt={friend.name} className="w-8 h-8 rounded-full bg-slate-200" />
                              <div className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-white ${friend.isOnline ? 'bg-emerald-500' : 'bg-slate-300'}`}></div>
                            </div>
                            <span className="font-bold text-sm text-slate-700">{friend.name}</span>
                          </div>
                          {friend.isOnline && (
                            <button onClick={() => handleInvite(friend._id)} className="text-xs font-bold text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50 px-2 py-1 rounded-lg transition-colors">
                              Invite
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default FriendsDropdown;
