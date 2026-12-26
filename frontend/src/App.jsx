import React, { useEffect, useRef, useState } from 'react';
import { CropIcon3D, Logo3D } from './components/Icons3D';
import DecisionCard from './components/DecisionCard';
import ActivityLog from './components/ActivityLog';
import PriceChart from './components/PriceChart';
import AdvisorPage from './components/AdvisorPage';
import AuthModal from './components/AuthModal';

const QUICK_CHIPS = {
  ta: [
    'மதுரை சந்தையில் தக்காளி இன்று விற்கலாமா அல்லது காத்திருக்கலாமா?',
    'கோயம்பேடு வெங்காயம் விலை மற்றும் 7 நாள் கணிப்பு என்ன?',
    'ஈரோடு மஞ்சள் விற்கலாமா? அருகிலுள்ள சந்தை ஒப்பிடு',
    'சொட்டு நீர்ப்பாசன மானியம் மற்றும் மதுரை வானிலை சொல்',
  ],
  en: [
    'Should I sell Tomato in Madurai today or wait?',
    'Check Onion price, forecast and nearby mandis for Koyambedu',
    'Should I sell Turmeric in Erode now?',
    'Show irrigation subsidies and weather in Coimbatore',
  ],
};

export default function App() {
  const [page, setPage] = useState('agent'); // 'agent' | 'advisor'
  const [lang, setLang] = useState('ta');
  const [crops, setCrops] = useState([]);
  const [markets, setMarkets] = useState([]);
  const [selectedCrop, setSelectedCrop] = useState('Tomato');
  const [selectedMandi, setSelectedMandi] = useState('Madurai');
  const [transportCost, setTransportCost] = useState('');

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'வணக்கம் விவசாயி! உங்கள் பயிர் மற்றும் தமிழ்நாடு சந்தையைச் சொல்லுங்கள் — இன்றே விற்கலாமா (SELL) அல்லது காத்திருக்கலாமா (WAIT) என கருவிகள் மூலம் சரிபார்த்துச் சொல்கிறேன்.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);

  const [decisionCard, setDecisionCard] = useState(null);
  const [activityLog, setActivityLog] = useState([]);
  const [agentMode, setAgentMode] = useState('');
  const [chartData, setChartData] = useState(null);
  const [pendingAlert, setPendingAlert] = useState(null);
  const [savedAlerts, setSavedAlerts] = useState([]);
  const [statusInfo, setStatusInfo] = useState(null);

  // Auth
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('uzhavan_user') || 'null');
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('uzhavan_token') || '');
  const [authOpen, setAuthOpen] = useState(false);

  const chatEndRef = useRef(null);

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function loadInitialData() {
    try {
      const [cRes, mRes, sRes, aRes] = await Promise.all([
        fetch('/api/crops'),
        fetch('/api/markets'),
        fetch('/api/status'),
        fetch('/api/alerts/list'),
      ]);
      if (cRes.ok) setCrops(await cRes.json());
      if (mRes.ok) setMarkets(await mRes.json());
      if (sRes.ok) setStatusInfo(await sRes.json());
      if (aRes.ok) {
        const ad = await aRes.json();
        setSavedAlerts(ad.alerts || []);
      }
      // Run an initial quick analysis for Tomato @ Madurai so screen has rich live visuals immediately
      await sendAgentMessage(
        lang === 'ta' ? 'மதுரை சந்தையில் தக்காளி இன்று விற்கலாமா?' : 'Should I sell Tomato in Madurai today?',
        true
      );
    } catch (e) {
      console.error('Bootstrap load error:', e);
    }
  }

  async function sendAgentMessage(customText = null, silentUserBubble = false) {
    const query = (customText ?? input).trim();
    if (!query || loading) return;

    if (!silentUserBubble) {
      setMessages((prev) => [...prev, { role: 'user', text: query }]);
      setInput('');
    }
    setLoading(true);
    try {
      const body = {
        message: query,
        language: lang,
        default_crop: customText ? selectedCrop : null,
        default_mandi: customText ? selectedMandi : null,
        transport_cost_per_quintal: transportCost !== '' ? Number(transportCost) : null,
      };
      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!silentUserBubble) {
        setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
      }
      if (data.decision_card) setDecisionCard(data.decision_card);
      if (data.activity_log) setActivityLog(data.activity_log);
      if (data.mode) setAgentMode(data.mode);
      if (data.chart_data) setChartData(data.chart_data);
      setPendingAlert(data.pending_alert || null);
    } catch (e) {
      if (!silentUserBubble) {
        setMessages((prev) => [...prev, { role: 'assistant', text: `⚠️ Error: ${e.message}` }]);
      }
    }
    setLoading(false);
  }

  function handleAnalyzeSelection() {
    const prompt =
      lang === 'ta'
        ? `${selectedMandi} சந்தையில் ${selectedCrop} இன்று விற்கலாமா அல்லது காத்திருக்கலாமா?`
        : `Should I sell ${selectedCrop} in ${selectedMandi} today or wait?`;
    sendAgentMessage(prompt, false);
  }

  async function confirmPendingAlert() {
    if (!pendingAlert) return;
    try {
      const res = await fetch('/api/alerts/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ ...pendingAlert, confirmed: true }),
      });
      const data = await res.json();
      if (data.saved) {
        setPendingAlert(null);
        const listRes = await fetch('/api/alerts/list');
        if (listRes.ok) {
          const ld = await listRes.json();
          setSavedAlerts(ld.alerts || []);
        }
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text:
              lang === 'ta'
                ? `✅ எச்சரிக்கை சேமிக்கப்பட்டது: ${data.alert.mandi} - ${data.alert.crop} (${data.alert.condition})`
                : `✅ Alert saved: ${data.alert.crop} at ${data.alert.mandi} (${data.alert.condition})`,
          },
        ]);
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function deleteAlert(id) {
    await fetch(`/api/alerts/${id}`, { method: 'DELETE' });
    setSavedAlerts((prev) => prev.filter((a) => a.id !== id));
  }

  function startVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      alert(lang === 'ta' ? 'உங்கள் உலாவியில் குரல் உள்ளீடு ஆதரிக்கப்படவில்லை.' : 'Speech recognition not supported in this browser.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = lang === 'ta' ? 'ta-IN' : 'en-IN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  return (
    <div className="app-shell">
      {/* TOP BAR */}
      <header className="top-nav-3d">
        <div className="brand-group">
          <Logo3D size={42} />
          <div>
            <h1 className="brand-title">
              {lang === 'ta' ? 'உழவன் முகவர்' : 'Uzhavan Agent'}
              <span className="version-tag">AI</span>
            </h1>
            <p className="brand-sub">
              {lang === 'ta' ? 'தமிழ்நாடு மண்டி விலை & விற்பனை ஆலோசனை' : 'Tamil Nadu Mandi Decision & Farmer Advisor'}
            </p>
          </div>
        </div>

        <nav className="nav-tabs">
          <button
            type="button"
            className={`nav-tab-3d ${page === 'agent' ? 'active' : ''}`}
            onClick={() => setPage('agent')}
          >
            🤖 {lang === 'ta' ? 'சந்தை முகவர்' : 'Market Agent'}
          </button>
          <button
            type="button"
            className={`nav-tab-3d ${page === 'advisor' ? 'active' : ''}`}
            onClick={() => setPage('advisor')}
          >
            🌾 {lang === 'ta' ? 'வேளாண் ஆலோசகர்' : 'Advisor'}
          </button>
        </nav>

        <div className="header-controls">
          {statusInfo && (
            <span className="status-chip" title="Database provenance">
              {statusInfo.live_records > 0 ? '🟢 Live + Demo' : '⚠️ Demo data'}
            </span>
          )}
          <button
            type="button"
            className="lang-toggle-3d"
            onClick={() => setLang((l) => (l === 'ta' ? 'en' : 'ta'))}
          >
            🌐 {lang === 'ta' ? 'தமிழ் / EN' : 'EN / தமிழ்'}
          </button>
          <button type="button" className="auth-btn-3d" onClick={() => setAuthOpen(true)}>
            👤 {user ? user.full_name.split(' ')[0] : lang === 'ta' ? 'உள்நுழைவு' : 'Sign In'}
          </button>
        </div>
      </header>

      {page === 'advisor' ? (
        <main className="main-container">
          <AdvisorPage lang={lang} />
        </main>
      ) : (
        <main className="main-container">
          {/* QUICK SELECTOR BAR */}
          <section className="card-3d quick-selector">
            <div className="selector-row">
              <div className="sel-group">
                <label>{lang === 'ta' ? 'பயிர்' : 'Crop'}</label>
                <select
                  value={selectedCrop}
                  onChange={(e) => setSelectedCrop(e.target.value)}
                  className="input-3d"
                >
                  {(crops.length ? crops : [{ id: 'Tomato', name_en: 'Tomato', name_ta: 'தக்காளி' }]).map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'ta' ? `${c.name_ta} (${c.name_en})` : c.name_en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sel-group">
                <label>{lang === 'ta' ? 'சந்தை (மண்டி)' : 'Tamil Nadu Mandi'}</label>
                <select
                  value={selectedMandi}
                  onChange={(e) => setSelectedMandi(e.target.value)}
                  className="input-3d"
                >
                  {(markets.length ? markets : [{ market: 'Madurai', district: 'Madurai' }]).map((m) => (
                    <option key={m.market} value={m.market}>
                      {m.market} ({m.district})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sel-group">
                <label>{lang === 'ta' ? 'போக்குவரத்து செலவு (விருப்பம் ₹/qtl)' : 'Transport Cost (Optional ₹/qtl)'}</label>
                <input
                  type="number"
                  min="0"
                  placeholder={lang === 'ta' ? 'சேர்க்கவில்லை' : 'Not included'}
                  value={transportCost}
                  onChange={(e) => setTransportCost(e.target.value)}
                  className="input-3d"
                />
              </div>

              <button type="button" className="btn-primary-3d analyze-btn" onClick={handleAnalyzeSelection} disabled={loading}>
                {loading ? '⏳' : '⚡'} {lang === 'ta' ? 'ஆய்வு செய்' : 'Analyze'}
              </button>
            </div>

            <div className="crop-pills-scroll">
              {crops.slice(0, 10).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`crop-chip-3d ${selectedCrop === c.id ? 'active' : ''}`}
                  onClick={() => setSelectedCrop(c.id)}
                >
                  <CropIcon3D crop={c.id} size={20} />
                  <span>{lang === 'ta' ? c.name_ta : c.name_en}</span>
                </button>
              ))}
            </div>
          </section>

          {/* WORKSPACE 2-COLUMN GRID */}
          <div className="workspace-grid">
            {/* LEFT: AGENT CHAT + PENDING ALERT + SAVED ALERTS */}
            <div className="left-col">
              <section className="card-3d chat-panel">
                <div className="chat-panel-head">
                  <h3>💬 {lang === 'ta' ? 'உழவன் AI உரையாடல்' : 'Uzhavan AI Chat'}</h3>
                  <span className="muted-sm">{lang === 'ta' ? 'தமிழ் & English' : 'Bilingual Tool Agent'}</span>
                </div>

                <div className="chips-wrap">
                  {QUICK_CHIPS[lang].map((chip, idx) => (
                    <button key={idx} type="button" className="suggest-chip" onClick={() => sendAgentMessage(chip, false)}>
                      {chip}
                    </button>
                  ))}
                </div>

                <div className="chat-feed">
                  {messages.map((m, i) => (
                    <div key={i} className={`chat-bubble ${m.role === 'user' ? 'bubble-user' : 'bubble-bot'}`}>
                      <div className="bubble-text">{m.text}</div>
                    </div>
                  ))}
                  {loading && (
                    <div className="chat-bubble bubble-bot">
                      <div className="bubble-text">⏳ {lang === 'ta' ? 'சந்தை கருவிகளைச் சரிபார்க்கிறது...' : 'Running market tools...'}</div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {pendingAlert && (
                  <div className="alert-confirm-box">
                    <div>
                      <strong>🔔 {lang === 'ta' ? 'எச்சரிக்கை உறுதிப்படுத்தல்' : 'Confirm Price Alert'}</strong>
                      <div className="muted-sm">
                        {pendingAlert.crop} @ {pendingAlert.mandi} — <code>{pendingAlert.condition}</code>
                      </div>
                    </div>
                    <div className="confirm-btns">
                      <button type="button" className="btn-primary-3d" onClick={confirmPendingAlert}>
                        ✓ {lang === 'ta' ? 'உறுதிசெய்' : 'Confirm & Save'}
                      </button>
                      <button type="button" className="btn-outline-3d" onClick={() => setPendingAlert(null)}>
                        ✕
                      </button>
                    </div>
                  </div>
                )}

                <form
                  className="chat-input-bar"
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendAgentMessage();
                  }}
                >
                  <button
                    type="button"
                    className={`mic-btn-3d ${listening ? 'mic-active' : ''}`}
                    onClick={startVoiceInput}
                    title={lang === 'ta' ? 'குரல் உள்ளீடு' : 'Voice Input'}
                  >
                    🎙️
                  </button>
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={
                      lang === 'ta'
                        ? 'எ.கா: மதுரையில் தக்காளி இன்று விற்கலாமா?'
                        : 'Ask: Should I sell Onion in Koyambedu today?'
                    }
                    className="input-3d chat-text-input"
                  />
                  <button type="submit" className="btn-primary-3d" disabled={loading}>
                    {lang === 'ta' ? 'கேள்' : 'Send'}
                  </button>
                </form>
              </section>

              {/* SAVED ALERTS */}
              <section className="card-3d alerts-panel">
                <div className="activity-header">
                  <h4>🔔 {lang === 'ta' ? 'உறுதிப்படுத்தப்பட்ட எச்சரிக்கைகள்' : 'Confirmed Farmer Alerts'}</h4>
                  <span className="count-pill">{savedAlerts.length}</span>
                </div>
                {savedAlerts.length === 0 ? (
                  <p className="muted-sm">
                    {lang === 'ta' ? 'சேமிக்கப்பட்ட எச்சரிக்கைகள் இல்லை.' : 'No saved alerts yet. Confirm an alert to save it.'}
                  </p>
                ) : (
                  <div className="saved-alerts-list">
                    {savedAlerts.map((a) => (
                      <div className="saved-alert-item" key={a.id}>
                        <div>
                          <strong>{a.crop}</strong> @ {a.mandi}
                          <div className="muted-sm">{a.condition}</div>
                        </div>
                        <button type="button" className="close-x" onClick={() => deleteAlert(a.id)}>🗑️</button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* RIGHT: DECISION CARD + PRICE CHART + ACTIVITY LOG */}
            <div className="right-col">
              <DecisionCard
                decisionCard={decisionCard}
                lang={lang}
                onQuickAlert={(pending) => setPendingAlert(pending)}
              />
              <PriceChart chartData={chartData} decisionCard={decisionCard} lang={lang} />
              <ActivityLog activityLog={activityLog} mode={agentMode} lang={lang} />
            </div>
          </div>
        </main>
      )}

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        user={user}
        lang={lang}
        onAuthSuccess={(u, tok) => {
          setUser(u);
          setToken(tok);
          localStorage.setItem('uzhavan_user', JSON.stringify(u));
          localStorage.setItem('uzhavan_token', tok);
        }}
        onLogout={() => {
          setUser(null);
          setToken('');
          localStorage.removeItem('uzhavan_user');
          localStorage.removeItem('uzhavan_token');
        }}
      />
    </div>
  );
}
