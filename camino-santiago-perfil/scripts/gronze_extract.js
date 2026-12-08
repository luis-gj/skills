// Extrae etapas, poblaciones, distancias y perfil de altitud de un tramo de un Camino en Gronze.com.
//
// Se ejecuta DENTRO de una pestaña abierta en https://www.gronze.com (Gronze responde 403 a
// peticiones hechas fuera del navegador, así que hay que leer sus páginas con fetch del mismo origen).
// Pasa este archivo entero a la herramienta de JavaScript del navegador y añade al final una llamada:
//
//   await gronzeProfile({camino: 'camino-frances', from: 'Burgos', to: 'Sarria'})
//   await gronzeProfile({camino: 'camino-frances', from: 'León', to: 'Astorga', prefer: ['21B', '22B']})
//   await gronzeCaminos()            // lista los Caminos de Gronze con su ruta (slug)
//
// `from` y `to` son inicios/finales de etapa de Gronze (sin tildes ni mayúsculas importa; "Santiago"
// vale por "Santiago de Compostela"). Sin `to`, sigue hasta el final del Camino. `prefer` elige
// variantes por su etiqueta de Gronze ("28B") o por su ruta ("/etapa/triacastela/samos/sarria");
// sin indicarlo, se toma la etapa sin letra o la variante A.
// Devuelve un texto JSON: {source, camino, from, to, stages:[...], alternatives, warnings}.
// Cada etapa trae alts: altitudes cada 0,1 km desde el km 0 hasta su distancia (round(km*10)+1 valores).
//
// Para llevar el resultado a un archivo sin copiarlo a mano, termina con gronzeParaArchivo(), que lo devuelve
// como objeto con relleno: la herramienta guarda en disco los resultados largos y build_page.py lee ese archivo.
//   gronzeParaArchivo(await gronzeProfile({camino: 'camino-frances', from: 'Burgos', to: 'Sarria'}))
//
// Las funciones quedan en window hasta que la pestaña cambie de página: en otra llamada basta con usarlas.

async function gronzeCaminos() {
  const doc = new DOMParser().parseFromString(await (await fetch('/')).text(), 'text/html');
  const seen = new Set();
  return JSON.stringify([...doc.querySelectorAll('a[href]')]
    .map(a => ({ name: a.textContent.replace(/\s+/g, ' ').trim(), href: a.getAttribute('href') }))
    .filter(o => /^\/(camino|via|ruta|rota)[-a-z0-9]*$/i.test(o.href) && o.name && !seen.has(o.href) && seen.add(o.href)));
}

async function gronzeProfile(opt) {
  const warnings = [];
  const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9 ]/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const match = (a, b) => { a = norm(a); b = norm(b); return !!b && (a === b || a.startsWith(b + ' ')); };
  const get = async u => { const r = await fetch(u, { credentials: 'same-origin' }); if (!r.ok) throw new Error(u + ' → HTTP ' + r.status); return r.text(); };
  const parse = h => new DOMParser().parseFromString(h, 'text/html');
  const fit = pairs => {
    const n = pairs.length, mx = pairs.reduce((s, p) => s + p[0], 0) / n, my = pairs.reduce((s, p) => s + p[1], 0) / n;
    let sxy = 0, sxx = 0; pairs.forEach(([x, y]) => { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; });
    const a = sxy / sxx, b = my - a * mx;
    return { a, b, res: Math.max(...pairs.map(([x, y]) => Math.abs(a * x + b - y))) };
  };
  const mode = (vals, tol) => vals.reduce((best, v) => { const c = vals.filter(w => Math.abs(w - v) < tol).length; return c > best.c ? { v, c } : best; }, { v: null, c: 0 });

  // Lee el gráfico SVG de desnivel de una etapa: calibra los ejes con sus rótulos y muestrea la línea del perfil.
  async function digitize(url, km, label) {
    const holder = document.createElement('div');
    holder.style.cssText = 'position:absolute;left:-30000px;top:0;width:1200px;height:600px;visibility:hidden';
    holder.innerHTML = (await get(url)).replace(/<\?xml[^>]*>/, '').replace(/<!DOCTYPE[^>]*>/i, '');
    document.body.appendChild(holder);
    try {
      const svg = holder.querySelector('svg'); if (!svg) throw new Error('el archivo no es un SVG');
      const tr = (el, x, y) => { const p = svg.createSVGPoint(); p.x = x; p.y = y; return p.matrixTransform(el.getCTM()); };
      const bb = el => { const b = el.getBBox(); const ps = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => tr(el, x, y)); const xs = ps.map(p => p.x), ys = ps.map(p => p.y); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
      const num = [...svg.querySelectorAll('text')].map(e => ({ t: e.textContent.trim(), b: bb(e) })).filter(o => /^\d+$/.test(o.t))
        .map(o => ({ v: +o.t, cx: (o.b.x0 + o.b.x1) / 2, cy: (o.b.y0 + o.b.y1) / 2, x0: o.b.x0, x1: o.b.x1 }));
      const row = mode(num.map(o => o.cy), 2).v, kmL = num.filter(o => Math.abs(o.cy - row) < 2);
      const rest = num.filter(o => !kmL.includes(o));
      const c0 = mode(rest.map(o => o.x0), 3), c1 = mode(rest.map(o => o.x1), 3);
      const altL = c0.c >= c1.c ? rest.filter(o => Math.abs(o.x0 - c0.v) < 3) : rest.filter(o => Math.abs(o.x1 - c1.v) < 3);
      if (kmL.length < 2 || altL.length < 2) throw new Error('no encuentro las escalas de km y altitud');
      const paths = [...svg.querySelectorAll('path')].map(p => ({ p, b: bb(p), d: p.getAttribute('d') || '', st: (p.getAttribute('style') || '') + ';fill:' + (p.getAttribute('fill') || '') }));
      const vl = paths.filter(o => o.b.x1 - o.b.x0 < 0.8 && o.b.y1 - o.b.y0 > 2).map(o => (o.b.x0 + o.b.x1) / 2);
      const hl = paths.filter(o => o.b.y1 - o.b.y0 < 0.8 && o.b.x1 - o.b.x0 > 2).map(o => (o.b.y0 + o.b.y1) / 2);
      const near = (arr, v) => arr.length ? arr.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a) : v;
      const fk = fit(kmL.map(o => [near(vl, o.cx), o.v])), fa = fit(altL.map(o => [near(hl, o.cy), o.v]));
      if (fk.res > 0.15 || fa.res > 8) warnings.push(`${label}: la calibración del gráfico es dudosa (error ${fk.res.toFixed(2)} km / ${fa.res.toFixed(0)} m)`);
      const prof = paths.filter(o => /fill:\s*none/.test(o.st)).sort((a, b) => b.d.length - a.d.length)[0];
      if (!prof) throw new Error('no encuentro la línea del perfil');
      const P = prof.p, L = P.getTotalLength(), pts = [];
      for (let i = 0; i <= 2000; i++) { const q = P.getPointAtLength(L * i / 2000), r = tr(P, q.x, q.y); pts.push([fk.a * r.x + fk.b, fa.a * r.y + fa.b]); }
      pts.sort((a, b) => a[0] - b[0]);
      const k0 = pts[0][0], k1 = pts[pts.length - 1][0];
      if (Math.abs(k1 - k0 - km) > Math.max(0.6, km * 0.05)) warnings.push(`${label}: el gráfico cubre ${(k1 - k0).toFixed(1)} km y la etapa mide ${km} km`);
      const n = Math.round(km * 10), alts = []; let j = 1;
      for (let s = 0; s <= n; s++) {
        const kk = k0 + (k1 - k0) * (s / 10) / km;
        while (j < pts.length - 1 && pts[j][0] < kk) j++;
        const [xa, ya] = pts[j - 1], [xb, yb] = pts[j];
        alts.push(Math.round(kk <= k0 ? pts[0][1] : xb === xa ? ya : ya + (yb - ya) * (kk - xa) / (xb - xa)));
      }
      return alts;
    } finally { holder.remove(); }
  }

  const camHref = '/' + String(opt.camino || '').replace(/^https?:\/\/[^/]+/, '').replace(/^\/+|\/+$/g, '');
  const cdoc = parse(await get(camHref));
  const camino = (cdoc.querySelector('h1')?.textContent || camHref).replace(/\s+/g, ' ').trim();
  const seen = new Set();
  const S = [...cdoc.querySelectorAll('a[href^="/etapa/"]')]
    .filter(a => a.querySelector('.field-name-title') && !seen.has(a.getAttribute('href')) && seen.add(a.getAttribute('href')))
    .map((a, i) => {
      const title = a.querySelector('.field-name-title').textContent.replace(/\s+/g, ' ').trim(), parts = title.split(' - ');
      return {
        i, href: a.getAttribute('href'), title,
        label: (a.querySelector('.text-muted')?.textContent || '').replace(/^\s*Etapa\s*/i, '').trim() || String(i + 1),
        from: parts[0].trim(), to: parts.slice(1).join(' - ').replace(/\s*\([^)]*\)\s*$/, '').trim(),
        km: parseFloat((a.querySelector('.field-name-field-distancia')?.textContent || '').replace(',', '.')),
        group: (a.closest('td,th')?.querySelector('.camino-tramo')?.textContent || '').replace(/\s+/g, ' ').trim(),
        diff: (a.querySelector('[title^="Dificultad"]')?.getAttribute('title') || '').replace(/^Dificultad\s*/i, '')
      };
    });
  if (!S.length) throw new Error(`No encuentro etapas en ${camHref}. Usa gronzeCaminos() para ver las rutas válidas.`);

  const prefer = (opt.prefer || []).map(String);
  const rank = s => prefer.includes(s.label) || prefer.includes(s.href) ? 0 : /^\d+[A-Z]$/.test(s.label) ? (s.label.endsWith('A') ? 2 : 3) : 1;
  const pick = c => c.sort((a, b) => rank(a) - rank(b) || a.i - b.i)[0];
  const ends = [...new Set(S.flatMap(s => [s.from, s.to]))].join(', ');
  let cur = pick(S.filter(s => match(s.from, opt.from)));
  if (!cur) throw new Error(`"${opt.from}" no es inicio de ninguna etapa de Gronze en ${camino}. Inicios y finales de etapa: ${ends}`);
  const chain = [cur];
  while (!(opt.to && match(cur.to, opt.to))) {
    const nx = pick(S.filter(s => match(s.from, cur.to) && !chain.includes(s)));
    if (!nx) { if (opt.to) throw new Error(`Siguiendo las etapas desde "${opt.from}" no llego a "${opt.to}". Inicios y finales de etapa: ${ends}`); break; }
    chain.push(cur = nx);
    if (chain.length > 80) throw new Error('La cadena de etapas no termina: revisa from/to');
  }
  const base = l => l.replace(/[A-Z]$/, '');
  const alternatives = chain.filter(s => /^\d+[A-Z]$/.test(s.label)).map(s => ({
    chosen: `${s.label} ${s.title}`,
    // una variante comparte número y empieza o acaba donde la elegida (en el Inglés, 1F y 1C son ramales distintos, no variantes)
    others: S.filter(o => o !== s && /^\d+[A-Z]$/.test(o.label) && base(o.label) === base(s.label) && (norm(o.from) === norm(s.from) || norm(o.to) === norm(s.to)))
      .map(o => `${o.label} ${o.title} (${o.km} km)`)
  })).filter(a => a.others.length);

  const stages = [];
  for (const s of chain) {   // de una en una, para no cargar a Gronze
    const sdoc = parse(await get(s.href));
    const elev = k => { const m = (sdoc.querySelector('.field-name-field-geo-elevation-' + k)?.textContent || '').replace(/\./g, '').match(/\d+/); return m ? +m[0] : null; };
    const h = ((sdoc.body.textContent.match(/Duración:\s*(\d+(?:[.,]\d+)?\s*h(?:\s*\d+\s*min)?)/) || [])[1] || '').replace(/\s+/g, ' ');
    const svgSrc = [...sdoc.querySelectorAll('img')].map(i => i.getAttribute('src') || '').find(u => /\/perfil\/.*\.svg/.test(u));
    const rdoc = parse(await get(s.href + '/recorrido'));
    const towns = [...rdoc.querySelectorAll('tr')].map(tr => {
      const k = tr.querySelector('td h4'), t = tr.querySelector('.field-name-title');
      const v = k && parseFloat(k.textContent.trim().replace(',', '.'));
      return t && !isNaN(v) ? [v, t.textContent.replace(/\s+/g, ' ').trim()] : null;
    }).filter(Boolean);
    if (towns.length < 2) { warnings.push(`${s.label}: sin lista de poblaciones; uso solo inicio y final`); towns.splice(0, towns.length, [0, s.from], [s.km, s.to]); }
    else if (Math.abs(towns[towns.length - 1][0] - s.km) > 0.2) warnings.push(`${s.label}: la última población está en el km ${towns[towns.length - 1][0]} y la etapa mide ${s.km} km`);
    let alts = null;
    if (!svgSrc) warnings.push(`${s.label}: la etapa no tiene gráfico de desnivel`);
    else try { alts = await digitize(new URL(svgSrc, location.origin).pathname, s.km, s.label); }
    catch (e) { warnings.push(`${s.label}: no pude leer el gráfico de desnivel (${e.message})`); }
    stages.push({ label: s.label, href: s.href, group: s.group, from: s.from, to: s.to, km: s.km, up: elev('gain'), down: elev('loss'), h, diff: s.diff, towns, alts });
  }
  return JSON.stringify({ source: 'https://www.gronze.com' + camHref, camino, from: chain[0].from, to: chain[chain.length - 1].to, stages, alternatives, warnings });
}

// El resultado como objeto, con un campo de relleno que lo hace lo bastante largo para que la herramienta del
// navegador lo guarde en un archivo (y no llene la conversación). build_page.py ignora el relleno.
function gronzeParaArchivo(json, minimo = 70000) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  const largo = JSON.stringify(o, null, 2).length;
  return Object.assign({ _nota: 'resultado de gronzeProfile(); zz_relleno solo sirve para que se guarde en un archivo' }, o,
    { zz_relleno: ' '.repeat(Math.max(0, minimo - largo)) });
}

Object.assign(window, { gronzeCaminos, gronzeProfile, gronzeParaArchivo });
