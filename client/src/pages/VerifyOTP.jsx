import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import axios from 'axios';
import { API_BASE_URL } from '../config';

const VerifyOTP = () => {
  const [searchParams] = useSearchParams();
  const emailFromUrl = searchParams.get('email') || '';
  const [email] = useState(emailFromUrl);
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(60);

  useEffect(() => {
    if (cooldown > 0) {
      const timer = setInterval(() => setCooldown((prev) => prev - 1), 1000);
      return () => clearInterval(timer);
    }
  }, [cooldown]);

  const handleOtpChange = (element, index) => {
    if (isNaN(element.value)) return false;

    const newOtp = [...otp];
    newOtp[index] = element.value;
    setOtp(newOtp);

    // Auto-focus next input
    if (element.value !== '' && element.nextSibling) {
      element.nextSibling.focus();
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      const newOtp = [...otp];
      newOtp[index - 1] = '';
      setOtp(newOtp);
      e.target.previousSibling?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData('text').trim();
    if (/^\d{6}$/.test(pasteData)) {
      const digits = pasteData.split('');
      setOtp(digits);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    const fullOtp = otp.join('');

    if (fullOtp.length !== 6) {
      setError('Please enter the full 6-digit verification code.');
      return;
    }

    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/api/auth/verify-otp`, {
        email,
        otp: fullOtp,
      });

      localStorage.setItem('user', JSON.stringify(res.data));
      window.location.href = '/lobby';
    } catch (err) {
      setError(err.response?.data?.message || 'Verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setError('');
    setMessage('');
    try {
      const res = await axios.post(`${API_BASE_URL}/api/auth/resend-otp`, { email });
      setMessage(res.data.message || 'New code sent!');
      setCooldown(60);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to resend code.');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-900 px-4">
      <div className="max-w-md w-full bg-gray-800 p-8 rounded-2xl shadow-xl border border-gray-700 text-center">
        <div className="w-16 h-16 bg-purple-500/20 text-purple-400 rounded-full flex items-center justify-center text-3xl mx-auto mb-6">
          📧
        </div>
        
        <h2 className="text-3xl font-bold text-white mb-2">Verify Your Email</h2>
        <p className="text-gray-400 text-sm mb-6">
          We've sent a 6-digit verification code to <br />
          <span className="font-semibold text-purple-300">{email || 'your email'}</span>
        </p>

        {error && <div className="bg-red-500/10 border border-red-500 text-red-500 rounded p-3 mb-6 text-sm text-center">{error}</div>}
        {message && <div className="bg-emerald-500/10 border border-emerald-500 text-emerald-400 rounded p-3 mb-6 text-sm text-center">{message}</div>}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="flex justify-center gap-2" onPaste={handlePaste}>
            {otp.map((data, index) => (
              <input
                key={index}
                type="text"
                maxLength="1"
                value={data}
                onChange={(e) => handleOtpChange(e.target, index)}
                onKeyDown={(e) => handleKeyDown(e, index)}
                onFocus={(e) => e.target.select()}
                className="w-12 h-14 bg-gray-900 border-2 border-gray-600 rounded-xl text-center text-2xl font-bold text-purple-400 focus:border-purple-500 focus:outline-none transition-colors"
                required
              />
            ))}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 rounded-xl transition-colors shadow-lg disabled:opacity-50 text-lg"
          >
            {loading ? 'Verifying...' : 'Verify Code 🚀'}
          </button>
        </form>

        <div className="mt-8 text-sm text-gray-400">
          Didn't receive the code?{' '}
          {cooldown > 0 ? (
            <span className="text-gray-500 font-semibold">Resend in {cooldown}s</span>
          ) : (
            <button
              onClick={handleResend}
              className="text-purple-400 hover:text-purple-300 font-bold underline"
            >
              Resend Code
            </button>
          )}
        </div>

        <div className="mt-6 pt-6 border-t border-gray-700">
          <Link to="/login" className="text-gray-400 hover:text-white text-sm">
            ← Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
};

export default VerifyOTP;
