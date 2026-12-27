#!/usr/bin/env python3
"""2027-01-01 해 뜰 무렵 날씨를 모아 weather.json 으로 저장. 표준 라이브러리만 사용."""
import json, re, sys, os, math, html, datetime as dt, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
DAY = '2027-01-01'; KST = dt.timezone(dt.timedelta(hours=9))
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'weather.json')
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36', 'Accept-Language': 'ko'}
P = json.load(open(os.path.join(HERE, 'places.json'), encoding='utf-8'))
old = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else {}

def get(u, t=25):
    err = None
    for _ in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=t).read().decode('utf-8', 'replace')
        except Exception as e: err = e
    raise err

def kma(code):
    t = get(f'https://www.weather.go.kr/w/wnuri-fct2021/main/digital-forecast.do?code={code}&unit=m%2Fs&hr1=Y', 15)
    m = re.search(r'const rawDailyItems\s*=\s*', t)
    days = json.JSONDecoder().raw_decode(t[m.end():].lstrip())[0]
    d = next((x for x in days if x['date'] == DAY), None)
    if not d: return None
    num = lambda s: None if s in (None, '', '-') else float(re.sub(r'[^\d.\-]', '', str(s)) or 0)
    r = {'sky': d.get('weatherAmKo'), 'pop': num(d.get('popAmText')), 'tmin': num(d.get('tmnText')), 'tmax': num(d.get('tmxText'))}
    hrs = {}
    for i in d['items']:
        k = re.match(r'(\d+)시', i['time'] or '')
        if k: hrs[int(k.group(1))] = i
    if hrs:  # 가까운 날이면 시간별 예보가 있음
        h = min((x for x in hrs if x > 0), key=lambda x: (abs(x - 8), x)); i = hrs[h]
        r.update(hour=h, sky=i.get('weatherText') or r['sky'], pop=num(i.get('pop')), temp=num(i.get('temp')), chill=num(i.get('chillTemp')), ws=num(i.get('ws')))
    return r

def kma_text():
    t = get('https://www.weather.go.kr/w/forecast/overall/mid-term.do?stnId1=108', 15)
    t = re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', t); t = re.sub(r'(?i)<br\s*/?>|</p>|</div>|</li>|</h\d>', '\n', t)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', t)); t = re.sub(r'[ \t\r\xa0]+', ' ', t)
    w = re.search(r'발표시각\s*(\d{4})년 (\d+)월 (\d+)일[^\d]*(\d+):(\d+)', t)
    lines = [x.strip(' ○\n') for x in t.split('\n') if x.strip().startswith('○') and '1월 1일' in x]
    return {'issued': '%s-%02d-%02dT%s:%s' % (w.group(1), int(w.group(2)), int(w.group(3)), w.group(4).zfill(2), w.group(5)) if w else None, 'lines': lines}

def om(host, **q):
    base = {'latitude': ','.join(str(p['lat']) for p in P), 'longitude': ','.join(str(p['lon']) for p in P), 'timezone': 'Asia/Seoul', 'start_date': DAY, 'end_date': DAY, 'wind_speed_unit': 'ms'}
    r = json.loads(get(f'https://{host}/v1/' + q.pop('path') + '?' + urllib.parse.urlencode({**base, **q}), 40))
    return r if isinstance(r, list) else [r]

def at(h, k, x):  # 시각 x(시) 값, 앞뒤 시간 사이를 이어서 계산
    a = h.get(k)
    if not a: return None
    i = int(x); v, w = a[i], a[min(i + 1, len(a) - 1)]
    return None if v is None or w is None else v + (w - v) * (x - i)

def chill(t, v):
    v = v * 3.6
    return t if t > 10 or v < 4.8 else 13.12 + 0.6215 * t - 11.37 * v ** .16 + 0.3965 * v ** .16 * t

now = dt.datetime.now(KST)
if now > dt.datetime(2027, 1, 1, 12, tzinfo=KST): print('새해 아침이 지나 갱신을 멈춤'); sys.exit(0)
if os.environ.get('GITHUB_EVENT_NAME') == 'schedule' and old.get('updated') and now - dt.datetime.fromisoformat(old['updated']).replace(tzinfo=KST) < dt.timedelta(minutes=50): print('받은 지 50분이 안 되어 쉼'); sys.exit(0)
res = {p['id']: dict(old.get('spots', {}).get(p['id'], {})) for p in P}; log = []
with ThreadPoolExecutor(3) as ex:
    fs = {c: ex.submit(kma, c) for c in sorted({p['kma'] for p in P})}; ft = ex.submit(kma_text)
    f1 = ex.submit(om, 'api.open-meteo.com', path='forecast', hourly='temperature_2m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation,snowfall,wind_speed_10m,wind_gusts_10m,temperature_850hPa,wind_speed_850hPa,temperature_900hPa,wind_speed_900hPa,temperature_925hPa,wind_speed_925hPa,temperature_950hPa,wind_speed_950hPa')
    fe = {m: ex.submit(om, 'ensemble-api.open-meteo.com', path='ensemble', hourly='cloud_cover', models=m) for m in ('ecmwf_ifs025', 'gfs025', 'icon_global')}
K = {}
for c, f in fs.items():
    try: K[c] = f.result()
    except Exception as e: log.append(f'kma {c}: {e}')
try: ktext = ft.result()
except Exception as e: ktext = old.get('kma_text'); log.append(f'kma text: {e}')
try: F = f1.result()
except Exception as e: F = None; log.append(f'forecast: {e}')
EN = {}
for m, f in fe.items():
    try: EN[m] = f.result()
    except Exception as e: log.append(f'ensemble {m}: {e}')
for i, p in enumerate(P):
    r = res[p['id']]; x = p['hour']
    if K.get(p['kma']): r['kma'] = K[p['kma']]; r['kma_at'] = now.strftime('%Y-%m-%dT%H:%M')
    if F:
        h = F[i]['hourly']; c = {k: at(h, k, x) for k in h if k != 'time'}
        lv = [(950, 540), (925, 760), (900, 990), (850, 1460)]
        if p['elev'] >= 450 and all(c.get(f'wind_speed_{q}hPa') is not None for q, _ in lv):  # 산 위는 그 높이의 기온·바람
            e = max(540, min(1460, p['elev'])); k = next(j for j in range(3) if e <= lv[j + 1][1]); a, b = lv[k], lv[k + 1]; w = (e - a[1]) / (b[1] - a[1])
            T = c[f'temperature_{a[0]}hPa'] * (1 - w) + c[f'temperature_{b[0]}hPa'] * w - max(0, p['elev'] - 1460) * .0065; V = c[f'wind_speed_{a[0]}hPa'] * (1 - w) + c[f'wind_speed_{b[0]}hPa'] * w
        else:  # 낮은 곳은 기상청 아침 기온을 쓰고 높이만큼 낮춤
            q = r.get('kma') or {}; b0 = q.get('temp') if q.get('temp') is not None else q.get('tmin')
            T, V = (c['temperature_2m'] if b0 is None else b0 - max(0, p['elev'] - 50) * .0065), c['wind_speed_10m']
        r['fc'] = {'temp': round(T, 1), 'wind': round(V, 1), 'chill': round(chill(T, V)), 'gust': round(c['wind_gusts_10m'], 1) if (c['wind_gusts_10m'] or 0) > V else None, 'cloud': round(c['cloud_cover']), 'low': round(c['cloud_cover_low']), 'mid': round(c['cloud_cover_mid']), 'high': round(c['cloud_cover_high']), 'snow_night': round(sum(v or 0 for v in h['snowfall'][:8]), 1)}
    n = ok = 0
    for m, R in EN.items():
        h = R[i]['hourly']
        for k in h:
            if k.startswith('cloud_cover'):
                v = at(h, k, x)
                if v is not None: n += 1; ok += v <= 50
    if n >= 40: r['prob'] = {'clear': round(100 * ok / n), 'n': n}
json.dump({'day': DAY, 'updated': now.strftime('%Y-%m-%dT%H:%M'), 'kma_text': ktext, 'spots': res}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('저장', OUT, '| 문제', log)
for p in P:
    r = res[p['id']]; print('%-13s' % p['id'], r.get('prob'), r.get('kma'), r.get('fc'))
