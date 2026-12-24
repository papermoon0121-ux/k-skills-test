const KEY = import.meta.env.VITE_OPENWEATHER_API_KEY;
const BASE = 'https://api.openweathermap.org';

export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('이 브라우저는 위치 기능을 지원하지 않아요.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      (err) => {
        const messages = {
          1: '위치 권한이 거부됐어요. 주소창의 자물쇠 아이콘에서 위치를 허용해 주세요.',
          2: '현재 위치를 확인할 수 없어요.',
          3: '위치 확인 시간이 초과됐어요.',
        };
        reject(new Error(messages[err.code] ?? err.message));
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 },
    );
  });
}

async function get(path, params) {
  const url = new URL(path, BASE);
  url.search = new URLSearchParams({ ...params, appid: KEY }).toString();
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      res.status === 401
        ? 'API 키가 올바르지 않아요 (.env.local 확인).'
        : `날씨 서버 오류 (${res.status})`,
    );
  }
  return res.json();
}

export function weatherKind(id) {
  if (id >= 200 && id < 300) return 'thunder';
  if (id >= 300 && id < 600) return 'rain';
  if (id >= 600 && id < 700) return 'snow';
  if (id >= 700 && id < 800) return 'mist';
  if (id === 800) return 'clear';
  return 'clouds';
}

// 관측 지점의 현지 시각 (API가 주는 UTC 오프셋 사용)
function localTime(unix, offset) {
  const d = new Date((unix + offset) * 1000);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return { month: d.getUTCMonth() + 1, date: d.getUTCDate(), day: d.getUTCDay(), hh, mm };
}

// 국내 미세먼지 등급 기준
function grade(value, limits) {
  const labels = ['좋음', '보통', '나쁨', '매우나쁨'];
  const i = limits.findIndex((limit) => value <= limit);
  const level = i === -1 ? 3 : i;
  return { value: Math.round(value), label: labels[level], level };
}

function iconOf(id) {
  return id === 801 || id === 802 ? 'partly' : weatherKind(id);
}

// OpenWeather 의 구름 표현(튼구름, 온흐림)을 국내에서 익숙한 말로 바꾼다
function describe({ id, description }) {
  return { 800: '맑음', 801: '구름조금', 802: '구름조금', 803: '구름많음', 804: '흐림', 500: '약한 비', 501: '비', 502: '강한 비' }[id] ?? description;
}

const windName = (deg) => ['북', '북동', '동', '남동', '남', '남서', '서', '북서'][Math.round(deg / 45) % 8] + '풍';

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

// 3시간 예보를 날짜별 오전/오후로 묶는다
function toDaily(slots) {
  const byDate = new Map();
  for (const s of slots) {
    const key = `${s.month}/${s.date}`;
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push(s);
  }
  const half = (list, target) => {
    if (!list.length) return null;
    const rep = list.reduce((a, b) => (Math.abs(b.hour - target) < Math.abs(a.hour - target) ? b : a));
    return { icon: rep.icon, description: rep.description, pop: Math.max(...list.map((s) => s.pop)) };
  };
  return [...byDate].slice(0, 5).map(([date, list], i) => ({
    date,
    label: i === 0 ? '오늘' : i === 1 ? '내일' : DAYS[list[0].day],
    am: half(list.filter((s) => s.hour < 12), 9),
    pm: half(list.filter((s) => s.hour >= 12), 15),
    low: Math.round(Math.min(...list.map((s) => s.rawTemp))),
    high: Math.round(Math.max(...list.map((s) => s.rawTemp))),
  }));
}

export async function fetchWeather({ lat, lon }) {
  const metric = { lat, lon, units: 'metric', lang: 'kr' };
  const [now, forecast, air, place] = await Promise.all([
    get('/data/2.5/weather', metric),
    get('/data/2.5/forecast', metric),
    // 대기질과 지역명은 실패해도 날씨는 보여준다
    get('/data/2.5/air_pollution', { lat, lon }).catch(() => null),
    get('/geo/1.0/reverse', { lat, lon, limit: 1 }).catch(() => null),
  ]);

  const offset = now.timezone;
  const t = localTime(now.dt, offset);
  const components = air?.list?.[0]?.components;
  const sunrise = now.sys.sunrise ? localTime(now.sys.sunrise, offset) : null;
  const sunset = now.sys.sunset ? localTime(now.sys.sunset, offset) : null;
  // 3시간 칸 안에 일출/일몰이 들어오는지 (날짜가 바뀌어도 시각 차이는 거의 없다)
  const sunMark = (dt) => {
    for (const [name, at] of [['일출', now.sys.sunrise], ['일몰', now.sys.sunset]]) {
      if (!at) continue;
      const diff = (((at - dt) % 86400) + 86400) % 86400;
      if (diff < 3 * 3600) return `${name} ${localTime(at, offset).hh}:${localTime(at, offset).mm}`;
    }
    return null;
  };

  const slots = forecast.list.map((f) => {
    const at = localTime(f.dt, offset);
    return {
      key: f.dt,
      month: at.month,
      date: at.date,
      day: at.day,
      hour: Number(at.hh),
      icon: iconOf(f.weather[0].id),
      description: describe(f.weather[0]),
      isNight: f.sys.pod === 'n',
      rawTemp: f.main.temp,
      temp: Math.round(f.main.temp),
      pop: Math.round((f.pop ?? 0) * 100),
      rain: Math.round(((f.rain?.['3h'] ?? 0) + (f.snow?.['3h'] ?? 0)) * 10) / 10,
      humidity: f.main.humidity,
      wind: Math.round(f.wind.speed),
      deg: f.wind.deg,
      sun: sunMark(f.dt),
    };
  });
  const temps = [now.main.temp, ...slots.slice(0, 8).map((s) => s.rawTemp)];

  return {
    lat,
    lon,
    city: place?.[0]?.local_names?.ko ?? place?.[0]?.name ?? now.name ?? '현재 위치',
    updated: `${t.month}.${t.date} (${DAYS[t.day]}) ${t.hh}:${t.mm} 관측`,
    kind: weatherKind(now.weather[0].id),
    icon: iconOf(now.weather[0].id),
    isNight: now.weather[0].icon.endsWith('n'),
    description: describe(now.weather[0]),
    temp: Math.round(now.main.temp),
    feels: Math.round(now.main.feels_like),
    low: Math.round(Math.min(...temps)),
    high: Math.round(Math.max(...temps)),
    humidity: now.main.humidity,
    wind: now.wind.speed.toFixed(1),
    windName: windName(now.wind.deg),
    visibility: now.visibility == null ? '-' : (now.visibility / 1000).toFixed(1),
    sunrise,
    sunset,
    pm10: components ? grade(components.pm10, [30, 80, 150]) : null,
    pm25: components ? grade(components.pm2_5, [15, 35, 75]) : null,
    hourly: slots.slice(0, 9),
    daily: toDaily(slots),
  };
}
