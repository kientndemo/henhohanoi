(function () {
  'use strict';

  /* ================= Cấu hình ================= */

  var CFG = Object.assign({
    API_URL: '',
    TITLE: 'Mình đi đâu trước?',
    INTRO: 'Có {n} chỗ đang chờ. Lướt xem từng chỗ, chọn thứ tự rồi bấm Lưu hết nha.',
    THANK_YOU: 'Cảm ơn bé iu đã chọn nha',
    MAP_CITY: 'Hà Nội',
    MUSIC_URL: ''
  }, window.APP_CONFIG || {});

  var API = String(CFG.API_URL || '').trim();
  var DEMO = !API;
  var DRAFT_KEY = 'didautruoc:draft:' + (API || 'demo');
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var state = {
    places: [],
    ranks: {},      // id -> số thứ hạng
    index: 0,       // địa điểm đang xem
    imgIndex: {},   // id -> ảnh đang xem (khi có nhiều ảnh)
    openSheet: null,
    lastFocus: null,
    sheetPlace: null, // địa điểm đang mở bảng chọn hạng
    target: null      // chỗ đang trượt tới
  };

  /* ================= Tiện ích ================= */

  function $(id) { return document.getElementById(id); }

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.setAttribute('style', v);
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    (children || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }

  function svg(markup) {
    var t = document.createElement('template');
    t.innerHTML = markup.trim();
    return t.content.firstChild;
  }

  var PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>';

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function store(key, value) {
    try {
      if (value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* trình duyệt chặn lưu tạm: bỏ qua */ }
  }
  function load(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; }
  }

  // Đổi link Google Drive sang link ảnh xem được trực tiếp
  function normalizeImage(url) {
    var u = String(url || '').trim();
    if (!u) return '';
    var m = u.match(/drive\.google\.com\/file\/d\/([^/?#]+)/) ||
            u.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([^&#]+)/) ||
            u.match(/docs\.google\.com\/uc\?(?:[^#]*&)?id=([^&#]+)/);
    if (m) return 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1200';
    return u;
  }

  function splitImages(v) {
    if (Array.isArray(v)) return v;
    return String(v || '').split(/\r?\n|\||;|,\s+/);
  }

  function firstImage(p) { return p.images[0] || ''; }

  function mapUrl(p) {
    var q = [p.name, p.address].filter(Boolean).join(', ');
    if (CFG.MAP_CITY && q.toLowerCase().indexOf(CFG.MAP_CITY.toLowerCase()) === -1) q += ', ' + CFG.MAP_CITY;
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  }

  function thumb(p, cls) {
    var src = firstImage(p);
    if (!src) return h('span', { class: 'thumb-empty' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' });
    return h('img', { src: src, alt: '', loading: 'lazy', decoding: 'async', class: cls || null });
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 2200);
  }

  function showScreen(name) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-screen]'), function (s) {
      s.hidden = s.dataset.screen !== name;
    });
  }

  /* ================= Dữ liệu ================= */

  function fetchWithTimeout(url, opts, ms) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms) : null;
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts).finally(function () { clearTimeout(timer); });
  }

  function fetchPlaces() {
    if (DEMO) return Promise.resolve(JSON.parse(JSON.stringify(window.DEMO_PLACES || [])));
    var url = API + (API.indexOf('?') === -1 ? '?' : '&') + 'action=list&t=' + Date.now();
    return fetchWithTimeout(url, { method: 'GET', redirect: 'follow' }, 25000)
      .then(function (res) {
        if (!res.ok) throw new Error('Máy chủ trả về lỗi ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data || !data.ok) throw new Error((data && data.error) || 'Dữ liệu trả về không đúng');
        return data.places || [];
      });
  }

  function cleanPlaces(list) {
    return list
      .filter(function (p) { return p && String(p.name || '').trim(); })
      .map(function (p, i) {
        return {
          id: String(p.id !== undefined && p.id !== null && p.id !== '' ? p.id : 'p' + (i + 1)),
          name: String(p.name).trim(),
          address: String(p.address || '').trim(),
          type: String(p.type || '').trim(),
          description: String(p.description || '').trim(),
          images: splitImages(p.images).map(normalizeImage).filter(Boolean),
          rank: p.rank
        };
      });
  }

  // Thứ hạng ban đầu: lấy bản nháp trên máy (nếu bé đang chọn dở), không thì lấy từ Sheet
  function initRanks() {
    var n = state.places.length;
    var draft = load(DRAFT_KEY);
    var src = {};
    if (draft && draft.ranks) src = draft.ranks;
    else state.places.forEach(function (p) { src[p.id] = p.rank; });

    var used = {};
    state.ranks = {};
    state.places.forEach(function (p) {
      var r = parseInt(src[p.id], 10);
      if (r >= 1 && r <= n && !used[r]) { state.ranks[p.id] = r; used[r] = true; }
    });
  }

  function saveDraft() { store(DRAFT_KEY, { ranks: state.ranks, ts: Date.now() }); }

  function holderOf(rank) {
    for (var i = 0; i < state.places.length; i++) {
      if (state.ranks[state.places[i].id] === rank) return state.places[i];
    }
    return null;
  }

  function rankedCount() { return Object.keys(state.ranks).length; }
  function current() { return state.places[state.index]; }

  /* ================= Màn mở đầu ================= */

  function renderIntro() {
    var n = state.places.length;
    $('introTitle').textContent = CFG.TITLE;
    $('introText').textContent = String(CFG.INTRO || '').replace('{n}', n);
    var box = $('introPhotos');
    box.innerHTML = '';
    state.places.filter(function (p) { return firstImage(p); }).slice(0, 3).forEach(function (p) {
      box.appendChild(h('img', { class: 'intro-photo', src: firstImage(p), alt: '', decoding: 'async' }));
    });
  }

  /* ================= Thẻ địa điểm ================= */

  function renderSlides() {
    var track = $('track');
    var n = state.places.length;
    track.innerHTML = '';

    state.places.forEach(function (p, i) {
      var photo = h('div', { class: 'photo' + (p.images.length ? '' : ' is-empty') }, [
        p.images.length ? h('img', { class: 'photo-fill', src: p.images[0], alt: '', loading: i < 2 ? 'eager' : 'lazy', decoding: 'async', 'aria-hidden': 'true' }) : null,
        p.images.length ? h('img', { class: 'photo-img', src: p.images[0], alt: 'Ảnh ' + p.name, loading: i < 2 ? 'eager' : 'lazy', decoding: 'async' }) : null,
        h('span', { class: 'photo-empty', 'aria-hidden': 'true', text: p.name.charAt(0) }),
        h('span', { class: 'rank-badge', hidden: true, 'aria-hidden': 'true' }),
        p.images.length > 1 ? h('span', { class: 'photo-count', text: '1/' + p.images.length }) : null,
        p.images.length > 1 ? h('button', { class: 'photo-nav prev', type: 'button', 'aria-label': 'Ảnh trước', onclick: function () { stepImage(p, i, -1); } }) : null,
        p.images.length > 1 ? h('button', { class: 'photo-nav next', type: 'button', 'aria-label': 'Ảnh sau', onclick: function () { stepImage(p, i, 1); } }) : null
      ]);

      var imgs = photo.querySelectorAll('img');
      Array.prototype.forEach.call(imgs, function (img) {
        img.addEventListener('error', function () { photo.classList.add('is-broken'); });
      });

      var address = h('a', { class: 'info-address', href: mapUrl(p), target: '_blank', rel: 'noopener' }, [
        svg(PIN),
        h('span', { text: p.address || 'Xem trên bản đồ' })
      ]);

      var slide = h('article', {
        class: 'slide',
        'data-index': i,
        'aria-roledescription': 'slide',
        'aria-label': (i + 1) + ' trên ' + n + ': ' + p.name
      }, [
        photo,
        h('div', { class: 'info' }, [
          p.type ? h('p', { class: 'info-type', text: p.type }) : null,
          h('h2', { class: 'info-name', text: p.name }),
          address,
          p.description ? h('p', { class: 'info-desc', text: p.description }) : null
        ])
      ]);
      track.appendChild(slide);
    });

    var seg = $('segments');
    seg.innerHTML = '';
    state.places.forEach(function (p, i) {
      seg.appendChild(h('button', {
        class: 'segment',
        type: 'button',
        'aria-label': 'Chỗ ' + (i + 1) + ': ' + p.name,
        onclick: function () { goTo(i); }
      }));
    });

    $('topTitle').textContent = CFG.TITLE;
    updateRankUI(null);
    updatePosition();
  }

  function stepImage(p, i, dir) {
    var count = p.images.length;
    var cur = state.imgIndex[p.id] || 0;
    var next = (cur + dir + count) % count;
    state.imgIndex[p.id] = next;
    var slide = $('track').children[i];
    var photo = slide.querySelector('.photo');
    photo.classList.remove('is-broken');
    slide.querySelector('.photo-img').src = p.images[next];
    slide.querySelector('.photo-fill').src = p.images[next];
    slide.querySelector('.photo-count').textContent = (next + 1) + '/' + count;
  }

  function updateRankUI(popId) {
    var n = state.places.length;
    var slides = $('track').children;
    var segs = $('segments').children;

    state.places.forEach(function (p, i) {
      var r = state.ranks[p.id];
      var badge = slides[i] && slides[i].querySelector('.rank-badge');
      if (badge) {
        badge.hidden = !r;
        badge.textContent = r || '';
        if (popId === p.id && r && !REDUCED) {
          badge.classList.remove('is-pop');
          void badge.offsetWidth;
          badge.classList.add('is-pop');
        }
      }
      if (segs[i]) segs[i].classList.toggle('is-ranked', !!r);
    });

    $('countText').textContent = 'Đã xếp ' + rankedCount() + '/' + n;
    updateRankButton();
  }

  function updateRankButton() {
    var p = current();
    if (!p) return;
    var r = state.ranks[p.id];
    var btn = $('rankBtn');
    btn.classList.toggle('is-ranked', !!r);
    $('rankBtnMain').textContent = r ? 'Hạng ' + r : 'Chọn thứ hạng';
    $('rankBtnSub').hidden = !r;
    btn.setAttribute('aria-label', r ? ('Đang xếp hạng ' + r + ', bấm để đổi') : ('Chọn thứ hạng cho ' + p.name));
  }

  function updatePosition() {
    var n = state.places.length;
    var segs = $('segments').children;
    Array.prototype.forEach.call(segs, function (s, i) {
      s.classList.toggle('is-current', i === state.index);
      if (i === state.index) s.setAttribute('aria-current', 'true');
      else s.removeAttribute('aria-current');
    });
    $('posText').textContent = 'Chỗ ' + (state.index + 1) + ' trên ' + n;
    $('prevBtn').disabled = state.index <= 0;
    $('nextBtn').disabled = state.index >= n - 1;
    updateRankButton();
  }

  /* ================= Lướt qua lại ================= */

  var targetTimer = null;
  function goTo(i, instant) {
    var n = state.places.length;
    i = Math.max(0, Math.min(n - 1, i));
    var track = $('track');
    var smooth = !(instant || REDUCED);
    // Trong lúc đang trượt tới chỗ i thì không cập nhật vị trí theo các chỗ đi ngang qua
    state.target = smooth ? i : null;
    clearTimeout(targetTimer);
    if (smooth) targetTimer = setTimeout(function () { state.target = null; onTrackScroll(); }, 900);
    track.scrollTo({ left: i * track.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
    if (state.index !== i) { state.index = i; updatePosition(); }
  }

  function onTrackScroll() {
    var track = $('track');
    var w = track.clientWidth || 1;
    var i = Math.round(track.scrollLeft / w);
    i = Math.max(0, Math.min(state.places.length - 1, i));
    if (state.target !== null && state.target !== undefined) {
      if (i !== state.target) return;
      state.target = null;
    }
    if (i !== state.index) { state.index = i; updatePosition(); }
  }

  /* ================= Bảng trượt ================= */

  function openSheet(id) {
    closeSheet(true);
    $('toast').classList.remove('is-on');
    state.lastFocus = document.activeElement;
    state.openSheet = id;
    $('backdrop').hidden = false;
    var s = $(id);
    s.hidden = false;
    s.scrollTop = 0;
    var first = s.querySelector('button');
    if (first) setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }, 50);
  }

  function closeSheet(silent) {
    if (!state.openSheet) return;
    $(state.openSheet).hidden = true;
    $('backdrop').hidden = true;
    state.openSheet = null;
    if (!silent && state.lastFocus && state.lastFocus.focus) {
      try { state.lastFocus.focus({ preventScroll: true }); } catch (e) { /* bỏ qua */ }
    }
  }

  /* ================= Chọn thứ hạng ================= */

  function openRankSheet(placeIndex) {
    var idx = typeof placeIndex === 'number' ? placeIndex : state.index;
    var p = state.places[idx];
    if (!p) return;
    state.sheetPlace = p;
    var n = state.places.length;
    var mine = state.ranks[p.id];
    $('rankSheetTitle').textContent = 'Xếp “' + p.name + '” thứ mấy?';

    var grid = $('rankGrid');
    grid.innerHTML = '';
    for (var r = 1; r <= n; r++) {
      (function (r) {
        var holder = holderOf(r);
        var isMine = holder && holder.id === p.id;
        var cls = 'rank-token' + (isMine ? ' is-mine' : holder ? ' is-taken' : '');
        var label = 'Hạng ' + r + (isMine ? ', đang chọn' : holder ? ', đang là ' + holder.name + ', bấm để đổi chỗ' : ', còn trống');
        var disc = h('span', { class: 'rank-token-disc' }, [
          holder && !isMine && firstImage(holder) ? h('img', { src: firstImage(holder), alt: '', loading: 'lazy' }) : null,
          h('span', { text: String(r) })
        ]);
        grid.appendChild(h('button', { class: cls, type: 'button', 'aria-label': label, onclick: function () { chooseRank(r); } }, [
          disc,
          h('span', { class: 'rank-token-cap', text: isMine ? 'Đang chọn' : holder ? holder.name : '' })
        ]));
      })(r);
    }
    $('clearRankBtn').hidden = !mine;
    openSheet('rankSheet');
  }

  function chooseRank(r) {
    var p = state.sheetPlace || current();
    var n = state.places.length;
    var old = state.ranks[p.id];
    var holder = holderOf(r);

    if (holder && holder.id === p.id) { closeSheet(); return; }

    state.ranks[p.id] = r;
    var msg = 'Đã xếp “' + p.name + '” thứ ' + r;
    if (holder) {
      if (old) {
        state.ranks[holder.id] = old;
        msg = 'Đã đổi chỗ: “' + holder.name + '” sang thứ ' + old;
      } else {
        delete state.ranks[holder.id];
        msg = '“' + holder.name + '” chuyển về chưa xếp hạng';
      }
    }

    saveDraft();
    updateRankUI(p.id);
    closeSheet();

    if (rankedCount() === n) {
      toast('Xếp xong hết rồi, bấm Lưu hết nha');
      var sb = $('saveBtn');
      sb.classList.remove('is-ready'); void sb.offsetWidth; sb.classList.add('is-ready');
    } else {
      toast(msg);
      // Vừa xếp một chỗ mới thì tự chuyển sang chỗ kế tiếp
      var at = state.places.indexOf(p);
      if (!old && !holder && at === state.index && at < n - 1) {
        setTimeout(function () { if (state.index === at && !state.openSheet) goTo(at + 1); }, 420);
      }
    }
  }

  function clearRank() {
    var p = state.sheetPlace || current();
    if (!p) return;
    delete state.ranks[p.id];
    saveDraft();
    updateRankUI(null);
    closeSheet();
    toast('Đã bỏ xếp hạng “' + p.name + '”');
  }

  /* ================= Lưu ================= */

  function onSaveClick() {
    var pending = state.places.filter(function (p) { return !state.ranks[p.id]; });
    if (!pending.length) { doSave(); return; }

    var n = state.places.length;
    $('confirmTitle').textContent = pending.length === n
      ? 'Chưa xếp chỗ nào cả'
      : 'Còn ' + pending.length + ' chỗ chưa xếp hạng';
    $('confirmNote').textContent = 'Chạm vào một chỗ để quay lại xếp, hoặc bỏ qua và lưu luôn.';

    var list = $('pendingList');
    list.innerHTML = '';
    pending.forEach(function (p) {
      var idx = state.places.indexOf(p);
      list.appendChild(h('li', null, [
        h('button', {
          class: 'pending-item', type: 'button',
          onclick: function () { closeSheet(true); goTo(idx); setTimeout(function () { openRankSheet(idx); }, REDUCED ? 0 : 450); }
        }, [
          thumb(p),
          h('span', { class: 'pending-item-name', text: p.name }),
          h('span', { class: 'pending-item-go', text: 'Xếp ngay' })
        ])
      ]));
    });
    openSheet('confirmSheet');
  }

  function keepRanking() {
    closeSheet(true);
    var idx = -1;
    for (var i = 0; i < state.places.length; i++) {
      if (!state.ranks[state.places[i].id]) { idx = i; break; }
    }
    if (idx >= 0) goTo(idx);
  }

  function doSave() {
    closeSheet(true);
    $('saving').hidden = false;

    var payload = {
      action: 'save',
      rankings: state.places.map(function (p) { return { id: p.id, rank: state.ranks[p.id] || null }; })
    };

    var job = DEMO
      ? wait(700).then(function () { return { ok: true }; })
      : fetchWithTimeout(API, {
          method: 'POST',
          redirect: 'follow',
          // text/plain để Google Apps Script nhận được mà không bị chặn CORS
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload)
        }, 30000).then(function (res) {
          if (!res.ok) throw new Error('Máy chủ trả về lỗi ' + res.status);
          return res.json();
        });

    job.then(function (data) {
      if (!data || !data.ok) throw new Error((data && data.error) || 'Không rõ lỗi');
      store(DRAFT_KEY, undefined);
      $('saving').hidden = true;
      renderDone();
      showScreen('done');
    }).catch(function (err) {
      $('saving').hidden = true;
      var detail = !err ? '' :
        err.name === 'AbortError' ? 'Mạng chậm quá, chưa gửi xong' :
        err.name === 'TypeError' ? 'Không kết nối được tới Google Sheet' :
        (err.message || '');
      showMessage('Chưa lưu được',
        'Thứ tự bé chọn vẫn còn nguyên trên máy. Kiểm tra mạng rồi bấm Thử lại.' + (detail ? ' (' + detail + ')' : ''),
        'Thử lại', doSave);
    });
  }

  var msgAction = null;
  function showMessage(title, text, actionLabel, action) {
    $('msgTitle').textContent = title;
    $('msgText').textContent = text;
    $('msgActionBtn').textContent = actionLabel || 'Đồng ý';
    $('msgActionBtn').hidden = !action;
    msgAction = action || null;
    openSheet('msgSheet');
  }

  /* ================= Màn cảm ơn ================= */

  function renderDone() {
    $('doneTitle').textContent = CFG.THANK_YOU;

    var ordered = state.places
      .filter(function (p) { return state.ranks[p.id]; })
      .sort(function (a, b) { return state.ranks[a.id] - state.ranks[b.id]; });
    var later = state.places.filter(function (p) { return !state.ranks[p.id]; });

    var route = $('routeList');
    route.innerHTML = '';
    $('doneSub').textContent = ordered.length ? 'Thứ tự mình sẽ đi' : 'Chưa có chỗ nào được xếp hạng';

    ordered.forEach(function (p, i) {
      route.appendChild(h('li', { class: 'route-item', style: '--i:' + i }, [
        h('span', { class: 'route-num', text: String(i + 1), 'aria-label': 'Thứ ' + (i + 1) }),
        h('div', { class: 'route-card' }, [
          thumb(p),
          h('div', { class: 'route-text' }, [
            h('p', { class: 'route-name', text: p.name }),
            p.address ? h('p', { class: 'route-addr', text: p.address }) : null
          ])
        ])
      ]));
    });

    var laterList = $('laterList');
    laterList.innerHTML = '';
    later.forEach(function (p) {
      laterList.appendChild(h('li', null, [thumb(p), h('span', { text: p.name })]));
    });
    $('laterBox').hidden = !later.length;
    $('demoNote').hidden = !DEMO;

    makeSnow();
    var sc = document.querySelector('.done-scroll');
    if (sc) sc.scrollTop = 0;
  }

  function makeSnow() {
    var box = $('snow');
    box.innerHTML = '';
    if (REDUCED) return;
    for (var i = 0; i < 34; i++) {
      var size = 2 + Math.random() * 4;
      box.appendChild(h('span', {
        class: 'flake',
        style: 'left:' + (Math.random() * 100).toFixed(1) + '%;' +
               'width:' + size.toFixed(1) + 'px;height:' + size.toFixed(1) + 'px;' +
               'opacity:' + (0.35 + Math.random() * 0.5).toFixed(2) + ';' +
               '--drift:' + Math.round(Math.random() * 60 - 30) + 'px;' +
               'animation-duration:' + (7 + Math.random() * 8).toFixed(1) + 's;' +
               'animation-delay:-' + (Math.random() * 12).toFixed(1) + 's'
      }));
    }
  }

  /* ================= Khởi động ================= */

  function bind() {
    $('startBtn').addEventListener('click', function () {
      showScreen('browse');
      requestAnimationFrame(function () { goTo(state.index, true); });
    });
    $('prevBtn').addEventListener('click', function () { goTo(state.index - 1); });
    $('nextBtn').addEventListener('click', function () { goTo(state.index + 1); });
    $('rankBtn').addEventListener('click', function () { openRankSheet(); });
    $('saveBtn').addEventListener('click', onSaveClick);
    $('clearRankBtn').addEventListener('click', clearRank);
    $('closeRankBtn').addEventListener('click', function () { closeSheet(); });
    $('skipSaveBtn').addEventListener('click', doSave);
    $('keepRankingBtn').addEventListener('click', keepRanking);
    $('msgCloseBtn').addEventListener('click', function () { closeSheet(); });
    $('msgActionBtn').addEventListener('click', function () { var a = msgAction; closeSheet(true); if (a) a(); });
    $('backdrop').addEventListener('click', function () { closeSheet(); });
    $('editAgainBtn').addEventListener('click', function () {
      showScreen('browse');
      requestAnimationFrame(function () { goTo(0, true); });
    });
    $('retryLoad').addEventListener('click', start);

    var ticking = false;
    $('track').addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () { ticking = false; onTrackScroll(); });
    }, { passive: true });

    window.addEventListener('resize', function () {
      if (!$('track').closest('.screen').hidden) goTo(state.index, true);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.openSheet) { closeSheet(); return; }
      if (state.openSheet || $('track').closest('.screen').hidden) return;
      if (e.key === 'ArrowRight') goTo(state.index + 1);
      if (e.key === 'ArrowLeft') goTo(state.index - 1);
    });
  }

  function start() {
    showScreen('loading');
    $('loadingText').textContent = 'Đang lấy danh sách địa điểm…';
    $('retryLoad').hidden = true;
    document.title = CFG.TITLE;

    fetchPlaces().then(function (list) {
      state.places = cleanPlaces(list);
      if (!state.places.length) {
        $('loadingText').textContent = 'Danh sách đang trống. Thêm địa điểm vào Google Sheet rồi tải lại trang.';
        $('retryLoad').hidden = false;
        return;
      }
      state.index = 0;
      initRanks();
      renderIntro();
      renderSlides();
      showScreen('intro');
    }).catch(function (err) {
      var detail = err && err.name === 'TypeError' ? '' : (err && err.message ? ' (' + err.message + ')' : '');
      $('loadingText').textContent = 'Chưa tải được danh sách. Kiểm tra mạng, hoặc link Apps Script trong config.js.' + detail;
      $('retryLoad').hidden = false;
    });
  }

  /* ================= Nhạc nền ================= */
  // Trình duyệt điện thoại không cho tự phát nhạc có tiếng khi chưa chạm vào trang,
  // nên: thử phát ngay khi mở, nếu bị chặn thì phát ở lần chạm đầu tiên.
  // Người xem tắt nhạc bằng nút ♪ thì không tự bật lại (nhớ cả khi mở lại web).

  var MUSIC_OFF_KEY = 'didautruoc:music-off';

  function initMusic() {
    var bgm = $('bgm');
    var btn = $('musicBtn');
    var src = String(CFG.MUSIC_URL || '').trim();
    if (!bgm || !btn || !src) return;

    bgm.src = src;
    bgm.loop = true;
    btn.hidden = false;

    function userOff() {
      try { return localStorage.getItem(MUSIC_OFF_KEY) === '1'; } catch (e) { return false; }
    }
    function setUserOff(off) {
      try {
        if (off) localStorage.setItem(MUSIC_OFF_KEY, '1');
        else localStorage.removeItem(MUSIC_OFF_KEY);
      } catch (e) {}
    }
    function play() {
      if (userOff() || !bgm.paused) return;
      var p = bgm.play();
      if (p && p.catch) p.catch(function () {}); // bị chặn: chờ lần chạm sau
    }
    function sync() {
      var on = !bgm.paused;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.setAttribute('aria-label', on ? 'Tắt nhạc' : 'Bật nhạc');
    }

    bgm.addEventListener('play', sync);
    bgm.addEventListener('pause', sync);

    // Mỗi lần chạm/bấm: nếu nhạc đang dừng (do bị chặn, hoặc do chuyển app) thì phát tiếp
    function onGesture(e) {
      if (e.target && e.target.closest && e.target.closest('#musicBtn')) return;
      play();
    }
    ['pointerup', 'touchend', 'click', 'keydown'].forEach(function (type) {
      document.addEventListener(type, onGesture, true);
    });

    btn.addEventListener('click', function () {
      if (bgm.paused) { setUserOff(false); play(); }
      else { setUserOff(true); bgm.pause(); }
    });

    // Ra khỏi web (khoá máy, chuyển app) thì dừng; quay lại thì phát tiếp
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (!bgm.paused) { bgm.pause(); bgm.dataset.resume = '1'; } }
      else if (bgm.dataset.resume) { delete bgm.dataset.resume; play(); }
    });

    sync();
    play();
  }

  bind();
  initMusic();
  start();
})();
