// Usage stats with Umami, only on the live site. Players can turn them off under Privacy on the start screen.
const Stats = (() => {
  const HOST = 'strafzettel-game.github.io', SITE = '22335410-e486-4776-878b-966fba72739a', SRC = 'https://cloud.umami.is/script.js', KEY = 'strafzettel-stats';
  const $ = id => document.getElementById(id), live = location.hostname === HOST;
  let off = false, script = null, queue = [];
  try { off = localStorage.getItem(KEY) === 'no'; } catch { }
  // Screen size and language are not needed, so they are left out.
  window.statsFilter = (type, data) => { if (off) return null; const { screen, language, ...rest } = data; return rest; };
  function load() {
    if (script) return;
    script = document.createElement('script'); script.src = SRC; script.async = true;
    Object.assign(script.dataset, { websiteId: SITE, domains: HOST, excludeSearch: 'true', excludeHash: 'true', beforeSend: 'statsFilter' });
    script.onload = () => { const q = queue; queue = []; q.forEach(a => track(...a)); };
    script.onerror = () => { queue = []; };
    document.head.append(script);
  }
  function track(name, data) {
    if (!live || off) return;
    if (window.umami) { try { Promise.resolve(umami.track(name, data)).catch(() => { }); } catch { } } else if (queue.length < 50) queue.push([name, data]);
  }
  function show() { $('statsnow').hidden = !live; $('statsis').textContent = off ? 'Stats are off for you.' : 'Stats are on for you.'; $('statsflip').textContent = off ? 'Turn on' : 'Turn off'; }
  $('statsflip').onclick = () => { off = !off; if (off) queue = []; try { localStorage.setItem(KEY, off ? 'no' : 'yes'); } catch { } show(); if (!off) load(); };
  show(); if (live && !off) load();
  return { track };
})();
