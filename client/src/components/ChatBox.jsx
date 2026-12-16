import React, { useState, useEffect, useRef } from 'react';
import { socket } from '../socket';

const ChatBox = ({ roomCode, user }) => {
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const messagesEndRef = useRef(null);

  useEffect(() => {
    socket.on('receive-message', (messageData) => {
      setMessages((prev) => [...prev, messageData]);
    });

    return () => {
      socket.off('receive-message');
    };
  }, []);

  useEffect(() => {
    if (messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  const sendMessage = (e) => {
    e.preventDefault();
    if (!inputMessage.trim()) return;

    socket.emit('send-message', {
      roomCode,
      text: inputMessage.trim().slice(0, 300)
    });
    setInputMessage('');
  };

  return (
    <div className="flex flex-col h-80 bg-gray-800 rounded-2xl border border-gray-700 shadow-xl overflow-hidden flex-shrink-0">
      <div className="bg-gray-700 p-3 border-b border-gray-600 flex justify-between items-center">
        <h3 className="font-bold text-gray-200 uppercase tracking-widest text-sm">Room Chat</h3>
        <span className="relative flex h-3 w-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
        </span>
      </div>
      
      <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
        {messages.map((msg, idx) => {
          const isMe = msg.senderId ? (msg.senderId === user._id) : (msg.sender === user.name);
          return (
            <div key={idx} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
              <span className="text-[10px] font-bold tracking-wider text-gray-400 mb-1 mx-1 uppercase">
                {msg.sender} • {msg.timestamp && !Number.isNaN(Date.parse(msg.timestamp))
                  ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : msg.timestamp}
              </span>
              <div className={`px-4 py-2 rounded-2xl max-w-[85%] text-sm shadow-sm break-words ${
                isMe 
                  ? 'bg-blue-600 text-white rounded-br-sm' 
                  : 'bg-gray-700 text-gray-200 rounded-bl-sm'
              }`}>
                {msg.text}
              </div>
            </div>
          );
        })}
        {messages.length === 0 && (
          <div className="h-full flex items-center justify-center text-gray-500 italic text-sm">
            Say hi to the lobby!
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={sendMessage} className="p-3 bg-gray-800 border-t border-gray-700 flex gap-2">
        <input
          type="text"
          value={inputMessage}
          onChange={(e) => setInputMessage(e.target.value)}
          placeholder="Type a message (max 300 chars)..."
          maxLength={300}
          className="flex-1 bg-gray-900 border border-gray-600 rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-blue-500 text-white"
        />
        <button
          type="submit"
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg transition-colors text-sm"
        >
          Send
        </button>
      </form>
    </div>
  );
};

export default ChatBox;
