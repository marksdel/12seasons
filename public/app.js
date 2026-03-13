'use strict';

const ALL_SEASONS = [
  { name: 'Actual Winter',       astro: 'winter', band: 'normal' },
  { name: 'The Absolute Baltic', astro: 'winter', band: 'cold'   },
  { name: 'False Spring',        astro: 'winter', band: 'hot'    },
  { name: 'Third Winter',        astro: 'spring', band: 'cold'   },
  { name: 'Grand Stretch',       astro: 'spring', band: 'normal' },
  { name: 'The Pollening',       astro: 'spring', band: 'hot'    },
  { name: 'The Betrayal',        astro: 'summer', band: 'cold'   },
  { name: 'Actual Summer',       astro: 'summer', band: 'normal' },
  { name: 'Absolute Scorcher',   astro: 'summer', band: 'hot'    },
  { name: 'False Winter',        astro: 'autumn', band: 'cold'   },
  { name: 'The Descent',         astro: 'autumn', band: 'normal' },
  { name: 'Second Summer',       astro: 'autumn', band: 'hot'    },
];

let currentCity = 'dublin';

function formatDiff(diff) {
  const sign = diff > 0 ? '+' : '';
  return `${sign}${diff.toFixed(1)}°C`;
}

function diffClass(diff) {
  if (diff > 0) return 'hot';
  if (diff < 0) return 'cold';
  return 'norm';
}

function renderSeasonList(current) {
  const list = document.getElementById('season-list');
  list.innerHTML = ALL_SEASONS.map(s => {
    const isCurrent = s.name === current;
    return `<li class="${isCurrent ? 'current' : ''}">${s.name}</li>`;
  }).join('');
}

async function loadSeason(cityKey) {
  const display = document.getElementById('season-display');
  const nameEl  = document.getElementById('season-name');
  const descEl  = document.getElementById('season-desc');
  const numEl   = document.getElementById('season-number');
  const tempEl  = document.getElementById('temp-info');

  display.classList.add('loading');
  nameEl.textContent = 'Loading…';
  descEl.textContent = '';
  numEl.textContent  = '';
  tempEl.textContent = '';

  try {
    const res  = await fetch(`/api/season/${cityKey}`);
    if (!res.ok) throw new Error('Failed');
    const data = await res.json();

    const idx = ALL_SEASONS.findIndex(s => s.name === data.season) + 1;
    numEl.textContent  = `Season ${String(idx).padStart(2, '0')} of 12`;
    nameEl.textContent = data.season;
    descEl.textContent = data.desc;

    const dc = diffClass(data.diff);
    tempEl.innerHTML = `${data.temp.toFixed(1)}°C &nbsp;·&nbsp; avg ${data.avg.toFixed(1)}°C &nbsp;·&nbsp; <span class="${dc}">${formatDiff(data.diff)} vs normal</span>`;

    renderSeasonList(data.season);
  } catch {
    nameEl.textContent = '—';
    descEl.textContent = '';
    numEl.textContent  = '';
    tempEl.innerHTML   = '<span class="hot">Could not load weather</span>';
  } finally {
    display.classList.remove('loading');
  }
}

document.getElementById('city-picker').addEventListener('click', e => {
  const btn = e.target.closest('.city-btn');
  if (!btn) return;
  document.querySelectorAll('.city-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  currentCity = btn.dataset.city;
  loadSeason(currentCity);
});

// Render placeholder list immediately
renderSeasonList(null);
loadSeason(currentCity);
