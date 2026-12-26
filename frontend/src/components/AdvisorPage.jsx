import React, { useEffect, useState } from 'react';
import { trCrop, trMandi } from '../i18n';
import { CropIcon3D, ScannerLens3D, SchemeCrest3D, SoilBeaker3D, WeatherOrb3D } from './Icons3D';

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

  const soilFields = [
    ['nitrogen', lang === 'ta' ? 'நைட்ரஜன்' : 'N (kg/ha)'],
    ['phosphorus', lang === 'ta' ? 'பாஸ்பரஸ்' : 'P (kg/ha)'],
    ['potassium', lang === 'ta' ? 'பொட்டாசியம்' : 'K (kg/ha)'],
    ['temperature', lang === 'ta' ? 'வெப்பம் (°C)' : 'Temp (°C)'],
    ['humidity', lang === 'ta' ? 'ஈரப்பதம் (%)' : 'Humidity (%)'],
    ['ph', lang === 'ta' ? 'மண் அமிலத்தன்மை' : 'Soil pH'],
    ['rainfall', lang === 'ta' ? 'மழையளவு' : 'Rain (mm)'],
  ];

  return (
    <div className="advisor-grid-rgb">
      {/* WEATHER */}
      <section className="rgb-card card-3d-tilt">
        <div className="section-head">
          <div>
            <h3 className="card-heading">{lang === 'ta' ? 'வானிலை அறிக்கை (5 நாட்கள்)' : '5-Day Live Weather'}</h3>
            <span className="muted-sm">{lang === 'ta' ? 'தமிழ்நாடு மாவட்ட வானிலை' : 'District weather forecast'}</span>
          </div>
          <form className="inline-row" onSubmit={(e) => { e.preventDefault(); loadWeather(city); }}>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder={lang === 'ta' ? 'நகரம் (மதுரை, சென்னை)...' : 'City (Madurai, Chennai)...'}
              className="rgb-input"
              style={{ width: 155 }}
            />
            <button type="submit" className="btn-green">{wxLoading ? '...' : lang === 'ta' ? 'பார்க்க' : 'Check'}</button>
          </form>
        </div>

        {weather && weather.ok ? (
          <>
            <div className="wx-hero-dark">
              <WeatherOrb3D condition={weather.today.desc} size={62} />
              <div>
                <div className="inline-row">
                  <strong>{trMandi(weather.city, lang)}</strong>
                  <span className="status-pill pill-green">
                    {lang === 'ta' ? 'நேரடி வானிலை' : weather.source}
                  </span>
                </div>
                <div className="wx-temp-rgb">{weather.today.temp}°C</div>
                <div className="muted-sm">
                  {lang === 'ta'
                    ? `${weather.today.desc_ta || weather.today.desc} • ஈரப்பதம் ${weather.today.humidity}% • காற்று ${weather.today.wind} கி.மீ/மணி`
                    : `${weather.today.desc} • Humidity ${weather.today.humidity}% • Wind ${weather.today.wind} km/h`}
                </div>
              </div>
            </div>
            <div className="wx-grid-5">
              {(weather.days || []).map((d, i) => (
                <div className={`wx-card-dark ${d.is_today ? 'wx-today-rgb' : ''}`} key={i}>
                  <span className="muted-sm">{lang === 'ta' ? d.day : (d.day_en || d.day)}</span>
                  <span className="muted-sm">{d.date}</span>
                  <div style={{ fontSize: '1.4rem', margin: '4px 0' }}>{d.icon}</div>
                  <strong>{d.temp}°C</strong>
                  <span className="muted-sm">{d.temp_min}°/{d.temp_max}°</span>
                </div>
              ))}
            </div>
          </>
        ) : weather ? (
          <div className="err-box">{weather.error}</div>
        ) : null}
      </section>

      {/* CROP RECOMMEND */}
      <section className="rgb-card card-3d-tilt">
        <div className="section-head" style={{ marginBottom: 10 }}>
          <div className="inline-row">
            <SoilBeaker3D size={28} />
            <div>
              <h3 className="card-heading">{lang === 'ta' ? 'மண் மற்றும் காலநிலை பயிர் பரிந்துரை' : 'Soil & Climate Crop Recommender'}</h3>
              <span className="muted-sm">
                {lang === 'ta' ? 'மண் சத்து மற்றும் மழையளவு அடிப்படையில்' : 'NPK, pH, Temperature & Rainfall'}
              </span>
            </div>
          </div>
        </div>
        <form onSubmit={handleCropRecommend}>
          <div className="soil-grid-rgb">
            {soilFields.map(([key, label]) => (
              <label className="soil-lbl" key={key}>
                <span>{label}</span>
                <input
                  type="number" step={key === 'ph' ? '0.1' : '1'} value={soil[key]}
                  onChange={(e) => setSoil({ ...soil, [key]: Number(e.target.value) })}
                  className="rgb-input"
                />
              </label>
            ))}
          </div>
          <button type="submit" className="btn-green" style={{ marginTop: 12 }}>
            {cropLoading ? '...' : lang === 'ta' ? 'சிறந்த பயிரைக் கணக்கிடு' : 'Recommend Best Crops'}
          </button>
        </form>

        {cropRec && !cropRec.error && (
          <div className="rec-stack">
            {(cropRec.top3 || []).map((c, idx) => (
              <div className={`rec-item-dark ${idx === 0 ? 'rec-best' : ''}`} key={c.crop}>
                <CropIcon3D crop={c.crop} size={28} />
                <div style={{ flex: 1 }}>
                  <strong>{lang === 'ta' ? c.tamil_name : trCrop(c.crop, 'en')}</strong>
                  <div className="muted-sm">
                    {lang === 'ta'
                      ? `${c.season} • ${c.soil}`
                      : `${c.season_en || c.season} • ${c.soil_en || c.soil}`}
                  </div>
                </div>
                <span className="fg-green" style={{ fontWeight: 800 }}>{c.match_pct}%</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SUBSIDIES */}
      <section className="rgb-card card-3d-tilt">
        <div className="section-head">
          <div className="inline-row">
            <SchemeCrest3D size={28} />
            <div>
              <h3 className="card-heading">{lang === 'ta' ? 'அரசு திட்டங்கள் & மானியங்கள்' : 'TN & Central Subsidies'}</h3>
              <span className="muted-sm">
                {subsidies.length} {lang === 'ta' ? 'திட்டங்கள்' : 'schemes'}
              </span>
            </div>
          </div>
          <input
            type="text" value={subQuery}
            onChange={(e) => { setSubQuery(e.target.value); loadSubsidies(subCategory, e.target.value); }}
            placeholder={lang === 'ta' ? 'தேடுக...' : 'Search schemes...'}
            className="rgb-input" style={{ width: 170 }}
          />
        </div>
        <div className="chip-row" style={{ margin: '10px 0' }}>
          {[
            ['all', lang === 'ta' ? 'அனைத்தும்' : 'All'],
            ['central', lang === 'ta' ? 'மத்திய அரசு' : 'Central'],
            ['state', lang === 'ta' ? 'தமிழ்நாடு' : 'State'],
            ['irrigation', lang === 'ta' ? 'நீர்ப்பாசனம்' : 'Irrigation'],
            ['loan', lang === 'ta' ? 'கடன்' : 'Loans'],
            ['fertilizer', lang === 'ta' ? 'உரம்' : 'Fertilizer'],
          ].map(([cat, lbl]) => (
            <button
              key={cat} type="button"
              className={`chip-dark ${subCategory === cat ? 'active' : ''}`}
              onClick={() => { setSubCategory(cat); loadSubsidies(cat, subQuery); }}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="scheme-list-dark">
          {subsidies.map((s) => (
            <div className="scheme-card-dark" key={s.name}>
              <div className="section-head">
                <strong>{lang === 'ta' ? s.tamil_name : s.name}</strong>
                <span className="fg-green" style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                  {lang === 'ta' ? s.amount : (s.amount_en || s.amount)}
                </span>
              </div>
              <p className="muted-sm" style={{ margin: '4px 0' }}>
                {lang === 'ta' ? s.desc : (s.desc_en || s.desc)}
              </p>
              <a href={s.link} target="_blank" rel="noopener noreferrer" className="link-red">
                {lang === 'ta' ? 'அதிகாரப்பூர்வ தளம் ↗' : 'Official Portal ↗'}
              </a>
            </div>
          ))}
        </div>
      </section>

      {/* FERTILIZER OCR */}
      <section className="rgb-card card-3d-tilt">
        <div className="inline-row" style={{ marginBottom: 8 }}>
          <ScannerLens3D size={28} />
          <h3 className="card-heading">{lang === 'ta' ? 'உர மற்றும் பூச்சிமருந்து லேபல் வாசிப்பு' : 'Fertilizer & Pesticide Label OCR'}</h3>
        </div>
        <p className="muted-sm">
          {lang === 'ta'
            ? 'லேபல் படத்தை பதிவேற்றவும் — அளவு வழிமுறை மற்றும் எச்சரிக்கையைத் தமிழில் தரும்.'
            : 'Upload a bottle or bag label photo to extract dosage instructions and safety warnings.'}
        </p>
        <form onSubmit={handleOcrUpload} className="inline-row" style={{ marginTop: 10 }}>
          <input type="file" accept="image/*" onChange={(e) => setOcrFile(e.target.files?.[0] || null)} className="rgb-input" style={{ flex: 1 }} />
          <button type="submit" className="btn-red" disabled={!ocrFile || ocrLoading}>
            {ocrLoading ? '...' : lang === 'ta' ? 'படம் வாசி' : 'Scan Label'}
          </button>
        </form>
        {ocrRes && (
          <div className={ocrRes.success ? 'ok-box' : 'err-box'} style={{ marginTop: 12 }}>
            {ocrRes.success ? (
              <>
                <strong>{ocrRes.product_name || (lang === 'ta' ? 'லேபல் விவரம்' : 'Label Analysis')}</strong>
                <p style={{ margin: '6px 0' }}>
                  {lang === 'ta' ? ocrRes.dosage_tamil : (ocrRes.dosage_english || ocrRes.dosage_tamil)}
                </p>
                {lang === 'ta' && ocrRes.warning_tamil && <div className="fg-red" style={{ marginTop: 6 }}>{ocrRes.warning_tamil}</div>}
              </>
            ) : (
              <div>{ocrRes.error}</div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
