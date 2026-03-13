'use strict';

const express = require('express');
const axios   = require('axios');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3001;

// ── City definitions ──────────────────────────────────────────────────────────

const CITIES = {
  dublin:  { name: 'Dublin',  lat: 53.3498, lon: -6.2603,   hemisphere: 'north' },
  london:  { name: 'London',  lat: 51.5074, lon: -0.1278,   hemisphere: 'north' },
  glasgow: { name: 'Glasgow', lat: 55.8642, lon: -4.2518,   hemisphere: 'north' },
  boston:  { name: 'Boston',  lat: 42.3601, lon: -71.0589,  hemisphere: 'north' },
  sydney:  { name: 'Sydney',  lat: -33.8688, lon: 151.2093, hemisphere: 'south' },
};

// Monthly mean temperatures (°C), Jan–Dec
// Source: long-term climate averages
const MONTHLY_AVG = {
  dublin:  [5.5, 5.5, 7.5, 9.5, 12.5, 15,   17,   17,   14,   11,   7.5, 6],
  london:  [6,   6,   9,   12,  16,   19,   21,   21,   18,   14,   9,   7],
  glasgow: [4,   4,   6,   9,   12,   15,   17,   17,   14,   11,   7,   5],
  boston:  [0,   0,   5,   11,  16,   21,   24,   23,   19,   13,   7,   2],
  sydney:  [22,  22,  21,  18,  15,   13,   12,   13,   16,   18,  20,  22],
};

// How many °C above/below average to count as hot/cold
const THRESHOLD = 3;

// ── Season classification ─────────────────────────────────────────────────────

// Returns 'winter' | 'spring' | 'summer' | 'autumn' for a given day-of-year,
// adjusted for southern hemisphere (invert by 6 months)
function astronomicalSeason(dayOfYear, hemisphere) {
  let d = dayOfYear;
  if (hemisphere === 'south') d = ((d + 182) % 365);
  if (d < 79 || d >= 355) return 'winter';   // ~Dec 21 – Mar 19
  if (d < 172)             return 'spring';   // ~Mar 20 – Jun 20
  if (d < 266)             return 'summer';   // ~Jun 21 – Sep 21
  return 'autumn';                             // ~Sep 22 – Dec 20
}

const SEASONS = {
  winter: {
    cold:   {
      name: 'The Absolute Baltic',
      desc: 'Dangerously cold. Fingers gone. Face gone. Why do we live here. Why.',
    },
    normal: {
      name: 'Actual Winter',
      desc: 'Grey, cold, dark. Exactly what was promised. At least it\'s honest.',
    },
    hot:    {
      name: 'False Spring',
      desc: 'One warm day in February and everyone\'s already in the beer garden. We know how this ends.',
    },
  },
  spring: {
    cold:   {
      name: 'Third Winter',
      desc: 'You put the good coat away. You told everyone winter was over. Classic mistake.',
    },
    normal: {
      name: 'Grand Stretch',
      desc: 'Grand stretch in the evenings, lads. We made it. Someone\'s already doing a BBQ.',
    },
    hot:    {
      name: 'The Pollening',
      desc: 'Warm, sunny, beautiful. Also your eyes won\'t stop watering. Touch grass. Actually don\'t.',
    },
  },
  summer: {
    cold:   {
      name: 'The Betrayal',
      desc: 'Technically summer on the calendar. Wearing a coat. Resolutely pretending this is fine.',
    },
    normal: {
      name: 'Actual Summer',
      desc: 'This is fine. This is genuinely fine. Dare not question it or it will leave.',
    },
    hot:    {
      name: 'Absolute Scorcher',
      desc: 'Breaking: Scorcher incoming. Paddling pools sold out. Man spotted with 99. Roads melting.',
    },
  },
  autumn: {
    cold:   {
      name: 'False Winter',
      desc: 'November arrived in October. The heating\'s been on a month. The clocks went back twice somehow.',
    },
    normal: {
      name: 'The Descent',
      desc: 'The nights are drawing in. Accepting the inevitable. Buying soup in bulk.',
    },
    hot:    {
      name: 'Second Summer',
      desc: 'An unexpected gift. A warm October day. Savour every second. It ends Sunday. It always ends Sunday.',
    },
  },
};

function classify(cityKey, tempC) {
  const city    = CITIES[cityKey];
  const now     = new Date();
  const start   = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now - start) / 86400000);
  const month   = now.getMonth(); // 0-indexed

  const avg     = MONTHLY_AVG[cityKey][month];
  const diff    = tempC - avg;
  const band    = diff > THRESHOLD ? 'hot' : diff < -THRESHOLD ? 'cold' : 'normal';
  const astro   = astronomicalSeason(dayOfYear, city.hemisphere);
  const season  = SEASONS[astro][band];

  return { season: season.name, desc: season.desc, astro, band, avg, temp: tempC, diff };
}

// ── Weather fetch ─────────────────────────────────────────────────────────────

const cache = new Map(); // cityKey → { ts, data }
const CACHE_TTL = 15 * 60 * 1000; // 15 minutes

async function getWeather(cityKey) {
  const cached = cache.get(cityKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL) return cached.data;

  const { lat, lon } = CITIES[cityKey];
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m&timezone=auto`;
  const res = await axios.get(url, { timeout: 8000 });
  const temp = res.data.current.temperature_2m;
  const data = classify(cityKey, temp);
  cache.set(cityKey, { ts: Date.now(), data });
  return data;
}

// ── Routes ────────────────────────────────────────────────────────────────────

app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/season/:city', async (req, res) => {
  const cityKey = req.params.city.toLowerCase();
  if (!CITIES[cityKey]) return res.status(404).json({ error: 'Unknown city' });
  try {
    const data = await getWeather(cityKey);
    res.json({ city: CITIES[cityKey].name, ...data });
  } catch (err) {
    console.error(`[Weather] ${cityKey}: ${err.message}`);
    res.status(500).json({ error: 'Weather unavailable' });
  }
});

app.get('/api/cities', (req, res) => {
  res.json(Object.entries(CITIES).map(([key, c]) => ({ key, name: c.name })));
});

app.listen(PORT, () => console.log(`12seasons listening on port ${PORT}`));
