import React, { useEffect, useRef, useState } from 'react';
import { BellSvg, CropIcon3D, Logo3D, MandiPin3D, MicSvg } from './components/Icons3D';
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
      if (aRes.ok) setSavedAlerts((await aRes.json()).alerts || []);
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
      if (!silentUserBubble) setMessages((prev) => [...prev, { role: 'assistant', text: `Error: ${e.message}` }]);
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
              ? `எச்சரிக்கை சேமிக்கப்பட்டது: ${data.alert.mandi} - ${data.alert.crop} (${data.alert.condition})`
              : `Alert saved: ${data.alert.crop} at ${data.alert.mandi} (${data.alert.condition})`,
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
    <div className="rgb-app">
      {/* TOP ACCENT STRIPE + COMMAND NAVBAR */}
      <div className="rgb-top-stripe" />
      <header className="rgb-navbar">
        <div className="rgb-brand">
          <Logo3D size={38} />
          <div>
            <div className="brand-name-row">
              <strong>{lang === 'ta' ? 'உழவன் முகவர்' : 'UZHAVAN AGENT'}</strong>
              <span className="tag-rgb">TN MANDI AI</span>
            </div>
            <span className="muted-sm">
              {lang === 'ta' ? 'விற்கலாமா / காத்திருக்கலாமா முடிவு மையம்' : 'Red-Green Signal Market Command'}
            </span>
          </div>
        </div>

        <nav className="rgb-nav-tabs" aria-label="Primary Navigation">
          {[
            ['agent', lang === 'ta' ? 'சந்தை Copilot' : 'Command Desk'],
            ['advisor', lang === 'ta' ? 'வேளாண் ஆலோசகர்' : 'Advisor Hub'],
            ['mandis', lang === 'ta' ? '177 மண்டிகள்' : '177 Mandis'],
            ['alerts', `${lang === 'ta' ? 'எச்சரிக்கை' : 'Alerts'} (${savedAlerts.length})`],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`nav-pill-rgb ${page === id ? 'active' : ''}`}
              onClick={() => setPage(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="inline-row">
          {statusInfo && (
            <span className={`status-pill ${statusInfo.live_records > 0 ? 'pill-green' : 'pill-red'}`}>
              {statusInfo.live_records > 0 ? 'LIVE + DEMO' : 'DEMO DATA'}
            </span>
          )}
          <button type="button" className="btn-dark-sm" onClick={() => setLang((l) => (l === 'ta' ? 'en' : 'ta'))}>
            {lang === 'ta' ? 'EN' : 'தமிழ்'}
          </button>
          <button type="button" className="btn-red-outline" onClick={() => setAuthOpen(true)}>
            {user ? user.full_name.split(' ')[0] : lang === 'ta' ? 'உள்நுழைவு' : 'Sign In'}
          </button>
        </div>
      </header>

      <main className="rgb-main">
        {/* COMMAND SELECTOR BAR */}
        <section className="rgb-card command-bar">
          <div className="command-grid">
            <div className="cmd-field">
              <label>{lang === 'ta' ? 'பயிர்' : 'Crop'}</label>
              <select value={selectedCrop} onChange={(e) => setSelectedCrop(e.target.value)} className="rgb-input">
                {(crops.length ? crops : [{ id: 'Tomato', name_en: 'Tomato', name_ta: 'தக்காளி' }]).map((c) => (
                  <option key={c.id} value={c.id}>{lang === 'ta' ? `${c.name_ta} (${c.name_en})` : c.name_en}</option>
                ))}
              </select>
            </div>

            <div className="cmd-field">
              <label>{lang === 'ta' ? 'தமிழ்நாடு மண்டி' : 'Tamil Nadu Mandi'}</label>
              <select value={selectedMandi} onChange={(e) => setSelectedMandi(e.target.value)} className="rgb-input">
                {(markets.length ? markets : [{ market: 'Madurai', district: 'Madurai' }]).map((m) => (
                  <option key={m.market} value={m.market}>{m.market} ({m.district})</option>
                ))}
              </select>
            </div>

            <div className="cmd-field">
              <label>{lang === 'ta' ? 'போக்குவரத்து செலவு (விருப்பம் ₹/qtl)' : 'Transport Cost (Optional ₹/qtl)'}</label>
              <input
                type="number"
                min="0"
                placeholder={lang === 'ta' ? 'சேர்க்கவில்லை' : 'Excluded unless entered'}
                value={transportCost}
                onChange={(e) => setTransportCost(e.target.value)}
                className="rgb-input"
              />
            </div>

            <button type="button" className="btn-green cmd-go-btn" onClick={() => handleAnalyzeSelection()} disabled={loading}>
              {loading ? '...' : lang === 'ta' ? 'ஆய்வு செய்' : 'Analyze'}
            </button>
          </div>

          <div className="crop-scroll-strip">
            {crops.slice(0, 10).map((c) => (
              <button
                key={c.id}
                type="button"
                className={`crop-chip-dark ${selectedCrop === c.id ? 'active' : ''}`}
                onClick={() => handleAnalyzeSelection(c.id, selectedMandi)}
              >
                <CropIcon3D crop={c.id} size={20} />
                <span>{lang === 'ta' ? c.name_ta : c.name_en}</span>
              </button>
            ))}
          </div>
        </section>

        {page === 'advisor' && <AdvisorPage lang={lang} />}

        {page === 'mandis' && (
          <section className="rgb-card">
            <div className="section-head" style={{ marginBottom: 14 }}>
              <h3 className="card-heading">{lang === 'ta' ? '177 தமிழ்நாடு மண்டிகள்' : '177 Tamil Nadu Mandis'}</h3>
              <input
                type="text" value={marketSearch} onChange={(e) => setMarketSearch(e.target.value)}
                placeholder={lang === 'ta' ? 'மண்டி / மாவட்டம் தேடுக...' : 'Filter mandi or district...'}
                className="rgb-input" style={{ width: 240 }}
              />
            </div>
            <div className="mandis-grid-rgb">
              {filteredMarkets.slice(0, 60).map((m) => (
                <button key={m.market} type="button" className="mandi-card-dark" onClick={() => handleAnalyzeSelection(selectedCrop, m.market)}>
                  <MandiPin3D size={22} />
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
          <section className="rgb-card">
            <h3 className="card-heading" style={{ marginBottom: 12 }}>
              <span className="inline-row"><BellSvg size={18} /> {lang === 'ta' ? 'உறுதிப்படுத்தப்பட்ட எச்சரிக்கைகள்' : 'Confirmed Farmer Alerts'}</span>
            </h3>
            {savedAlerts.length === 0 ? (
              <p className="muted">{lang === 'ta' ? 'சேமிக்கப்பட்ட எச்சரிக்கைகள் இல்லை.' : 'No confirmed alerts yet.'}</p>
            ) : (
              <div className="alerts-grid-rgb">
                {savedAlerts.map((a) => (
                  <div className="alert-item-dark" key={a.id}>
                    <div>
                      <strong>{a.crop}</strong> // {a.mandi}
                      <div className="muted-sm"><code>{a.condition}</code></div>
                      <div className="muted-sm">{a.confirmed_at?.slice(0, 10)}</div>
                    </div>
                    <button type="button" className="btn-red-outline" onClick={() => deleteAlert(a.id)}>Delete</button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {page === 'agent' && (
          <div className="command-workspace">
            <DecisionCard
              decisionCard={decisionCard}
              lang={lang}
              onQuickAlert={(pending) => setPendingAlert(pending)}
            />

            <div className="split-2col">
              {/* LEFT: CHART + ACTIVITY TRACE */}
              <div className="stack-col">
                <PriceChart chartData={chartData} decisionCard={decisionCard} lang={lang} />
                <ActivityLog activityLog={activityLog} mode={agentMode} lang={lang} />
              </div>

              {/* RIGHT: AI CHAT TERMINAL */}
              <div className="stack-col">
                <section className="rgb-card chat-terminal">
                  <div className="section-head" style={{ marginBottom: 10 }}>
                    <div>
                      <h3 className="card-heading">{lang === 'ta' ? 'உழவன் AI உரையாடல்' : 'Uzhavan AI Copilot'}</h3>
                      <span className="muted-sm">{lang === 'ta' ? 'தமிழ் / English / குரல்' : 'Tamil, English & Voice'}</span>
                    </div>
                    <span className="status-pill pill-green">TOOLS READY</span>
                  </div>

                  <div className="chip-row">
                    {QUICK_CHIPS[lang].map((chip, idx) => (
                      <button key={idx} type="button" className="chip-dark" onClick={() => sendAgentMessage(chip, false)}>
                        {chip}
                      </button>
                    ))}
                  </div>

                  <div className="chat-stream">
                    {messages.map((m, i) => (
                      <div key={i} className={`chat-row ${m.role === 'user' ? 'row-user' : 'row-bot'}`}>
                        <div className="bubble-rgb">{m.text}</div>
                      </div>
                    ))}
                    {loading && (
                      <div className="chat-row row-bot">
                        <div className="bubble-rgb">{lang === 'ta' ? 'கருவிகள் சரிபார்க்கின்றன...' : 'Executing market tools...'}</div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {pendingAlert && (
                    <div className="alert-confirm-rgb">
                      <div>
                        <strong className="fg-red">{lang === 'ta' ? 'எச்சரிக்கையை உறுதிசெய்யவும்' : 'Confirm Price Alert'}</strong>
                        <div className="muted-sm">{pendingAlert.crop} @ {pendingAlert.mandi} ({pendingAlert.condition})</div>
                      </div>
                      <div className="inline-row">
                        <button type="button" className="btn-green" onClick={confirmPendingAlert}>
                          {lang === 'ta' ? 'உறுதிசெய்' : 'Confirm'}
                        </button>
                        <button type="button" className="btn-dark-sm" onClick={() => setPendingAlert(null)}>✕</button>
                      </div>
                    </div>
                  )}

                  <form className="chat-form-rgb" onSubmit={(e) => { e.preventDefault(); sendAgentMessage(); }}>
                    <button type="button" className={`mic-rgb ${listening ? 'active' : ''}`} onClick={startVoiceInput} aria-label="Voice input">
                      <MicSvg size={18} />
                    </button>
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={lang === 'ta' ? 'கேள்வி கேளுங்கள் (மதுரை தக்காளி)...' : 'Ask: Should I sell Tomato in Madurai?'}
                      className="rgb-input"
                      style={{ flex: 1 }}
                    />
                    <button type="submit" className="btn-green" disabled={loading}>
                      {lang === 'ta' ? 'அனுப்பு' : 'Send'}
                    </button>
                  </form>
                </section>
              </div>
            </div>
          </div>
        )}
      </main>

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
