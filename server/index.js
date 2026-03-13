'use strict';

const express = require('express');
const axios   = require('axios');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3001;

// ── City definitions ──────────────────────────────────────────────────────────

const CITIES = {
  dublin:  { name: 'Dublin',  lat: 53.3498, lon: -6.2603,   hemisphere: 'north' },
  london:  { name: 'Lahndan', lat: 51.5074, lon: -0.1278,   hemisphere: 'north' },
  glasgow: { name: 'Glesgae', lat: 55.8642, lon: -4.2518,   hemisphere: 'north' },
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
  dublin: {
    winter: {
      cold:   { name: 'The Absolute Baltic',   desc: 'Dangerously cold. Fingers gone. Face gone. Why do we live here. Why.' },
      normal: { name: 'Actual Winter',          desc: 'Grey, cold, dark. Exactly what was promised. At least it\'s honest.' },
      hot:    { name: 'False Spring',           desc: 'One warm day in February and everyone\'s already outside in a t-shirt. We know how this ends.' },
    },
    spring: {
      cold:   { name: 'Third Winter',           desc: 'You put the good coat away. You told everyone winter was over. Classic mistake.' },
      normal: { name: 'Grand Stretch',          desc: 'Grand stretch in the evenings, lads. We made it. Someone\'s already doing a BBQ.' },
      hot:    { name: 'Roaster',                desc: 'Too warm for Ireland. Everyone\'s complaining it\'s too hot now. We can never be pleased.' },
    },
    summer: {
      cold:   { name: 'The Betrayal',           desc: 'Technically summer. Wearing a coat. Watching the rain. Resolutely pretending this is fine.' },
      normal: { name: 'Ah Sure It\'s Grand',    desc: 'A grand day. Not too hot, not too cold. This is actually as good as it gets. Enjoy it.' },
      hot:    { name: 'An Actual Scorcher',      desc: 'Unprecedented scenes. The country has ground to a halt. Lidl is sold out of paddling pools.' },
    },
    autumn: {
      cold:   { name: 'False Winter',           desc: 'November arrived in October. The heating\'s been on a month. No complaints honestly.' },
      normal: { name: 'The Long Slide',         desc: 'The clocks went back. The good evenings are gone. Soup is back on the menu.' },
      hot:    { name: 'Second Summer',          desc: 'An unexpected gift. A warm October day. Savour every second. It ends Sunday. It always ends Sunday.' },
    },
  },

  london: {
    winter: {
      cold:   { name: 'The Big Freeze',         desc: 'The tabloids are losing their minds. Schools closed. Three snowflakes spotted in Croydon.' },
      normal: { name: 'Actual Winter',          desc: 'Grey, damp, and dark by 4pm. The tube is a health hazard. Business as usual.' },
      hot:    { name: 'False Spring',           desc: 'One mild week in February and everyone\'s eating lunch outside. We know how this ends.' },
    },
    spring: {
      cold:   { name: 'Third Winter',           desc: 'The coat came off too soon. It always comes off too soon. Never again. Until next year.' },
      normal: { name: 'Quite Pleasant Actually', desc: 'Genuinely nice. Parks are full. Everyone\'s acting like this is normal. It is not normal.' },
      hot:    { name: 'The Pollening',          desc: 'Warm and sunny. Also a biological attack on anyone with a face. Antihistamines sold out nationwide.' },
    },
    summer: {
      cold:   { name: 'British Summer',         desc: 'Technically summer. Practically October. The BBQ stayed in the shed where it belongs.' },
      normal: { name: 'Intermittently Lovely',  desc: 'Good days, bad days, no pattern. Carry a jacket. Always carry a jacket. This is England.' },
      hot:    { name: 'Sweltering',             desc: 'The BBC has issued a heat warning. The tube is a furnace. Everyone is coping extremely badly.' },
    },
    autumn: {
      cold:   { name: 'False Winter',           desc: 'The heating\'s on in October and there\'s nothing wrong with that. The conkers are out.' },
      normal: { name: 'The Descent',            desc: 'The nights are drawing in. Pumpkin spice is everywhere. Accepting the inevitable gracefully.' },
      hot:    { name: 'Golden Period',          desc: 'A glorious warm autumn. London at its absolute best. Everyone pretending they\'re in a film.' },
    },
  },

  glasgow: {
    winter: {
      cold:   { name: 'Pure Deid Baltic',       desc: 'Absolutely, catastrophically cold. Wind cutting right through you. Pure Baltic, so it is.' },
      normal: { name: 'Actual Winter',          desc: 'Cold, wet, dark. The Clyde looks apocalyptic. Perfectly normal. On ye go.' },
      hot:    { name: 'False Spring',           desc: 'A mild January day. The banter on Twitter is insufferable. Enjoy it. It\'s gone tomorrow.' },
    },
    spring: {
      cold:   { name: 'Third Winter',           desc: 'Aye right, spring. Classic Scotland. The daffodils are out but so is your thermal vest.' },
      normal: { name: 'Taps Aff',               desc: 'Twelve degrees and the tops are off. This is Scottish summer. We take what we can get.' },
      hot:    { name: 'The Pollening',          desc: 'Warm enough to go outside, which means the pollen count is off the charts. Typical.' },
    },
    summer: {
      cold:   { name: 'Scottish Summer',        desc: 'The two weeks of summer everyone warned you about. Brolly out. Spirits unbroken.' },
      normal: { name: 'Two Weeks of Alright',   desc: 'This is it. This is genuinely it. Get to the park. Get the cans in. Do not waste a second.' },
      hot:    { name: 'A Pure Belter',          desc: 'An absolute belter of a day. Scotland is unrecognisable. Pure brilliant, so it is.' },
    },
    autumn: {
      cold:   { name: 'Dreich',                 desc: 'Damp, grey, miserable, drizzly. The perfect Scottish word for the perfect Scottish day.' },
      normal: { name: 'The Descent',            desc: 'The nights are fair drawing in. Stovies weather. Accepting it all with quiet dignity.' },
      hot:    { name: 'Wee Bonus',              desc: 'A warm October day in Glasgow. An absolute gift. Totally unearned. Absolutely savoured.' },
    },
  },

  boston: {
    winter: {
      cold:   { name: 'Snowmageddon',           desc: 'Two feet of snow overnight. Logan\'s closed. The T is down. Nobody is even surprised.' },
      normal: { name: 'Actual Wintah',          desc: 'Cold, grey, brutal. Exactly as advertised. At least the chowdah is good.' },
      hot:    { name: 'Fool\'s Spring',         desc: 'Fifty degrees in January. Everyone\'s outside in shorts. It\'ll be negative next week. It always is.' },
    },
    spring: {
      cold:   { name: 'Third Wintah',           desc: 'You put the parka away. In April. In Boston. What were you thinking.' },
      normal: { name: 'Finally',                desc: 'It\'s actually warm. The Red Sox are back. Life has meaning again. About time.' },
      hot:    { name: 'The Pollening',          desc: 'Warm and sunny across the whole Commonwealth. Also everyone is absolutely destroyed by pollen.' },
    },
    summer: {
      cold:   { name: 'The Betrayal',           desc: 'Technically July. Wearing a fleece. Watching the fog roll in off the harbour. Classic.' },
      normal: { name: 'Wicked Nice',            desc: 'Wicked nice out. Perfect Hahbahside weather. Get the lobstah rolls. This is living.' },
      hot:    { name: 'Wicked Pissah Hot',      desc: 'Oppressively, aggressively hot. The humidity is a physical object. Nobody is okay.' },
    },
    autumn: {
      cold:   { name: 'Early Wintah',           desc: 'First frost in October. The parka\'s back. Already? Already.' },
      normal: { name: 'Leaf Peepah Season',     desc: 'Peak leaf peeping. The whole state is on fire with colour. Absolutely wicked beautiful.' },
      hot:    { name: 'One Last Summah',        desc: 'One last warm stretch before the darkness. Soak it up. Wintah is coming. It always comes.' },
    },
  },

  sydney: {
    winter: {
      cold:   { name: 'Bloody Freezing',        desc: 'It\'s 10°C. The city has declared a state of emergency. Everyone is wearing puffer jackets to the beach.' },
      normal: { name: 'Sydney Winter',          desc: 'Crisp, sunny, beautiful. The rest of the world is suffering. Sydney is quietly smug about this.' },
      hot:    { name: 'False Summer',           desc: 'A warm July day. Perfect weather. Someone will complain about climate change. They\'re not wrong.' },
    },
    spring: {
      cold:   { name: 'Third Winter',           desc: 'A cold snap in September. The jacarandas are confused. So is everyone else.' },
      normal: { name: 'Swooping Season',        desc: 'The magpies are back. Do not make eye contact. Do not run. Wear a helmet. Good luck.' },
      hot:    { name: 'UV Warning',             desc: 'Slip, slop, slap. The UV index is a crime against humanity. SPF 50+ or you will regret this.' },
    },
    summer: {
      cold:   { name: 'The Betrayal',           desc: 'A cool summer\'s day in Sydney. Technically beach weather. Pretending it\'s not disappointing.' },
      normal: { name: 'Beach Season',           desc: 'This is why people move to Sydney. The harbour is perfect. The beaches are perfect. Everything is perfect.' },
      hot:    { name: 'Total Melt',             desc: 'Forty degrees. The roads are melting. The bats are falling from the trees. Do not go outside.' },
    },
    autumn: {
      cold:   { name: 'Actually Autumn',        desc: 'A proper cool change has come through. Sydney residents are wearing scarves. To the shops. In April.' },
      normal: { name: 'The Long Goodbye',       desc: 'Summer\'s fading but not gone. Still warm enough. Holding on. Not ready to let go.' },
      hot:    { name: 'One More Beach Day',     desc: 'A warm May afternoon. One more beach day. Possibly the last. Definitely not the last, but maybe.' },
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
  const season  = SEASONS[cityKey][astro][band];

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
