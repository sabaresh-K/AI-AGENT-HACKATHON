import React, { useEffect, useRef, useState } from 'react';
import { CropIcon3D, Logo3D, MandiPin3D } from './components/Icons3D';
import DecisionCard from './components/DecisionCard';
import ActivityLog from './components/ActivityLog';
import PriceChart from './components/PriceChart';
import AdvisorPage from './components/AdvisorPage';
import AuthModal from './components/AuthModal';

const QUICK_CHIPS = {
  ta: [
    'மதுரை சந்தையில் தக்காளி இன்று விற்கலாமா?',
    'கோயம்பேடு வெங்காயம் 7 நாள் கணிப்பு என்ன?',
    'ஈரோடு மஞ்சள் விற்கலாமா அல்லது காத்திருக்கலாமா?',
    'சொட்டு நீர்ப்பாசன மானியம் & மதுரை வானிலை',
  ],
  en: [
    'Should I sell Tomato in Madurai today?',
    'Check Onion price & nearby mandis at Koyambedu',
    'Should I sell Turmeric in Erode or wait?',
    'Show irrigation subsidies and weather in Salem',
  ],
};

export default function App() {
  const [page, setPage] = useState('agent'); // 'agent' | 'advisor' | 'mandis' | 'alerts'
  const [lang, setLang] = useState('ta');
  const [crops, setCrops] = useState([]);
  const [markets, setMarkets] = useState([]);
  const [marketSearch, setMarketSearch] = useState('');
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

  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('uzhavan_user') || 'null'); }
    catch { return null; }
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
        fetch('/api/crops'), fetch('/api/markets'), fetch('/api/status'), fetch('/api/alerts/list'),
      ]);
      if (cRes.ok) setCrops(await cRes.json());
      if (mRes.ok) setMarkets(await mRes.json());
      if (sRes.ok) setStatusInfo(await sRes.json());
      if (aRes.ok) {
        const ad = await aRes.json();
        setSavedAlerts(ad.alerts || []);
      }
      await sendAgentMessage('மதுரை சந்தையில் தக்காளி இன்று விற்கலாமா?', true);
    } catch (e) {
      console.error('Init error:', e);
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
      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: query,
          language: lang,
          default_crop: customText ? selectedCrop : null,
          default_mandi: customText ? selectedMandi : null,
          transport_cost_per_quintal: transportCost !== '' ? Number(transportCost) : null,
        }),
      });
      const data = await res.json();
      if (!silentUserBubble) setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
      if (data.decision_card) setDecisionCard(data.decision_card);
      if (data.activity_log) setActivityLog(data.activity_log);
      if (data.mode) setAgentMode(data.mode);
      if (data.chart_data) setChartData(data.chart_data);
      setPendingAlert(data.pending_alert || null);
    } catch (e) {
      if (!silentUserBubble) setMessages((prev) => [...prev, { role: 'assistant', text: `⚠️ Error: ${e.message}` }]);
    }
    setLoading(false);
  }

  function handleAnalyzeSelection(cropOverride = null, mandiOverride = null) {
    const c = cropOverride || selectedCrop;
    const m = mandiOverride || selectedMandi;
    if (cropOverride) setSelectedCrop(cropOverride);
    if (mandiOverride) setSelectedMandi(mandiOverride);
    setPage('agent');
    const prompt = lang === 'ta'
      ? `${m} சந்தையில் ${c} இன்று விற்கலாமா அல்லது காத்திருக்கலாமா?`
      : `Should I sell ${c} in ${m} today or wait?`;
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
        if (listRes.ok) setSavedAlerts((await listRes.json()).alerts || []);
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: lang === 'ta'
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
      alert(lang === 'ta' ? 'குரல் உள்ளீடு இந்த உலாவியில் இல்லை.' : 'Speech recognition unavailable in this browser.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = lang === 'ta' ? 'ta-IN' : 'en-IN';
    setListening(true);
    rec.onresult = (e) => { setInput(e.results[0][0].transcript); setListening(false); };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  const filteredMarkets = markets.filter(
    (m) => m.market.toLowerCase().includes(marketSearch.toLowerCase()) || m.district.toLowerCase().includes(marketSearch.toLowerCase())
  );

  return (
    <div className="shell">
      {/* SIDEBAR RAIL */}
      <aside className="rail">
        <div className="rail-brand">
          <Logo3D size={40} />
          <div>
            <div className="rail-title">{lang === 'ta' ? 'உழவன் முகவர்' : 'Uzhavan Agent'}</div>
            <div className="rail-sub">Tamil Nadu Mandi AI</div>
          </div>
        </div>

        <nav className="rail-nav">
          {[
            ['agent', '🤖', lang === 'ta' ? 'சந்தை Copilot' : 'Mandi Copilot'],
            ['advisor', '🌾', lang === 'ta' ? 'வேளாண் ஆலோசகர்' : 'Farmer Advisor'],
            ['mandis', '📍', lang === 'ta' ? '177 மண்டிகள்' : 'TN Mandis (177)'],
            ['alerts', '🔔', lang === 'ta' ? `எச்சரிக்கைகள் (${savedAlerts.length})` : `Alerts (${savedAlerts.length})`],
          ].map(([id, icon, label]) => (
            <button
              key={id}
              type="button"
              className={`rail-link ${page === id ? 'active' : ''}`}
              onClick={() => setPage(id)}
            >
              <span>{icon}</span>
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="rail-card">
          <div className="rail-card-title">{lang === 'ta' ? 'விரைவு ஆய்வு' : 'Quick Analyze'}</div>
          <label className="field-lbl">{lang === 'ta' ? 'பயிர்' : 'Crop'}</label>
          <select value={selectedCrop} onChange={(e) => setSelectedCrop(e.target.value)} className="field-input">
            {(crops.length ? crops : [{ id: 'Tomato', name_en: 'Tomato', name_ta: 'தக்காளி' }]).map((c) => (
              <option key={c.id} value={c.id}>{lang === 'ta' ? `${c.name_ta} (${c.name_en})` : c.name_en}</option>
            ))}
          </select>

          <label className="field-lbl">{lang === 'ta' ? 'மண்டி' : 'Mandi'}</label>
          <select value={selectedMandi} onChange={(e) => setSelectedMandi(e.target.value)} className="field-input">
            {(markets.length ? markets : [{ market: 'Madurai', district: 'Madurai' }]).map((m) => (
              <option key={m.market} value={m.market}>{m.market} ({m.district})</option>
            ))}
          </select>

          <label className="field-lbl">{lang === 'ta' ? 'போக்குவரத்து ₹/qtl (விருப்பம்)' : 'Transport ₹/qtl (Optional)'}</label>
          <input
            type="number"
            min="0"
            placeholder={lang === 'ta' ? 'சேர்க்கவில்லை' : 'Excluded by default'}
            value={transportCost}
            onChange={(e) => setTransportCost(e.target.value)}
            className="field-input"
          />

          <button type="button" className="btn-primary" style={{ width: '100%', marginTop: 8 }} onClick={() => handleAnalyzeSelection()} disabled={loading}>
            {loading ? '⏳...' : lang === 'ta' ? '⚡ ஆய்வு செய்' : '⚡ Analyze Mandi'}
          </button>
        </div>

        <div className="rail-footer">
          {statusInfo && (
            <div className={`prov-badge ${statusInfo.live_records > 0 ? 'badge-live' : 'badge-demo'}`} style={{ textAlign: 'center' }}>
              {statusInfo.live_records > 0 ? '🟢 Live today + Demo history' : '⚠️ Demo data'}
            </div>
          )}
          <div className="rail-actions-row">
            <button type="button" className="btn-ghost" onClick={() => setLang((l) => (l === 'ta' ? 'en' : 'ta'))}>
              🌐 {lang === 'ta' ? 'EN' : 'தமிழ்'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setAuthOpen(true)}>
              👤 {user ? user.full_name.split(' ')[0] : lang === 'ta' ? 'உள்நுழைவு' : 'Sign In'}
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="workspace">
        {/* TOP COMMAND HEADER */}
        <header className="top-bar">
          <div>
            <h1 className="page-heading">
              {page === 'agent' && (lang === 'ta' ? 'இன்று விற்கலாமா அல்லது காத்திருக்கலாமா?' : 'Should I Sell My Crop Today or Wait?')}
              {page === 'advisor' && (lang === 'ta' ? 'வேளாண் ஆலோசனை மையம்' : 'Agricultural Advisor Hub')}
              {page === 'mandis' && (lang === 'ta' ? 'தமிழ்நாடு 177 மண்டிகள்' : 'Tamil Nadu Mandi Directory')}
              {page === 'alerts' && (lang === 'ta' ? 'உறுதிப்படுத்தப்பட்ட விலை எச்சரிக்கைகள்' : 'Confirmed Price Alerts')}
            </h1>
            <p className="muted-sm">
              {lang === 'ta'
                ? 'தரவு சார்ந்த SELL / WAIT / NOT ENOUGH DATA முடிவு + கருவி செயல்பாட்டுப் பதிவு'
                : 'Tool-grounded SELL / WAIT / NOT ENOUGH DATA engine with transparent provenance'}
            </p>
          </div>

          <div className="crop-strip">
            {crops.slice(0, 8).map((c) => (
              <button
                key={c.id}
                type="button"
                className={`crop-pill-btn ${selectedCrop === c.id ? 'active' : ''}`}
                onClick={() => handleAnalyzeSelection(c.id, selectedMandi)}
              >
                <CropIcon3D crop={c.id} size={20} />
                <span>{lang === 'ta' ? c.name_ta : c.name_en}</span>
              </button>
            ))}
          </div>
        </header>

        {page === 'advisor' && <AdvisorPage lang={lang} />}

        {page === 'mandis' && (
          <section className="bento-card">
            <div className="section-head-row" style={{ marginBottom: 14 }}>
              <h3 className="card-title">📍 {lang === 'ta' ? 'மண்டியைத் தேர்ந்தெடுத்து ஆய்வு செய்யவும்' : 'Click any Tamil Nadu Mandi to Analyze'}</h3>
              <input
                type="text"
                value={marketSearch}
                onChange={(e) => setMarketSearch(e.target.value)}
                placeholder={lang === 'ta' ? 'மண்டி அல்லது மாவட்டம் தேடுக...' : 'Filter mandi or district...'}
                className="field-input"
                style={{ width: 240 }}
              />
            </div>
            <div className="mandi-grid">
              {filteredMarkets.slice(0, 60).map((m) => (
                <button
                  key={m.market}
                  type="button"
                  className="mandi-tile"
                  onClick={() => handleAnalyzeSelection(selectedCrop, m.market)}
                >
                  <MandiPin3D size={24} />
                  <div style={{ textAlign: 'left' }}>
                    <strong>{m.market}</strong>
                    <div className="muted-sm">{m.district}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {page === 'alerts' && (
          <section className="bento-card">
            <h3 className="card-title" style={{ marginBottom: 12 }}>🔔 {lang === 'ta' ? 'சேமிக்கப்பட்ட எச்சரிக்கைகள்' : 'Active Farmer Alerts'}</h3>
            {savedAlerts.length === 0 ? (
              <p className="muted">{lang === 'ta' ? 'இன்னும் எச்சரிக்கைகள் எதுவும் சேமிக்கப்படவில்லை.' : 'No confirmed alerts yet. Use "+10% Alert" on a Decision Card or ask the Copilot.'}</p>
            ) : (
              <div className="alerts-grid">
                {savedAlerts.map((a) => (
                  <div className="alert-card" key={a.id}>
                    <div>
                      <strong>{a.crop}</strong> @ {a.mandi}
                      <div className="muted-sm">Condition: <code>{a.condition}</code></div>
                      <div className="muted-sm">Confirmed: {a.confirmed_at?.slice(0, 10)}</div>
                    </div>
                    <button type="button" className="icon-btn" onClick={() => deleteAlert(a.id)}>🗑️</button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {page === 'agent' && (
          <div className="copilot-layout">
            {/* HERO DECISION */}
            <DecisionCard
              decisionCard={decisionCard}
              lang={lang}
              onQuickAlert={(pending) => setPendingAlert(pending)}
            />

            {/* BENTO ROW: CHART + COPILOT CHAT/TRACE */}
            <div className="bento-split">
              <div className="col-stack">
                <PriceChart chartData={chartData} decisionCard={decisionCard} lang={lang} />
                <ActivityLog activityLog={activityLog} mode={agentMode} lang={lang} />
              </div>

              <div className="col-stack">
                <section className="bento-card chat-box-card">
                  <div className="section-head-row" style={{ marginBottom: 10 }}>
                    <div>
                      <h3 className="card-title">💬 {lang === 'ta' ? 'உழவன் AI உதவியாளர்' : 'Uzhavan AI Copilot'}</h3>
                      <span className="muted-sm">{lang === 'ta' ? 'தமிழ் / English / குரல் உள்ளீடு' : 'Ask in Tamil, English, or Voice'}</span>
                    </div>
                  </div>

                  <div className="chips-list">
                    {QUICK_CHIPS[lang].map((chip, idx) => (
                      <button key={idx} type="button" className="chip-btn" onClick={() => sendAgentMessage(chip, false)}>
                        {chip}
                      </button>
                    ))}
                  </div>

                  <div className="thread-scroll">
                    {messages.map((m, i) => (
                      <div key={i} className={`msg-row ${m.role === 'user' ? 'is-user' : 'is-bot'}`}>
                        <div className="msg-bubble">{m.text}</div>
                      </div>
                    ))}
                    {loading && (
                      <div className="msg-row is-bot">
                        <div className="msg-bubble">⏳ {lang === 'ta' ? 'சந்தை கருவிகள் இயங்குகின்றன...' : 'Running market tools...'}</div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {pendingAlert && (
                    <div className="confirm-alert-banner">
                      <div>
                        <strong>🔔 {lang === 'ta' ? 'எச்சரிக்கையை உறுதிசெய்யவும்' : 'Confirm Price Alert'}</strong>
                        <div className="muted-sm">{pendingAlert.crop} @ {pendingAlert.mandi} ({pendingAlert.condition})</div>
                      </div>
                      <div className="inline-row">
                        <button type="button" className="btn-primary" onClick={confirmPendingAlert}>
                          ✓ {lang === 'ta' ? 'உறுதிசெய்' : 'Confirm'}
                        </button>
                        <button type="button" className="icon-btn" onClick={() => setPendingAlert(null)}>✕</button>
                      </div>
                    </div>
                  )}

                  <form className="composer-bar" onSubmit={(e) => { e.preventDefault(); sendAgentMessage(); }}>
                    <button type="button" className={`mic-btn ${listening ? 'listening' : ''}`} onClick={startVoiceInput} title="Voice input">
                      🎙️
                    </button>
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={lang === 'ta' ? 'கேள்வி கேளுங்கள் (எ.கா: மதுரை தக்காளி)...' : 'Ask about a crop & mandi...'}
                      className="field-input"
                      style={{ flex: 1 }}
                    />
                    <button type="submit" className="btn-primary" disabled={loading}>
                      {lang === 'ta' ? 'அனுப்பு' : 'Ask'}
                    </button>
                  </form>
                </section>
              </div>
            </div>
          </div>
        )}
      </div>

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        user={user}
        lang={lang}
        onAuthSuccess={(u, tok) => {
          setUser(u); setToken(tok);
          localStorage.setItem('uzhavan_user', JSON.stringify(u));
          localStorage.setItem('uzhavan_token', tok);
        }}
        onLogout={() => {
          setUser(null); setToken('');
          localStorage.removeItem('uzhavan_user');
          localStorage.removeItem('uzhavan_token');
        }}
      />
    </div>
  );
}
