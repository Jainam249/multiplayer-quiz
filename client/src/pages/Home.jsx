import React from 'react';
import { Link } from 'react-router-dom';

const Home = () => {
  const user = JSON.parse(localStorage.getItem('user'));

  return (
    <div className="relative flex flex-col items-center justify-center min-h-[calc(100vh-64px)] bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100 px-4 overflow-hidden">
      {/* Decorative Blobs */}
      <div className="absolute top-10 -left-10 w-96 h-96 bg-purple-300 rounded-full mix-blend-multiply filter blur-3xl opacity-50 animate-blob"></div>
      <div className="absolute top-20 -right-10 w-96 h-96 bg-yellow-200 rounded-full mix-blend-multiply filter blur-3xl opacity-50 animate-blob" style={{ animationDelay: '2s' }}></div>
      <div className="absolute -bottom-20 left-40 w-96 h-96 bg-pink-300 rounded-full mix-blend-multiply filter blur-3xl opacity-50 animate-blob" style={{ animationDelay: '4s' }}></div>

      <div className="relative z-10 glass-card p-12 rounded-[3rem] text-center max-w-2xl w-full mx-auto animate-bounce-slight border-8 border-white">
        <div className="inline-block mb-6 px-6 py-2 bg-yellow-400 text-yellow-900 rounded-full font-black text-sm uppercase tracking-widest shadow-sm transform -rotate-2">Let's Play!</div>
        <h1 className="text-6xl md:text-7xl font-black text-slate-800 mb-6 drop-shadow-sm leading-tight">
          Quiz<span className="text-transparent bg-clip-text bg-gradient-to-r from-pink-500 to-orange-500">Party!</span>
        </h1>
        <p className="text-xl mb-10 text-slate-600 font-bold max-w-md mx-auto">
          Challenge your friends in real-time quiz battles. Join a room or host your own epic game night!
        </p>
        
        <div className="flex flex-col sm:flex-row gap-6 justify-center">
          {user ? (
            <Link to="/lobby" className="btn-primary w-full sm:w-auto">
              Go to Dashboard ✨
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn-primary w-full sm:w-auto">
                Login
              </Link>
              <Link to="/register" className="btn-secondary w-full sm:w-auto">
                Sign Up
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Home;
