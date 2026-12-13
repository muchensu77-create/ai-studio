(function () {
  'use strict';

  /* 脚本加载成功才隐藏待淡入的内容，加载失败时页面照常显示 */
  document.documentElement.classList.add('js');

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var desk = window.matchMedia('(min-width: 1024px)');
  var hasIO = 'IntersectionObserver' in window;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* 模糊占位：图片和视频封面加载完就撤掉底图。宽屏把视频封面换回原图 */
  $$('img[style*="--lq"]').forEach(function (i) {
    if (i.complete && i.naturalWidth) i.classList.add('ok');
    else i.addEventListener('load', function () { i.classList.add('ok'); });
  });
  var wide = window.matchMedia('(min-width: 768px)').matches;
  $$('video[style*="--lq"]').forEach(function (v) {
    if (wide && v.getAttribute('data-pf')) v.poster = v.getAttribute('data-pf');
    if (!v.poster) return;
    var im = new Image();
    im.onload = function () { v.classList.add('ok'); };
    im.src = v.poster;
  });

  function play(v) {
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
  }
  /* 预览停下时回到第 0 帧，和封面一致 */
  function rest(v) {
    v.pause();
    try { v.currentTime = 0; } catch (e) {}
  }

  /* 从详情页带 # 跳回来时直接落到那一章；字体换上后高度会变，再对一次 */
  var target = location.hash && document.getElementById(location.hash.slice(1));
  if (target && target.id !== 'top') {
    var moved = false;
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function (n) {
      window.addEventListener(n, function () { moved = true; }, { once: true, passive: true });
    });
    var land = function () { if (!moved) target.scrollIntoView({ behavior: 'instant', block: 'start' }); };
    land();
    window.addEventListener('load', land);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(land);
  }

  /* 进视口淡入 */
  var rv = $$('.rv');
  if (reduce || !hasIO) {
    rv.forEach(function (el) { el.classList.add('in'); });
  } else {
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    rv.forEach(function (el) { rio.observe(el); });
  }

  /* 自动播放的静音视频：首屏、演示录屏、触屏上的影片预览。
     iPhone 低电量模式和微信里会拦下自动播放，被拦后在下一次点按屏幕时补播 */
  var autos = [];
  var blocked = false;
  /* 手机上用 _m 小文件。不认识 <source media> 的旧内核会直接取第一个原视频，这里把原视频去掉 */
  if (!window.matchMedia('(min-width: 768px)').matches) {
    $$('video source[media]').forEach(function (s) {
      var v = s.parentNode;
      v.removeChild(s);
      if (v.currentSrc && !/_m\.mp4$/.test(v.currentSrc)) v.load();
    });
  }
  function register(v) {
    autos.push(v);
    v.addEventListener('playing', function () {
      v._ok = true;
      v.parentNode.classList.remove('is-blocked');
    });
  }
  /* 手机网慢时，滑出屏幕的视频如果还在下载就断开，带宽留给屏幕里的图和视频；滑回来再接上 */
  var narrow = !window.matchMedia('(min-width: 768px)').matches;
  function cut(v) {
    var s = v.querySelector('source');
    if (!narrow || !s || !s.getAttribute('src') || v.networkState !== 2) return;
    v._src = s.getAttribute('src');
    s.removeAttribute('src');
    v.load();
  }
  function uncut(v) {
    if (!v._src) return;
    v.querySelector('source').setAttribute('src', v._src);
    v._src = null;
    v.load();
  }
  function autoPlay(v) {
    v._in = true;
    uncut(v);
    var p = v.play();
    if (p && p.catch) p.catch(function (err) {
      if (err && err.name === 'NotAllowedError') {
        blocked = true;
        v.parentNode.classList.add('is-blocked');
      }
    });
  }
  function autoStop(v, back) {
    v._in = false;
    if (back) rest(v); else v.pause();
    cut(v);
  }
  /* 在点按里对每个还没放行的视频调用一次 play，浏览器在调用时就给这个视频放行。
     屏幕外的随即暂停，不下载，之后滚动到它时就能自动播放 */
  function unlock() {
    if (!blocked || (fd && fd.open)) return;
    autos.forEach(function (v) {
      if (v._ok) return;
      var p = v.play();
      if (!v._in) v.pause();
      if (p && p.catch) p.catch(function (err) {
        if (!err || err.name !== 'NotAllowedError') v._ok = true;
      });
    });
  }
  ['touchend', 'click'].forEach(function (n) {
    document.addEventListener(n, unlock, { capture: true, passive: true });
  });
  function inView(v) {
    var r = v.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;
  }
  /* 微信内置浏览器要等桥接就绪才放行播放 */
  function wxPlay() {
    if (fd && fd.open) return;
    autos.forEach(function (v) { if (v._in || (v._in === undefined && inView(v))) autoPlay(v); });
  }
  function wxReady() {
    if (window.WeixinJSBridge && window.WeixinJSBridge.invoke) window.WeixinJSBridge.invoke('getNetworkType', {}, wxPlay);
  }

  /* 首屏视频 */
  var hero = $('.hero-video');
  if (hero) {
    if (reduce) {
      hero.removeAttribute('autoplay');
      hero.pause();
    } else {
      hero._in = true;
      register(hero);
      if (hasIO) {
        new IntersectionObserver(function (entries) {
          entries.forEach(function (e) { if (e.isIntersecting) autoPlay(hero); else autoStop(hero); });
        }).observe(hero);
      } else {
        autoPlay(hero);
      }
    }
  }

  /* 当前章节 */
  var rail = $('.rail');
  var links = $$('.rail .link');
  var byId = {};
  links.forEach(function (a) { byId[a.hash.slice(1)] = a; });
  var current;
  function setCurrent(id) {
    if (id === current) return;
    current = id;
    links.forEach(function (a) {
      var on = a === byId[id];
      a.classList.toggle('is-current', on);
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    document.body.classList.toggle('on-dark', id === 'film');
    if (!rail || rail.scrollWidth <= rail.clientWidth + 4) return;
    var a = byId[id];
    var left = a ? a.offsetLeft - (rail.clientWidth - a.offsetWidth) / 2 : 0;
    rail.scrollTo({ left: Math.max(0, left), behavior: reduce ? 'auto' : 'smooth' });
  }
  if (hasIO) {
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) setCurrent(e.target.id);
      });
    }, { rootMargin: '-45% 0px -54% 0px' });
    $$('main .chapter').forEach(function (s) { cio.observe(s); });
    var top = $('.hero');
    if (top) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) setCurrent(null); });
      }, { rootMargin: '-45% 0px -54% 0px' }).observe(top);
    }
  }

  /* 桌面侧栏是透明底：每一行按自己背后是不是黑底章节来变色 */
  var darks = $$('.chapter--dark');
  var bits = rail ? $$('.rail-mark, .rail .link', rail) : [];
  var ticking = false;
  function paintRail() {
    ticking = false;
    var on = desk.matches;
    var boxes = on ? darks.map(function (s) { return s.getBoundingClientRect(); }) : [];
    bits.forEach(function (el) {
      var dk = false;
      if (on) {
        var r = el.getBoundingClientRect();
        var y = r.top + r.height / 2;
        dk = boxes.some(function (b) { return y >= b.top && y < b.bottom; });
      }
      el.classList.toggle('dk', dk);
    });
  }
  function queuePaint() {
    if (!ticking) { ticking = true; requestAnimationFrame(paintRail); }
  }
  if (bits.length && darks.length) {
    window.addEventListener('scroll', queuePaint, { passive: true });
    window.addEventListener('resize', queuePaint);
    paintRail();
  }

  /* 演示视频：进视口播放，出视口暂停 */
  var demos = $$('video.demo');
  if (reduce) {
    demos.forEach(function (v) { v.controls = true; });
  } else if (hasIO) {
    var dio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) autoPlay(e.target); else autoStop(e.target); });
    }, { threshold: 0.35 });
    demos.forEach(function (v) { register(v); dio.observe(v); });
  }

  /* 影片卡片 */
  var films = $$('.film');
  var previews = [];
  var quietUntil = 0;
  var fio = (!reduce && !canHover && hasIO) ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) autoPlay(e.target); else autoStop(e.target, true); });
  }, { threshold: 0.6 }) : null;

  films.forEach(function (card) {
    var btn = $('.film-btn', card);
    var v = $('video', card);
    if (!reduce && v) {
      previews.push(v);
      if (canHover) {
        btn.addEventListener('mouseenter', function () { play(v); });
        btn.addEventListener('mouseleave', function () { if (document.activeElement !== btn || !btn.matches(':focus-visible')) rest(v); });
        btn.addEventListener('focus', function () {
          if (Date.now() < quietUntil || !btn.matches(':focus-visible')) return;
          play(v);
        });
        btn.addEventListener('blur', function () { if (!btn.matches(':hover')) rest(v); });
      } else if (fio) {
        register(v);
        fio.observe(v);
      }
    }
    btn.addEventListener('click', function () { openFilm(btn.dataset); });
  });

  var fd = $('#film-dialog');
  var fv = fd && $('video', fd);
  function openFilm(d) {
    if (!fd) return;
    previews.forEach(function (v) { v._in = false; rest(v); });
    fv.poster = d.poster;
    fv.src = d.src;
    $('.fd-title', fd).textContent = d.title;
    $('.fd-meta', fd).textContent = d.meta;
    fd.showModal();
    play(fv);
  }
  /* 关弹窗时焦点会回到卡片按钮，这一下不要触发预览 */
  function hush() { quietUntil = Date.now() + 400; }
  function closeFilm() { hush(); fd.close(); }
  if (fd) {
    fd.addEventListener('cancel', hush);
    fd.addEventListener('close', function () {
      hush();
      fv.pause();
      fv.removeAttribute('src');
      fv.load();
      /* 触屏上关掉弹窗后，让观察器重新判断哪些预览在视口里 */
      if (fio) previews.forEach(function (v) { fio.unobserve(v); fio.observe(v); });
    });
    fd.addEventListener('click', function (e) { if (e.target === fd || e.target.classList.contains('dlg-stage')) closeFilm(); });
    $('.dlg-close', fd).addEventListener('click', closeFilm);
  }

  /* 大图：下方只显示作品名或图注，不显示 alt 全文 */
  var lb = $('#lightbox');
  var group = [];
  var idx = 0;
  function captionOf(a) {
    var c = a.getAttribute('data-caption');
    if (c) return c;
    var fig = a.closest('figure');
    var fc = fig && $('figcaption', fig);
    if (fc) {
      var last = fc.querySelector('span:last-child');
      return (last || fc).textContent.trim();
    }
    var box = a.closest('.entry, .card');
    var h = box && $('.entry-title', box);
    if (h) {
      var t = h.cloneNode(true);
      var sub = $('.sub', t);
      if (sub) sub.remove();
      return t.textContent.replace(/\s+/g, ' ').trim();
    }
    return '';
  }
  function show() {
    var a = group[idx];
    var img = $('img', a);
    var lbImg = $('.lb-img', lb);
    lbImg.src = a.getAttribute('href');
    lbImg.alt = a.getAttribute('data-alt') || (img ? img.alt : '');
    var cap = captionOf(a);
    var capEl = $('.lb-cap', lb);
    capEl.textContent = cap;
    capEl.hidden = !cap;
    var multi = group.length > 1;
    $('.lb-count', lb).textContent = multi ? (idx + 1) + ' / ' + group.length : '';
    $('.lb-prev', lb).hidden = !multi;
    $('.lb-next', lb).hidden = !multi;
  }
  function step(n) {
    if (group.length < 2) return;
    idx = (idx + n + group.length) % group.length;
    show();
  }
  if (lb) {
    $$('a.zoom').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var g = a.getAttribute('data-group');
        group = g ? $$('a.zoom[data-group="' + g + '"]') : [a];
        idx = group.indexOf(a);
        show();
        lb.showModal();
      });
    });
    $('.lb-prev', lb).addEventListener('click', function () { step(-1); });
    $('.lb-next', lb).addEventListener('click', function () { step(1); });
    $('.dlg-close', lb).addEventListener('click', function () { lb.close(); });
    lb.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    });
    lb.addEventListener('click', function (e) { if (e.target === lb || e.target.classList.contains('dlg-stage')) lb.close(); });
    lb.addEventListener('close', function () { $('.lb-img', lb).removeAttribute('src'); });
  }

  /* 视频都登记好之后再接微信桥接 */
  if (window.WeixinJSBridge) wxReady();
  else document.addEventListener('WeixinJSBridgeReady', wxReady, false);

  /* 对比滑块 */
  $$('.compare').forEach(function (c) {
    var r = $('input', c);
    var set = function () { c.style.setProperty('--pos', r.value + '%'); };
    r.addEventListener('input', set);
    set();
  });
})();
