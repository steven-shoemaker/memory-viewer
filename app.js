/* Memory viewer: decrypt app-data.json client-side, then render. */
(() => {
  const $ = (id) => document.getElementById(id);
  const gate = $('gate'), app = $('app'), gateForm = $('gateForm'), gateInput = $('gateInput'), gateErr = $('gateErr');
  const state = { data: null, tab: 'docs', q: '', limit: 60 };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function decrypt(pass) {
    const meta = await (await fetch('app-data.json', { cache: 'no-store' })).json();
    const keyMat = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: b64(meta.salt), iterations: meta.iter, hash: 'SHA-256' },
      keyMat, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(meta.iv) }, key, b64(meta.ct));
    return JSON.parse(new TextDecoder().decode(plain));
  }

  /* ---------- date formatting ---------- */
  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''));
    if (isNaN(d)) return iso;
    const now = new Date();
    const day = (x) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
    const diff = Math.round((day(now) - day(d)) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    const m = d.toLocaleString('en-US', { month: 'short' });
    return d.getFullYear() === now.getFullYear() ? `${m} ${d.getDate()}` : `${m} ${d.getDate()}, ${d.getFullYear()}`;
  }

  /* ---------- blue card pattern ---------- */
  function drawPattern() {
    const svg = $('pattern'), card = $('foryou');
    const w = card.clientWidth, h = card.clientHeight;
    if (!w || !h) return;
    const ns = 'http://www.w3.org/2000/svg';
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.innerHTML = '';
    const step = 25;
    const lines = document.createElementNS(ns, 'g');
    for (let x = 0; x <= w + step; x += step) {
      const l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', x); l.setAttribute('x2', x); l.setAttribute('y1', 0); l.setAttribute('y2', h);
      l.setAttribute('stroke', 'rgba(255,255,255,0.20)'); l.setAttribute('stroke-width', '1');
      lines.appendChild(l);
    }
    for (let y = 0; y <= h + step; y += step) {
      const l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', 0); l.setAttribute('x2', w); l.setAttribute('y1', y); l.setAttribute('y2', y);
      l.setAttribute('stroke', 'rgba(255,255,255,0.20)'); l.setAttribute('stroke-width', '1');
      lines.appendChild(l);
    }
    svg.appendChild(lines);
    const cx = w * 0.58, cy = h * 0.42, ringGap = step, maxR = Math.max(w, h) * 0.46;
    const g = document.createElementNS(ns, 'g');
    for (let gx = 0; gx <= w + step; gx += step) {
      for (let gy = 0; gy <= h + step; gy += step) {
        const d = Math.hypot(gx - cx, gy - cy);
        if (d > maxR) continue;
        const ring = Math.round(d / ringGap);
        if (ring < 1) continue;
        if (Math.abs(d - ring * ringGap) > 9.2) continue;
        const s = 6.0 + (ring <= 2 ? 0.9 : 0);
        const p = document.createElementNS(ns, 'path');
        p.setAttribute('d', `M ${gx} ${gy - s} Q ${gx} ${gy} ${gx + s} ${gy} Q ${gx} ${gy} ${gx} ${gy + s} Q ${gx} ${gy} ${gx - s} ${gy} Q ${gx} ${gy} ${gx} ${gy - s} Z`);
        p.setAttribute('fill', 'rgba(255,255,255,0.96)');
        g.appendChild(p);
      }
    }
    svg.appendChild(g);
  }

  /* ---------- tables ---------- */
  const HEAD = {
    docs: ['id', 'title', 'tags', 'facts', 'updatedAt'],
    facts: ['id', 'fact', 'entity', 'date', 'score'],
    links: ['id', 'from', 'relation', 'to', ''],
  };

  function filtered() {
    const q = state.q.trim().toLowerCase();
    const d = state.data;
    if (state.tab === 'docs') {
      return d.docs.filter((x) => !q || (x.title + ' ' + x.description + ' ' + x.tags.join(' ')).toLowerCase().includes(q));
    }
    if (state.tab === 'facts') {
      return d.facts.filter((x) => !q || (x.text + ' ' + x.entity + ' ' + x.section).toLowerCase().includes(q));
    }
    return d.links.filter((x) => !q || (x.fromTitle + ' ' + x.toTitle + ' ' + x.rel).toLowerCase().includes(q));
  }

  function render() {
    const thead = $('thead'), tbody = $('tbody'), more = $('more');
    const rows = filtered();
    const cls = 't-' + state.tab;
    thead.className = 'thead ' + cls;
    tbody.className = 'tbody ' + cls;
    thead.innerHTML = HEAD[state.tab].map((h, i) => `<div class="h${i === 0 ? ' h-id' : ''}">${esc(h)}</div>`).join('');
    let html = '';
    const show = rows.slice(0, state.limit);
    if (state.tab === 'docs') {
      for (const x of show) {
        html += `<div class="row click" data-doc="${esc(x.doc)}">
          <div class="id">${esc(x.id)}</div>
          <div class="title">${esc(x.title)}</div>
          <div class="tags">${x.tags.map((t) => `<span class="pill">${esc(t)}</span>`).join('')}</div>
          <div class="num">${x.facts}</div>
          <div class="date">${esc(fmtDate(x.updated))}</div>
        </div>`;
      }
    } else if (state.tab === 'facts') {
      for (const x of show) {
        const score = x.quality != null ? Number(x.quality).toFixed(1) : '—';
        html += `<div class="row click" data-doc="${esc(x.doc)}">
          <div class="id">${esc(x.id)}</div>
          <div class="fact">${esc(x.text)}</div>
          <div class="tags"><span class="pill">${esc(x.entity)}</span></div>
          <div class="date">${esc(fmtDate(x.date))}</div>
          <div class="num">${score}</div>
        </div>`;
      }
    } else {
      for (const x of show) {
        html += `<div class="row">
          <div class="id">${esc(x.id)}</div>
          <div class="lt">${esc(x.fromTitle)}</div>
          <div class="tags"><span class="pill">${esc(x.rel)}</span></div>
          <div class="lt dim">${esc(x.toTitle)}</div>
          <div class="arr">→</div>
        </div>`;
      }
    }
    if (!show.length) html = `<div class="empty">Nothing matches${state.q ? ' “' + esc(state.q) + '”' : ''}.</div>`;
    tbody.innerHTML = html;
    more.hidden = rows.length <= state.limit;
    more.textContent = `Show more (${rows.length - state.limit} left)`;
    more.className = 'more ' + cls;
    $('cntDocs').textContent = state.data.counts.docs.toLocaleString();
    $('cntFacts').textContent = state.data.counts.facts.toLocaleString();
    $('cntLinks').textContent = state.data.counts.links.toLocaleString();
  }

  /* ---------- sheet ---------- */
  function openSheet(docId) {
    const doc = state.data.docs.find((d) => d.doc === docId);
    if (!doc) return;
    const body = $('sheetBody');
    const facts = doc.factList.map((f) => {
      const bits = [f.date ? fmtDate(f.date) : '', f.quality != null ? 'q ' + Number(f.quality).toFixed(1) : ''].filter(Boolean);
      return `<li>${esc(f.text)}${bits.length ? `<span class="lmeta">${esc(bits.join(' · '))}</span>` : ''}</li>`;
    }).join('');
    body.innerHTML = `<h2>${esc(doc.title)}</h2>
      ${doc.description ? `<div class="sdesc">${esc(doc.description)}</div>` : ''}
      <div class="smeta">${doc.tags.map((t) => `<span class="pill">${esc(t)}</span>`).join('')}
        <span class="spath">${esc(doc.doc)}</span></div>
      <h3>facts · ${doc.facts}</h3>
      <ul>${facts || '<li>No facts yet.</li>'}</ul>`;
    $('modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() { $('modal').hidden = true; document.body.style.overflow = ''; }

  /* ---------- boot ---------- */
  async function open(pass) {
    const data = await decrypt(pass);
    state.data = data;
    gate.hidden = true; app.hidden = false;
    sessionStorage.setItem('mem-pass', pass);
    drawPattern();
    render();
  }

  gateForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    gateErr.textContent = '';
    try {
      await open(gateInput.value);
    } catch (err) {
      gateErr.textContent = 'Wrong passphrase.';
      gateInput.value = '';
      gateForm.classList.remove ? gateForm.classList.remove('shake') : null;
      void gateForm.offsetWidth;
      gateForm.classList.add('shake');
      gateInput.focus();
    }
  });

  $('tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    state.tab = btn.dataset.tab; state.limit = 60;
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === btn));
    render();
  });
  $('search').addEventListener('input', (e) => { state.q = e.target.value; state.limit = 60; render(); });
  $('more').addEventListener('click', () => { state.limit += 60; render(); });
  $('tbody').addEventListener('click', (e) => {
    const row = e.target.closest('.row.click');
    if (row) openSheet(row.dataset.doc);
  });
  $('sheetClose').addEventListener('click', closeSheet);
  $('modalBack').addEventListener('click', closeSheet);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
  $('foryouClose').addEventListener('click', () => { $('stage').classList.add('no-card'); });
  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawPattern, 120); });

  if (window.__DATA__) { state.data = window.__DATA__; gate.hidden = true; app.hidden = false; drawPattern(); render(); return; }
  const hp = new URLSearchParams(location.hash.slice(1)).get('p');
  if (hp) { history.replaceState(null, '', location.pathname + location.search); open(hp).catch(() => {}); }
  else { const saved = sessionStorage.getItem('mem-pass'); if (saved) open(saved).catch(() => sessionStorage.removeItem('mem-pass')); }
})();
