import React, { useEffect, useState } from 'react';
import { CropIcon3D, WeatherOrb3D } from './Icons3D';

export default function AdvisorPage({ lang = 'ta' }) {
  // Weather state
  const [city, setCity] = useState('Madurai');
  const [weather, setWeather] = useState(null);
  const [wxLoading, setWxLoading] = useState(false);

  // Subsidies state
  const [subsidies, setSubsidies] = useState([]);
  const [subCategory, setSubCategory] = useState('all');
  const [subQuery, setSubQuery] = useState('');

  // Crop recommend state
  const [soil, setSoil] = useState({
    nitrogen: 80, phosphorus: 40, potassium: 50,
    temperature: 26, humidity: 70, ph: 6.5, rainfall: 90,
  });
  const [cropRec, setCropRec] = useState(null);
  const [cropLoading, setCropLoading] = useState(false);

  // Fertilizer OCR state
  const [ocrFile, setOcrFile] = useState(null);
  const [ocrRes, setOcrRes] = useState(null);
  const [ocrLoading, setOcrLoading] = useState(false);

  useEffect(() => {
    loadWeather('Madurai');
    loadSubsidies('all', '');
  }, []);

  async function loadWeather(targetCity) {
    setWxLoading(true);
    try {
      const r = await fetch(`/api/weather?city=${encodeURIComponent(targetCity)}`);
      setWeather(await r.json());
    } catch (e) {
      setWeather({ ok: false, error: e.message });
    }
    setWxLoading(false);
  }

  async function loadSubsidies(cat, q) {
    try {
      const r = await fetch(`/api/subsidies?category=${encodeURIComponent(cat)}&query=${encodeURIComponent(q)}`);
      setSubsidies(await r.json());
    } catch {
      setSubsidies([]);
    }
  }

  async function handleCropRecommend(e) {
    e.preventDefault();
    setCropLoading(true);
    try {
      const r = await fetch('/api/crop-recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(soil),
      });
      setCropRec(await r.json());
    } catch (err) {
      setCropRec({ error: err.message });
    }
    setCropLoading(false);
  }

  async function handleOcrUpload(e) {
    e.preventDefault();
    if (!ocrFile) return;
    setOcrLoading(true);
    const fd = new FormData();
    fd.append('file', ocrFile);
    try {
      const r = await fetch('/api/fertilizer-ocr', { method: 'POST', body: fd });
      setOcrRes(await r.json());
    } catch (err) {
      setOcrRes({ success: false, error: err.message });
    }
    setOcrLoading(false);
  }

  return (
    <div className="advisor-grid">
      {/* 1. LIVE WEATHER */}
      <section className="card-3d advisor-section">
        <div className="section-title-row">
          <h3>🌦️ {lang === 'ta' ? 'வானிலை முன்னறிவிப்பு (5 நாட்கள்)' : 'Weather Forecast (5-Day)'}</h3>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              loadWeather(city);
            }}
          >
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Madurai, Chennai, Erode..."
              className="input-3d"
            />
            <button type="submit" className="btn-primary-3d">
              {wxLoading ? '...' : lang === 'ta' ? 'பார்க்க' : 'Check'}
            </button>
          </form>
        </div>

        {weather && weather.ok ? (
          <div>
            <div className="weather-hero">
              <WeatherOrb3D condition={weather.today.desc} size={64} />
              <div>
                <div className="wx-city-name">📍 {weather.city}</div>
                <div className="wx-temp-big">{weather.today.temp}°C</div>
                <div className="muted-sm">
                  {weather.today.desc} • 💧 {weather.today.humidity}% • 💨 {weather.today.wind} km/h
                  <span className="wx-src-tag"> ({weather.source})</span>
                </div>
              </div>
            </div>
            <div className="wx-days-row">
              {(weather.days || []).map((d, i) => (
                <div className={`wx-day-card ${d.is_today ? 'wx-today' : ''}`} key={i}>
                  <div className="muted-sm">{d.day} ({d.date})</div>
                  <div style={{ fontSize: '1.5rem' }}>{d.icon}</div>
                  <strong>{d.temp}°C</strong>
                  <div className="muted-sm">{d.temp_min}°/{d.temp_max}°</div>
                </div>
              ))}
            </div>
          </div>
        ) : weather ? (
          <div className="alert-err">⚠️ {weather.error}</div>
        ) : null}
      </section>

      {/* 2. CROP RECOMMENDATION */}
      <section className="card-3d advisor-section">
        <h3>🌱 {lang === 'ta' ? 'மண் & காலநிலை பயிர் பரிந்துரை' : 'Soil & Climate Crop Recommender'}</h3>
        <form onSubmit={handleCropRecommend} className="soil-form">
          <div className="soil-inputs-grid">
            {[
              ['nitrogen', 'N (kg/ha)'], ['phosphorus', 'P (kg/ha)'], ['potassium', 'K (kg/ha)'],
              ['temperature', 'Temp (°C)'], ['humidity', 'Humidity (%)'], ['ph', 'Soil pH'], ['rainfall', 'Rain (mm)'],
            ].map(([key, label]) => (
              <label className="soil-field" key={key}>
                <span>{label}</span>
                <input
                  type="number"
                  step={key === 'ph' ? '0.1' : '1'}
                  value={soil[key]}
                  onChange={(e) => setSoil({ ...soil, [key]: Number(e.target.value) })}
                  className="input-3d"
                />
              </label>
            ))}
          </div>
          <button type="submit" className="btn-primary-3d" style={{ marginTop: 10 }}>
            {cropLoading ? '...' : lang === 'ta' ? 'சிறந்த பயிரைக் கணக்கிடு' : 'Recommend Best Crops'}
          </button>
        </form>

        {cropRec && !cropRec.error && (
          <div className="crop-rec-results">
            {(cropRec.top3 || []).map((c, idx) => (
              <div className={`crop-rank-pill ${idx === 0 ? 'rank-1' : ''}`} key={c.crop}>
                <CropIcon3D crop={c.crop} size={30} />
                <div style={{ flex: 1 }}>
                  <strong>{c.tamil_name}</strong> <span className="muted-sm">({c.crop})</span>
                  <div className="muted-sm">🗓️ {c.season} • 🌍 {c.soil}</div>
                </div>
                <span className="match-badge">{c.match_pct}%</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. GOVERNMENT SUBSIDIES */}
      <section className="card-3d advisor-section">
        <div className="section-title-row">
          <h3>🏛️ {lang === 'ta' ? 'அரசு திட்டங்கள் & மானியங்கள்' : 'TN & Central Subsidies'}</h3>
          <input
            type="text"
            value={subQuery}
            onChange={(e) => {
              setSubQuery(e.target.value);
              loadSubsidies(subCategory, e.target.value);
            }}
            placeholder={lang === 'ta' ? 'தேடுக (சொட்டு நீர், கடன், PM-KISAN)...' : 'Search schemes...'}
            className="input-3d"
          />
        </div>
        <div className="tab-pills">
          {[
            ['all', lang === 'ta' ? 'அனைத்தும்' : 'All'],
            ['central', lang === 'ta' ? 'மத்திய அரசு' : 'Central'],
            ['state', lang === 'ta' ? 'தமிழ்நாடு' : 'TN State'],
            ['irrigation', lang === 'ta' ? 'நீர்ப்பாசனம்' : 'Irrigation'],
            ['loan', lang === 'ta' ? 'கடன்' : 'Loans'],
            ['fertilizer', lang === 'ta' ? 'உரம்' : 'Fertilizer'],
          ].map(([cat, lbl]) => (
            <button
              key={cat}
              type="button"
              className={`tab-pill ${subCategory === cat ? 'active' : ''}`}
              onClick={() => {
                setSubCategory(cat);
                loadSubsidies(cat, subQuery);
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="subsidy-list">
          {subsidies.map((s) => (
            <div className="subsidy-card" key={s.name}>
              <div className="sub-top">
                <strong>{lang === 'ta' ? s.tamil_name : s.name}</strong>
                <span className="sub-amt">{s.amount}</span>
              </div>
              <p className="muted-sm">{s.desc}</p>
              <a href={s.link} target="_blank" rel="noopener noreferrer" className="sub-link">
                {lang === 'ta' ? 'அதிகாரப்பூர்வ தளம் ↗' : 'Official Portal ↗'}
              </a>
            </div>
          ))}
        </div>
      </section>

      {/* 4. FERTILIZER / PESTICIDE OCR */}
      <section className="card-3d advisor-section">
        <h3>📷 {lang === 'ta' ? 'உர / பூச்சிமருந்து லேபல் OCR' : 'Fertilizer / Pesticide Label OCR'}</h3>
        <p className="muted-sm">
          {lang === 'ta'
            ? 'ஆங்கில லேபல் படத்தை பதிவேற்றவும் — அளவு வழிமுறை மற்றும் எச்சரிக்கையை தமிழில் தரும்.'
            : 'Upload a fertilizer or pesticide bottle label photo to extract dosage instructions in Tamil.'}
        </p>
        <form onSubmit={handleOcrUpload} className="ocr-form">
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setOcrFile(e.target.files?.[0] || null)}
            className="input-3d"
          />
          <button type="submit" className="btn-primary-3d" disabled={!ocrFile || ocrLoading}>
            {ocrLoading ? '...' : lang === 'ta' ? 'படம் வாசி' : 'Scan Label'}
          </button>
        </form>
        {ocrRes && (
          <div className={ocrRes.success ? 'ocr-ok-box' : 'alert-err'}>
            {ocrRes.success ? (
              <div>
                <div><strong>{ocrRes.product_name || 'Product'}</strong></div>
                <p>{ocrRes.dosage_tamil}</p>
                {ocrRes.dosage_english && <div className="muted-sm">EN: {ocrRes.dosage_english}</div>}
                {ocrRes.warning_tamil && <div className="ocr-warn">⚠️ {ocrRes.warning_tamil}</div>}
              </div>
            ) : (
              <div>⚠️ {ocrRes.error}</div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
