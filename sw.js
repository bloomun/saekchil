// 색칠 놀이터: 앱 파일을 기기에 보관해 인터넷 없이도 열리게 한다.
// 인터넷이 되면 화면(index.html)은 늘 서버에서 먼저 받아 오므로, 파일을 고쳐 올리면 다음 실행에 바로 바뀐다.
// 인터넷이 없거나 3초 안에 답이 없으면 기기에 보관해 둔 화면을 연다.
const V = 'saekchil-v4';
const FONTS = 'saekchil-fonts';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
const WAIT = 3000;

self.addEventListener('install', e => {
  // 브라우저 임시 저장분을 거치지 않고 서버에서 바로 받아 보관한다.
  e.waitUntil(caches.open(V)
    .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('saekchil-') && k !== V && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// 서버에 "바뀐 게 있는지" 꼭 물어보는 요청 (바뀐 게 없으면 짧은 답만 온다)
const fresh = url => fetch(url, { cache: 'no-cache', credentials: 'same-origin' });

async function page(r) {
  const c = await caches.open(V);
  const net = fresh(r.url).then(res => {
    if (res && res.ok && !res.redirected) c.put('./index.html', res.clone());
    return res;
  }).catch(() => null);
  const res = await Promise.race([net, new Promise(ok => setTimeout(ok, WAIT, null))]);
  if (res && res.ok) return res;
  const hit = (await c.match('./index.html')) || (await c.match('./'));
  if (hit) return hit;
  return (await net) || Response.error();
}

async function asset(r) {
  const c = await caches.open(V);
  const hit = await c.match(r, { ignoreSearch: true });
  const net = fresh(r.url).then(res => {
    if (res && res.ok) c.put(r, res.clone());
    return res;
  }).catch(() => hit || Response.error());
  return hit || net;
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    if (r.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('/index.html')) e.respondWith(page(r));
    else e.respondWith(asset(r));
  } else if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(r);
      if (hit) return hit;
      try { const res = await fetch(r); c.put(r, res.clone()); return res; } catch (err) { return Response.error(); }
    }));
  }
});
