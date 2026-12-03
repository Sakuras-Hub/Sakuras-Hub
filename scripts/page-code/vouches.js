function renderVouchesMode() {
  try {
    let tw = document.querySelector('.tabbar-wrap');
    if (tw) tw.style.display = 'none';
    let vt = document.getElementById('vouchesToggle');
    if (vt) vt.textContent = '\u2715 Close Vouches';
    let panel = document.getElementById('panels');
    if (!panel) return;

    panel.innerHTML = '<div class="panel active" style="padding:0;max-width:100%;"><div class="panel-empty"><h3>Loading Vouches...</h3></div></div>';

    var myVouchUsed = false;

    var vouchesApiBase = (typeof VOUCHES_API_BASE !== 'undefined' && VOUCHES_API_BASE)
      ? VOUCHES_API_BASE
      : 'https://myvouch.es/api/vouches/sakura';
    fetch(vouchesApiBase + '?_=' + Date.now(), { headers: { 'Accept': 'application/json' } })
      .then(function(r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function(jd) {
        if (mode !== 'vouches') return;
        if (jd && jd.data && jd.data.length) {
          myVouchUsed = true;
          renderMyVouches(jd.data);
        }
      })
      .catch(function() {});

    var vouchesRaw = (typeof VOUCHES_RAW !== 'undefined' && VOUCHES_RAW)
      ? VOUCHES_RAW
      : 'https://raw.githubusercontent.com/Sakuras-Hub/Sakuras-Hub/refs/heads/main/data/vouches.json';
    fetch(vouchesRaw + '?_=' + Date.now())
      .then(function(r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function(text) {
        if (mode !== 'vouches') return;
        if (myVouchUsed) return;

        var jsonData;
        try {
          jsonData = JSON.parse(text);
        } catch(e) {}
        if (jsonData && Array.isArray(jsonData) && jsonData.length) {
          renderFullVouchesFromJSON(panel, jsonData);
          return;
        }
        let bodyMatch = text.match(/<body>([\s\S]*?)<\/body>/);
        let bodyContent = bodyMatch ? bodyMatch[1] : '';

        let scriptMatch = text.match(/<script>([\s\S]*?)<\/script>/);
        let jsCode = scriptMatch ? scriptMatch[1] : '';

        jsCode = jsCode.replace(/function\s+render\s*\(/, 'function vouchesRender(');
        jsCode = jsCode.replace(/\brender\s*\(/g, 'vouchesRender(');

        jsCode = jsCode.replace(/function\s+load\s*\(/, 'function vouchesLoad(');
        jsCode = jsCode.replace(/\bload\s*\(/g, 'vouchesLoad(');

        jsCode = jsCode.replace(/fetch\s*\(\s*['"]vouches\.json['"]\s*\)/, "fetch('https://raw.githubusercontent.com/Sakuras-Hub/Sakuras-Hub/refs/heads/main/data/vouches.json')");

        jsCode = jsCode.replace(/document\.getElementById\('(vouch-list|search|total-count|img-count|lightbox|lb-img|lb-vid)'\)/g, "document.querySelector('#vouches-root #$1')");

        bodyContent = bodyContent.replace(/oninput="render\(\)"/, 'oninput="vouchesRender()"');

        bodyContent = bodyContent.replace(/\uFFFD/g, '\u00A9');
        bodyContent = bodyContent.replace(/&copy;/g, '\u00A9');

        let vouchesHtml = '<div id="vouches-root">'
          + '<style>'
          + '#vouches-root{font-size:16px;line-height:1.6;font-family:"Inter",sans-serif;}'
          + '#vouches-root .hero-title,#vouches-root .hero-badge{display:none;}'
          + '#vouches-root .stats{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;padding:6px 0 10px;}'
          + '#vouches-root .stats span{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:5px 12px;font-size:0.68rem;color:var(--muted);letter-spacing:1px;font-family:"Inter",sans-serif;}'
          + '#vouches-root .stats b{color:var(--accent);}'
          + '#vouches-root .search-wrap{max-width:100%;margin:0 auto;}'
          + '#vouches-root .search-wrap input{width:100%;padding:8px 12px;font-size:0.78rem;border-radius:var(--radius);min-height:36px;background:var(--surface);border:1px solid var(--border);color:var(--text);font-family:"Inter",sans-serif;outline:none;transition:border-color 0.2s,box-shadow 0.2s;}'
          + '#vouches-root .search-wrap input::placeholder{color:var(--muted2);}'
          + '#vouches-root .search-wrap input:focus{border-color:var(--accent);box-shadow:0 0 20px var(--accent-glow);}'
          + '#vouches-root .vouch-list{margin-top:14px;}'
           + '#vouches-root .vouch-card{background:rgba(17,15,28,0.82);border:1px solid var(--border);border-radius:13px;padding:14px;margin-bottom:10px;font-family:"Inter",sans-serif;position:relative;overflow:hidden;}'
           + '#vouches-root .vouch-card:hover{border-color:rgba(255,0,255,0.30);}'
          + '#vouches-root .vouch-card .meta{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:6px;position:relative;z-index:1;}'
          + '#vouches-root .vouch-card .author{font-size:0.82rem;font-weight:600;color:var(--text);position:relative;z-index:1;}'
          + '#vouches-root .vouch-card .author .badge{background:var(--accent);color:#fff;font-size:0.6rem;padding:2px 8px;border-radius:10px;margin-left:6px;letter-spacing:1px;}'
          + '#vouches-root .vouch-card .date{font-size:0.6rem;color:var(--muted2);letter-spacing:0.5px;text-transform:uppercase;position:relative;z-index:1;}'
          + '#vouches-root .vouch-card .target{font-size:0.72rem;color:var(--accent-text);font-weight:600;margin-bottom:8px;position:relative;z-index:1;}'
          + '#vouches-root .vouch-card .target::before{content:"\u2192 ";opacity:0.6;}'
          + '#vouches-root .vouch-card .content{font-size:0.8rem;line-height:1.55;color:var(--text);margin-bottom:10px;white-space:pre-wrap;position:relative;z-index:1;}'
          + '#vouches-root .vouch-card .attachments{display:flex;gap:8px;flex-wrap:wrap;position:relative;z-index:1;}'
          + '#vouches-root .vouch-card .attachments a{display:block;border:1px solid var(--border);border-radius:6px;overflow:hidden;max-width:160px;transition:border-color 0.2s,box-shadow 0.2s;font-family:"Inter",sans-serif;}'
          + '#vouches-root .vouch-card .attachments a:hover{border-color:var(--accent);box-shadow:0 0 14px var(--accent-glow2);}'
          + '#vouches-root .vouch-card .attachments img,#vouches-root .vouch-card .attachments video{width:100%;display:block;max-height:140px;object-fit:cover;border-radius:4px;}'
          + '  #vouches-root .vouch-card .attachments .file-link{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;background:var(--bg2);border:1px solid var(--border);border-radius:6px;color:var(--accent);text-decoration:none;font-size:0.68rem;font-family:"Inter",sans-serif;}'
          + '#vouches-root .vouch-card .attachments .file-link:hover{background:rgba(var(--accent-rgb),0.1);border-color:var(--accent);}'
          + '#vouches-root .vouch-card .issue-link{display:inline-block;margin-top:8px;color:var(--muted);font-size:0.68rem;text-decoration:none;transition:color 0.2s;position:relative;z-index:1;font-family:"Inter",sans-serif;}'
          + '#vouches-root .vouch-card .issue-link:hover{color:var(--accent);text-decoration:underline;}'
          + '#vouches-root .empty{text-align:center;padding:40px 16px;color:var(--muted);}'
          + '#vouches-root .empty h2{font-family:"Syne",sans-serif;font-weight:900;font-size:1.2rem;margin-bottom:8px;color:var(--text);}'
           + '#vouches-root .lightbox{display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(5,4,12,0.92);z-index:10000;justify-content:center;align-items:center;padding:24px;cursor:zoom-out;}'
          + '#vouches-root .lightbox.open{display:flex;}'
          + '#vouches-root .lightbox img,#vouches-root .lightbox video{max-width:100%;max-height:90vh;border-radius:8px;cursor:default;box-shadow:0 0 40px rgba(var(--accent-rgb),0.15);}'
          + '#vouches-root .loading{text-align:center;padding:40px 16px;color:var(--muted);font-size:0.82rem;letter-spacing:2px;}'
          + '#vouches-root .loading-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--accent);margin:0 3px;animation:vouchBounce 1.2s infinite;box-shadow:0 0 8px var(--accent-glow);}'
          + '#vouches-root .loading-dot:nth-child(2){animation-delay:0.2s;}'
          + '#vouches-root .loading-dot:nth-child(3){animation-delay:0.4s;}'
          + '@keyframes vouchBounce{0%,80%,100%{transform:scale(0.6);opacity:0.5}40%{transform:scale(1.1);opacity:1}}'
          + '#vouches-root .footer{text-align:center;padding:20px 0 0;font-size:0.6rem;letter-spacing:2px;text-transform:uppercase;opacity:0.4;color:var(--muted2);}'
          + '@media(max-width:640px){'
          + '#vouches-root .vouch-card{padding:12px;}'
          + '#vouches-root .vouch-card .content{font-size:0.75rem;}'
          + '#vouches-root .vouch-card .author{font-size:0.78rem;}'
          + '#vouches-root .stats span{font-size:0.6rem;padding:4px 8px;}'
          + '#vouches-root .search-wrap input{font-size:0.72rem;padding:7px 10px;min-height:32px;}'
          + '#vouches-root .vouch-card .attachments a{max-width:100%;}'
          + '}</style>'
          + '<div class="info-card" style="padding:0;overflow:visible;background:transparent;border:none;box-shadow:none;">'
          + bodyContent
          + '</div>'
          + '</div>';

        panel.innerHTML = '<div class="panel active" style="padding:0;max-width:100%;">' + vouchesHtml + '</div>';

        let scriptEl = document.createElement('script');
        scriptEl.textContent = jsCode;
        document.body.appendChild(scriptEl);
        document.body.removeChild(scriptEl);
        updateHero("Sakura's Vouches", 'Customer Feedback');
      })
      .catch(function(err) {
        if (mode !== 'vouches') return;
        panel.innerHTML = '<div class="panel active"><div class="panel-empty"><h3>\u26a0\ufe0f Could not load Vouches</h3><p style="color:#ff6677;font-size:0.82rem;word-break:break-all">' + esc(err.message || String(err)) + '</p></div></div>';
      });
  } catch (err) {
    console.error('renderVouchesMode error:', err);
    let p = document.getElementById('panels');
    if (p) p.innerHTML = '<div class="panel active"><div class="panel-empty"><h3>\u26a0\ufe0f Error loading Vouches</h3><p style="color:#ff6677;font-size:0.82rem">' + esc(err.message || String(err)) + '</p></div></div>';
  }
}

function renderMyVouches(data) {
  try {
    if (!data || !data.length) throw new Error('No data');
    var panel = document.getElementById('panels');
    if (!panel) return;
    var total = data.length;
    var stars5 = 0, stars4 = 0;
    data.forEach(function(v) {
      var s = parseInt(v.stars, 10) || 0;
      if (s >= 5) stars5++;
      else if (s >= 4) stars4++;
    });

    var cards = '';
    data.forEach(function(v) {
      var s = parseInt(v.stars, 10) || 0;
      var starsHtml = '';
      for (var i = 0; i < 5; i++) {
        starsHtml += i < s ? '\u2b50' : '\u2606';
      }
      var proofHtml = '';
      if (v.proof) {
        var pUrl = v.proof.indexOf('://') !== -1 ? v.proof : 'https://myvouch.es' + v.proof;
        if (pUrl.match(/\.(mp4|webm|mov)(\?|$)/i)) {
          proofHtml = '<a href="' + pUrl + '" target="_blank"><video src="' + pUrl + '" preload="metadata" controlslist="nodownload"></video></a>';
        } else {
          proofHtml = '<a href="' + pUrl + '" target="_blank"><img src="' + pUrl + '" loading="lazy" alt="Proof"></a>';
        }
      }
      var avatarUrl = v.platform_avatar ? (v.platform_avatar.indexOf('://') !== -1 ? v.platform_avatar : 'https://myvouch.es' + v.platform_avatar) : '';
      cards += '<div class="vouch-card">';
      cards += '<div class="meta">';
      cards += '<div class="author">' + (avatarUrl ? '<img src="' + avatarUrl + '" style="width:20px;height:20px;border-radius:50%;vertical-align:middle;margin-right:6px" alt="">' : '') + esc(v.platform_username || 'Anonymous') + ' <span class="badge">#' + v.vouch_number + '</span></div>';
      cards += '<div class="date">' + esc(v.date || '') + '</div>';
      cards += '</div>';
      cards += '<div class="content">' + starsHtml + '\n' + esc(v.content || '') + '</div>';
      if (proofHtml) {
        cards += '<div class="attachments">' + proofHtml + '</div>';
      }
      cards += '</div>';
    });

    var vhtml = '<div id="vouches-root">'
      + '<style>'
      + '#vouches-root{font-size:16px;line-height:1.6;font-family:"Inter",sans-serif;}'
      + '#vouches-root .hero-title,#vouches-root .hero-badge{display:none;}'
      + '#vouches-root .stats{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;padding:6px 0 10px;}'
      + '#vouches-root .stats span{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:5px 12px;font-size:0.68rem;color:var(--muted);letter-spacing:1px;font-family:"Inter",sans-serif;}'
      + '#vouches-root .stats b{color:var(--accent);}'
      + '#vouches-root .search-wrap{max-width:100%;margin:0 auto;}'
      + '#vouches-root .search-wrap input{width:100%;padding:8px 12px;font-size:0.78rem;border-radius:var(--radius);min-height:36px;background:var(--surface);border:1px solid var(--border);color:var(--text);font-family:"Inter",sans-serif;outline:none;transition:border-color 0.2s,box-shadow 0.2s;}'
      + '#vouches-root .search-wrap input::placeholder{color:var(--muted2);}'
      + '#vouches-root .search-wrap input:focus{border-color:var(--accent);box-shadow:0 0 20px var(--accent-glow);}'
      + '#vouches-root .vouch-list{margin-top:14px;}'
      + '#vouches-root .vouch-card{background:rgba(17,15,28,0.82);border:1px solid var(--border);border-radius:13px;padding:14px;margin-bottom:10px;font-family:"Inter",sans-serif;position:relative;overflow:hidden;}'
      + '#vouches-root .vouch-card:hover{border-color:rgba(255,0,255,0.30);}'
      + '#vouches-root .vouch-card .meta{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:6px;}'
      + '#vouches-root .vouch-card .author{font-size:0.82rem;font-weight:600;color:var(--text);}'
      + '#vouches-root .vouch-card .author .badge{background:var(--accent);color:#fff;font-size:0.6rem;padding:2px 8px;border-radius:10px;margin-left:6px;letter-spacing:1px;}'
      + '#vouches-root .vouch-card .date{font-size:0.6rem;color:var(--muted2);letter-spacing:0.5px;text-transform:uppercase;}'
      + '#vouches-root .vouch-card .target{font-size:0.72rem;color:var(--accent-text);font-weight:600;margin-bottom:8px;}'
      + '#vouches-root .vouch-card .target::before{content:"\u2192 ";opacity:0.6;}'
      + '#vouches-root .vouch-card .content{font-size:0.8rem;line-height:1.55;color:var(--text);margin-bottom:10px;white-space:pre-wrap;}'
      + '#vouches-root .vouch-card .attachments{display:flex;gap:8px;flex-wrap:wrap;}'
      + '#vouches-root .vouch-card .attachments a{display:block;border:1px solid var(--border);border-radius:6px;overflow:hidden;max-width:160px;}'
      + '#vouches-root .vouch-card .attachments a:hover{border-color:var(--accent);box-shadow:0 0 14px var(--accent-glow2);}'
      + '#vouches-root .vouch-card .attachments img,#vouches-root .vouch-card .attachments video{width:100%;display:block;max-height:140px;object-fit:cover;border-radius:4px;}'
      + '#vouches-root .footer{text-align:center;padding:20px 0 0;font-size:0.6rem;letter-spacing:2px;text-transform:uppercase;opacity:0.4;color:var(--muted2);}'
      + '@media(max-width:640px){'
      + '#vouches-root .vouch-card{padding:12px;}'
      + '#vouches-root .vouch-card .content{font-size:0.75rem;}'
      + '#vouches-root .vouch-card .author{font-size:0.78rem;}'
      + '#vouches-root .stats span{font-size:0.6rem;padding:4px 8px;}'
      + '#vouches-root .search-wrap input{font-size:0.72rem;padding:7px 10px;min-height:32px;}'
      + '#vouches-root .vouch-card .attachments a{max-width:100%;}'
      + '}</style>'
      + '<div class="stats">'
      + '<span>Total <b>' + total + '</b></span>'
      + '<span>\u2b50 5\u2605 <b>' + stars5 + '</b></span>'
      + '<span>\u2b50 4\u2605 <b>' + stars4 + '</b></span>'
      + '</div>'
      + '<div class="vouch-list">' + cards + '</div>'
      + '</div>';

    panel.innerHTML = '<div class="panel active" style="padding:0;max-width:100%;">' + vhtml + '</div>';
    updateHero('Vouches', 'Customer Feedback');
  } catch(e) {
    console.warn('renderMyVouches error:', e);
    var p = document.getElementById('panels');
    if (p) p.innerHTML = '<div class="panel active"><div class="panel-empty"><h3>\u26a0\ufe0f Error</h3><p style="color:#ff6677;font-size:0.82rem">' + esc(e.message || String(e)) + '</p></div></div>';
  }
}

function loadVouchesTabContent() {
  var root = document.getElementById('vouches-tab-root');
  if (!root) return;

  root.innerHTML = '<div class="panel-empty"><h3>Loading Vouches...</h3><p style="opacity:0.5">Fetching customer feedback</p></div>';

  var url = (typeof VOUCHES_RAW !== 'undefined') ? VOUCHES_RAW : 'https://raw.githubusercontent.com/Sakuras-Hub/Sakuras-Hub/refs/heads/main/data/vouches.json';

  fetch(url + '?_=' + Date.now())
    .then(function(r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function(data) {
      if (!data || !data.length) {
        root.innerHTML = '<div class="panel-empty"><h3>No Vouches Yet</h3><p>Be the first to leave a vouch!</p></div>';
        return;
      }

      var latest = data.slice(0, 5);
      var cards = '';
      latest.forEach(function(v) {
        var s = parseInt(v.rating, 10) || 0;
        var starsHtml = '';
        for (var i = 0; i < 5; i++) {
          starsHtml += i < s ? '\u2b50' : '\u2606';
        }
        var proofHtml = '';
        if (v.proof_url) {
          if (v.proof_url.match(/\.(mp4|webm|mov)(\?|$)/i)) {
            proofHtml = '<a href="' + esc(v.proof_url) + '" target="_blank" rel="noopener"><video src="' + esc(v.proof_url) + '" preload="metadata" controlslist="nodownload" style="max-width:160px;max-height:120px;border-radius:6px"></video></a>';
          } else {
            proofHtml = '<a href="' + esc(v.proof_url) + '" target="_blank" rel="noopener"><img src="' + esc(v.proof_url) + '" loading="lazy" alt="Proof" style="max-width:160px;max-height:120px;border-radius:6px;object-fit:cover"></a>';
          }
        }
        var title = esc(v.buyer_name || 'Anonymous');
        var date = esc(v.date || '');
        var review = esc(v.review || '');
        cards += '<div class="vouch-card" style="background:rgba(17,15,28,0.82);border:1px solid var(--border);border-radius:13px;padding:14px;margin-bottom:10px">'
          + '<div class="meta" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px">'
          + '<div class="author" style="font-size:0.82rem;font-weight:600;color:var(--text)">' + title + '</div>'
          + '<div class="date" style="font-size:0.6rem;color:var(--muted2);letter-spacing:0.5px;text-transform:uppercase">' + date + '</div>'
          + '</div>'
          + '<div class="content" style="font-size:0.8rem;line-height:1.55;color:var(--text);white-space:pre-wrap;margin-bottom:8px">' + starsHtml + '\n' + review + '</div>'
          + (proofHtml ? '<div class="attachments" style="display:flex;gap:8px;flex-wrap:wrap">' + proofHtml + '</div>' : '')
          + '</div>';
      });

      root.innerHTML = '<div style="padding:4px 0">'
        + '<div class="stats" style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;padding:6px 0 10px">'
        + '<span style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:5px 12px;font-size:0.68rem;color:var(--muted);letter-spacing:1px">Total <b style="color:var(--accent)">' + data.length + '</b></span>'
        + '<span style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:5px 12px;font-size:0.68rem;color:var(--muted);letter-spacing:1px">Showing latest <b style="color:var(--accent)">' + latest.length + '</b></span>'
        + '</div>'
        + '<div style="font-size:0.65rem;text-align:center;opacity:0.4;margin-bottom:8px;letter-spacing:1px;text-transform:uppercase">Latest ' + latest.length + ' Vouches</div>'
        + '<div class="vouch-list">' + cards + '</div>'
        + '</div>';
    })
    .catch(function(err) {
      root.innerHTML = '<div class="panel-empty"><h3>\u26a0\ufe0f Could not load Vouches</h3><p style="color:#ff6677;font-size:0.82rem">' + esc(err.message || String(err)) + '</p></div>';
    });
}

function renderFullVouchesFromJSON(panel, data) {
  try {
    if (!data || !data.length) {
      panel.innerHTML = '<div class="panel active"><div class="panel-empty"><h3>No Vouches Yet</h3></div></div>';
      return;
    }
    var total = data.length;
    var stars5 = 0, stars4 = 0;
    data.forEach(function(v) {
      var s = parseInt(v.rating, 10) || 0;
      if (s >= 5) stars5++;
      else if (s >= 4) stars4++;
    });
    var cards = '';
    data.forEach(function(v) {
      var s = parseInt(v.rating, 10) || 0;
      var starsHtml = '';
      for (var i = 0; i < 5; i++) {
        starsHtml += i < s ? '\u2b50' : '\u2606';
      }
      var proofHtml = '';
      if (v.proof_url) {
        if (v.proof_url.match(/\.(mp4|webm|mov)(\?|$)/i)) {
          proofHtml = '<a href="' + esc(v.proof_url) + '" target="_blank" rel="noopener"><video src="' + esc(v.proof_url) + '" preload="metadata" controlslist="nodownload" style="max-width:160px;max-height:120px;border-radius:6px;object-fit:cover"></video></a>';
        } else {
          proofHtml = '<a href="' + esc(v.proof_url) + '" target="_blank" rel="noopener"><img src="' + esc(v.proof_url) + '" loading="lazy" alt="Proof" style="max-width:160px;max-height:120px;border-radius:6px;object-fit:cover"></a>';
        }
      }
      var name = esc(v.buyer_name || 'Anonymous');
      var date = esc(v.date || '');
      var review = esc(v.review || '');
      cards += '<div class="vouch-card">'
        + '<div class="meta"><div class="author">' + name + '</div><div class="date">' + date + '</div></div>'
        + '<div class="content">' + starsHtml + '\n' + review + '</div>'
        + (proofHtml ? '<div class="attachments">' + proofHtml + '</div>' : '')
        + '</div>';
    });
    var vhtml = '<div id="vouches-root">'
      + '<style>'
      + '#vouches-root .stats{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;padding:6px 0 10px;}'
      + '#vouches-root .stats span{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:5px 12px;font-size:0.68rem;color:var(--muted);letter-spacing:1px}'
      + '#vouches-root .stats b{color:var(--accent)}'
      + '#vouches-root .vouch-card{background:rgba(17,15,28,0.82);border:1px solid var(--border);border-radius:13px;padding:14px;margin-bottom:10px}'
      + '#vouches-root .vouch-card:hover{border-color:rgba(255,0,255,0.30)}'
      + '#vouches-root .vouch-card .meta{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:6px}'
      + '#vouches-root .vouch-card .author{font-size:0.82rem;font-weight:600;color:var(--text)}'
      + '#vouches-root .vouch-card .date{font-size:0.6rem;color:var(--muted2);letter-spacing:0.5px;text-transform:uppercase}'
      + '#vouches-root .vouch-card .content{font-size:0.8rem;line-height:1.55;color:var(--text);margin-bottom:10px;white-space:pre-wrap}'
      + '#vouches-root .vouch-card .attachments{display:flex;gap:8px;flex-wrap:wrap}'
      + '#vouches-root .vouch-card .attachments a{display:block;border:1px solid var(--border);border-radius:6px;overflow:hidden;max-width:160px}'
      + '#vouches-root .vouch-card .attachments a:hover{border-color:var(--accent);box-shadow:0 0 14px var(--accent-glow2)}'
      + '#vouches-root .vouch-card .attachments img,#vouches-root .vouch-card .attachments video{width:100%;display:block;max-height:140px;object-fit:cover;border-radius:4px}'
      + '#vouches-root .vouch-card .attachments .file-link{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;background:var(--bg2);border:1px solid var(--border);border-radius:6px;color:var(--accent);text-decoration:none;font-size:0.68rem}'
      + '@media(max-width:640px){#vouches-root .vouch-card{padding:12px}#vouches-root .vouch-card .content{font-size:0.75rem}#vouches-root .vouch-card .author{font-size:0.78rem}#vouches-root .stats span{font-size:0.6rem;padding:4px 8px}#vouches-root .vouch-card .attachments a{max-width:100%}}'
      + '</style>'
      + '<div class="stats"><span>Total <b>' + total + '</b></span><span>\u2b50 5\u2605 <b>' + stars5 + '</b></span><span>\u2b50 4\u2605 <b>' + stars4 + '</b></span></div>'
      + '<div class="vouch-list">' + cards + '</div>'
      + '</div>';
    panel.innerHTML = '<div class="panel active" style="padding:0;max-width:100%;">' + vhtml + '</div>';
    updateHero("Sakura's Vouches", 'Customer Feedback');
  } catch(e) {
    panel.innerHTML = '<div class="panel active"><div class="panel-empty"><h3>\u26a0\ufe0f Error</h3><p style="color:#ff6677">' + esc(e.message || String(e)) + '</p></div></div>';
  }
}
