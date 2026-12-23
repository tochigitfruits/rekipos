// 画面の切り替えと操作
(function () {
  var C = window.APP_CONFIG, DB = window.DB, S = window.Store, R = window.R;
  var view = document.getElementById('view');
  var eraBar = document.getElementById('era-bar');
  var backBtn = document.getElementById('btn-back');
  var scrollMemo = {};
  var currentRoute = '';

  document.querySelectorAll('[data-app-name]').forEach(function (el) { el.textContent = C.APP_NAME; });

  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('is-on');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('is-on'); }, 1800);
  }

  // ---------- 時代の帯 ----------
  function renderEraBar(active) {
    var h = '<button class="era-chip' + (active === 'recommend' ? ' is-active' : '') + '" data-era="recommend">おすすめ</button>';
    DB.eras.forEach(function (e) {
      h += '<button class="era-chip' + (active === e.id ? ' is-active' : '') + '" data-era="' + e.id + '">' + R.esc(e.short || e.name) + '</button>';
    });
    eraBar.innerHTML = h;
    var act = eraBar.querySelector('.is-active');
    if (act && act.scrollIntoView) act.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  // ---------- 疑似乱数（日ごとに並びが変わる） ----------
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }
  function dayKey() { var d = new Date(); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); }

  // ---------- 各画面 ----------
  function viewEra(eraId) {
    var e = DB.eraById[eraId];
    if (!e) return viewRecommend();
    S.markViewed(eraId);
    var list = DB.byEra[eraId] || [];
    var h = '<section class="era-intro"><div class="era-years">' + R.esc(e.years) + '</div><h2>' + R.esc(e.name) + '</h2><p>' + R.esc(e.summary || '') + '</p></section>';
    if (DB.digests[eraId] && DB.digests[eraId].length) h += R.digest(e, DB.digests[eraId]);
    if (!list.length) return h + '<div class="empty"><strong>この時代の投稿は準備中です</strong>書き上がりしだい、順に流れるようになります。</div>';
    var lastSep = '';
    var pendingQuiz = [];
    list.forEach(function (t, i) {
      var sep = t.sepLabel || t.yearLabel;
      if (sep && sep !== lastSep && (t.year !== (list[i - 1] || {}).year)) { h += '<div class="year-sep">' + R.esc(sep) + '</div>'; lastSep = sep; }
      h += R.mainPost(t);
      if (t.style === 2) h += '<div class="inline-replies">' + R.replyList(t, 3) + '</div>';
      (t.quotes || []).forEach(function (q) { h += R.quotePost(t, q); });
      // 1つ前の出来事のクイズを、次の出来事のあとに流す
      if (pendingQuiz.length) h += R.quizCard(pendingQuiz.shift());
      if (t.quiz) pendingQuiz.push(t);
    });
    pendingQuiz.forEach(function (t) { h += R.quizCard(t); });
    return h;
  }

  function viewRecommend() {
    var h = '';
    var due = S.dueReviews().filter(function (d) { return DB.threads[d.threadId] && DB.threads[d.threadId].quiz; });
    if (due.length) {
      h += '<div class="thread-subhead">復習の時間（いいねした出来事から）</div>';
      due.slice(0, 5).forEach(function (d) {
        var t = DB.threads[d.threadId];
        h += R.quizCard(t, { stage: d.stage, key: t.id + ':rev' + d.stage, label: 'いいねした出来事の復習（' + (d.stage + 1) + '回目）' });
      });
    }
    var viewedEras = Object.keys(S.viewed).filter(function (k) { return DB.eraById[k]; });
    var pool = [];
    var follows = S.follows;
    var src = viewedEras.length ? viewedEras : DB.eras.map(function (e) { return e.id; });
    src.forEach(function (eid) { pool = pool.concat(DB.byEra[eid] || []); });
    if (!pool.length) return h + '<div class="empty"><strong>投稿を準備中です</strong></div>';
    var dk = dayKey();
    var scored = pool.map(function (t) {
      var s = hash(dk + t.id);
      var accs = [t.post.by].concat((t.replies || []).map(function (r) { return r.by; }));
      if (accs.some(function (a) { return follows[a]; })) s += 0.8;
      if (S.isLiked(t.id)) s -= 0.4;
      s += (t.importance || 1) * 0.08;
      return { t: t, s: s };
    }).sort(function (a, b) { return b.s - a.s; }).slice(0, 30);
    if (!viewedEras.length) {
      h += '<div class="section-head"><h2>おすすめ</h2><p>上の帯から時代を選んで眺めると、見た時代の投稿と復習のクイズがここに混ざって流れます。</p></div>';
    } else {
      h += '<div class="section-head"><h2>おすすめ</h2><p>見た時代：' + viewedEras.map(function (k) { return R.esc(DB.eraById[k].short || DB.eraById[k].name); }).join('・') + '</p></div>';
    }
    scored.forEach(function (x, i) {
      h += R.mainPost(x.t);
      if (i % 4 === 3) {
        var cand = scored[(i + 7) % scored.length].t;
        if (cand.quiz) h += R.quizCard(cand);
      }
    });
    return h;
  }

  function viewThread(id) {
    var t = DB.threads[id];
    if (!t) return '<div class="empty"><strong>投稿が見つかりません</strong></div>';
    var era = DB.eraById[t.era];
    var h = '<div class="thread-subhead">' + R.esc(era ? era.name : '') + '・' + R.esc(t.title) + '</div>';
    h += R.mainPost(t, { focus: true });
    h += R.replyList(t, t.style === 2 ? 3 : 99);
    if (t.quotes && t.quotes.length) {
      h += '<div class="thread-subhead">この出来事が引用している投稿</div>';
      t.quotes.forEach(function (q) { h += R.quotePost(t, q); });
    }
    var qb = DB.quotedBy[id] || [];
    if (qb.length) {
      h += '<div class="thread-subhead">この出来事を引用した後の時代の投稿（つながり）</div>';
      qb.forEach(function (x) { var ft = DB.threads[x.from]; if (ft) h += R.quotePost(ft, x.quote); });
    }
    if (t.quiz) { h += '<div class="thread-subhead">クイズ</div>' + R.quizCard(t); }
    return h;
  }

  function viewQuiz(id, stage) {
    var t = DB.threads[id];
    if (!t || !t.quiz) return '<div class="empty"><strong>クイズが見つかりません</strong></div>';
    return R.quizDetail(t, stage);
  }

  function viewTag(tag) {
    var ids = (DB.tags[tag] || []).slice();
    var eraIdx = {}; DB.eras.forEach(function (e, i) { eraIdx[e.id] = i; });
    ids.sort(function (a, b) {
      var x = DB.threads[a], y = DB.threads[b];
      return (eraIdx[x.era] - eraIdx[y.era]) || (x.year - y.year);
    });
    var h = '<div class="section-head"><h2>#' + R.esc(tag) + '</h2><p>' + ids.length + '件の出来事（時代をまたいで年代順）</p></div>';
    var last = '';
    ids.forEach(function (id) {
      var t = DB.threads[id];
      if (t.era !== last) { h += '<div class="year-sep">' + R.esc(DB.eraById[t.era].name) + '</div>'; last = t.era; }
      h += R.mainPost(t);
    });
    if (!ids.length) h += '<div class="empty">このタグの投稿はまだありません。</div>';
    return h;
  }

  function lifeLabel(a) {
    if (!a.bornLabel && !a.diedLabel) return '';
    return (a.bornLabel || '生年不詳') + '〜' + (a.diedLabel || '没年不詳');
  }

  function viewPerson(id) {
    var a = DB.accounts[id];
    if (!a) return '<div class="empty"><strong>アカウントが見つかりません</strong></div>';
    var following = S.isFollowing(id);
    var h = '<section class="profile"><div class="profile-top">' + R.avatar(a) +
      (a.type === 'person' || a.type === 'official' || a.type === 'commentator'
        ? '<button class="btn ' + (following ? 'ghost' : 'primary') + '" data-follow="' + R.esc(id) + '">' + (following ? 'フォロー中' : 'フォローする') + '</button>' : '') +
      '</div><h2>' + R.esc(a.name) + R.mark(a.type) + '</h2><div class="handle">@' + R.esc(a.handle) + '・' + R.esc((R.MARK[a.type] || {}).label || '') + '</div>';
    var life = lifeLabel(a);
    if (life) h += '<div class="life">' + R.esc(life) + '</div>';
    if (a.bio) h += '<p class="bio">' + R.esc(a.bio) + '</p>';
    if (a.deeds && a.deeds.length) {
      h += '<div style="font-weight:700;font-size:.88rem;margin-top:8px">したこと</div><ul>';
      a.deeds.forEach(function (d) { h += '<li>' + R.esc(d) + '</li>'; });
      h += '</ul>';
    }
    if (a.type === 'person') h += '<p style="font-size:.76rem;color:var(--faint);margin-top:10px">このアカウントの投稿は、史料に残る行動や言葉をもとにした創作です。</p>';
    if (a.type === 'commoner') h += '<p style="font-size:.76rem;color:var(--faint);margin-top:10px">架空の人物のアカウントです。</p>';
    var pp = DB.portraitFor(a);
    if (pp) h += '<p style="font-size:.72rem;color:var(--faint)">アイコン：' + R.esc(pp.title) + '（' + R.esc(pp.license) + '）</p>';
    h += '</section>';
    var ids = (DB.accountThreads[id] || []).slice();
    var eraIdx = {}; DB.eras.forEach(function (e, i) { eraIdx[e.id] = i; });
    ids.sort(function (x, y) { var a1 = DB.threads[x], b1 = DB.threads[y]; return (eraIdx[a1.era] - eraIdx[b1.era]) || (a1.year - b1.year); });
    h += '<div class="thread-subhead">関連する投稿（' + ids.length + '件）</div>';
    ids.forEach(function (tid) { h += R.mainPost(DB.threads[tid]); });
    return h;
  }

  function trendEra() {
    var e = S.ui.era;
    if (DB.eraById[e]) return e;
    var v = Object.keys(S.viewed).sort(function (a, b) { return S.viewed[b] - S.viewed[a]; })[0];
    return v && DB.eraById[v] ? v : DB.eras[0].id;
  }

  function viewTrend() {
    var eid = trendEra();
    var e = DB.eraById[eid];
    var score = {};
    (DB.byEra[eid] || []).forEach(function (t) {
      var w = t.importance || 1;
      var seen = {};
      (t.tags || []).concat(DB.tagsInText(t.post.text)).forEach(function (g) {
        if (seen[g]) return; seen[g] = 1;
        score[g] = (score[g] || 0) + w + ((DB.tags[g] || []).length > 1 ? 0.5 : 0);
      });
    });
    var tags = Object.keys(score).sort(function (a, b) { return score[b] - score[a]; }).slice(0, 25);
    var h = '<div class="section-head"><h2>トレンド：' + R.esc(e.name) + '</h2><p>この時代の重要な用語。上の帯で時代を切り替えられます。</p></div>';
    if (!tags.length) return h + '<div class="empty">この時代の投稿は準備中です。</div>';
    tags.forEach(function (g, i) {
      var n = (DB.tags[g] || []).length;
      h += '<a class="list-row" href="#/tag/' + encodeURIComponent(g) + '" style="color:inherit;text-decoration:none"><span class="rank">' + (i + 1) + '</span><span class="main"><span class="title">#' + R.esc(g) + '</span><br><span class="sub">' + n + '件の出来事' + (n > 1 ? '（時代をまたぐものを含む）' : '') + '</span></span><span class="chev">›</span></a>';
    });
    return h;
  }

  function viewLikes() {
    var ids = Object.keys(S.likes).filter(function (id) { return DB.threads[id]; })
      .sort(function (a, b) { return S.likes[b] - S.likes[a]; });
    var h = '<div class="section-head"><h2>いいね欄</h2><p>いいねした出来事は、翌日・3日後・7日後に「おすすめ」へ復習クイズが流れます。</p></div>';
    if (!ids.length) return h + '<div class="empty"><strong>まだいいねがありません</strong>覚えたい出来事にハートを付けてください。</div>';
    var days = C.REVIEW_DAYS;
    ids.forEach(function (id) {
      var done = S.review[id] || 0;
      h += '<div class="year-sep">復習 ' + done + '/' + days.length + (done >= days.length ? '（完了）' : '') + '</div>';
      h += R.mainPost(DB.threads[id]);
    });
    return h;
  }

  function viewPeople() {
    var people = Object.keys(DB.accounts).map(function (k) { return DB.accounts[k]; })
      .filter(function (a) { return a.type === 'person' && (DB.accountThreads[a.id] || []).length; });
    var eraIdx = {}; DB.eras.forEach(function (e, i) { eraIdx[e.id] = i; });
    function firstEra(a) { var ids = DB.accountThreads[a.id] || []; var m = 99; ids.forEach(function (id) { m = Math.min(m, eraIdx[DB.threads[id].era]); }); return m; }
    people.sort(function (a, b) { return (firstEra(a) - firstEra(b)) || ((a.born || 0) - (b.born || 0)); });
    var h = '<div class="section-head"><h2>人物</h2><p>フォローした人物の投稿は「おすすめ」に出やすくなります。</p></div>';
    var fol = people.filter(function (a) { return S.isFollowing(a.id); });
    function row(a) {
      return '<a class="list-row" href="#/p/' + encodeURIComponent(a.id) + '" style="color:inherit;text-decoration:none">' + R.avatar(a).replace(/<a /, '<span ').replace(/<\/a>$/, '</span>') +
        '<span class="main"><span class="title">' + R.esc(a.name) + '</span> ' + R.mark(a.type) + '<br><span class="sub">' + R.esc(lifeLabel(a)) + '</span></span><span class="chev">›</span></a>';
    }
    if (fol.length) { h += '<div class="thread-subhead">フォロー中</div>'; fol.forEach(function (a) { h += row(a); }); }
    var last = -1;
    people.forEach(function (a) {
      var fe = firstEra(a);
      if (fe !== last) { h += '<div class="year-sep">' + R.esc(DB.eras[fe] ? DB.eras[fe].name : '') + '</div>'; last = fe; }
      h += row(a);
    });
    if (!people.length) h += '<div class="empty">人物のアカウントは準備中です。</div>';
    return h;
  }

  function viewAbout() {
    var h = '<div class="about"><h2>' + R.esc(C.APP_NAME) + 'について</h2>' +
      '<p>' + R.esc(C.APP_NAME) + 'は、タイムラインを眺める感覚で、日本史の出来事と出来事どうしのつながりを覚える学習アプリです。高校の日本史探究の範囲（旧石器時代から現代まで）を扱います。</p>' +
      '<h3>投稿は創作です</h3><p>投稿・返信・引用はすべて、史実をもとにした創作です。歴史上の人物の投稿は、史料に残る行動や言葉を今の言葉に直したもので、本人が書いた文章ではありません。事実と違うことは言わせていません。一般人のアカウントと名前は架空です。各投稿の「史実メモ」に、史実の要点・創作の部分・出典をまとめています。</p>' +
      '<p>戦後の実在の人物と存命の人物のアカウントはありません。その時代は公式・新聞・一般人・解説者の投稿で構成しています。</p>' +
      '<h3>アカウントの印</h3><div class="legend">';
    ['person', 'official', 'commoner', 'commentator', 'quiz'].forEach(function (k) { h += '<div>' + R.mark(k) + R.esc(R.MARK[k].label) + '</div>'; });
    h += '</div><h3>表示について</h3><ul>' +
      '<li><span class="status-pill pending">確認中</span>…年号・人名・因果関係を複数の資料でまだ確かめ終えていない投稿</li>' +
      '<li><span class="status-pill disputed">諸説あり</span>…学説が分かれる点を含む投稿</li>' +
      '<li><span class="badge-image">イメージ</span>…内容をイメージした絵で、実物の資料ではありません。実物の画像には出典とライセンスを表示しています。</li></ul>' +
      '<h3>記録</h3><p>いいね・フォロー・回答の記録は、この端末の中だけに保存されます。</p>' +
      '<p><button class="btn ghost" id="btn-reset">記録をすべて消す</button></p>' +
      '<p style="color:var(--faint);font-size:.8rem">収録：' + DB.threadCount() + 'スレッド／版 ' + R.esc(C.VERSION) + '</p></div>';
    return h;
  }

  // ---------- 振り分け ----------
  function setTab(name) {
    document.querySelectorAll('.tab').forEach(function (b) { b.classList.toggle('is-active', b.dataset.tab === name); });
  }
  function route() {
    if (!DB.ready) return;
    scrollMemo[currentRoute] = window.scrollY;
    var hash = location.hash || '#/home/' + (S.ui.era || 'recommend');
    var parts = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    var html = '', tab = '', showEra = false, isSub = false;
    switch (parts[0]) {
      case 'home':
        var era = parts[1] || 'recommend';
        S.setEra(era);
        showEra = true; tab = 'home';
        html = era === 'recommend' ? viewRecommend() : viewEra(era);
        renderEraBar(era);
        break;
      case 't': html = viewThread(parts[1]); isSub = true; break;
      case 'q': html = viewQuiz(parts[1], parts[2] != null ? Number(parts[2]) : null); isSub = true; break;
      case 'tag': html = viewTag(parts.slice(1).join('/')); isSub = true; break;
      case 'p': html = viewPerson(parts[1]); isSub = true; break;
      case 'trend': tab = 'trend'; showEra = true; html = viewTrend(); renderEraBar(trendEra()); break;
      case 'likes': tab = 'likes'; html = viewLikes(); break;
      case 'people': tab = 'people'; html = viewPeople(); break;
      case 'about': html = viewAbout(); isSub = true; break;
      default: location.hash = '#/home/recommend'; return;
    }
    view.innerHTML = html;
    eraBar.hidden = !showEra;
    backBtn.hidden = !isSub;
    document.getElementById('btn-about').hidden = isSub;
    setTab(tab);
    currentRoute = hash;
    window.scrollTo(0, scrollMemo[hash] || 0);
  }

  // ---------- 操作 ----------
  function openSheet(html) {
    document.getElementById('sheet-body').innerHTML = html;
    document.getElementById('sheet').hidden = false;
    document.getElementById('sheet-backdrop').hidden = false;
  }
  function closeSheet() {
    document.getElementById('sheet').hidden = true;
    document.getElementById('sheet-backdrop').hidden = true;
  }
  document.getElementById('sheet-backdrop').addEventListener('click', closeSheet);
  document.getElementById('sheet').addEventListener('click', function (ev) { if (ev.target.classList.contains('sheet-handle')) closeSheet(); });
  backBtn.addEventListener('click', function () { if (history.length > 1) history.back(); else location.hash = '#/home/recommend'; });
  document.getElementById('btn-about').addEventListener('click', function () { location.hash = '#/about'; });

  document.addEventListener('click', function (ev) {
    var mb = ev.target.closest('[data-more]');
    if (mb) {
      var box = mb.previousElementSibling;
      if (box && box.classList.contains('more-replies')) { box.hidden = false; mb.remove(); }
      return;
    }
    var el = ev.target.closest('[data-era],[data-like],[data-memo],[data-poll],[data-quiz],[data-reveal],[data-follow],[data-tab],#btn-reset');
    if (el) {
      if (el.dataset.era) { location.hash = (currentRoute.indexOf('#/trend') === 0 ? '#/trend/' : '#/home/') + el.dataset.era; if (currentRoute.indexOf('#/trend') === 0) { S.setEra(el.dataset.era); route(); } return; }
      if (el.dataset.tab) {
        var tb = el.dataset.tab;
        location.hash = tb === 'home' ? '#/home/' + (S.ui.era || 'recommend') : '#/' + tb;
        return;
      }
      if (el.dataset.like) {
        var on = S.toggleLike(el.dataset.like);
        el.classList.toggle('is-on', on); el.setAttribute('aria-pressed', on);
        toast(on ? 'いいね欄に入れました。翌日から復習クイズが流れます' : 'いいねを外しました');
        return;
      }
      if (el.dataset.memo) { openSheet(R.memoSheet(DB.threads[el.dataset.memo])); return; }
      if (el.dataset.poll) {
        var key = el.dataset.poll, idx = Number(el.dataset.idx);
        S.setPoll(key, idx);
        var tid = key.split(':')[0], t = DB.threads[tid];
        var poll = key.slice(-5) === ':poll' ? t.post.poll : t.replies[Number(key.split(':r')[1])].poll;
        var box = el.closest('.poll'); box.outerHTML = R.pollHtml(key, poll);
        return;
      }
      if (el.dataset.quiz) {
        var qt = DB.threads[el.dataset.quiz], pick = Number(el.dataset.idx);
        var stage = el.dataset.stage != null ? Number(el.dataset.stage) : null;
        var qkey = stage == null ? qt.id + ':quiz' : qt.id + ':rev' + stage;
        S.setQuiz(qkey, pick, pick === qt.quiz.answer);
        if (stage != null) S.completeReview(qt.id, stage);
        else if (S.quiz[qt.id + ':quiz']) { /* 通常のクイズ */ }
        view.innerHTML = viewQuiz(qt.id, stage);
        return;
      }
      if (el.dataset.reveal) {
        var rt = DB.threads[el.dataset.reveal];
        var st = currentRoute.split('/')[3];
        var rk = st != null ? rt.id + ':rev' + st : rt.id + ':quiz';
        S.setQuiz(rk, -1, false);
        if (st != null) S.completeReview(rt.id, Number(st));
        view.innerHTML = viewQuiz(rt.id, st != null ? Number(st) : null);
        return;
      }
      if (el.dataset.follow) {
        var f = S.toggleFollow(el.dataset.follow);
        toast(f ? 'フォローしました。おすすめに出やすくなります' : 'フォローを外しました');
        view.innerHTML = viewPerson(el.dataset.follow);
        return;
      }
      if (el.id === 'btn-reset') {
        if (confirm('いいね・フォロー・回答の記録をすべて消します。よろしいですか？')) {
          Object.keys(localStorage).forEach(function (k) { if (k.indexOf(C.STORAGE_PREFIX) === 0) localStorage.removeItem(k); });
          location.hash = '#/home/recommend'; location.reload();
        }
        return;
      }
    }
    if (ev.target.closest('[data-stop]')) return;
    var open = ev.target.closest('[data-open]');
    if (open) location.hash = open.dataset.open;
  });

  window.addEventListener('hashchange', function () { closeSheet(); route(); });

  view.innerHTML = '<div class="loading">読み込み中…</div>';
  DB.load().then(route).catch(function (e) {
    view.innerHTML = '<div class="empty"><strong>読み込めませんでした</strong>通信の状態を確かめて、もう一度開いてください。<br><small>' + R.esc(e.message) + '</small></div>';
  });

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
