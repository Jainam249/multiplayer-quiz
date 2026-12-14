import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { API_BASE_URL } from '../config';

const Register = () => {
  const [formData, setFormData] = useState({ name: '', email: '', password: '', username: '' });
  const [error, setError] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const onChange = (e) => {
    setFormData((prevState) => ({
      ...prevState,
      [e.target.name]: e.target.value.trim(),
    }));
  };

  const handleInitialSubmit = (e) => {
    e.preventDefault();
    setError('');
    
    const { username } = formData;
    if (!/^[a-zA-Z0-9_]{4,12}$/.test(username) || /^_+$/.test(username)) {
      setError('Username must be 4-12 characters, only letters/numbers/underscores, and not just underscores.');
      return;
    }
    
    setShowConfirm(true);
  };

  const executeRegistration = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await axios.post(`${API_BASE_URL}/api/auth/register`, formData);
      setShowConfirm(false);
      navigate(`/verify-otp?email=${encodeURIComponent(res.data.email || formData.email)}`);
    } catch (err) {
      setShowConfirm(false);
      setError(err.response?.data?.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-900 px-4 relative">
      <div className="max-w-md w-full bg-gray-800 p-8 rounded-2xl shadow-xl border border-gray-700">
        <h2 className="text-3xl font-bold text-center text-white mb-8">Create Account</h2>
        {error && <div className="bg-red-500/10 border border-red-500 text-red-500 rounded p-3 mb-4 text-sm text-center">{error}</div>}
        <form onSubmit={handleInitialSubmit} className="space-y-6">
          <div>
            <label className="block text-gray-400 text-sm mb-2" htmlFor="name">Full Name</label>
            <input
              type="text"
              id="name"
              name="name"
              value={formData.name}
              onChange={onChange}
              className="w-full px-4 py-3 bg-gray-900 border border-gray-600 rounded-lg focus:outline-none focus:border-purple-500 text-white transition-colors"
              required
            />
          </div>
          <div>
            <label className="block text-gray-400 text-sm mb-2" htmlFor="username">Username (Unique)</label>
            <input
              type="text"
              id="username"
              name="username"
              value={formData.username}
              onChange={onChange}
              className="w-full px-4 py-3 bg-gray-900 border border-gray-600 rounded-lg focus:outline-none focus:border-purple-500 text-white transition-colors lowercase"
              placeholder="e.g. quiz_king"
              required
            />
          </div>
          <div>
            <label className="block text-gray-400 text-sm mb-2" htmlFor="email">Email Address</label>
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={onChange}
              className="w-full px-4 py-3 bg-gray-900 border border-gray-600 rounded-lg focus:outline-none focus:border-purple-500 text-white transition-colors"
              required
            />
          </div>
          <div>
            <label className="block text-gray-400 text-sm mb-2" htmlFor="password">Password</label>
            <input
              type="password"
              id="password"
              name="password"
              value={formData.password}
              onChange={onChange}
              className="w-full px-4 py-3 bg-gray-900 border border-gray-600 rounded-lg focus:outline-none focus:border-purple-500 text-white transition-colors"
              required
              minLength="6"
            />
          </div>
          
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 rounded-lg transition-colors mt-4 disabled:opacity-50"
          >
            {loading ? 'Sending Code...' : 'Sign Up'}
          </button>
        </form>

        <p className="text-gray-400 text-center mt-6">
          Already have an account? <Link to="/login" className="text-purple-400 hover:text-purple-300 font-medium">Log in</Link>
        </p>
      </div>

      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-gray-800 rounded-2xl p-6 max-w-sm w-full border border-gray-700 shadow-2xl">
            <h3 className="text-xl font-bold text-white mb-4 text-center">Confirm Username</h3>
            <p className="text-gray-300 text-center mb-6">
              Do you want to keep your username <span className="font-bold text-purple-400">"{formData.username}"</span> or would you like to change it?
            </p>
            <div className="flex gap-4">
              <button 
                onClick={() => setShowConfirm(false)}
                disabled={loading}
                className="flex-1 py-2 rounded-lg bg-gray-700 text-gray-300 hover:bg-gray-600 transition-colors font-bold"
              >
                Go Back
              </button>
              <button 
                onClick={executeRegistration}
                disabled={loading}
                className="flex-1 py-2 rounded-lg bg-purple-600 text-white hover:bg-purple-700 transition-colors font-bold disabled:opacity-50"
              >
                {loading ? 'Sending...' : 'Continue'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Register;
