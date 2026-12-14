import React, { useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config';

const PlayerMenu = ({ targetUserId, targetUserName, currentUserId, token, onClose, onViewProfile }) => {
  const [status, setStatus] = useState('');

  const handleAddFriend = async () => {
    try {
      const config = { headers: { Authorization: `Bearer ${token}` } };
      await axios.post(`${API_BASE_URL}/api/users/${targetUserId}/friend-request`, {}, config);
      setStatus('Request Sent!');
    } catch (error) {
      setStatus(error.response?.data?.message || 'Error sending request');
    }
  };

  if (targetUserId === currentUserId) return null;

  return (
    <div className="absolute top-14 left-1/2 -translate-x-1/2 z-50 w-48 bg-white rounded-2xl shadow-2xl border-2 border-indigo-100 p-2 animate-fade-in-up">
      <button 
        onClick={() => {
          onViewProfile(targetUserId);
          onClose();
        }}
        className="w-full text-left px-4 py-2 hover:bg-indigo-50 text-indigo-700 font-bold rounded-xl transition-colors mb-1"
      >
        👤 View Profile
      </button>
      
      {status ? (
        <div className="w-full text-center px-4 py-2 text-xs font-black text-pink-600 bg-pink-50 rounded-xl">
          {status}
        </div>
      ) : (
        <button 
          onClick={handleAddFriend}
          className="w-full text-left px-4 py-2 hover:bg-pink-50 text-pink-600 font-bold rounded-xl transition-colors"
        >
          ➕ Add Friend
        </button>
      )}
    </div>
  );
};

export default PlayerMenu;
