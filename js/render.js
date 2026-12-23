// 画面の部品（HTML文字列）をつくる
(function () {
  var MARK = {
    person: { cls: 'mark-person', ch: '史', label: '歴史上の人物' },
    official: { cls: 'mark-official', ch: '公', label: '公式' },
    commoner: { cls: 'mark-commoner', ch: '民', label: '一般人（架空）' },
    commentator: { cls: 'mark-commentator', ch: '解', label: '解説者' },
    quiz: { cls: 'mark-quiz', ch: '問', label: 'クイズ出題' }
  };
  var ICON = {
    reply: '<svg viewBox="0 0 24 24"><path d="M4 5h16v10H9l-5 4z"/></svg>',
    quote: '<svg viewBox="0 0 24 24"><path d="M7 7h10l-3-3M17 17H7l3 3M17 7v6M7 17v-6"/></svg>',
    // ペン：押すとペン先の下に短い線を引く
    pen: '<svg viewBox="0 0 24 24" class="ico-pen"><path class="pen-body" d="M15.5 3.5l3 3L8 17l-4 1 1-4z"/><path class="pen-body" d="M13.5 5.5l3 3"/><path class="pen-line" d="M3 21.5h9"/></svg>',
    // クエスチョンマーク
    doyu: '<svg viewBox="0 0 24 24" class="ico-doyu"><path d="M8.6 8.8a3.5 3.5 0 1 1 5.2 3.1c-1.1.6-1.8 1.4-1.8 2.6v.7"/><circle cx="12" cy="19" r=".9" class="dot"/></svg>'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function richText(s) {
    return esc(s).replace(/#([^\s#、。，．！？!?「」『』（）()【】・…&<>]+)/g, function (m, tag) {
      return '<a class="tag" href="#/tag/' + encodeURIComponent(tag) + '" data-stop>#' + tag + '</a>';
    });
  }
  function mark(type) {
    var m = MARK[type] || MARK.commoner;
    return '<span class="mark ' + m.cls + '" title="' + m.label + '" aria-label="' + m.label + '">' + m.ch + '</span>';
  }
  function avatar(acc) {
    var p = window.DB.portraitFor(acc);
    var inner = p ? '<img src="' + esc(p.file) + '" alt="" loading="lazy">' : esc(acc.initial || (acc.name || '？').charAt(0));
    return '<a class="avatar t-' + esc(acc.type) + '" href="#/p/' + encodeURIComponent(acc.id) + '" data-stop aria-label="' + esc(acc.name) + 'のページ">' + inner + '</a>';
  }
  function head(acc, timeLabel) {
    return '<div class="post-head"><a class="post-name" href="#/p/' + encodeURIComponent(acc.id) + '" data-stop style="color:inherit;text-decoration:none">' +
      esc(acc.name) + '</a>' + mark(acc.type) +
      (acc.bot ? '<span class="bot-label">bot</span>' : '') +
      '<span class="post-handle">@' + esc(acc.handle) + '</span>' +
      (timeLabel ? '<span class="post-time">' + esc(timeLabel) + '</span>' : '') + '</div>';
  }
  function media(img) {
    var m = window.DB.imageFor(img);
    if (!m) return '';
    var credit = m.real
      ? '出典：' + esc(m.credit.title || '') + '（' + esc(m.credit.license || '') + '）'
      : '<span class="badge-image">イメージ</span>' + esc(m.caption || '');
    return '<figure class="post-media" style="margin:4px 0 6px"><img src="' + esc(m.src) + '" alt="' + esc(m.caption || '') + '" loading="lazy">' +
      '<figcaption class="credit">' + credit + '</figcaption></figure>';
  }
  function statusPills(t) {
    var s = '';
    if (t.status !== '確認済') s += '<span class="status-pill pending">確認中</span>';
    if (t.disputed) s += '<span class="status-pill disputed">諸説あり</span>';
    return s;
  }
  // 「勉強になるね」「どゆこと？」のボタン。key は投稿のキー（本投稿＝スレッドID、返信＝ID:r番号、引用＝ID:q番号）
  function reactBtns(key, opts) {
    opts = opts || {};
    var C = window.Counts, S = window.Store;
    var p = S.isPen(key), d = S.isDoyu(key);
    var h = '<button class="act pen' + (p ? ' is-on' : '') + '" data-pen="' + esc(key) + '" data-stop aria-pressed="' + p + '" aria-label="勉強になるね" title="勉強になるね">' +
      ICON.pen + '<span class="act-n">' + C.fmt(C.count('pen', key)) + '</span></button>';
    if (!opts.noDoyu) {
      h += '<button class="act doyu' + (d ? ' is-on' : '') + '" data-doyu="' + esc(key) + '" data-stop aria-pressed="' + d + '" aria-expanded="false" aria-label="どゆこと？" title="どゆこと？">' +
        ICON.doyu + '<span class="act-n">' + C.fmt(C.count('doyu', key)) + '</span></button>';
    }
    return h;
  }
  function actions(t, opts) {
    opts = opts || {};
    var nRep = (t.replies || []).length + (t.quiz ? 1 : 0);
    var nQ = (window.DB.quotedBy[t.id] || []).length;
    return '<div class="post-actions">' +
      '<a class="act" href="#/t/' + t.id + '" data-stop aria-label="返信">' + ICON.reply + nRep + '</a>' +
      '<span class="act" aria-label="引用">' + ICON.quote + nQ + '</span>' +
      reactBtns(t.id) +
      statusPills(t) +
      '<button class="act memo" data-memo="' + t.id + '" data-stop>史実メモ</button>' +
      '</div>';
  }
  // 「どゆこと？」で投稿の下に開く欄：先生の「要は」と史実メモ
  function doyuPanel(tid) {
    var t = window.DB.threads[tid];
    if (!t) return '';
    var yowa = (t.replies || []).filter(function (r) { return r.tone === '要は'; })[0];
    var m = t.memo || {};
    var h = '<div class="doyu-panel" data-stop>';
    if (yowa) {
      var a = window.DB.acc(yowa.by);
      h += '<div class="doyu-yowa"><span class="doyu-who">' + esc(a.name) + '</span>' + richText(yowa.text) + '</div>';
    }
    if (m.facts) h += '<div class="doyu-h">史実メモ</div><p>' + esc(m.facts) + '</p>';
    if (t.disputed) h += '<div class="doyu-h">諸説あり</div><p>' + esc(t.disputed) + '</p>';
    h += '<button class="more-btn" data-memo="' + t.id + '" data-stop>出典と創作の部分を見る</button></div>';
    return h;
  }
  function pollHtml(key, poll) {
    var picked = window.Store.polls[key];
    var done = picked != null;
    var h = '<div class="poll" data-pollkey="' + esc(key) + '">';
    if (poll.q) h += '<div class="poll-q">' + esc(poll.q) + '</div>';
    poll.options.forEach(function (o, i) {
      var cls = 'poll-opt' + (done && i === poll.answer ? ' is-answer' : '') + (done && i === picked ? ' is-picked' : '');
      h += '<button class="' + cls + '" data-poll="' + esc(key) + '" data-idx="' + i + '" data-stop' + (done ? ' disabled' : '') + '>' +
        (done && i === poll.answer ? '<span class="bar" style="width:100%"></span>' : '') +
        '<span>' + esc(o) + (done && i === poll.answer ? '　← 実際の結果' : '') + '</span></button>';
    });
    if (done) {
      h += '<div class="poll-result' + (picked === poll.answer ? '' : ' is-wrong') + '">' +
        (picked === poll.answer ? '予想どおり。' : '実際は別の結果に。') + esc(poll.explain || '') + '</div>';
    } else {
      h += '<div class="poll-meta">選ぶと実際の結果と解説が出ます</div>';
    }
    return h + '</div>';
  }

  // 出来事の投稿（スレッドの親）
  function mainPost(t, opts) {
    opts = opts || {};
    var acc = window.DB.acc(t.post.by);
    var tap = opts.focus ? '' : ' is-tappable" data-open="#/t/' + t.id;
    var h = '<article class="post' + (opts.focus ? ' is-focus' : '') + tap + '">' + avatar(acc) + '<div class="post-body">' +
      head(acc, t.yearLabel) +
      '<div class="post-text">' + richText(t.post.text) + '</div>' +
      media(t.post.image);
    if (t.post.poll) h += pollHtml(t.id + ':poll', t.post.poll);
    if (t.hosoku && t.hosoku.length) {
      h += '<aside class="hosoku"><div class="hosoku-label">みんなの補足</div>';
      t.hosoku.forEach(function (x) { h += '<p>' + esc(x) + '</p>'; });
      h += '</aside>';
    }
    h += actions(t) + '</div></article>';
    if (t.post.cont) h += contPost(acc, t.post.cont, opts.focus ? '' : '#/t/' + t.id);
    return h;
  }

  // 100字をこえる投稿の「続き」（同じアカウントの連投）
  function contPost(acc, text, open) {
    return '<article class="post is-cont' + (open ? ' is-tappable" data-open="' + open : '') + '">' + avatar(acc) + '<div class="post-body">' +
      head(acc, '') + '<div class="cont-label">続き</div><div class="post-text">' + richText(text) + '</div></div></article>';
  }

  // 返信の並び：先生の「要は」を先頭に固定
  function orderedReplies(t) {
    var rs = (t.replies || []).map(function (r, i) { return { r: r, i: i }; });
    rs.sort(function (a, b) { return ((b.r.tone === '要は') - (a.r.tone === '要は')) || (a.i - b.i); });
    return rs;
  }

  // 返信の一覧（最初の3件だけ見せ、残りはたたむ）
  function replyList(t, limit) {
    var rs = orderedReplies(t), h = '';
    rs.forEach(function (x, k) {
      if (k === limit) h += '<div class="more-replies" hidden>';
      h += replyPost(t, x.r, x.i);
    });
    if (rs.length > limit) {
      h += '</div><button class="more-btn" data-more data-stop>返信をもっと見る（' + (rs.length - limit) + '件）</button>';
    }
    return h;
  }

  function replyPost(t, r, i) {
    var acc = window.DB.acc(r.by);
    var parent = window.DB.acc(t.post.by);
    var yowa = r.tone === '要は';
    return '<article class="post is-reply' + (yowa ? ' is-yowa' : '') + '">' + avatar(acc) + '<div class="post-body">' +
      (yowa ? '<div class="pin-label">先生のまとめ（固定）</div>' : '') +
      head(acc, '') + '<div class="post-replyto">返信先：@' + esc(parent.handle) + '</div>' +
      '<div class="post-text">' + richText(r.text) + '</div>' +
      (r.poll ? pollHtml(t.id + ':r' + i, r.poll) : '') +
      '<div class="post-actions is-small">' + reactBtns(t.id + ':r' + i, { noDoyu: yowa }) + '</div>' +
      '</div></article>' + (r.cont ? contPost(acc, r.cont, '') : '');
  }

  // 時代の先頭に固定する「まとめ」
  function digest(era, items) {
    var h = '<section class="digest"><div class="digest-label">まとめ（固定）　' + esc(era.name) + 'の流れを5投稿で</div>';
    items.forEach(function (d, i) {
      var acc = window.DB.acc(d.by);
      h += '<div class="digest-item' + (d.ref ? ' is-tappable" data-open="#/t/' + esc(d.ref) : '') + '">' +
        '<span class="digest-n">' + (i + 1) + '</span>' + avatar(acc) +
        '<div class="digest-body">' + head(acc, '') + '<div class="post-text">' + richText(d.text) + '</div></div></div>';
    });
    return h + '</section>';
  }

  function quoteBox(refId) {
    var rt = window.DB.threads[refId];
    if (!rt) return '<div class="quote-box"><div class="quote-text">（引用元の投稿は準備中です）</div></div>';
    var ra = window.DB.acc(rt.post.by);
    var era = window.DB.eraById[rt.era];
    return '<a class="quote-box" href="#/t/' + rt.id + '" data-stop style="display:block;color:inherit;text-decoration:none">' +
      '<div class="quote-label"><span class="era-tag">' + esc(era ? era.name : '') + '</span>' + esc(rt.yearLabel) + '</div>' +
      head(ra, '') + '<div class="quote-text">' + esc(rt.post.text) + '</div></a>';
  }

  // 引用の投稿
  function quotePost(t, q, opts) {
    opts = opts || {};
    var acc = window.DB.acc(q.by);
    return '<article class="post is-tappable" data-open="#/t/' + t.id + '">' + avatar(acc) + '<div class="post-body">' +
      head(acc, t.yearLabel) +
      quoteBox(q.ref) + '<div class="post-text">' + richText(q.text) + '</div>' +
      '<div class="post-actions is-small">' + reactBtns(t.id + ':q' + Math.max(0, (t.quotes || []).indexOf(q))) + '</div>' +
      '</div></article>';
  }

  // クイズの投稿（タイムライン用。開くと答えがある）
  function quizCard(t, opts) {
    opts = opts || {};
    var acc = window.DB.acc('quiz');
    var key = opts.key || (t.id + ':quiz');
    var res = window.Store.quiz[key];
    var label = opts.label ? '<div class="quote-label">' + esc(opts.label) + '</div>' : '';
    return '<article class="post is-tappable" data-open="#/q/' + t.id + (opts.stage != null ? '/' + opts.stage : '') + '">' + avatar(acc) + '<div class="post-body">' +
      head(acc, '') + label +
      '<div class="post-text">' + esc(t.quiz.q) + '</div>' +
      '<div class="quiz-hint">' + (res ? (res.ok ? '正解済み' : '前回は不正解') + '・開いて確認' : '開くと選択肢と、返信欄に答えと解説があります') + '</div>' +
      '</div></article>';
  }

  // クイズの詳細（選択肢と、返信欄の答え）
  function quizDetail(t, stage) {
    var acc = window.DB.acc('quiz');
    var key = stage == null ? t.id + ':quiz' : t.id + ':rev' + stage;
    var res = window.Store.quiz[key];
    var answered = !!res;
    var h = '<article class="post is-focus">' + avatar(acc) + '<div class="post-body">' + head(acc, '') +
      (stage != null ? '<div class="quote-label">ノートの出来事の復習（' + (stage + 1) + '回目）</div>' : '') +
      '<div class="post-text">' + esc(t.quiz.q) + '</div><div class="poll">';
    t.quiz.choices.forEach(function (c, i) {
      var cls = 'poll-opt' + (answered && i === t.quiz.answer ? ' is-answer' : '') + (answered && i === res.pick ? ' is-picked' : '');
      h += '<button class="' + cls + '" data-quiz="' + t.id + '" data-idx="' + i + '"' + (stage != null ? ' data-stage="' + stage + '"' : '') + (answered ? ' disabled' : '') + '><span>' +
        String.fromCharCode(65 + i) + '　' + esc(c) + '</span></button>';
    });
    h += '</div></div></article>';
    h += '<div class="thread-subhead">返信</div>';
    if (answered) {
      h += '<article class="post is-reply">' + avatar(acc) + '<div class="post-body">' + head(acc, '') +
        '<div class="post-text"><strong>' + (res.ok ? '正解！' : '残念。') + '答えは ' + String.fromCharCode(65 + t.quiz.answer) + '「' + esc(t.quiz.choices[t.quiz.answer]) + '」</strong>\n' + richText(t.quiz.explain) + '</div></div></article>';
    } else {
      h += '<div class="empty">選ぶと、ここに答えと解説が出ます。<br><button class="btn ghost" data-reveal="' + t.id + '" style="margin-top:10px">答えだけ見る</button></div>';
    }
    h += '<div class="thread-subhead">このクイズの元になった出来事</div>' + mainPost(t);
    return h;
  }

  function memoSheet(t) {
    var m = t.memo || {};
    var era = window.DB.eraById[t.era];
    var h = '<h3>史実メモ：' + esc(t.title) + '</h3>';
    h += '<p style="color:var(--sub);font-size:.85rem">' + esc(era ? era.name : '') + '・' + esc(t.yearLabel) + '・' + esc(t.field || '') +
      '　<span class="status-pill ' + (t.status === '確認済' ? '' : 'pending') + '" style="' + (t.status === '確認済' ? 'color:var(--ok);border-color:var(--ok)' : '') + '">' + (t.status === '確認済' ? '確認済み' : '確認中') + '</span></p>';
    if (m.facts) h += '<h4>史実の要点</h4><p>' + esc(m.facts) + '</p>';
    if (t.disputed) h += '<h4>諸説あり</h4><p>' + esc(t.disputed) + '</p>';
    h += '<h4>創作の部分</h4><p>' + esc(m.creative || 'このスレッドの投稿と返信は、史実をもとにした創作です。実在の人物の投稿は、史料に残る行動や言葉を今の言葉に直したもので、本人が書いた文章ではありません。一般人のアカウントは架空です。') + '</p>';
    if (m.sources && m.sources.length) {
      h += '<h4>出典</h4><ol>';
      m.sources.forEach(function (s) {
        h += '<li>' + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.name) + '</a>' : esc(s.name)) + '</li>';
      });
      h += '</ol>';
    }
    if (m.checkedAt) h += '<p style="font-size:.78rem;color:var(--faint)">確認日：' + esc(m.checkedAt) + '</p>';
    if (t.post.image && window.DB.imageFor(t.post.image)) {
      var im = window.DB.imageFor(t.post.image);
      h += '<h4>画像</h4><p style="font-size:.85rem">' + (im.real
        ? esc(im.credit.title) + '／' + esc(im.credit.author || '作者不詳') + '／' + esc(im.credit.license) + (im.credit.source ? '／<a href="' + esc(im.credit.source) + '" target="_blank" rel="noopener">所蔵・出典ページ</a>' : '')
        : '絵は内容をイメージしたもので、実物の資料ではありません。') + '</p>';
    }
    if (t.status !== '確認済') h += '<div class="note">「確認中」は、年号・人名・因果関係を複数の資料でまだ確かめ終えていない投稿です。</div>';
    return h;
  }

  window.R = {
    esc: esc, richText: richText, mark: mark, MARK: MARK, avatar: avatar, head: head,
    mainPost: mainPost, replyPost: replyPost, quotePost: quotePost, quoteBox: quoteBox,
    quizCard: quizCard, quizDetail: quizDetail, memoSheet: memoSheet, pollHtml: pollHtml,
    replyList: replyList, digest: digest, reactBtns: reactBtns, doyuPanel: doyuPanel
  };
})();
