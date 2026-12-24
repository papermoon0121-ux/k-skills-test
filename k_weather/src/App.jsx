import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Player } from '@remotion/player';
import { fetchWeather, getPosition } from './weather.js';
import { DURATION, FPS, ICONS, LAYOUTS, WeatherVideo } from './video/WeatherVideo.jsx';

const SEOUL = { lat: 37.5665, lon: 126.978 };
const REFRESH_MS = 10 * 60 * 1000;
const PREVIEWS = { clear: '맑음', clouds: '구름', rain: '비', snow: '눈', thunder: '뇌우', mist: '안개' };

const narrow = window.matchMedia('(max-width: 720px)');
const subscribeNarrow = (cb) => {
  narrow.addEventListener('change', cb);
  return () => narrow.removeEventListener('change', cb);
};

export default function App() {
  const [coords, setCoords] = useState(null);
  const [weather, setWeather] = useState(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const layout = useSyncExternalStore(subscribeNarrow, () => (narrow.matches ? 'tall' : 'wide'));

  const load = useCallback(async (at) => {
    setError('');
    try {
      const position = at ?? (await getPosition());
      const data = await fetchWeather(position);
      setCoords(position);
      setWeather(data);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!coords) return undefined;
    const id = setInterval(() => load(coords), REFRESH_MS);
    return () => clearInterval(id);
  }, [coords, load]);

  const size = LAYOUTS[layout];
  const shown = weather && preview ? { ...weather, kind: preview, icon: preview, description: `${PREVIEWS[preview]} (미리보기)` } : weather;

  return (
    <main className="page">
      <section className="stage" style={{ aspectRatio: `${size.width} / ${size.height}` }}>
        {shown ? (
          <Player
            key={layout}
            component={WeatherVideo}
            inputProps={{ weather: shown, layout }}
            durationInFrames={DURATION}
            fps={FPS}
            compositionWidth={size.width}
            compositionHeight={size.height}
            style={{ width: '100%', height: '100%' }}
            autoPlay
            loop
          />
        ) : (
          <div className="placeholder">
            {error ? (
              <>
                <p>{error}</p>
                <button onClick={() => load()}>다시 시도</button>
                <button onClick={() => load(SEOUL)}>서울 날씨 보기</button>
              </>
            ) : (
              <p>🛰️ 현재 위치의 날씨를 불러오는 중…</p>
            )}
          </div>
        )}
      </section>

      {weather && (
        <section className="panel">
          <div>
            위도 <b>{weather.lat.toFixed(4)}</b> · 경도 <b>{weather.lon.toFixed(4)}</b>
          </div>
          <button onClick={() => load()}>📍 새로고침</button>
          {error && <p className="error">{error}</p>}
          <div className="previews">
            <span>캐릭터 미리보기</span>
            <button aria-pressed={!preview} onClick={() => setPreview(null)}>실제 날씨</button>
            {Object.entries(PREVIEWS).map(([kind, label]) => (
              <button key={kind} aria-pressed={preview === kind} onClick={() => setPreview(kind)}>
                {ICONS[kind]} {label}
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
