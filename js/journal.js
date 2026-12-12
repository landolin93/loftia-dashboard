// Drop journal: log what you got from chests, treasure hunts, adventures, the community garden and urbex runs,
// and see which activities give the most (and rarest) fragments. Entries are saved to your Supabase account
// (table "drop_journal"); until that table exists they're kept in this browser and synced once it does.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const SOURCES = {
  'Loftia City': ['Daily Chest', 'Treasure Hunt', 'Adventure'],
  'Hanging Gardens': ['Daily Chest', 'Treasure Hunt', 'Community Garden'],
  Gridfall: ['Daily Chest', 'Treasure Hunt', 'Urbex'],
  'Home Neighborhood': ['Daily Chest'],
};
const ACTIVITIES = ['Daily Chest', 'Treasure Hunt', 'Adventure', 'Community Garden', 'Urbex'];
const AREAS = ['Residential', 'Office', 'Underground'];
const ENERGY = [2, 5, 10];
const EXTRAS = ['Dew', 'Skill Points', 'Mastery Points', 'Purple Keys', 'Golden Keys', 'Blooms'];
// Treasure hunt: every object you collect gives 1 purple key, 1 golden key or some scrap bits.
const HUNT = ['Objects collected', 'Purple Keys', 'Golden Keys', 'Scrap Bits'];
const EXTRAS_FOR = { Adventure: EXTRAS, 'Treasure Hunt': HUNT };
const ALL_EXTRAS = [...new Set([...EXTRAS, ...HUNT])];
/** Treasure hunt totals: objects, keys, scrap objects and rates. */
function huntSums(list) {
  const g = (k) => list.reduce((t, x) => t + (Number(x[k]) || 0), 0);
  const objects = g('Objects collected'), purple = g('Purple Keys'), gold = g('Golden Keys'), bits = g('Scrap Bits');
  const scrapObjects = Math.max(0, objects - purple - gold);
  return { objects, purple, gold, bits, scrapObjects, keys: purple + gold };
}
function huntLine(x) {
  const h = huntSums([x]);
  if (!h.objects) return 'Enter how many objects you collected to track your key rate.';
  if (h.keys > h.objects) return `<span style="color:var(--berry)">That\u2019s ${h.keys} keys from ${h.objects} objects \u2013 each object gives one key at most.</span>`;
  return `${h.keys} key${h.keys === 1 ? '' : 's'} from ${h.objects} objects (${Math.round((100 * h.keys) / h.objects)}%) \u00b7 ${h.scrapObjects} gave scrap bits`;
}
/** Older entries called purple keys "Chest Keys". */
function fixEntry(e) {
  if (e && e.extras && 'Chest Keys' in e.extras) {
    e.extras['Purple Keys'] = (e.extras['Purple Keys'] || 0) + (Number(e.extras['Chest Keys']) || 0);
    delete e.extras['Chest Keys'];
  }
  return e;
}
const EMOJI = {
  'Loftia City': '\ud83c\udfd9\ufe0f', 'Hanging Gardens': '\ud83c\udf3f', Gridfall: '\ud83c\udfda\ufe0f', 'Home Neighborhood': '\ud83c\udfe1',
  'Daily Chest': '\ud83c\udf81', 'Treasure Hunt': '\ud83d\uddfa\ufe0f', Adventure: '\ud83e\udded', 'Community Garden': '\ud83c\udf3b', Urbex: '\ud83d\udd26',
  None: '\u2796', Purple: '\ud83d\udfea', Gold: '\ud83d\udfe8', Mixed: '\ud83c\udfb2',
  Residential: '\ud83c\udfe0', Office: '\ud83c\udfe2', Underground: '\ud83d\ude87',
};
const em = (k) => (EMOJI[k] ? `<span class="j-em" aria-hidden="true">${EMOJI[k]}</span>` : '');
// Star rarity of clothing pieces, from your original drop journal
const STARS = {};
[[1, 'Carimbo Flowers|Carimbo Top|Carimbo Skirt|Carimbo Anklet|Dark Academia Coat|Dark Academia Trousers|Dark Academia Shoes|Dashing Hat|Dashing Coat|Dashing Trousers|Dashing Shoes|Emo Jacket|Emo Skinny Jeans|Emo Boots|Explorer Hat|Explorer Shirt|Explorer Pants|Explorer Shoes|Firefly Bow|Firefly Dress|Firefly Shoes|Hip-Hop Top|Hip-Hop Pants|Hip-Hop Shoes|Meadow Bow|Meadow Blouse|Meadow Skirt|Meadow Shoes|Platypus Hat|Platypus Jacket|Platypus Pants|Platypus Shoes|Ranger Headpiece|Ranger Dress|Ranger Boots|Scout Goggles|Scout Shirt|Scout Pants|Scout Shoes|Wolf Vest|Wolf Pants|Wolf Slides|Zoot Hat|Zoot Jacket|Zoot Trousers|Zoot Shoes'],
 [2, 'Whimsical Bandana|Whimsical Top|Whimsical Skirt|Whimsical Sandals|Cloud Catcher Hood|Cloud Catcher Outfit|Cloud Catcher Boots|Diver Helmet|Diver Top|Diver Pants|Diver Boots|Eclipse Hat|Eclipse Glasses|Eclipse Shirt|Eclipse Skirt|Eclipse Boots|Frog Princess Crown|Frog Princess Dress|Frog Princess Shoes|Kawaii Goth Beanie|Kawaii Goth Shirt|Kawaii Goth Skirt|Kawaii Goth Shoes|Neo-Noir Jacket|Neo-Noir Jeans|Neo-Noir Boots|Scarecrow Hat|Scarecrow Top|Scarecrow Pants|Scarecrow Shoes|Starry Hat|Starry Dress|Starry Shoes'],
 [3, 'Stunt Squad Glasses|Stunt Squad Jacket|Stunt Squad Shorts|Stunt Squad Shoes|Streetwear Hat|Streetwear Jacket|Streetwear Pants|Streetwear Shoes|Cut-Out Hat|Cut-Out Jacket|Cut-Out Jeans|Cut-Out Shoes|Decora Shirt|Decora Skirt|Decora Shoes|Dinosaur Hood|Dinosaur Onesie|Dinosaur Slippers|Dreamy Mask|Dreamy Dress|Dreamy Shoes|Flower Power Crown|Flower Power Glasses|Flower Power Jacket|Flower Power Shorts|Flower Power Sandals|Flower Power Top|Flower Power Skirt|Flower Power Shoes|Hanfu Dress|Hanfu Robe|Hanfu Sandals|Hanfu Shoes|Knight Helmet|Knight Armor|Knight Pants|Knight Boots|Mermaid Hair Clip|Mermaid Dress|Mermaid Sandals|Racing Helmet|Racing Jacket|Racing Pants|Racing Shoes|Rainbow Hat|Rainbow Poncho|Rainbow Shorts|Rainbow Gumboots|Cosmic Helmet|Cosmic Dress|Cosmic Boots|Starweaver Hat|Starweaver Cape|Starweaver Shorts|Starweaver Shoes|Victorian Bonnet|Victorian Dress|Victorian Shoes'],
].forEach(([s, list]) => list.split('|').forEach((n) => { STARS[n] = s; }));
const CODEX_STARS = { Common: 1, Uncommon: 1, Rare: 2, 'Very rare': 3, Epic: 3, Legendary: 3 };
const STAR_TXT = { 1: '★', 2: '★★', 3: '★★★' };
export const JOURNAL_SQL = `-- Loftia drop journal: run once in Supabase > SQL Editor
create table if not exists public.drop_journal (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  entry jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.drop_journal enable row level security;
drop policy if exists "own journal" on public.drop_journal;
create policy "own journal" on public.drop_journal for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());`;

let A = null;   // helpers from app.js
const UI_KEY = 'loftia-journal-ui', LOCAL_KEY = 'loftia-journal-local';
const J = {
  entries: [], loaded: false, loading: null, remote: null, pending: false,
  tab: 'log', q: '', box: 0, histAll: false, editing: null, last: null, addToBag: true, statLoc: 'All',
  draft: null,
};
function freshDraft(prev = {}) {
  const loc = SOURCES[prev.loc] ? prev.loc : 'Gridfall';
  const source = SOURCES[loc].includes(prev.source) ? prev.source : SOURCES[loc][0];
  return { loc, source, chest: prev.chest || 'None', boxes: [], area: prev.area || 'Residential', energy: prev.energy || 2, frags: [], extras: {} };
}
try { const u = JSON.parse(localStorage.getItem(UI_KEY) || '{}'); J.draft = freshDraft(u); J.addToBag = u.addToBag !== false; } catch { J.draft = freshDraft(); }
if (J.draft.source === 'Adventure') J.box = -1;
const saveUI = () => { try { const d = J.draft; localStorage.setItem(UI_KEY, JSON.stringify({ loc: d.loc, source: d.source, chest: d.chest, area: d.area, energy: d.energy, addToBag: J.addToBag })); } catch { /* ignore */ } };

export function init(api) { A = api; }

// ───────── storage: Supabase table, with this browser as a fallback ─────────
async function rest(path, opts = {}) {
  const s = await A.db.session();
  const token = s?.access_token || SUPABASE_ANON_KEY;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...opts,
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  if (!r.ok) { const t = await r.text().catch(() => ''); const e = new Error(`${r.status} ${t.slice(0, 200)}`); e.status = r.status; e.body = t; throw e; }
  return r.status === 204 ? null : r.json().catch(() => null);
}
const missingTable = (e) => e && (e.status === 404 || /PGRST205|42P01|does not exist|schema cache/i.test(e.body || e.message || ''));
const readLocal = () => { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); } catch { return []; } };
const writeLocal = () => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(J.entries)); } catch { /* ignore */ } };
const byDate = (a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.id).localeCompare(String(b.id));

async function load() {
  if (J.loaded) return;
  if (J.loading) return J.loading;
  J.loading = (async () => {
    const local = readLocal();
    try {
      const rows = await rest('drop_journal?select=entry&order=created_at.asc');
      J.remote = true;
      J.entries = (rows || []).map((r) => fixEntry(r.entry));
      const have = new Set(J.entries.map((e) => e.id));
      const unsynced = local.filter((e) => !have.has(e.id));
      if (unsynced.length) {   // entries saved while the table didn't exist yet
        await rest('drop_journal', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(unsynced.map((e) => ({ id: e.id, entry: e }))) });
        J.entries.push(...unsynced.map(fixEntry));
        A.toast(`Synced ${unsynced.length} journal entries to your account`);
      }
      try { localStorage.removeItem(LOCAL_KEY); } catch { /* ignore */ }
    } catch (e) {
      J.remote = false;
      J.entries = local.map(fixEntry);
      if (!missingTable(e)) A.toast('Couldn’t reach the journal – showing what’s saved in this browser', '!');
    }
    J.entries.sort(byDate);
    J.loaded = true; J.loading = null;
  })();
  return J.loading;
}
async function putEntry(e) {
  const i = J.entries.findIndex((x) => x.id === e.id);
  if (i >= 0) J.entries[i] = e; else J.entries.push(e);
  J.entries.sort(byDate);
  if (J.remote) {
    try { await rest('drop_journal', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify([{ id: e.id, entry: e }]) }); return; }
    catch (err) { if (!missingTable(err)) { A.toast('Saved in this browser – the journal couldn’t reach your account', '!'); } J.remote = false; }
  }
  writeLocal();
}
async function dropEntry(id) {
  J.entries = J.entries.filter((x) => x.id !== id);
  if (J.remote) { try { await rest(`drop_journal?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }); return; } catch { J.remote = false; } }
  writeLocal();
}

// ───────── fragments ─────────
const norm = (s) => String(s || '').toLowerCase().replace(/[‘’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const pieceName = (n) => `${n} (Piece)`;
function catalog() {
  const m = A.S.model, names = new Set(Object.keys(STARS));
  for (const n of (m?.catalog?.Fragments || [])) names.add(n.replace(/\s*\(piece\)$/i, ''));
  return [...names].map((n) => ({ name: n, stars: starsOf(n), search: norm(n) }));
}
let CAT = null;
const cat = () => (CAT && CAT.model === A.S.model ? CAT.list : (CAT = { model: A.S.model, list: catalog() }).list);
function starsOf(n) {
  if (STARS[n]) return STARS[n];
  const r = A.S.model?.rarity(pieceName(n));
  return CODEX_STARS[r] || 1;
}
const keyOf = (n) => A.S.model.keyForName(pieceName(n), 'Fragments');
function search(q) {
  const toks = norm(q).split(' ').filter(Boolean);
  if (!toks.length) return [];
  return cat().map((c) => {
    if (!toks.every((t) => c.search.includes(t))) return null;
    const words = c.search.split(' ');
    let score = 0;
    for (const t of toks) score += words.some((w) => w.startsWith(t)) ? 2 : 1;
    if (c.search.startsWith(toks[0])) score += 3;
    return { ...c, score };
  }).filter(Boolean).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, 18);
}
/** Fragments you log often - at this place / activity first, then anywhere. */
function suggestions() {
  const d = J.draft, here = new Map(), any = new Map(), recent = [];
  for (const e of [...J.entries].reverse()) {
    for (const f of e.fragments || []) {
      if (!recent.includes(f.name)) recent.push(f.name);
      any.set(f.name, (any.get(f.name) || 0) + f.qty);
      if (e.loc === d.loc && e.source === d.source) here.set(f.name, (here.get(f.name) || 0) + f.qty);
    }
  }
  const top = [...here].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  const out = [];
  for (const n of [...top, ...recent.slice(0, 8), ...[...any].sort((a, b) => b[1] - a[1]).map(([n]) => n)]) if (!out.includes(n)) out.push(n);
  return out.slice(0, 12).map((n) => ({ name: n, stars: starsOf(n) }));
}
const total = (frags) => frags.reduce((t, f) => t + (Number(f.qty) || 0), 0);
const hasChest = (e) => e.chest === 'Purple' || e.chest === 'Gold';
const chestChoices = (s) => (s === 'Community Garden' ? ['None'] : s === 'Adventure' ? ['None', 'Purple', 'Gold', 'Mixed'] : s === 'Urbex' ? ['None', 'Purple', 'Gold'] : ['Purple', 'Gold']);
const BOXED = ['Urbex', 'Adventure'];   // activities where you can open several chests
const isUrbex = () => BOXED.includes(J.draft.source);
const isAdv = () => J.draft.source === 'Adventure';
/** The chests in an entry, each with its own fragments. Urbex runs can have several. */
function chestsOf(e) {
  if (Array.isArray(e.chests)) return e.chests;
  if (!hasChest(e)) return [];
  return [{ color: e.chest, fragments: (e.fragments || []).filter((f) => f.origin === 'Chest') }];
}
const entryHasChest = (e) => chestsOf(e).length > 0;

// ───────── screens ─────────
export function view() {
  const tabs = [['log', J.editing ? 'Edit entry' : '＋ Log'], ['stats', 'Stats'], ['history', `History${J.loaded ? ` (${J.entries.length})` : ''}`]];
  return `<div class="j-wrap"><div class="row-h" style="margin-bottom:10px"><div class="seg small-seg" role="tablist">${tabs.map(([v, l]) => `<button role="tab" class="${J.tab === v ? 'on' : ''}" data-act="j-tab" data-v="${v}">${l}</button>`).join('')}</div>
      <div class="j-io"><button class="btn small" data-act="j-import">Import</button><button class="btn small" data-act="j-export">Export</button></div></div>
    <div id="j-banner"></div><div id="j-root"><div class="loading" style="min-height:120px">Loading your journal…</div></div>
    <input type="file" id="j-file" accept=".json,application/json" hidden></div>`;
}
export async function mount() {
  await load();
  if (!document.getElementById('j-root')) return;
  const tabBtn = document.querySelector('[data-act="j-tab"][data-v="history"]');
  if (tabBtn) tabBtn.textContent = `History (${J.entries.length})`;
  banner();
  const root = document.getElementById('j-root');
  root.innerHTML = J.tab === 'log' ? logView() : J.tab === 'stats' ? statsView() : historyView();
  if (J.tab === 'log') { drawResults(); drawDraft(); if (matchMedia('(pointer: fine)').matches) document.getElementById('j-q')?.focus({ preventScroll: true }); }
  document.getElementById('j-file')?.addEventListener('change', importFile);
}
function banner() {
  const el = document.getElementById('j-banner');
  if (!el) return;
  el.innerHTML = J.remote === false ? `<div class="banner"><span class="small">Journal entries are saved in this browser only. Run a short setup in Supabase once to keep them in your account (and on your phone) – anything saved here is moved over automatically.</span>
    <button class="btn small" data-act="j-sql">Copy setup SQL</button><button class="btn small" data-act="j-retry">I ran it</button></div>` : '';
}
const chip = (act, v, label, on, extra = '') => `<button class="chip ${on ? 'on' : ''}" data-act="${act}" data-v="${A.esc(v)}" ${extra}>${label}</button>`;
function logView() {
  const d = J.draft, src = SOURCES[d.loc], chests = chestChoices(d.source);
  const row = (label, html) => `<div class="j-row"><span class="j-lbl">${label}</span><div class="chips wrap">${html}</div></div>`;
  return `<div class="card j-ctx">
      ${row('Where', Object.keys(SOURCES).map((l) => chip('j-loc', l, `${em(l)}${l}`, d.loc === l)).join(''))}
      ${row('Activity', src.map((s) => chip('j-src', s, `${em(s)}${s}`, d.source === s)).join(''))}
      ${BOXED.includes(d.source) ? '' : chests.length > 1 ? row('Chest', chests.map((c) => chip('j-chest', c, `${em(c)}${c === 'None' ? 'No chest' : c}`, d.chest === c)).join('')) : ''}
      ${d.source === 'Urbex' ? row('Area', AREAS.map((a) => chip('j-area', a, `${em(a)}${a}`, d.area === a)).join('')) + row('Energy', ENERGY.map((n) => chip('j-energy', n, `⚡${n}`, d.energy === n)).join('')) : ''}
    </div>
    ${BOXED.includes(d.source) ? `<div class="card"><div class="row-h" style="margin-bottom:8px"><h3 class="cardtitle">${isAdv() ? 'Where are these from?' : 'Chests this run'}</h3><span class="tiny muted">${isAdv() ? 'add a chest for each one you open' : 'only chest drops are tracked'}</span></div>
      <div class="chips wrap">${isAdv() ? `<span class="j-box ${J.box === -1 ? 'on' : ''}"><button data-act="j-pickbox" data-i="-1">${EMOJI.Adventure} Adventure reward</button></span>` : ''}${d.boxes.map((c, i) => `<span class="j-box ${J.box === i ? 'on' : ''}"><button data-act="j-pickbox" data-i="${i}">${em(c)}${c} chest ${i + 1}</button><button class="x" data-act="j-delbox" data-i="${i}" aria-label="Remove ${c} chest ${i + 1}">\u2715</button></span>`).join('')}
        <button class="chip j-addbox" data-act="j-addbox" data-v="Purple">\uff0b ${EMOJI.Purple} Purple chest</button><button class="chip j-addbox" data-act="j-addbox" data-v="Gold">\uff0b ${EMOJI.Gold} Gold chest</button></div>
      ${J.box === -1 ? '<div class="tiny muted" style="margin-top:6px">Adding to <b>the adventure reward</b>. Opened a chest? Tap \uff0b Purple or \uff0b Gold, then add what was inside.</div>'
        : d.boxes.length ? `<div class="tiny muted" style="margin-top:6px">Adding to <b>${d.boxes[J.box]} chest ${J.box + 1}</b> \u2013 tap another chest to switch.</div>` : '<div class="tiny muted" style="margin-top:6px">Found a chest? Tap \uff0b Purple or \uff0b Gold (add one for each chest). No chest? Just save the run \u2013 it still counts toward your chest rate.</div>'}</div>` : ''}
    ${d.source === 'Urbex' && !d.boxes.length ? '' : `<div class="card">
      <label class="search j-search"><span aria-hidden="true">⌕</span>
        <input id="j-q" type="search" placeholder="Type what you found – e.g. “emo jac 3”" autocomplete="off" enterkeyhint="done" aria-label="Find a fragment" value="${A.esc(J.q)}">
        <button class="x" data-act="j-clear" aria-label="Clear">✕</button></label>
      <div class="tiny muted" style="margin:6px 2px 8px">Tap a tile to add one, tap again for more. Enter adds the top match; a number sets how many.</div>
      <div id="j-results"></div></div>`}
    <div class="card"><div id="j-draft"></div></div>`;
}
function drawResults() {
  const el = document.getElementById('j-results');
  if (!el) return;
  const max = matchMedia('(max-width: 640px)').matches ? 8 : 12;
  const list = (J.q.trim() ? search(J.q.replace(/\b\d+\b/g, '')) : suggestions()).slice(0, max);
  const inDraft = new Map();
  for (const f of J.draft.frags) if (!isUrbex() || f.box === J.box) inDraft.set(f.name, (inDraft.get(f.name) || 0) + f.qty);
  const head = J.q.trim() ? (list.length ? '' : '<div class="small muted">No fragment matches – press Enter to add it as typed.</div>')
    : (list.length ? `<div class="tiny muted" style="font-weight:800;margin-bottom:6px">Often found here</div>` : '<div class="small muted">Start typing to find a fragment.</div>');
  el.innerHTML = head + `<div class="inv-grid sm j-results">${list.map((c, i) => {
    const n = inDraft.get(c.name) || 0, k = keyOf(c.name), have = A.S.model.get(k), p = A.S.model.pieceOf.get(pieceName(c.name));
    return A.tile({ noRar: true, k, name: pieceName(c.name), caption: c.name, count: n ? `+${n}` : '', act: 'j-add', extra: `data-v="${A.esc(c.name)}"`,
      badge: STAR_TXT[c.stars], badgeCls: c.stars === 3 ? 'orange' : c.stars === 2 ? 'lav' : 'blue', picked: n > 0 || (i === 0 && !!J.q.trim()),
      sub: p ? `have ${have}/${p.qty}` : (have ? `have ${have}` : ''), gold: A.S.model.pieceComplete(pieceName(c.name)) });
  }).join('')}</div>`;
}
function drawDraft() {
  const el = document.getElementById('j-draft');
  if (!el) return;
  const d = J.draft, n = total(d.frags), urb = isUrbex();
  const rowHtml = (f, i) => `<div class="j-frag">${A.icon(pieceName(f.name), 32, 'Wardrobe')}
      <span class="grow"><b>${A.esc(f.name)}</b> <span class="tiny" style="color:#B58A1B">${STAR_TXT[starsOf(f.name)]}</span></span>
      <span class="stepper"><button class="btn" data-act="j-qty" data-i="${i}" data-d="-1" aria-label="One fewer">−</button>
        <input class="j-qty" id="j-qty-${i}" data-i="${i}" type="number" inputmode="numeric" min="1" value="${f.qty}" aria-label="How many ${A.esc(f.name)}">
        <button class="btn" data-act="j-qty" data-i="${i}" data-d="1" aria-label="One more">+</button></span>
      <button class="x-mini" data-act="j-del" data-i="${i}" aria-label="Remove ${A.esc(f.name)}">✕</button></div>`;
  const idx = d.frags.map((f, i) => [f, i]);
  let rows;
  if (urb) {
    const grp = (head, list, bi) => `<div class="j-group"><div class="j-group-h">${bi >= 0 || isAdv() ? `<button class="linkish" data-act="j-pickbox" data-i="${bi}" style="color:inherit">${head}</button>` : head} <span class="tiny muted">${A.plural(total(list.map(([f]) => f)), 'fragment')}</span></div>${list.map(([f, i]) => rowHtml(f, i)).join('') || '<div class="tiny muted" style="padding:6px 0">Nothing added yet</div>'}</div>`;
    rows = d.boxes.map((c, bi) => grp(`${EMOJI[c]} ${c} chest ${bi + 1}${J.box === bi ? ' ← adding here' : ''}`, idx.filter(([f]) => f.box === bi), bi)).join('');
    const older = idx.filter(([f]) => f.box === -1);
    if (isAdv()) rows = grp(`${EMOJI.Adventure} Adventure reward${J.box === -1 ? ' \u2190 adding here' : ''}`, older, -1) + rows;
    else if (older.length) rows += grp('Found in the run (older entry)', older, -1);
  } else rows = idx.map(([f, i]) => rowHtml(f, i)).join('');
  const xs = EXTRAS_FOR[d.source];
  const extras = xs ? `<div class="j-extras-h tiny muted">${d.source === 'Treasure Hunt' ? 'Collected objects' : 'Adventure rewards'}</div><div class="j-extras">${xs.map((x) => `<label><span class="tiny muted">${x}</span><input id="j-x-${x.replace(/\s/g, '')}" data-x="${x}" class="j-extra" type="number" inputmode="numeric" min="0" value="${d.extras[x] || 0}"></label>`).join('')}</div>${d.source === 'Treasure Hunt' ? `<div class="tiny" id="j-hunt-sum" style="margin-top:6px">${huntLine(d.extras)}</div>` : ''}` : '';
  const canSave = n > 0 || d.source === 'Urbex' || d.source === 'Adventure' || (d.source === 'Treasure Hunt' && Number(d.extras['Objects collected']) > 0);
  const last = J.last ? `<div class="tiny muted" style="margin-top:8px">Saved ${A.esc(J.last.label)}. <button class="linkish tiny" data-act="j-undo">Undo</button></div>` : '';
  el.innerHTML = `<div class="row-h" style="margin-bottom:8px"><h3 class="cardtitle">This reward</h3><span class="small muted">${A.plural(n, 'fragment')}</span></div>
    ${rows || `<div class="small muted">${d.source === 'Urbex' ? 'No chest this run.' : 'Nothing added yet.'}</div>`}
    ${extras}
    <div class="j-save"><label class="j-bag"><input type="checkbox" id="j-bag" ${J.addToBag ? 'checked' : ''} ${J.editing ? 'disabled' : ''}> Add to my bag</label>
      ${J.editing ? '<button class="btn" data-act="j-cancel">Cancel</button>' : ''}
      <button class="btn primary" data-act="j-save" ${canSave ? '' : 'disabled'}>${J.editing ? 'Save changes' : `Save reward${n ? ` (${n})` : ''}`}</button></div>${last}`;
}

function addFrag(name, qty = 1) {
  const d = J.draft, box = isUrbex() ? J.box : undefined;
  if (d.source === 'Urbex' && !d.boxes.length) return;
  const f = d.frags.find((x) => x.name === name && x.box === box);
  if (f) f.qty += qty; else d.frags.push({ name, qty, box });
}
function quickAdd() {
  const raw = J.q.trim();
  if (!raw) return;
  const m = /(?:^|\s)[x×]?(\d+)(?:\s|$)/.exec(raw);
  const qty = m ? Math.max(1, Number(m[1])) : 1;
  const text = raw.replace(/(?:^|\s)[x×]?\d+(?=\s|$)/g, ' ').trim();
  if (!text) return;
  const hit = search(text)[0];
  let name = hit ? hit.name : text.replace(/\s*\(piece\)$/i, '').replace(/\b\w/g, (c) => c.toUpperCase());
  addFrag(name, qty);
  J.q = '';
  const inp = document.getElementById('j-q');
  if (inp) { inp.value = ''; inp.focus({ preventScroll: true }); }
  drawResults(); drawDraft();
  A.toast(`${qty} × ${name}${hit ? '' : ' (not in the fragment list)'}`, '+');
}

async function save() {
  const d = J.draft;
  const mk = (f, origin) => ({ rarity: starsOf(f.name), name: f.name, qty: Math.round(f.qty), origin });
  const live = d.frags.filter((f) => f.qty > 0);
  let frags, chestList = null;
  if (BOXED.includes(d.source)) {
    chestList = d.boxes.map((color, bi) => ({ color, fragments: live.filter((f) => f.box === bi).map((f) => mk(f, 'Chest')) }));
    frags = [...live.filter((f) => f.box === -1).map((f) => mk(f, 'Direct')), ...chestList.flatMap((c) => c.fragments)];
  } else frags = live.map((f) => mk(f, d.chest === 'None' ? 'Direct' : d.chest === 'Mixed' ? 'Unknown' : 'Chest'));
  if (!frags.length && !['Urbex', 'Adventure'].includes(d.source) && !(d.source === 'Treasure Hunt' && Number(d.extras['Objects collected']) > 0)) return A.toast('Add a fragment first', '!');
  if (d.source === 'Treasure Hunt') { const h = huntSums([d.extras]); if (h.keys > h.objects && h.objects) return A.toast('More keys than objects collected \u2013 check the numbers', '!'); }
  const old = J.editing ? J.entries.find((e) => e.id === J.editing) : null;
  const e = { id: old ? old.id : `R${Date.now()}`, loc: d.loc, source: d.source, chest: chestChoices(d.source).includes(d.chest) ? d.chest : chestChoices(d.source)[0],
    fragments: frags, date: old ? old.date : new Date().toISOString() };
  if (d.source === 'Urbex') { e.area = d.area; e.energy = d.energy; }
  if (chestList) { e.chests = chestList; e.chest = chestList.length ? chestList[0].color : 'None'; }
  if (EXTRAS_FOR[d.source]) e.extras = Object.fromEntries(EXTRAS_FOR[d.source].map((x) => [x, Math.max(0, Math.round(Number(d.extras[x]) || 0))]));
  if (old && old.bag) e.bag = old.bag;
  const addBag = !old && J.addToBag && frags.length;
  if (addBag) e.bag = frags.map((f) => [keyOf(f.name), f.qty]);
  J.editing = null;
  J.draft = freshDraft(d); J.box = d.source === 'Adventure' ? -1 : 0;
  J.q = '';
  J.last = old ? null : { id: e.id, label: `${A.plural(total(frags), 'fragment')} from ${e.source}` };
  if (J.tab === 'log') { drawDraft(); drawResults(); }
  if (addBag) {
    const ch = new Map();
    for (const [k, q] of e.bag) ch.set(k, (ch.get(k) || A.S.model.get(k)) + q);
    await A.setCounts([...ch].map(([item_key, have]) => ({ item_key, have })), `Saved – ${A.plural(total(frags), 'piece')} added to your bag`);
  } else A.toast(old ? 'Entry updated' : 'Reward saved');
  await putEntry(e);
  if (old) { J.tab = 'history'; A.refresh(); }
}
async function undoLast() {
  const l = J.last;
  if (!l) return;
  const e = J.entries.find((x) => x.id === l.id);
  J.last = null;
  if (!e) return drawDraft();
  await dropEntry(e.id);
  if (e.bag) await A.setCounts(e.bag.map(([k, q]) => ({ item_key: k, have: Math.max(0, A.S.model.get(k) - q) })), 'Undone – pieces taken back out of your bag');
  else A.toast('Undone', '↶');
  drawDraft();
}
function edit(id) {
  const e = J.entries.find((x) => x.id === id);
  if (!e) return;
  J.editing = id;
  let boxes = [], frags;
  if (BOXED.includes(e.source)) {
    const cs = chestsOf(e);
    boxes = cs.map((c) => c.color);
    frags = cs.flatMap((c, bi) => c.fragments.map((f) => ({ name: f.name, qty: f.qty, box: bi })));
    frags.push(...(e.fragments || []).filter((f) => f.origin !== 'Chest' || !boxes.length).map((f) => ({ name: f.name, qty: f.qty, box: -1 })));
  } else frags = (e.fragments || []).map((f) => ({ name: f.name, qty: f.qty }));
  J.draft = { loc: e.loc, source: e.source, chest: e.chest, boxes, area: e.area || 'Residential', energy: e.energy || 2, frags, extras: { ...(e.extras || {}) } };
  J.box = e.source === 'Adventure' ? -1 : 0;
  J.tab = 'log'; A.refresh(); scrollTo(0, 0);
}
async function remove(id) {
  const e = J.entries.find((x) => x.id === id);
  if (!e || !(await A.confirmBox('Delete this entry?', `${e.source} at ${e.loc} · ${A.plural(total(e.fragments || []), 'fragment')}`, 'Delete'))) return;
  await dropEntry(id);
  if (e.bag && await A.confirmBox('Also take the pieces out of your bag?', `This entry added ${A.plural(e.bag.reduce((t, b) => t + b[1], 0), 'piece')} to your bag when you saved it.`, 'Take them out', 'Keep them')) {
    await A.setCounts(e.bag.map(([k, q]) => ({ item_key: k, have: Math.max(0, A.S.model.get(k) - q) })), 'Entry deleted – pieces taken out of your bag');
  } else A.toast('Entry deleted');
  A.refresh();
}

// ───────── stats ─────────
const sum = (a) => a.reduce((t, n) => t + n, 0);
// Fragments that count in stats: for urbex runs only what came out of chests, for everything else all of it.
const counted = (e) => (e.source === 'Urbex' ? chestsOf(e).flatMap((c) => c.fragments) : (e.fragments || []));
const flat = (a) => a.flatMap(counted);
const counts = (fr) => [1, 2, 3].map((r) => total(fr.filter((f) => f.rarity === r)));
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(0)}%` : '—');
const ratio = (a, b) => (b ? (a / b).toFixed(1) : '—');
function bar(label, c, sub = '') {
  const n = sum(c);
  return `<div class="j-bar-row"><div class="row-h"><b class="small">${A.esc(label)}</b><span class="tiny muted">${sub || A.plural(n, 'fragment')}</span></div>
    <div class="j-bar">${n ? c.map((v, i) => (v ? `<span class="s${i + 1}" style="width:${(100 * v) / n}%">${(100 * v) / n >= 12 ? pct(v, n) : ''}</span>` : '')).join('') : '<span class="empty"></span>'}</div></div>`;
}
const stat = (label, value, sub = '') => `<div class="card stat"><span class="small muted">${A.esc(label)}</span><b>${A.esc(value)}</b>${sub ? `<span class="tiny muted">${A.esc(sub)}</span>` : ''}</div>`;
function table(head, rows) {
  return `<div class="j-table"><table><thead><tr>${head.map((h) => `<th>${A.esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="num"' : ''}>${c}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${head.length}" class="muted">Nothing yet</td></tr>`}</tbody></table></div>`;
}
function statsView() {
  const all = J.statLoc === 'All' ? J.entries : J.entries.filter((e) => e.loc === J.statLoc);
  if (!J.entries.length) return '<div class="card empty-card"><b>No entries yet</b><p class="small muted">Log a reward, or import your old journal (Import, top right).</p></div>';
  const fr = flat(all), n = total(fr), c = counts(fr);
  const u = all.filter((e) => e.source === 'Urbex'), uf = flat(u), en = sum(u.map((e) => e.energy || 0));
  const adv = all.filter((e) => e.source === 'Adventure');
  const names = new Map();
  for (const f of fr) names.set(f.name, (names.get(f.name) || 0) + f.qty);
  const locChips = ['All', ...Object.keys(SOURCES)].map((l) => chip('j-statloc', l, l, J.statLoc === l)).join('');
  const act = ACTIVITIES.map((a) => [a, all.filter((e) => e.source === a)]).filter(([, es]) => es.length);
  // urbex: only fragments from chests opened on the run count
  const chestFrags = (es) => es.flatMap(chestsOf).flatMap((c) => c.fragments);
  const ur = (label, es) => { const e2 = sum(es.map((x) => x.energy || 0)), nc = es.flatMap(chestsOf).length;
    return [A.esc(label), es.length, nc, pct(es.filter(entryHasChest).length, es.length), ratio(total(chestFrags(es)), e2)]; };
  return `<div class="chips wrap" style="margin-bottom:10px">${locChips}</div>
    <div class="stats">${stat('Fragments', A.fmt(n), `${names.size} different`)}${stat('Entries', all.length, `${all.filter(entryHasChest).length} with a chest`)}${stat('3★ share', pct(c[2], n), `${c[2]} three-star`)}${stat('Per entry', ratio(n, all.length), 'fragments on average')}</div>
    <div class="card"><h3 class="cardtitle">Rarity by activity</h3><div class="j-legend tiny"><span class="s1"></span>1★ <span class="s2"></span>2★ <span class="s3"></span>3★</div>
      ${bar('Everything', c)}${act.map(([a, es]) => bar(a, counts(flat(es)), `${A.plural(es.length, 'entry', 'entries')} · ${ratio(total(flat(es)), es.length)} per entry`)).join('')}</div>
    <div class="card"><h3 class="cardtitle">Chests</h3>${table(['Chest', 'Opened', 'Frags', '1\u2605', '2\u2605', '3\u2605', 'Avg'], ['Purple', 'Gold'].map((col) => {
      const cs = all.flatMap(chestsOf).filter((c) => c.color === col), f = cs.flatMap((c) => c.fragments), v = counts(f);
      return [`${EMOJI[col]} ${col}`, cs.length, total(f), ...v.map((x) => pct(x, total(f))), ratio(total(f), cs.length)];
    }).filter((r) => r[1]))}
    ${table(['Where chests came from', 'Purple', 'Gold'], ACTIVITIES.map((a2) => [`${EMOJI[a2]} ${a2}`, all.filter((e) => e.source === a2).flatMap(chestsOf).filter((c) => c.color === 'Purple').length, all.filter((e) => e.source === a2).flatMap(chestsOf).filter((c) => c.color === 'Gold').length]).filter((r) => r[1] || r[2]))}
    <p class="tiny muted">Only fragments that came out of a chest count here \u2013 including chests found on urbex runs.</p></div>
    ${u.length ? `<div class="card"><h3 class="cardtitle">Urbex</h3><div class="stats">${stat('Runs', u.length)}${stat('Energy', en)}${stat('Chest rate', pct(u.filter(entryHasChest).length, u.length), `${u.flatMap(chestsOf).length} chests opened`)}${stat('Per energy', ratio(total(chestFrags(u)), en), 'chest fragments')}</div>
      ${table(['Area', 'Runs', 'Chests', 'Chest rate', 'Per energy'], AREAS.map((a) => ur(a, u.filter((e) => e.area === a))).filter((r) => r[1]))}
      ${table(['Energy', 'Runs', 'Chests', 'Chest rate', 'Per energy'], ENERGY.map((x) => ur(`\u26a1${x}`, u.filter((e) => e.energy === x))).filter((r) => r[1]))}
      <p class="tiny muted">Counts only fragments from chests opened on the run. Per energy = chest fragments per energy spent.</p></div>` : ''}
    ${huntCard(all)}
    ${adv.length ? `<div class="card"><h3 class="cardtitle">Adventures</h3>${table(['Reward', 'Total', 'Per adventure'], [['Fragments', total(flat(adv)), ratio(total(flat(adv)), adv.length)], ...EXTRAS.map((x) => { const v = sum(adv.map((e) => e.extras?.[x] || 0)); return [x, v, ratio(v, adv.length)]; })])}</div>` : ''}`;
}
function huntCard(all) {
  const hunts = all.filter((e) => e.source === 'Treasure Hunt' && Number(e.extras?.['Objects collected']) > 0);
  if (!hunts.length) return '';
  const h = huntSums(hunts.map((e) => e.extras));
  const row = (label, es) => { const x = huntSums(es.map((e) => e.extras)); return [A.esc(label), es.length, x.objects, pct(x.keys, x.objects), pct(x.purple, x.objects), pct(x.gold, x.objects), ratio(x.bits, x.scrapObjects)]; };
  return `<div class="card"><h3 class="cardtitle">Treasure hunts</h3>
    <div class="stats">${stat('Key rate', pct(h.keys, h.objects), `${h.keys} keys from ${h.objects} objects`)}${stat('Objects per hunt', ratio(h.objects, hunts.length), `${A.plural(hunts.length, 'hunt')}`)}${stat('Scrap bits', A.fmt(h.bits), `${ratio(h.bits, h.scrapObjects)} per scrap object`)}${stat('Keys per hunt', ratio(h.keys, hunts.length))}</div>
    <div class="j-bar-row"><div class="row-h"><b class="small">What each object gave</b><span class="tiny muted">${A.plural(h.objects, 'object')}</span></div>
      <div class="j-bar">${[['k1', h.purple, 'Purple key'], ['k2', h.gold, 'Golden key'], ['k3', h.scrapObjects, 'Scrap bits']].map(([c, v]) => (v ? `<span class="${c}" style="width:${(100 * v) / h.objects}%">${(100 * v) / h.objects >= 10 ? pct(v, h.objects) : ''}</span>` : '')).join('')}</div>
      <div class="j-legend tiny"><span class="k1"></span>${EMOJI.Purple} Purple key ${pct(h.purple, h.objects)} <span class="k2"></span>${EMOJI.Gold} Golden key ${pct(h.gold, h.objects)} <span class="k3"></span>Scrap bits ${pct(h.scrapObjects, h.objects)}</div></div>
    ${table(['Location', 'Hunts', 'Objects', 'Keys', 'Purple', 'Golden', 'Bits / scrap'], Object.keys(SOURCES).map((l) => row(l, hunts.filter((e) => e.loc === l))).filter((r) => r[1]))}
    <p class="tiny muted">Each object gives one purple key, one golden key or some scrap bits. Hunts logged without an object count aren\u2019t included.</p></div>`;
}
function historyView() {
  if (!J.entries.length) return '<div class="card empty-card"><b>No entries yet</b><p class="small muted">Log a reward, or import your old journal (Import, top right).</p></div>';
  const newest = [...J.entries].reverse(), shown = J.histAll ? newest : newest.slice(0, 5);
  const chipsOf = (list) => `<div class="j-mini">${list.map((f) => `<span class="pick-chip">${A.icon(pieceName(f.name), 22, 'Wardrobe')}<span>${A.esc(f.name)} ×${f.qty}</span><span class="tiny" style="color:#B58A1B">${STAR_TXT[f.rarity] || ''}</span></span>`).join('')}</div>`;
  return shown.map((e) => {
    const when = e.date ? new Date(e.date).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Imported';
    const cs = Array.isArray(e.chests) ? e.chests : null;
    const tags = [cs ? (cs.length ? '' : 'No chest') : e.chest !== 'None' ? `${EMOJI[e.chest] || ''} ${e.chest} chest` : '', e.area ? `${EMOJI[e.area] || ''} ${e.area}` : '', e.energy ? `⚡${e.energy}` : '',
      ...(e.extras ? (EXTRAS_FOR[e.source] || ALL_EXTRAS).filter((x) => e.extras[x]).map((x) => `${e.extras[x]} ${x === 'Objects collected' ? 'objects' : x}`) : [])].filter(Boolean);
    let body;
    const direct = (e.fragments || []).filter((f) => f.origin !== 'Chest');
    if (cs && cs.length) body = (e.source === 'Adventure' && direct.length ? `<div class="j-hchest"><div class="tiny" style="font-weight:800;margin:6px 0 4px">${EMOJI.Adventure} Adventure reward</div>${chipsOf(direct)}</div>` : '') + cs.map((c, i) => `<div class="j-hchest"><div class="tiny" style="font-weight:800;margin:6px 0 4px">${EMOJI[c.color]} ${c.color} chest${cs.length > 1 ? ` ${i + 1}` : ''}</div>${c.fragments.length ? chipsOf(c.fragments) : '<div class="tiny muted">Empty</div>'}</div>`).join('');
    else body = (e.fragments || []).length ? chipsOf(e.fragments) : '<div class="small muted">No fragments</div>';
    return `<div class="card j-entry"><div class="row-h"><b>${EMOJI[e.source] || ''} ${A.esc(e.source)} · ${A.esc(e.loc)}</b><span class="tiny muted">${A.esc(when)}</span>
        <span class="j-acts"><button class="btn small" data-act="j-edit" data-v="${A.esc(e.id)}">Edit</button><button class="btn small" data-act="j-remove" data-v="${A.esc(e.id)}">Delete</button></span></div>
      ${tags.length ? `<div class="chips" style="margin:6px 0">${tags.map((t) => `<span class="tag">${t}</span>`).join('')}</div>` : ''}${body}</div>`;
  }).join('') + (newest.length > 5 ? `<button class="btn" style="width:100%" data-act="j-histall">${J.histAll ? 'Show only the last 5' : `Show all ${newest.length} entries`}</button>` : '');
}

// ───────── import / export (same files as your original journal) ─────────
function valid(e) {
  return e && typeof e.id === 'string' && SOURCES[e.loc]?.includes(e.source) && ['None', 'Purple', 'Gold', 'Mixed'].includes(e.chest)
    && Array.isArray(e.fragments) && e.fragments.every((x) => [1, 2, 3].includes(x.rarity) && typeof x.name === 'string' && x.name.trim() && Number.isInteger(x.qty) && x.qty > 0);
}
async function importFile(ev) {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  try {
    const obj = JSON.parse(await file.text());
    const list = Array.isArray(obj) ? obj : obj.entries;
    if (!Array.isArray(list)) throw new Error('This isn’t a drop journal backup.');
    const good = list.filter(valid), bad = list.length - good.length;
    const have = new Set(J.entries.map((e) => e.id));
    const fresh = good.filter((e) => !have.has(e.id));
    if (!fresh.length) return A.infoBox('Nothing new', `All ${good.length} entries in ${file.name} are already in your journal.${bad ? ` ${bad} couldn’t be read.` : ''}`);
    if (!(await A.confirmBox('Import journal entries?', `${fresh.length} new entries from ${file.name}${good.length - fresh.length ? ` (${good.length - fresh.length} already here)` : ''}${bad ? `\n${bad} entries couldn’t be read and are skipped.` : ''}\n\nYour bag isn’t changed – these are added to the journal only.`, 'Import'))) return;
    for (const e of fresh) { e.date = e.date || ''; J.entries.push(fixEntry(e)); }
    J.entries.sort(byDate);
    if (J.remote) {
      try { await rest('drop_journal', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(fresh.map((e) => ({ id: e.id, entry: e }))) }); }
      catch { J.remote = false; writeLocal(); }
    } else writeLocal();
    A.toast(`Imported ${A.plural(fresh.length, 'entry', 'entries')}`);
    J.tab = 'history'; A.refresh();
  } catch (err) { A.infoBox('Import failed', err.message); }
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function exportMenu() {
  const csv = await A.confirmBox('Export the journal', 'JSON can be imported again later (here or in your old journal). CSV opens in Excel or Google Sheets.', 'CSV', 'JSON');
  const day = new Date().toISOString().slice(0, 10);
  if (!csv) return download(`loftia-journal-${day}.json`, JSON.stringify({ version: 1, entries: J.entries.map(({ bag, ...e }) => e) }, null, 2), 'application/json');
  const rows = [['ID', 'Date', 'Location', 'Source', 'Chest', 'Area', 'Energy', 'Rarity', 'Fragment', 'Quantity', 'Origin', ...ALL_EXTRAS]];
  for (const e of J.entries) (e.fragments.length ? e.fragments : [{}]).forEach((x, i) => rows.push([e.id, e.date, e.loc, e.source, Array.isArray(e.chests) ? e.chests.map((c) => c.color).join(' + ') || 'None' : e.chest, e.area, i === 0 ? e.energy : '', x.rarity, x.name, x.qty, x.origin, ...ALL_EXTRAS.map((k) => (i === 0 ? e.extras?.[k] : ''))]));
  download(`loftia-journal-${day}.csv`, rows.map((r) => r.map((x) => `"${String(x ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n'), 'text/csv');
}

// ───────── events (routed here by app.js) ─────────
export async function act(name, d, el) {
  const dr = J.draft;
  const ctx = () => { saveUI(); if (J.tab === 'log') { const r = document.getElementById('j-root'); const y = scrollY; r.innerHTML = logView(); drawResults(); drawDraft(); scrollTo(0, y); } };
  switch (name) {
    case 'j-tab': J.tab = d.v; J.histAll = false; A.refresh(); break;
    case 'j-loc': dr.loc = d.v; if (!SOURCES[dr.loc].includes(dr.source)) { if (BOXED.includes(dr.source)) { dr.frags = []; dr.boxes = []; } dr.source = SOURCES[dr.loc][0]; J.box = dr.source === 'Adventure' ? -1 : 0; } if (!chestChoices(dr.source).includes(dr.chest)) dr.chest = chestChoices(dr.source)[0]; ctx(); break;
    case 'j-src': if (dr.source !== d.v) { if (BOXED.includes(d.v) || BOXED.includes(dr.source)) dr.frags = []; dr.boxes = []; J.box = d.v === 'Adventure' ? -1 : 0; } dr.source = d.v; if (!chestChoices(dr.source).includes(dr.chest)) dr.chest = chestChoices(dr.source)[0]; ctx(); break;
    case 'j-chest': dr.chest = d.v; ctx(); break;
    case 'j-addbox': dr.boxes.push(d.v); J.box = dr.boxes.length - 1; ctx(); if (matchMedia('(pointer: fine)').matches) document.getElementById('j-q')?.focus({ preventScroll: true }); break;
    case 'j-pickbox': J.box = Number(d.i); ctx(); break;
    case 'j-delbox': { const i = Number(d.i), n2 = total(dr.frags.filter((f) => f.box === i));
      if (n2 && !(await A.confirmBox('Remove this chest?', `${dr.boxes[i]} chest ${i + 1} has ${A.plural(n2, 'fragment')} in it.`, 'Remove'))) break;
      dr.boxes.splice(i, 1); dr.frags = dr.frags.filter((f) => f.box !== i); dr.frags.forEach((f) => { if (f.box > i) f.box -= 1; });
      J.box = J.box === i ? (isAdv() ? -1 : 0) : J.box > i ? J.box - 1 : J.box; if (!isAdv()) J.box = Math.max(0, Math.min(J.box, dr.boxes.length - 1)); ctx(); break; }
    case 'j-histall': J.histAll = !J.histAll; A.refresh(); break;
    case 'j-area': dr.area = d.v; ctx(); break;
    case 'j-energy': dr.energy = Number(d.v); ctx(); break;
    case 'j-add': addFrag(d.v); drawResults(); drawDraft(); break;
    case 'j-qty': { const f = dr.frags[Number(d.i)]; f.qty = Math.max(0, f.qty + Number(d.d)); if (!f.qty) dr.frags.splice(Number(d.i), 1); drawResults(); drawDraft(); break; }
    case 'j-del': dr.frags.splice(Number(d.i), 1); drawResults(); drawDraft(); break;
    case 'j-clear': J.q = ''; { const i = document.getElementById('j-q'); i.value = ''; i.focus(); } drawResults(); break;
    case 'j-save': await save(); break;
    case 'j-undo': await undoLast(); break;
    case 'j-cancel': J.editing = null; J.draft = freshDraft(dr); J.tab = 'history'; A.refresh(); break;
    case 'j-edit': edit(d.v); break;
    case 'j-remove': await remove(d.v); break;
    case 'j-statloc': J.statLoc = d.v; A.refresh(); break;
    case 'j-import': document.getElementById('j-file')?.click(); break;
    case 'j-export': await exportMenu(); break;
    case 'j-sql':
      try { await navigator.clipboard.writeText(JOURNAL_SQL); A.toast('Setup SQL copied – paste it in Supabase > SQL Editor and press Run'); }
      catch { A.infoBox('Run this in Supabase > SQL Editor', JOURNAL_SQL); }
      break;
    case 'j-retry': J.loaded = false; J.remote = null; await load(); A.refresh(); if (J.remote) A.toast('Journal connected to your account'); else A.toast('The journal table still isn’t there', '!'); break;
    default: break;
  }
}
export function input(e) {
  const t = e.target;
  if (t.id === 'j-q') { J.q = t.value; drawResults(); return true; }
  if (t.classList?.contains('j-extra')) {
    J.draft.extras[t.dataset.x] = Number(t.value) || 0;
    const sumEl = document.getElementById('j-hunt-sum'); if (sumEl) sumEl.innerHTML = huntLine(J.draft.extras);
    const btn = document.querySelector('[data-act="j-save"]');
    if (btn && J.draft.source === 'Treasure Hunt' && !J.draft.frags.length) btn.disabled = !(Number(J.draft.extras['Objects collected']) > 0);
    return true;
  }
  if (t.classList?.contains('j-qty')) { const f = J.draft.frags[Number(t.dataset.i)]; if (f) f.qty = Math.max(0, Math.round(Number(t.value) || 0)); return true; }
  return false;
}
export function change(e) {
  const t = e.target;
  if (t.id === 'j-bag') { J.addToBag = t.checked; saveUI(); return true; }
  if (t.classList?.contains('j-qty')) { J.draft.frags = J.draft.frags.filter((f) => f.qty > 0); drawResults(); drawDraft(); return true; }
  return false;
}
export function key(e) {
  if (e.target.id === 'j-q' && e.key === 'Enter') { e.preventDefault(); quickAdd(); return true; }
  if (e.target.id === 'j-q' && e.key === 'Escape') { J.q = ''; e.target.value = ''; drawResults(); return true; }
  return false;
}
