import React, { useState } from 'react';

export default function AuthModal({ isOpen, onClose, user, onAuthSuccess, onLogout, lang = 'ta' }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({
    full_name: '', phone: '', password: '', district: 'Madurai', preferred_mandi: 'Madurai',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const url = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { phone: form.phone, password: form.password }
          : {
              full_name: form.full_name, phone: form.phone, password: form.password,
              district: form.district, preferred_mandi: form.preferred_mandi, preferred_crops: ['Tomato', 'Onion'],
            };
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) setError(data.detail || 'Authentication failed');
      else {
        onAuthSuccess(data.user, data.token);
        onClose();
      }
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="section-head-row" style={{ marginBottom: 14 }}>
          <h3 className="card-title">
            {user ? (lang === 'ta' ? 'விவசாயி சுயவிவரம்' : 'Farmer Profile') : mode === 'login' ? (lang === 'ta' ? 'விவசாயி உள்நுழைவு' : 'Farmer Sign In') : (lang === 'ta' ? 'புதிய கணக்கு' : 'Register Farmer')}
          </h3>
          <button type="button" className="icon-btn" onClick={onClose}>✕</button>
        </div>

        {user ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div><strong>{user.full_name}</strong></div>
            <div className="muted-sm">📞 {user.phone} • 📍 {user.preferred_mandi} ({user.district})</div>
            <div className="muted-sm">🔐 PBKDF2 Salted Auth Active</div>
            <button type="button" className="btn-ghost" onClick={() => { onLogout(); onClose(); }}>
              {lang === 'ta' ? 'வெளியேறு' : 'Sign Out'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {mode === 'register' && (
              <>
                <input
                  type="text" required placeholder={lang === 'ta' ? 'முழு பெயர்' : 'Full Name'}
                  value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="field-input"
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <input type="text" placeholder="District" value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} className="field-input" />
                  <input type="text" placeholder="Mandi" value={form.preferred_mandi} onChange={(e) => setForm({ ...form, preferred_mandi: e.target.value })} className="field-input" />
                </div>
              </>
            )}
            <input type="tel" required placeholder={lang === 'ta' ? '10 இலக்க கைபேசி எண்' : '10-digit Mobile Number'} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="field-input" />
            <input type="password" required minLength={4} placeholder={lang === 'ta' ? 'கடவுச்சொல் / PIN' : 'Password / PIN'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="field-input" />
            {error && <div className="error-banner">{error}</div>}
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? '...' : mode === 'login' ? (lang === 'ta' ? 'உள்நுழை' : 'Sign In') : (lang === 'ta' ? 'பதிவு செய்' : 'Register')}
            </button>
            <button type="button" className="text-link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
              {mode === 'login' ? (lang === 'ta' ? 'புதிய கணக்கு உருவாக்கவா?' : 'Create new account') : (lang === 'ta' ? 'ஏற்கனவே கணக்கு உள்ளதா?' : 'Back to Sign In')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
