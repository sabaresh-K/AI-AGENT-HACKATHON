import React, { useEffect, useState } from 'react';
import { CropIcon3D, SchemeCrest3D, WeatherOrb3D } from './Icons3D';

export default function AdvisorPage({ lang = 'ta' }) {
  const [city, setCity] = useState('Madurai');
  const [weather, setWeather] = useState(null);
  const [wxLoading, setWxLoading] = useState(false);

  const [subsidies, setSubsidies] = useState([]);
  const [subCategory, setSubCategory] = useState('all');
  const [subQuery, setSubQuery] = useState('');

  const [soil, setSoil] = useState({
    nitrogen: 80, phosphorus: 40, potassium: 50,
    temperature: 26, humidity: 70, ph: 6.5, rainfall: 90,
  });
  const [cropRec, setCropRec] = useState(null);
  const [cropLoading, setCropLoading] = useState(false);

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
    <div className="advisor-bento">
      {/* WEATHER */}
      <section className="bento-card">
        <div className="section-head-row">
          <div>
            <h3 className="card-title">🌦️ {lang === 'ta' ? 'வானிலை அறிக்கை (5 நாட்கள்)' : '5-Day Weather Forecast'}</h3>
            <span className="muted-sm">{lang === 'ta' ? 'தமிழ்நாடு மாவட்ட வானிலை' : 'Live Tamil Nadu Weather'}</span>
          </div>
          <form className="inline-row" onSubmit={(e) => { e.preventDefault(); loadWeather(city); }}>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Madurai, Chennai..."
              className="field-input"
              style={{ width: 150 }}
            />
            <button type="submit" className="btn-primary">{wxLoading ? '...' : lang === 'ta' ? 'பார்க்க' : 'Check'}</button>
          </form>
        </div>

        {weather && weather.ok ? (
          <>
            <div className="wx-hero-box">
              <WeatherOrb3D condition={weather.today.desc} size={64} />
              <div>
                <div className="wx-city">📍 {weather.city} <span className="count-chip">{weather.source}</span></div>
                <div className="wx-temp">{weather.today.temp}°C</div>
                <div className="muted-sm">{weather.today.desc} • 💧 {weather.today.humidity}% • 💨 {weather.today.wind} km/h</div>
              </div>
            </div>
            <div className="wx-grid-5">
              {(weather.days || []).map((d, i) => (
                <div className={`wx-tile ${d.is_today ? 'wx-active' : ''}`} key={i}>
                  <span className="muted-sm">{d.day}</span>
                  <span className="muted-sm">{d.date}</span>
                  <div style={{ fontSize: '1.5rem', margin: '4px 0' }}>{d.icon}</div>
                  <strong>{d.temp}°C</strong>
                  <span className="muted-sm">{d.temp_min}°/{d.temp_max}°</span>
                </div>
              ))}
            </div>
          </>
        ) : weather ? (
          <div className="error-banner">⚠️ {weather.error}</div>
        ) : null}
      </section>

      {/* CROP RECOMMENDATION */}
      <section className="bento-card">
        <div className="section-head-row">
          <div>
            <h3 className="card-title">🌱 {lang === 'ta' ? 'பயிர் பரிந்துரை' : 'Crop Recommendation'}</h3>
            <span className="muted-sm">{lang === 'ta' ? 'மண் NPK, pH & மழை அளவு' : 'Soil NPK, pH & Climate Match'}</span>
          </div>
        </div>
        <form onSubmit={handleCropRecommend}>
          <div className="soil-grid">
            {[
              ['nitrogen', 'N (kg/ha)'], ['phosphorus', 'P (kg/ha)'], ['potassium', 'K (kg/ha)'],
              ['temperature', 'Temp (°C)'], ['humidity', 'Humidity (%)'], ['ph', 'pH'], ['rainfall', 'Rain (mm)'],
            ].map(([key, label]) => (
              <label className="soil-item" key={key}>
                <span>{label}</span>
                <input
                  type="number"
                  step={key === 'ph' ? '0.1' : '1'}
                  value={soil[key]}
                  onChange={(e) => setSoil({ ...soil, [key]: Number(e.target.value) })}
                  className="field-input"
                />
              </label>
            ))}
          </div>
          <button type="submit" className="btn-primary" style={{ marginTop: 12 }}>
            {cropLoading ? '...' : lang === 'ta' ? 'சிறந்த பயிரைக் கணக்கிடு' : 'Recommend Best Crops'}
          </button>
        </form>

        {cropRec && !cropRec.error && (
          <div className="rec-list">
            {(cropRec.top3 || []).map((c, idx) => (
              <div className={`rec-row ${idx === 0 ? 'rec-top' : ''}`} key={c.crop}>
                <CropIcon3D crop={c.crop} size={30} />
                <div style={{ flex: 1 }}>
                  <strong>{c.tamil_name}</strong> <span className="muted-sm">({c.crop})</span>
                  <div className="muted-sm">🗓️ {c.season} • 🌍 {c.soil}</div>
                </div>
                <span className="match-pill">{c.match_pct}%</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SUBSIDIES */}
      <section className="bento-card">
        <div className="section-head-row">
          <div className="inline-row">
            <SchemeCrest3D size={28} />
            <div>
              <h3 className="card-title">{lang === 'ta' ? 'அரசு திட்டங்கள் & மானியங்கள்' : 'TN & Central Subsidies'}</h3>
              <span className="muted-sm">{subsidies.length} schemes</span>
            </div>
          </div>
          <input
            type="text"
            value={subQuery}
            onChange={(e) => {
              setSubQuery(e.target.value);
              loadSubsidies(subCategory, e.target.value);
            }}
            placeholder={lang === 'ta' ? 'தேடுக...' : 'Search schemes...'}
            className="field-input"
            style={{ width: 170 }}
          />
        </div>
        <div className="filter-pills">
          {[
            ['all', lang === 'ta' ? 'அனைத்தும்' : 'All'],
            ['central', lang === 'ta' ? 'மத்திய அரசு' : 'Central'],
            ['state', lang === 'ta' ? 'தமிழ்நாடு' : 'State'],
            ['irrigation', lang === 'ta' ? 'நீர்ப்பாசனம்' : 'Irrigation'],
            ['loan', lang === 'ta' ? 'கடன்' : 'Loans'],
            ['fertilizer', lang === 'ta' ? 'உரம்' : 'Fertilizer'],
          ].map(([cat, lbl]) => (
            <button
              key={cat}
              type="button"
              className={`chip-btn ${subCategory === cat ? 'active' : ''}`}
              onClick={() => {
                setSubCategory(cat);
                loadSubsidies(cat, subQuery);
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="scheme-scroll">
          {subsidies.map((s) => (
            <div className="scheme-item" key={s.name}>
              <div className="scheme-head">
                <strong>{lang === 'ta' ? s.tamil_name : s.name}</strong>
                <span className="scheme-amt">{s.amount}</span>
              </div>
              <p className="muted-sm" style={{ margin: '4px 0' }}>{s.desc}</p>
              <a href={s.link} target="_blank" rel="noopener noreferrer" className="scheme-link">
                {lang === 'ta' ? 'அதிகாரப்பூர்வ தளம் ↗' : 'Official Portal ↗'}
              </a>
            </div>
          ))}
        </div>
      </section>

      {/* FERTILIZER OCR */}
      <section className="bento-card">
        <h3 className="card-title">📷 {lang === 'ta' ? 'உர / மருந்து லேபல் OCR' : 'Fertilizer & Pesticide Label OCR'}</h3>
        <p className="muted-sm">
          {lang === 'ta'
            ? 'ஆங்கில லேபல் படத்தை பதிவேற்றவும் — அளவு வழிமுறையைத் தமிழில் தரும்.'
            : 'Upload a bottle or packet label photo to extract dosage instructions and warnings in Tamil.'}
        </p>
        <form onSubmit={handleOcrUpload} className="inline-row" style={{ marginTop: 10 }}>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setOcrFile(e.target.files?.[0] || null)}
            className="field-input"
            style={{ flex: 1 }}
          />
          <button type="submit" className="btn-primary" disabled={!ocrFile || ocrLoading}>
            {ocrLoading ? '...' : lang === 'ta' ? 'படம் வாசி' : 'Scan Label'}
          </button>
        </form>
        {ocrRes && (
          <div className={ocrRes.success ? 'ocr-result-ok' : 'error-banner'} style={{ marginTop: 12 }}>
            {ocrRes.success ? (
              <>
                <strong>{ocrRes.product_name || 'Label Analysis'}</strong>
                <p style={{ margin: '6px 0' }}>{ocrRes.dosage_tamil}</p>
                {ocrRes.dosage_english && <div className="muted-sm">EN: {ocrRes.dosage_english}</div>}
                {ocrRes.warning_tamil && <div style={{ color: '#b45309', marginTop: 6 }}>⚠️ {ocrRes.warning_tamil}</div>}
              </>
            ) : (
              <div>⚠️ {ocrRes.error}</div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
