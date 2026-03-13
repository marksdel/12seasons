'use strict';

// Season names per city, in display order
const CITY_SEASONS = {
  dublin:  ['Actual Winter','The Absolute Baltic','False Spring','Third Winter','Grand Stretch','Roaster','The Betrayal','Ah Sure It\'s Grand','An Actual Scorcher','False Winter','The Long Slide','Second Summer'],
  london:  ['Actual Winter','The Big Freeze','False Spring','Third Winter','Quite Pleasant Actually','The Pollening','British Summer','Intermittently Lovely','Sweltering','False Winter','The Descent','Golden Period'],
  glasgow: ['Actual Winter','Pure Deid Baltic','False Spring','Third Winter','Taps Aff','The Pollening','Scottish Summer','Two Weeks of Alright','A Pure Belter','Dreich','The Descent','Wee Bonus'],
  boston:  ['Actual Wintah','Snowmageddon','Fool\'s Spring','Third Wintah','Finally','The Pollening','The Betrayal','Wicked Nice','Wicked Pissah Hot','Early Wintah','Leaf Peepah Season','One Last Summah'],
  sydney:  ['Sydney Winter','Bloody Freezing','False Summer','Third Winter','Swooping Season','UV Warning','The Betrayal','Beach Season','Total Melt','Actually Autumn','The Long Goodbye','One More Beach Day'],
};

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

function renderSeasonList(cityKey, current) {
  const list    = document.getElementById('season-list');
  const seasons = CITY_SEASONS[cityKey] || CITY_SEASONS.dublin;
  list.innerHTML = seasons.map(name => {
    return `<li class="${name === current ? 'current' : ''}">${name}</li>`;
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

    const seasons = CITY_SEASONS[cityKey] || CITY_SEASONS.dublin;
    const idx = seasons.indexOf(data.season) + 1;
    numEl.textContent  = `Season ${String(idx).padStart(2, '0')} of 12`;
    nameEl.textContent = data.season;
    descEl.textContent = data.desc;

    const dc = diffClass(data.diff);
    tempEl.innerHTML = `${data.temp.toFixed(1)}°C &nbsp;·&nbsp; avg ${data.avg.toFixed(1)}°C &nbsp;·&nbsp; <span class="${dc}">${formatDiff(data.diff)} vs normal</span>`;

    renderSeasonList(cityKey, data.season);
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
renderSeasonList(currentCity, null);
loadSeason(currentCity);
