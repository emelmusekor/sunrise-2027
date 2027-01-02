(() => {
'use strict';
const D = window.DATA, P = D.places, SEA = '바다';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ids = D.order.filter(id => P[id]);
const strip = [...ids.filter(i => P[i].kind !== SEA), ...ids.filter(i => P[i].kind === SEA)];
const kilns = Object.fromEntries((D.kilns || []).map(k => [k.id, k]));
const phone = matchMedia('(max-width:759px)'), list = matchMedia('(max-width:959px)'), calm = matchMedia('(prefers-reduced-motion:reduce)');
let sky = {}, wx = {}, cur = null, sort = 'order', kind = '전체';

/* ---------- 글자 만들기 ---------- */
const dur = m => m == null ? '' : m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`;
const deg = t => `${Math.round(t) < 0 ? '−' : ''}${Math.abs(Math.round(t))}℃`;
const mins = t => { const m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const clock = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const stamp = s => { const m = /\d+-(\d+)-(\d+)T(\d+:\d+)/.exec(s || ''); return m ? `${+m[1]}월 ${+m[2]}일 ${m[3]}` : ''; };
const eve = p => /12월/.test(p.leaveDay || '');
const kst = s => Date.parse(`${s}:00+09:00`), HOUR = 36e5;
const ext = (u, t, c = '') => `<a href="${esc(u)}" target="_blank" rel="noopener"${c}>${t}</a>`;
const spot = id => (wx.spots || {})[P[id].wx] || {};
const land = id => sky[P[id].sky];
const credit = f => `${f.url ? ext(f.url, esc(f.by)) : esc(f.by)}, ${esc(f.lic)}`;
/* 허락이 같은 사진은 묶고, 되풀이되는 기관 이름은 한 번만 */
function credits(list) {
  const G = new Map();
  for (const f of list) { const m = /^(한국관광공사 포토코리아 )(.+)$/.exec(f.by), k = (m ? m[1] : '') + '|' + f.lic; if (!G.has(k)) G.set(k, new Map()); G.get(k).set(m ? m[2] : f.by, f); }
  return [...G].map(([k, g]) => { const [org, lic] = k.split('|'); return `${esc(org)}${[...g].map(([n, f]) => f.url ? ext(f.url, esc(n)) : esc(n)).join(', ')} (${esc(lic)})`; }).join(' / ');
}
const box = f => `style="object-position:${(f.hx ?? .5) * 100}% ${(f.hy ?? .5) * 100}%"`;
function maps(o, first = '') {
  const nm = encodeURIComponent(String(o.name || o.addr).replace(/[,/]/g, ' '));
  const q = encodeURIComponent(o.addr && /\d/.test(o.addr) ? o.addr : o.name || o.addr);
  const kakao = o.lat && o.lon ? `https://map.kakao.com/link/to/${nm},${o.lat},${o.lon}` : `https://map.kakao.com/link/search/${q}`;
  const who = `<span class="vh">${esc(o.name || o.addr)} </span>`;
  return `<span class="maps">${first}${ext(kakao, who + '카카오맵')}${ext('https://map.naver.com/p/search/' + q, who + '네이버지도')}</span>`;
}

/* ---------- 색 ---------- */
const lin = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
const gam = c => { c = clamp(c, 0, 1); return Math.round(255 * (c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055)); };
const rgb = h => [1, 3, 5].map(i => lin(parseInt(h.slice(i, i + 2), 16) / 255));
const lab = h => {
  const [r, g, b] = rgb(h);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
};
const unlab = ([L, a, b]) => {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return '#' + [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(c => gam(c).toString(16).padStart(2, '0')).join('');
};
const mix = (a, b, t) => { const x = lab(a), y = lab(b); return unlab(x.map((v, i) => v + (y[i] - v) * t)); };
const lum = h => { const [r, g, b] = rgb(h); return .2126 * r + .7152 * g + .0722 * b; };
const inkOn = h => (lum(h) + .05) ** 2 > 1.05 * .0533 ? '#070B16' : '#FFFFFF';
const ramp = K => a => {
  let i = K.findIndex(k => k[0] >= a);
  if (i === 0) return K[0].slice(1); if (i < 0) return K[K.length - 1].slice(1);
  const p = K[i - 1], q = K[i], t = (a - p[0]) / (q[0] - p[0]);
  return p.slice(1).map((c, j) => mix(c, q[j + 1], t));
};
/* 해 고도에 따른 하늘색: 위, 가운데, 지평선 */
const skyAt = ramp([
  [-14, '#0B1124', '#10182F', '#18223F'], [-10, '#10182F', '#19233F', '#2A3158'], [-8, '#151F3D', '#262F58', '#4B4675'],
  [-6, '#1D2951', '#3B4175', '#80628F'], [-4, '#2A3D6B', '#635F95', '#C27C86'], [-2, '#3F5988', '#9486A6', '#F29A72'],
  [-.8, '#52709E', '#B3A2B2', '#FF9F61'], [.6, '#678BB8', '#CDBABA', '#FFB780'], [2.2, '#7AA3CD', '#D3D0D1', '#FFD2A6'],
  [4.5, '#83B1DB', '#C5DAE8', '#F9E6CE'], [9, '#79B1E2', '#B2D6EF', '#E2EFF6'], [16, '#6DABE0', '#A5D0EF', '#D5EAF6']]);
/* 시간표 띠에 쓰는 한 가지 색 */
const toneAt = a => ramp([[-18, '#0F1730'], [-12, '#141D35'], [-8, '#262F58'], [-6, '#443F73'], [-4, '#8A6388'], [-2.2, '#D98B7E'], [-.8, '#FFA56B'], [.6, '#FFC08F'], [2.5, '#F9DBBF'], [5, '#D3E4EF'], [10, '#BEDDF2'], [25, '#ABD3F1']])(a)[0];

/* 해 고도: 1월 1일 0시(한국)부터 센 분 */
function sunAlt(lat, lon, m) {
  const d = (Date.UTC(2026, 11, 31, 15) + m * 6e4) / 864e5 - 10957.5, R = Math.PI / 180;
  const g = (357.529 + .98560028 * d) * R, L = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * R, e = 23.437 * R;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const h = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * R - ra;
  return Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(h)) / R;
}

/* ---------- 머리 ---------- */
function best() {
  const top = ids.filter(i => P[i].kind !== SEA && spot(i).prob).sort((a, b) => spot(b).prob.clear - spot(a).prob.clear).slice(0, 3), el = $('#best');
  el.hidden = !top.length;
  el.innerHTML = `<p>${Date.now() > kst(`${DAY}T12:00`) ? `${stamp(wx.updated)} 예보에서 해를 볼 확률이 높았던 산` : `지금 예보로 해를 볼 확률이 높은 산 (${stamp(wx.updated)})`}</p><div class="best-l">${top.map(i => `<button type="button" data-go="${i}">${esc(P[i].short)} <b>${spot(i).prob.clear}%</b></button>`).join('')}</div>`;
}

/* ---------- 지평선 띠 ---------- */
const strips = $('#strips'), shoreAt = strip.findIndex((id, i) => i && P[id].kind === SEA && P[strip[i - 1]].kind !== SEA), SHORE = 8;
function buildStrips() {
  strips.innerHTML = strip.map((id, i) => {
    const p = P[id], f = p.photos[0];
    return `<button type="button" class="st${i === shoreAt ? ' shore' : ''}" data-id="${id}" aria-pressed="false" tabindex="-1"><img src="img/${f.f}_s.webp" alt="" draggable="false" decoding="async"${i > 6 ? ' loading="lazy"' : ''}><span class="st-q" aria-hidden="true"></span><span class="st-n" aria-hidden="true">${esc(p.short)}</span><span class="st-p"></span><span class="st-w"><b>${esc(p.name)}</b><em>${esc(p.area)}</em></span><span class="st-f"></span></button>`;
  }).join('');
  layStrips();
}
function fillStrips() {
  $$('.st', strips).forEach(b => {
    const pr = spot(b.dataset.id).prob;
    $('.st-p', b).innerHTML = pr ? `<b>${pr.clear}</b><i>%</i><em>해를 볼 확률</em>` : '';
    $('.st-q', b).textContent = pr ? pr.clear + '%' : '';
  });
}
let thin = 92, wide = 265;
function layStrips() {
  const H = strips.clientHeight, W = strips.getBoundingClientRect().width, n = strip.length, line = +getComputedStyle(strips).getPropertyValue('--line') || .46;
  if (phone.matches) { thin = 92; wide = Math.round(innerWidth * .68); } else { thin = (W - 2 * (n - 1) - (shoreAt > 0 ? SHORE : 0)) / (n + 4); wide = thin * 5; }
  strips.style.setProperty('--thin', thin + 'px'); strips.style.setProperty('--wide', wide + 'px');
  $$('.st', strips).forEach(b => {
    const f = P[b.dataset.id].photos[0], hy = f.hy ?? .5, hx = f.hx ?? .5, ar = f.w / f.h;
    const s = Math.max(line / hy, (1 - line) / (1 - hy), 1, wide / (H * ar)), h = s * H, w = h * ar;
    const at = v => clamp(v / 2 - hx * w, v - w, 0) + 'px', v = b.firstElementChild.style;
    v.setProperty('--w', w + 'px'); v.setProperty('--h', h + 'px'); v.setProperty('--y', (line - hy * s) * H + 'px'); v.setProperty('--x0', at(thin)); v.setProperty('--x1', at(wide));
  });
}
let roll = 0;
function centre(id, now) {
  if (!phone.matches) return;
  const i = strip.indexOf(id), sea = shoreAt > 0 ? SHORE : 0, total = (strip.length - 1) * (thin + 2) + wide + sea, W = strips.clientWidth;
  const to = clamp(i * (thin + 2) + (i >= shoreAt ? sea : 0) + wide / 2 - W / 2, 0, Math.max(0, total - W)), from = strips.scrollLeft;
  cancelAnimationFrame(roll);
  if (now || calm.matches) { strips.scrollLeft = to; return; }
  strips.classList.add('moving');
  const t0 = performance.now(), step = t => {
    const k = clamp((t - t0) / 550, 0, 1);
    strips.scrollLeft = from + (to - from) * (1 - (1 - k) ** 3);
    if (k < 1) roll = requestAnimationFrame(step); else strips.classList.remove('moving');
  };
  roll = requestAnimationFrame(step);
}
['touchstart', 'wheel'].forEach(e => strips.addEventListener(e, () => { cancelAnimationFrame(roll); strips.classList.remove('moving'); }, { passive: true }));
strips.addEventListener('click', e => { const b = e.target.closest('.st'); if (b) choose(b.dataset.id); });
strips.addEventListener('keydown', e => {
  const i = strip.indexOf(cur), to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: strip.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  const id = strip[clamp(to, 0, strip.length - 1)];
  choose(id); $(`.st[data-id="${id}"]`, strips).focus({ preventScroll: true });
});

/* ---------- 비교표 ---------- */
const leaveAt = p => (mins(p.leave) ?? 0) - (eve(p) ? 1440 : 0);
const SORTS = {
  order: ['추천 순', () => 0],
  prob: ['해를 볼 확률', (a, b) => (spot(b).prob?.clear ?? -1) - (spot(a).prob?.clear ?? -1)],
  late: ['늦게 출발', (a, b) => leaveAt(P[b]) - leaveAt(P[a])],
  walk: ['덜 걷기', (a, b) => (P[a].walk?.up ?? 999) - (P[b].walk?.up ?? 999)]
};
function tools() {
  $('#tools').innerHTML = `<div class="seg" role="group" aria-label="산과 바다">${['전체', '산', '바다'].map(k => `<button type="button" data-kind="${k}" aria-pressed="${k === kind}">${k}</button>`).join('')}</div>
  <div class="seg" role="group" aria-label="차례">${Object.entries(SORTS).map(([k, v]) => `<button type="button" data-sort="${k}" aria-pressed="${k === sort}">${v[0]}</button>`).join('')}</div>`;
}
/* 열마다 가장 좋은 값 셋까지 굵게 */
function goods() {
  const of = (f, low) => { const v = ids.map(f).filter(x => x != null).sort((a, b) => low ? a - b : b - a), cut = v[Math.min(2, Math.ceil(v.length / 4) - 1)]; return x => x != null && (low ? x <= cut : x >= cut) ? ' class="good"' : ''; };
  return { pr: of(i => spot(i).prob?.clear), ch: of(i => spot(i).fc?.chill), lv: of(i => leaveAt(P[i])), wk: of(i => P[i].walk?.up, 1), kn: of(i => P[i].kiln?.min, 1) };
}
function rows() {
  const g = goods(), show = ids.filter(i => kind === '전체' || P[i].kind === kind).sort(SORTS[sort][1]);
  const V = show.map(id => {
    const p = P[id], s = spot(id), k = p.kiln && kilns[p.kiln.id];
    return { id, p, f: p.photos[0], pr: s.prob?.clear, sk: s.kma?.sky, ch: s.fc?.chill, up: p.walk?.up, sun: land(id)?.first, k, km: p.kiln?.min, tt: p.tteok?.yes ? p.tteok.short : '' };
  });
  const walk = v => v.up == null ? '' : v.up ? dur(v.up) : '걷지 않음';
  const cell = (l, v, c = '') => v === '' || v == null ? '' : `<span><i>${l}</i><b${c}>${v}</b></span>`;
  const mark = id => id === cur ? ' aria-current="true"' : '';
  $('#rows').innerHTML = list.matches
    ? `<ul class="rows">${V.map(v => `<li class="row" data-id="${v.id}"${mark(v.id)}><a href="#${v.id}"><img src="img/${v.f.f}_t.webp" alt="" loading="lazy" ${box(v.f)}><span class="row-n">${esc(v.p.name)} <small>${esc(v.p.area)}</small></span><span class="row-p">${v.pr == null ? '' : `<b>${v.pr}%</b>`}</span><span class="row-v">${cell('기상청', esc(v.sk || ''))}${cell('체감', v.ch == null ? '' : deg(v.ch), g.ch(v.ch))}${cell('출발', (eve(v.p) ? '31일 ' : '') + esc(v.p.leave), g.lv(leaveAt(v.p)))}${cell('걷기', walk(v), g.wk(v.up))}${cell('해 보임', v.sun)}${cell('떡국', esc(v.tt || '없음'))}${cell('숯가마', v.km == null ? '' : dur(v.km), g.kn(v.km))}</span>${v.p.alert ? `<span class="al">${esc(brief(v.p.alert))}</span>` : ''}</a></li>`).join('')}</ul>`
    : `<table class="tbl"><thead><tr><th scope="col">장소</th><th scope="col">해를 볼 확률</th><th scope="col">체감온도</th><th scope="col">평택 출발</th><th scope="col">걷는 시간</th><th scope="col">해 보이는 시각</th><th scope="col">떡국</th><th scope="col">가까운 참숯가마</th></tr></thead>${V.map(v => `<tbody data-id="${v.id}"${mark(v.id)}><tr><td class="c-n"><a href="#${v.id}"><img src="img/${v.f.f}_t.webp" alt="" loading="lazy" ${box(v.f)}><span>${esc(v.p.name)}<small>${esc(v.p.area)}</small></span></a></td><td class="c-p">${v.pr == null ? '' : `<b${g.pr(v.pr)}>${v.pr}%</b>`}${v.sk ? `<small>기상청 ${esc(v.sk)}</small>` : ''}</td><td><span${g.ch(v.ch)}>${v.ch == null ? '' : deg(v.ch)}</span></td><td><span${g.lv(leaveAt(v.p))}>${esc(v.p.leave)}</span>${eve(v.p) ? '<small>12월 31일</small>' : ''}</td><td><span${g.wk(v.up)}>${walk(v)}</span></td><td>${v.sun || ''}</td><td>${v.tt ? esc(v.tt) : '<span class="no">없음</span>'}</td><td>${v.k ? `<span${g.kn(v.km)}>차로 ${dur(v.km)}</span><small>${esc(v.k.region)}</small>` : ''}</td></tr>${v.p.alert ? `<tr class="al-r"><td colspan="8"><span class="al">${esc(brief(v.p.alert))}</span></td></tr>` : ''}</tbody>`).join('')}</table>`;
}
$('#tools').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.kind) kind = b.dataset.kind; else sort = b.dataset.sort;
  $$('button', b.parentNode).forEach(x => x.setAttribute('aria-pressed', x === b));
  rows();
});
$('#rows').addEventListener('click', e => {
  const r = e.target.closest('[data-id]'); if (!r || e.ctrlKey || e.metaKey) return;
  e.preventDefault(); choose(r.dataset.id, { go: true });
});

/* ---------- 고른 장소 ---------- */
function planMinutes(p) {
  let add = eve(p) ? -1440 : 0, prev = null;
  return p.plan.map(x => { let m = mins(x.t); if (m == null) return prev; m += add; if (prev != null && m < prev) { m += 1440; add += 1440; } return prev = m; });
}
const brief = t => { if (t.length <= 70) return t; const m = /^.{20,}?[.](?=\s|$)/.exec(t); return m ? m[0] : t; };
const phoneBtn = t => `<a class="btn" href="tel:${tel(t.t)}">${esc(t.n)} ${esc(t.t)}</a>`;
const tel = t => String(t).replace(/[^\d+]/g, '');
const kbtns = k => `<div class="k-btns">${k.tel ? `<a class="btn${k.open === false ? ' ask' : ''}" href="tel:${tel(k.tel)}">전화 ${esc(k.tel)}</a>` : ''}${maps(k)}</div>`;
/* 숯가마 한 곳. open 이 false 면 전화 단추를 채워서 보여 줌 */
function kiln(k, min, h) {
  const row = (t, v, c = '') => v ? `<dt>${t}</dt><dd${c}>${esc(v)}</dd>` : '';
  return `<article class="kiln"><${h}>${esc(k.name)}</${h}><p class="rg">${esc(k.region)}${min ? `, 차로 ${dur(min)}` : ''}</p><dl>${row('1월 1일', k.jan1, ' class="jan"')}${row('시간', k.hours)}${row('값', k.price)}${row('먹을 것', k.food)}</dl>${kbtns(k)}</article>`;
}
const parts = {
  top(p) {
    const s = p.photos.slice(0, 5), one = (f, i) => `<button type="button" class="shot${i ? '' : ' big'}" data-i="${i}" style="--ar:${(f.w / f.h).toFixed(4)}${i ? '' : `;background-image:url(img/${f.f}_s.webp)`}"><img src="img/${f.f}${i ? '_s' : ''}.webp" width="${f.w}" height="${f.h}" alt="${esc(f.cap)}, 크게 보기" loading="lazy"></button>`;
    return `<div class="top n${s.length}" style="--big:${(s[0].w / s[0].h).toFixed(4)}">${one(s[0], 0)}${s.length > 1 ? `<div class="small">${s.slice(1).map((f, i) => one(f, i + 1)).join('')}</div>` : ''}<p class="cap">사진 ${credits(s)}</p>
    <div class="b-in"><p class="line">${esc(p.line)}</p><p class="meta">${esc(p.area)}${p.drive ? `, ${esc(D.from)}에서 ${p.drive.km}km, 막히지 않을 때 차로 ${dur(p.drive.min)}` : ''}</p></div></div>`;
  },
  plan(p) {
    if (!p.plan?.length) return '';
    const M = planMinutes(p), at = m => toneAt(sunAlt(p.start?.lat || 37, p.start?.lon || 128, m));
    let day = null;
    return `<section class="b b-plan"><h3>그날 시간표</h3><ol class="plan">${p.plan.map((x, i) => {
      const a = M[i], z = M[i + 1] ?? a + 60, fire = x.k === 'kiln', d = a < 0 ? '12월 31일' : '1월 1일', head = d !== day ? `<small>${d}</small>` : ''; day = d;
      const stops = [0, .25, .5, .75, 1].map(t => at(a + (z - a) * t)), g = fire ? '#B3261E' : `linear-gradient(${stops.map((c, j) => `${c} ${j * 25}%`).join(',')})`;
      return `<li class="k-${esc(x.k)}" data-m="${a}"><div class="pl-t" style="--g:${g};--c:${fire ? '#fff' : inkOn(stops[0])}">${head}<time datetime="${a < 0 ? '2026-12-31' : '2027-01-01'}T${esc(x.t)}">${esc(x.t)}</time></div><div class="pl-d" style="--mh:${Math.round(clamp(58 + (z - a) * .22, 64, 118))}px"><b>${esc(x.d)}</b>${x.n ? `<p>${esc(x.n)}</p>` : ''}${x.go ? maps(x.go) : ''}</div></li>`;
    }).join('')}</ol></section>`;
  },
  start(p) {
    const s = p.start, w = p.walk, l = p.lift; if (!s) return '';
    const row = (a, b) => b ? `<div><dt>${a}</dt><dd>${b}</dd></div>` : '';
    return `<section class="b b-start"><h3>출발 지점</h3><p class="st-name">${esc(s.name)}</p>${s.addr ? `<p class="addr">${esc(s.addr)}</p>` : ''}${maps(s, s.addr ? `<button type="button" data-copy="${esc(s.addr)}">주소 복사</button>` : '')}
    <dl class="facts">${row('주차', esc(s.park))}${l ? row(/곤[돌도]라/.test(s.name + p.line + (p.alert || '')) ? '곤돌라' : '케이블카', [l.open && `${esc(l.open)}부터`, esc(l.price)].filter(Boolean).join(', ')) : ''}${w ? row('걷기', [w.km ? `편도 ${w.km}km` : '', w.up ? `올라가는 데 ${dur(w.up)}, 내려오는 데 ${dur(w.down)}` : '걷지 않음', w.up && w.level && `난이도 ${esc(w.level)}`].filter(Boolean).join(', ')) : ''}</dl></section>`;
  },
  ridge(p, id) {
    const k = land(id); if (!k) return '';
    const v = mins(k.full), az = Math.round(sunAt(k, mins(k.first))[0]);
    const side = az < 134 ? '동쪽과 남동쪽 사이' : az > 136 ? '남동쪽과 남쪽 사이' : '남동쪽';
    return `<section class="b b-ridge"><h3>해 뜨는 쪽</h3><div class="rg-pic"><div class="rg-svg"></div><p class="rg-time"><b></b><span></span></p></div><div class="rg-ax" aria-hidden="true"></div>
    <input class="rg-r" type="range" min="420" max="540" step="1" value="${v}" aria-label="시각"><div class="rg-tk" aria-hidden="true"><span>07:00</span><span>07:30</span><span>08:00</span><span>08:30</span><span>09:00</span></div>
    <p class="txt">해는 동쪽에서 남쪽으로 ${az - 90}도 돌아간 곳, ${side}에서 뜹니다. ${k.first}에 해 윗부분이 보이기 시작하고 ${k.full}에 다 올라옵니다.</p>
    ${p.view || p.open ? `<p class="txt">${p.view ? `해를 보는 곳은 ${esc(p.view)}입니다. ` : ''}${esc(p.open)}</p>` : ''}</section>`;
  },
  weather(p, id) {
    const s = spot(id), f = s.fc, k = s.kma, pr = s.prob; if (!f && !k && !pr) return '';
    const on = pr && Math.round(pr.n * pr.clear / 100), up = p.kind === SEA ? '바닷가' : '산 위', row = (a, b) => b ? `<div><dt>${a}</dt><dd>${b}</dd></div>` : '';
    const town = k && [k.sky && esc(k.sky), k.pop != null && `강수확률 ${k.pop}%`, k.temp != null ? `${k.hour ?? 8}시 기온 ${deg(k.temp)}` : k.tmin != null && `기온 ${deg(k.tmin)}에서 ${deg(k.tmax)}`].filter(Boolean).join(', ') + (kst(wx.updated) - kst(s.kma_at) > 3 * HOUR ? ` (${stamp(s.kma_at)} 기준)` : '');
    return `<section class="b b-wx"><h3>날씨</h3>${pr ? `<p class="wx-p"><b>${pr.clear}<i>%</i></b><span>해를 볼 확률</span></p><div class="dots" aria-hidden="true">${Array.from({ length: pr.n }, (_, i) => `<i${i < on ? ' class="on"' : ''}></i>`).join('')}</div><p>세계 예보기관 3곳의 계산 ${pr.n}개를 점으로 그렸습니다. 주황 점 ${on}개는 해 뜰 때 구름이 절반 이하인 계산입니다.</p>` : ''}
    <dl class="facts">${f ? row(`해 뜰 때 ${up}`, `기온 ${deg(f.temp)}, 바람 초속 ${Math.round(f.wind)}m, <strong>체감온도 ${deg(f.chill)}</strong>`) + row('밤사이 눈', f.snow_night >= .1 ? `${f.snow_night}cm` : '') : ''}${row(p.kind === SEA ? '기상청 동네예보' : '기상청 동네예보(산 아래 마을)', town)}</dl>
    ${wx.kma_text?.lines?.length ? `<details><summary>기상청 새해 첫날 전망 (${stamp(wx.kma_text.issued)} 발표)</summary>${wx.kma_text.lines.map(t => `<p>${esc(t)}</p>`).join('')}</details>` : ''}<p class="stamp">${stamp(wx.updated)} 예보</p></section>`;
  },
  tteok: p => p.tteok?.text ? `<section class="b b-tt"><h3>떡국</h3><p class="txt">${esc(p.tteok.text)}</p></section>` : '',
  after(p) {
    if (!p.after?.length) return '';
    const fire = p.after.filter(a => kilns[a.ref]), rest = p.after.filter(a => !a.ref);
    return `<section class="b b-after"><h3>일출 뒤</h3>${fire.length ? `<div class="fire">${fire.map(a => kiln(kilns[a.ref], a.min, 'h4')).join('')}</div>` : ''}${rest.length ? `<ul class="stops">${rest.map(a => `<li><p class="kd">${esc(a.k)}${a.min ? `, 차로 ${dur(a.min)}` : ''}</p><p class="nm">${esc(a.name)}</p>${a.text ? `<p>${esc(a.text)}</p>` : ''}${maps(a)}</li>`).join('')}</ul>` : ''}</section>`;
  },
  warn(p) {
    const t = (p.tel || []).map(phoneBtn).join(''), m = (p.more || []).map(x => `<li>${ext(x.u, esc(x.t))}</li>`).join('');
    if (!p.warn?.length && !t && !m) return '';
    return `<section class="b b-warn">${p.warn?.length ? `<h3>조심할 것</h3><ul class="warn">${p.warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}${t || m ? `<div class="ask-in">${t ? `<div class="tel">${t}</div>` : ''}${m ? `<ul class="more">${m}</ul>` : ''}</div>` : ''}</section>`;
  }
};
const detail = $('#detail');
function buildDetail() {
  const p = P[cur], i = strip.indexOf(cur), opt = k => { const l = strip.filter(x => (P[x].kind === SEA) === (k === SEA)); return l.length ? `<optgroup label="${k}">${l.map(x => `<option value="${x}"${x === cur ? ' selected' : ''}>${esc(P[x].name)}</option>`).join('')}</optgroup>` : ''; };
  detail.innerHTML = `<div class="bar"><div class="wrap"><h2 class="vh" id="dt-name">${esc(p.name)}</h2><label class="bar-s"><span class="vh">다른 장소 고르기</span><span class="bar-n" aria-hidden="true">${esc(p.name)}<svg viewBox="0 0 14 9"><path d="M1.5 1.5L7 7l5.5-5.5"/></svg></span><select>${opt('산')}${opt(SEA)}</select></label><button type="button" data-step="-1"${i ? '' : ' disabled'}>이전</button><button type="button" data-step="1"${i < strip.length - 1 ? '' : ' disabled'}>다음</button></div></div>
  ${p.alert ? `<div class="al-top"><p class="wrap">${esc(p.alert)}</p></div>` : ''}
  <div class="wrap dt">${parts.top(p)}${parts.plan(p)}${parts.start(p)}${parts.ridge(p, cur)}${parts.weather(p, cur)}${parts.tteok(p)}${parts.after(p)}${parts.warn(p)}</div>`;
  ridge(); tick();
}
detail.addEventListener('change', e => { if (e.target.matches('select')) choose(e.target.value, { keep: true }); });
detail.addEventListener('click', async e => {
  const s = e.target.closest('[data-step]'), c = e.target.closest('[data-copy]'), f = e.target.closest('.shot');
  if (s) { choose(strip[clamp(strip.indexOf(cur) + +s.dataset.step, 0, strip.length - 1)], { keep: true }); ($(`[data-step="${s.dataset.step}"]:not(:disabled)`, detail) || $('.bar select', detail)).focus({ preventScroll: true }); }
  if (f) view(+f.dataset.i);
  if (c) {
    let ok = true;
    try { await navigator.clipboard.writeText(c.dataset.copy); } catch { const t = document.createElement('textarea'); t.value = c.dataset.copy; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); ok = document.execCommand('copy'); t.remove(); }
    c.textContent = ok ? '복사했습니다' : '복사하지 못했습니다'; $('#live').textContent = c.textContent; setTimeout(() => { c.textContent = '주소 복사'; }, 2000);
  }
});
/* 1월 1일 당일에는 지금 할 일을 표시 */
function tick() {
  const m = (Date.now() - Date.UTC(2026, 11, 31, 15)) / 6e4, L = $$('.plan li', detail);
  const i = L.findLastIndex(x => +x.dataset.m <= m), last = L.length ? +L[L.length - 1].dataset.m + 60 : 0;
  L.forEach((x, j) => x.classList.toggle('now', j === i && m < last));
}
setInterval(tick, 6e4);

/* ---------- 능선 그림 ---------- */
const shape = {};
function terrain(key, sea) {
  if (shape[key]) return shape[key];
  const k = sky[key], N = 301, L = k.lay.map((a, l) => a.map((h, i) => {
    if (h == null || !l) return h ?? -90;
    const w = a.slice(Math.max(0, i - 4), i + 5).filter(x => x != null).sort((x, y) => x - y), mid = w[w.length >> 1];
    return h - mid > .35 ? mid : h; /* 지형 자료에 섞인 뾰족한 잡음 */
  }));
  if (key === 'biryongdae') { /* 마이산 두 봉우리 */
    const a = 25, b = 85, y0 = L[0][a], y1 = L[0][b], dome = (az, c, w, t, base) => { const u = Math.abs(az - c) / w; return u < 1 ? base + (t - base) * (1 - u ** 2.4) ** .7 : base; };
    for (let i = a; i <= b + 8; i++) { const az = 90 + i * .2, base = i < b ? y0 + (y1 - y0) * (i - a) / (b - a) : L[0][i]; L[0][i] = Math.max(base, dome(az, 103.5, 5, 6.4, base), dome(az, 98.2, 3, 4.8, base)); }
  }
  const low = Math.min(...k.hor);
  if (sea) L.forEach(a => runs(a, h => h > -.02).forEach(([s, e]) => { /* 바닷가 땅은 끝을 물 높이까지 낮춤 */
    const bit = e - s < 6 && s && e < N - 1;
    for (let j = 0; j < 7; j++) for (const i of [s && s + j, e < N - 1 && e - j]) if (i && i >= s && i <= e) a[i] = bit ? low : low + (a[i] - low) * (j / 7) ** .7;
  }));
  const hor = Array.from({ length: N }, (_, i) => Math.max(...L.map(a => a[i])));
  const flat = i => { const w = hor.slice(Math.max(0, i - 6), i + 7); return Math.max(...w) - Math.min(...w) < .02; };
  const water = hor.map((h, i) => flat(i) && (sea ? h < .02 : k.dist[Math.round(i / 10)] >= 100));
  return shape[key] = { L, hor, water, low };
}
const runs = (a, ok) => { const r = []; let s = -1; for (let i = 0; i <= a.length; i++) { const y = i < a.length && ok(a[i], i); if (y && s < 0) s = i; if (!y && s >= 0) { if (i - s > 1) r.push([s, i - 1]); s = -1; } } return r; };
const sunAt = (k, m) => { const i = clamp((m - 420) / 5, 0, k.sun.length - 1), a = k.sun[Math.floor(i)], b = k.sun[Math.min(Math.floor(i) + 1, k.sun.length - 1)], t = i % 1; return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
let paint = null;
function ridge() {
  paint = null;
  const pic = $('.rg-pic', detail); if (!pic) return;
  const p = P[cur], k = land(cur), sea = p.kind === SEA, { L, hor, water, low } = terrain(p.sky, sea);
  const W = pic.clientWidth, small = W < 700, H = Math.round(small ? W * .8 : Math.min(W * .43, 480)), hi = 13.6, lo = -4.4;
  const X = a => (a - 90) / 60 * W, Y = h => (hi - h) / (hi - lo) * H, x = i => (i / 300 * W).toFixed(1), y = h => Y(clamp(h, lo - 1, 30)).toFixed(1);
  const area = (a, s, e, base) => `M${x(s)} ${base}` + a.slice(s, e + 1).map((h, i) => `L${x(s + i)} ${y(h)}`).join('') + `L${x(e)} ${base}Z`;
  const horAt = az => { const i = clamp((az - 90) / .2, 0, 300), f = Math.floor(i); return hor[f] + ((hor[f + 1] ?? hor[f]) - hor[f]) * (i - f); };
  const R = small ? 13 : 17, first = mins(k.first), full = mins(k.full);
  /* 해 그림은 실제보다 크므로, 보이기 시작한 시각에는 능선 바로 뒤, 다 올라온 시각에는 능선 바로 위에 오게 맞춤 */
  const rest = (az, up) => { let r = null; for (let d = -R; d <= R; d += 1.5) { const h = Y(horAt(az + d / W * 60)), c = Math.sqrt(R * R - d * d); r = r === null ? h - up * c : up > 0 ? Math.min(r, h - c) : Math.max(r, h + c); } return r; };
  const yA = rest(sunAt(k, first)[0], -1), yB = rest(sunAt(k, full)[0], 1), gap = yB - Y(sunAt(k, full)[1]);
  const sunXY = m => { const [az, alt] = sunAt(k, m); return [X(az), m < full ? yA + (yB - yA) * (m - first) / (full - first) : Y(alt) + gap * Math.max(0, 1 - (m - full) / 28), alt, az]; };
  const track = []; for (let m = first; m <= 541; m += 2) { const s = sunXY(m); track.push(`${s[0].toFixed(1)} ${s[1].toFixed(1)}`); }
  const F = small ? 12.5 : 14.5, wide = t => [...t].reduce((n, c) => n + (/[가-힣]/.test(c) ? 1 : c === ' ' ? .3 : .62), 0) * F;
  const [sx, sy] = sunXY(full), az0 = sunAt(k, first)[0], taken = [[sx - R - 3, sy - R - 3, sx + R + 3, sy + R + 3]], names = [];
  for (let m = first; m <= 541; m += 3) { const s = sunXY(m); taken.push([s[0] - 3, s[1] - 3, s[0] + 3, s[1] + 3]); }
  const free = b => b[0] > 4 && b[2] < W - 4 && !taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
  k.peaks.forEach(([nm, az, , km]) => {
    const h = Math.max(...[-2, -1, 0, 1, 2].map(j => horAt(az + j * .2))), px = X(az), w = wide(`${nm} ${km}km`) / 2, py = Y(h);
    for (const stem of small ? [15, 33] : [18, 40]) {
      const cx = clamp(px, w + 5, W - w - 5), b = [cx - w - 5, py - stem - F - 3, cx + w + 5, py - stem];
      if (!free(b) || !free([px - 2, py - stem, px + 2, py - 2])) continue;
      taken.push(b, [px - 2, py - stem, px + 2, py]); names.push(`<path d="M${px.toFixed(1)} ${(py - 2).toFixed(1)}V${(py - stem + 2).toFixed(1)}"/><text x="${cx.toFixed(1)}" y="${(py - stem - 3).toFixed(1)}">${esc(nm)} <tspan>${km}km</tspan></text>`); break;
    }
  });
  const wr = runs(water, v => v), far = wr.slice().sort((a, b) => b[1] - b[0] - a[1] + a[0])[0];
  if (far && far[1] - far[0] > 30) {
    const c = (X(90 + far[0] * .2) + X(90 + far[1] * .2)) / 2, w = F * 1.8, py = Y(hor[far[0]]), at = [c, c - W * .12, c + W * .12, c - W * .2].find(v => free([v - w, py - F - 12, v + w, py - 6]));
    if (at) names.push(`<text x="${at.toFixed(1)}" y="${(py - 9).toFixed(1)}">수평선</text>`);
  }
  const marks = [450, 480, 510, 540].map(m => { const s = sunXY(m); return s[2] - horAt(s[3]) > 1.1 && s[1] > R ? `<g data-m="${m}"><circle cx="${s[0].toFixed(1)}" cy="${s[1].toFixed(1)}" r="${small ? 3.2 : 4}"/><text x="${(s[0] + (small ? 9 : 12)).toFixed(1)}" y="${(s[1] + F * .36).toFixed(1)}">${clock(m)}</text></g>` : ''; }).join('');
  /* 물 위의 땅은 물가에서 자름 */
  const shore = [.45, .14, .06, .06], coast = (a, s, e, l) => { /* 물가 선은 멀리 있는 끝이 수평선, 가까운 쪽이 그 아래 */
    const z = Y(low), b = Y(low - shore[l]), p = s ? z : b, q = e < 300 ? z : b, c = s && e < 300 ? z + (b - z) * .5 : (p + q) / 2 + (b - z) * .2;
    return `M${x(s)} ${p.toFixed(1)}` + a.slice(s, e + 1).map((h, i) => `L${x(s + i)} ${y(h)}`).join('') + `L${x(e)} ${q.toFixed(1)}Q${x((s + e) / 2)} ${c.toFixed(1)} ${x(s)} ${p.toFixed(1)}Z`;
  };
  const ground = sea ? L.map((a, l) => runs(a, h => h > low + .03).map(([s, e]) => coast(a, s, e, l)).join('')) : L.map(a => area(a, 0, 300, H + 4));
  $('.rg-svg', pic).innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(p.name)}에서 본 동쪽부터 남동쪽까지의 ${sea ? '수평선' : '능선'}과 해가 지나는 길"><defs>
  <linearGradient id="g-sky" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${Y(-.6)}"><stop offset="0"/><stop offset=".62"/><stop offset="1"/></linearGradient>
  <radialGradient id="g-glow"><stop offset="0" stop-color="#FFE2C2"/><stop offset=".12" stop-color="#FFCB9C" stop-opacity=".8"/><stop offset=".3" stop-color="#FFB27A" stop-opacity=".46"/><stop offset=".52" stop-color="#FFB27A" stop-opacity=".2"/><stop offset=".76" stop-color="#FFB27A" stop-opacity=".06"/><stop offset="1" stop-color="#FFB27A" stop-opacity="0"/></radialGradient>
  <linearGradient id="g-rim" gradientUnits="userSpaceOnUse" x1="0" x2="1"><stop offset="0" stop-color="#FFB27A" stop-opacity="0"/><stop offset=".5" stop-color="#FFE0BE"/><stop offset="1" stop-color="#FFB27A" stop-opacity="0"/></linearGradient></defs>
  <path fill="url(#g-sky)" d="M0 0H${W}V${H}H0z"/><ellipse class="glow" fill="url(#g-glow)" rx="${W * .34}" ry="${H * .42}"/>
  <polyline class="way" fill="none" stroke-width="${small ? 2 : 2.6}" stroke-linecap="round" stroke-dasharray="0 ${small ? 7 : 9}" points="${track.join(' ')}"/><g class="marks" font-size="${F}" font-weight="650">${marks}</g>
  <circle class="disc" r="${R}" fill="#F2542D"/>
  ${sea ? `<path class="sea" d="M0 ${y(low)}H${W}V${H}H0z"/><g class="glint" fill="#FFB27A"></g>` : ''}${[3, 2, 1, 0].map(l => `<path class="l${l}" d="${ground[l]}"/>${l === 3 && !sea ? wr.map(([s, e]) => `<path class="sea" d="${area(hor, s, e, H + 4)}"/>`).join('') : ''}`).join('')}
  <polyline class="rim" fill="none" stroke="url(#g-rim)" stroke-width="2.4" stroke-linejoin="round" points="${hor.map((h, i) => `${x(i)} ${y(h)}`).join(' ')}"/>
  <g class="names" font-size="${F}" font-weight="600" text-anchor="middle" stroke-width="1.3">${names.join('')}</g></svg>`;
  $('.rg-ax', detail).innerHTML = `<span class="e">동</span><span class="s" style="left:${(az0 - 90) / .6}%">해 뜨는 쪽 ${Math.round(az0)}도</span><span style="left:75%">남동</span>`;
  const $q = s => $(s, pic), st = $$('#g-sky stop', pic), rim = $q('#g-rim'), all = (s, a, v) => $$(s, pic).forEach(n => n.setAttribute(a, v)), slide = $('.rg-r', detail);
  slide.style.setProperty('--track', `linear-gradient(90deg,${Array.from({ length: 25 }, (_, i) => toneAt(sunAt(k, 420 + i * 5)[1])).join(',')})`);
  paint = m => {
    const [cx, cy, alt] = sunXY(m), c = skyAt(alt), up = m >= first;
    st.forEach((s, i) => s.setAttribute('stop-color', c[i]));
    const dark = mix('#080D1C', '#22335A', clamp((alt + 9) / 16, 0, 1));
    const haze = mix(c[2], c[1], .55);
    [.05, .24, .47, .68].forEach((t, l) => $q('.l' + l)?.setAttribute('fill', mix(dark, haze, t)));
    all('.sea', 'fill', mix(dark, mix(c[2], c[1], .6), sea ? .42 : .82));
    const d = $q('.disc'); d.setAttribute('cx', cx); d.setAttribute('cy', cy); d.style.display = up ? '' : 'none';
    const gl = $q('.glow'); gl.setAttribute('cx', cx); gl.setAttribute('cy', up ? cy : Y(horAt(sunAt(k, m)[0]))); gl.setAttribute('opacity', alt < -.5 ? clamp((alt + 9) / 9, 0, 1) * .85 : clamp(1 - alt / 15, .2, .85));
    rim.setAttribute('x1', cx - W * .2); rim.setAttribute('x2', cx + W * .2); $q('.rim').setAttribute('opacity', m < full ? clamp((alt + 9) / 7, 0, 1) : clamp(1 - (m - full) / 14, 0, 1));
    if (sea) $q('.glint').innerHTML = up ? Array.from({ length: 9 }, (_, i) => { const w = R * (1.9 - i * .06) * (i % 2 ? .62 : 1), gy = Y(low) + 3 + i * i * .55 + i * 3.2; return `<rect x="${(cx - w + (i % 3 - 1) * 2.4).toFixed(1)}" y="${gy.toFixed(1)}" width="${(2 * w).toFixed(1)}" height="${(1.3 + i * .16).toFixed(1)}" opacity="${(.95 - i * .07) * clamp((m - first) / 5, .25, 1)}"/>`; }).join('') : '';
    const a = inkOn(c[1]), b = inkOn(mix(c[1], c[2], .6));
    all('.way', 'stroke', a); all('.way', 'opacity', .62); all('.marks', 'fill', a); all('.names', 'fill', b);
    $$('.names path', pic).forEach(n => n.setAttribute('stroke', b));
    $$('.marks g', pic).forEach(n => { n.style.opacity = Math.abs(n.dataset.m - m) < 9 ? 0 : 1; }); /* 해 그림과 겹치는 눈금은 숨김 */
    const t = $q('.rg-time'); t.style.color = inkOn(mix(c[0], c[1], .3));
    const say = m < first ? `해가 ${sea ? '수평선' : '능선'} 아래에 있습니다` : m < full ? '해가 올라오는 중입니다' : '해가 보입니다';
    t.firstElementChild.textContent = clock(m); t.lastElementChild.textContent = say; slide.setAttribute('aria-valuetext', `${clock(m)}, ${say}`);
  };
  paint(+slide.value); slide.oninput = () => paint(+slide.value);
}

/* ---------- 참숯가마, 챙길 것, 출처 ---------- */
function buildKilns() {
  const K = D.kilns || [], near = k => { const a = P[cur]?.after?.find(x => x.ref === k.id) || (P[cur]?.kiln?.id === k.id && P[cur].kiln); return a ? `<span class="near">${esc(P[cur].short)}에서 차로 ${dur(a.min)}</span>` : ''; };
  $('#kiln-rows').innerHTML = list.matches
    ? K.map(k => kiln(k, 0, 'h3').replace('<dl>', `${near(k)}${k.note ? `<p class="nt">${esc(k.note)}</p>` : ''}<dl>`)).join('')
    : `<table class="ktb"><thead><tr><th scope="col">이름</th><th scope="col">1월 1일</th><th scope="col">시간과 값</th><th scope="col">먹을 것</th><th scope="col">전화와 길찾기</th></tr></thead><tbody>${K.map(k => `<tr><td><b>${esc(k.name)}</b><small>${esc(k.region)}</small>${near(k)}<p>${esc(k.note)}</p></td><td class="jan">${esc(k.jan1)}</td><td>${esc(k.hours)}<br>${esc(k.price)}</td><td>${esc(k.food)}</td><td>${kbtns(k)}</td></tr>`).join('')}</tbody></table>`;
}
function buildPack() {
  let had = []; try { had = JSON.parse(localStorage.getItem('sr27-pack') || '[]'); } catch { }
  $('#pack-in').innerHTML = (D.pack || []).map(g => `<div><h3>${esc(g.h)}</h3>${g.items.map(t => `<label><input type="checkbox" value="${esc(t)}"${had.includes(t) ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>`).join('');
  $('#pack-in').onchange = () => { try { localStorage.setItem('sr27-pack', JSON.stringify($$('#pack-in input:checked').map(x => x.value))); } catch { } };
}
function buildCredits() {
  $('#credit-photos').innerHTML = `<details><summary>사진 찍은 이와 사용 허락 보기</summary><ul class="credit-l">${ids.map(id => P[id].photos.map(f => `<li>${esc(P[id].name)}, ${esc(f.cap)}: ${credit(f)}</li>`).join('')).join('')}</ul></details>`;
}

/* ---------- 사진 크게 보기 ---------- */
const viewer = $('#viewer'); let vi = 0, back = null;
function view(i) {
  const s = P[cur].photos, f = s[vi = (i + s.length) % s.length], im = $('#v-img');
  im.removeAttribute('src'); im.width = f.w; im.height = f.h; im.alt = f.cap; im.src = `img/${f.f}.webp`; im.style.aspectRatio = `${f.w}/${f.h}`;
  $('#v-cap').innerHTML = `${esc(f.cap)}<small>${credit(f)}</small>`; $('#v-n').textContent = `${vi + 1} / ${s.length}`;
  $$('[data-v="1"],[data-v="-1"]', viewer).forEach(b => { b.hidden = s.length < 2; }); $('#v-n').hidden = s.length < 2;
  if (!viewer.open) { back = document.activeElement; viewer.showModal(); document.documentElement.style.overflow = 'hidden'; }
}
viewer.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) b.dataset.v === 'x' ? viewer.close() : view(vi + +b.dataset.v); else if (e.target.closest('.v-stage') && e.target.id !== 'v-img') viewer.close(); });
viewer.addEventListener('keydown', e => { if (e.key === 'ArrowRight') view(vi + 1); if (e.key === 'ArrowLeft') view(vi - 1); });
viewer.addEventListener('close', () => { document.documentElement.style.overflow = ''; back?.focus({ preventScroll: true }); });
let tx = null;
$('.v-stage').addEventListener('touchstart', e => { tx = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$('.v-stage').addEventListener('touchend', e => { if (!tx || (visualViewport && visualViewport.scale > 1.05)) return; const dx = e.changedTouches[0].clientX - tx[0], dy = e.changedTouches[0].clientY - tx[1]; tx = null; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) view(vi + (dx < 0 ? 1 : -1)); });

/* ---------- 고르기 ---------- */
function choose(id, { go, keep, quiet } = {}) {
  if (!P[id]) return;
  const same = id === cur; let hold = null;
  if (keep && !same) { const bar = $('.bar', detail).getBoundingClientRect().bottom, b = $$('.b,.top', detail).filter(x => x.getBoundingClientRect().top <= bar + 40).pop(); if (b) hold = [b.matches('.top') ? 'top' : b.classList[1], b.getBoundingClientRect().top]; }
  if (!same) {
    cur = id;
    $$('.st', strips).forEach(b => { const on = b.dataset.id === id; b.setAttribute('aria-pressed', on); b.tabIndex = on ? 0 : -1; });
    $$('#rows [data-id]').forEach(r => r.toggleAttribute('aria-current', r.dataset.id === id));
    $$('#rows [aria-current]').forEach(r => r.setAttribute('aria-current', 'true'));
    const p = P[id];
    $('#pick').innerHTML = `<p class="pick-l">${esc(p.line)}</p><button type="button" class="btn solid" data-go="${id}">시간표와 길찾기</button><p class="cap">사진 ${credit(p.photos[0])}</p>`;
    buildDetail(); buildKilns();
    if (!quiet) { if (go) history.pushState({ id }, '', '#' + id); else history.replaceState({ id }, '', '#' + id); }
  }
  centre(id, quiet);
  if (hold) { const b = $('.' + hold[0], detail); if (b) scrollBy(0, b.getBoundingClientRect().top - hold[1]); }
  if (go) { detail.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' }); detail.focus({ preventScroll: true }); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) choose(b.dataset.go, { go: true }); });
const hashed = () => { const h = decodeURIComponent(location.hash.slice(1)); return P[h] ? h : null; };
addEventListener('popstate', e => { const id = hashed() || e.state?.id; if (!id) return; choose(id, { quiet: !!e.state, go: !e.state }); });

/* ---------- 저장된 예보가 3시간 넘게 지났으면 지금 예보를 받는다 (계산은 tools/update_weather.py 와 같음) ---------- */
const DAY = '2027-01-01', KEEP = 'sunrise-2027-forecast', LEVEL = [[950, 540], [925, 760], [900, 990], [850, 1460]];
const recent = t => Date.now() - kst(t) < 3 * HOUR, one = v => Math.round(v * 10) / 10;
function put(n) {
  const spots = { ...wx.spots };
  for (const i in n.spots) spots[i] = { ...spots[i], ...n.spots[i] };
  wx = { ...wx, updated: n.updated, spots }; refresh();
}
async function renew() {
  if (recent(wx.updated) || Date.now() > kst(`${DAY}T12:00`)) return;
  try { const c = JSON.parse(localStorage.getItem(KEEP)); if (c && recent(c.updated)) return put(c); } catch {}
  const places = await load('tools/places.json');
  const ask = (host, path, q) => load(`https://${host}/v1/${path}?${new URLSearchParams({ latitude: places.map(p => p.lat), longitude: places.map(p => p.lon), timezone: 'Asia/Seoul', start_date: DAY, end_date: DAY, wind_speed_unit: 'ms', ...q })}`).then(a => [].concat(a));
  const [F, ...E] = await Promise.all([
    ask('api.open-meteo.com', 'forecast', { hourly: ['temperature_2m', 'snowfall', 'wind_speed_10m', ...LEVEL.flatMap(([q]) => [`temperature_${q}hPa`, `wind_speed_${q}hPa`])] }),
    ...['ecmwf_ifs025', 'gfs025', 'icon_global'].map(m => ask('ensemble-api.open-meteo.com', 'ensemble', { hourly: 'cloud_cover', models: m }))]);
  const spots = {};
  places.forEach((p, i) => {
    const j = Math.floor(p.hour), val = (h, k) => { const a = h[k], v = a?.[j], w = a?.[Math.min(j + 1, a.length - 1)]; return v == null || w == null ? null : v + (w - v) * (p.hour - j); };
    const o = spots[p.id] = {}, v = k => val(F[i].hourly, k);
    let T, V, n = 0, ok = 0;
    if (p.elev >= 450 && LEVEL.every(([q]) => v(`wind_speed_${q}hPa`) != null)) { /* 산 위는 그 높이의 기온과 바람 */
      const e = clamp(p.elev, 540, 1460), g = LEVEL.findIndex((_, x) => e <= LEVEL[x + 1][1]), [a, b] = [LEVEL[g], LEVEL[g + 1]], w = (e - a[1]) / (b[1] - a[1]);
      const mix = k => v(`${k}_${a[0]}hPa`) * (1 - w) + v(`${k}_${b[0]}hPa`) * w;
      T = mix('temperature') - Math.max(0, p.elev - 1460) * .0065; V = mix('wind_speed');
    } else { /* 낮은 곳은 하루 안에 받은 기상청 아침 기온 */
      const s = wx.spots?.[p.id] || {}, q = Date.now() - kst(s.kma_at) < 24 * HOUR ? s.kma : null, b = q?.temp ?? q?.tmin;
      T = b == null ? v('temperature_2m') : b - Math.max(0, p.elev - 50) * .0065; V = v('wind_speed_10m');
    }
    if (T != null && V != null) {
      const c = V * 3.6;
      o.fc = { temp: one(T), wind: one(V), chill: Math.round(T > 10 || c < 4.8 ? T : 13.12 + .6215 * T - 11.37 * c ** .16 + .3965 * c ** .16 * T), snow_night: one(F[i].hourly.snowfall.slice(0, 8).reduce((x, y) => x + (y || 0), 0)) };
    }
    for (const R of E) for (const k in R[i].hourly) if (k.startsWith('cloud_cover')) { const c = val(R[i].hourly, k); if (c != null) { n++; ok += c <= 50; } }
    if (n >= 40) o.prob = { clear: Math.round(100 * ok / n), n };
  });
  const n = { updated: new Date(Date.now() + 9 * HOUR).toISOString().slice(0, 16), spots };
  try { localStorage.setItem(KEEP, JSON.stringify(n)); } catch {}
  put(n);
}

/* ---------- 시작 ---------- */
let seen = 0;
addEventListener('resize', () => {
  if (innerWidth === seen) return; seen = innerWidth;
  strips.classList.add('still'); layStrips(); centre(cur, true); requestAnimationFrame(() => strips.classList.remove('still'));
  const v = $('.rg-r', detail)?.value; ridge(); if (paint) { $('.rg-r', detail).value = v; paint(+v); }
});
list.addEventListener('change', () => { rows(); buildKilns(); });
function refresh() { best(); fillStrips(); rows(); const v = $('.rg-r', detail)?.value; if (cur) buildDetail(); if (v && paint) { $('.rg-r', detail).value = v; paint(+v); } }
buildStrips(); tools(); rows(); buildPack(); buildCredits(); seen = innerWidth;
strips.classList.add('still');
const link = hashed();
choose(link || ids[0], { quiet: true });
history.replaceState({ id: cur }, '', location.href);
requestAnimationFrame(() => requestAnimationFrame(() => strips.classList.remove('still')));
const load = (u, o) => fetch(u, o).then(r => r.ok ? r.json() : Promise.reject(r.status));
Promise.allSettled([load('sky.json'), load('weather.json', { cache: 'no-cache' })]).then(([a, b]) => {
  if (a.value) sky = a.value; if (b.value) wx = b.value;
  refresh();
  const nav = performance.getEntriesByType('navigation')[0]?.type;
  if (link && nav === 'navigate') detail.scrollIntoView();
  renew().catch(() => {}); /* 못 받으면 저장된 예보를 그대로 보여 준다 */
});
addEventListener('load', () => $$('img[loading=lazy]', strips).forEach(i => { i.loading = 'eager'; }));
})();
