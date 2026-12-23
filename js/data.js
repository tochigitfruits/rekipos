// データ（JSON）の読み込みと索引づくり
(function () {
  var DB = {
    eras: [], eraById: {}, accounts: {}, threads: {}, byEra: {}, tags: {}, quotedBy: {},
    accountThreads: {}, digests: {}, images: {}, genImages: {}, ready: false
  };

  function getJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.json();
    });
  }
  function soft(url, def) { return getJSON(url).catch(function () { return def; }); }

  function addTag(tag, threadId) {
    if (!tag) return;
    (DB.tags[tag] = DB.tags[tag] || []);
    if (DB.tags[tag].indexOf(threadId) < 0) DB.tags[tag].push(threadId);
  }
  function addAcc(accId, threadId) {
    if (!accId) return;
    (DB.accountThreads[accId] = DB.accountThreads[accId] || []);
    if (DB.accountThreads[accId].indexOf(threadId) < 0) DB.accountThreads[accId].push(threadId);
  }
  var TAG_RE = /#([^\s#、。，．！？!?「」『』（）()【】・…]+)/g;
  function tagsInText(text) {
    var out = [], m; TAG_RE.lastIndex = 0;
    while ((m = TAG_RE.exec(text || ''))) out.push(m[1]);
    return out;
  }

  DB.load = function () {
    return Promise.all([
      getJSON('data/eras.json'),
      getJSON('data/accounts/common.json'),
      soft('data/images.json', {}),
      soft('data/genimages.json', {})
    ]).then(function (res) {
      DB.eras = res[0].eras;
      res[1].accounts.forEach(function (a) { DB.accounts[a.id] = a; });
      DB.images = res[2] || {};
      DB.genImages = res[3] || {};
      DB.eras.forEach(function (e) { DB.eraById[e.id] = e; DB.byEra[e.id] = []; });
      return Promise.all(DB.eras.map(function (e) {
        return soft('data/eras/' + e.id + '.json', { accounts: [], threads: [] });
      }));
    }).then(function (files) {
      files.forEach(function (f, i) {
        var era = DB.eras[i];
        DB.digests[era.id] = f.digest || [];
        (f.accounts || []).forEach(function (a) { if (!DB.accounts[a.id]) DB.accounts[a.id] = a; });
        (f.threads || []).forEach(function (t) {
          t.era = era.id;
          DB.threads[t.id] = t;
          DB.byEra[era.id].push(t);
        });
      });
      Object.keys(DB.byEra).forEach(function (k) {
        DB.byEra[k].sort(function (a, b) {
          return (a.year - b.year) || ((a.month || 0) - (b.month || 0)) || (a.order || 0) - (b.order || 0);
        });
      });
      Object.keys(DB.threads).forEach(function (id) {
        var t = DB.threads[id];
        (t.tags || []).forEach(function (g) { addTag(g, id); });
        tagsInText(t.post && t.post.text).forEach(function (g) { addTag(g, id); });
        addAcc(t.post && t.post.by, id);
        (t.replies || []).forEach(function (r) { addAcc(r.by, id); tagsInText(r.text).forEach(function (g) { addTag(g, id); }); });
        (t.quotes || []).forEach(function (q) {
          addAcc(q.by, id);
          if (q.ref) (DB.quotedBy[q.ref] = DB.quotedBy[q.ref] || []).push({ from: id, quote: q });
        });
      });
      DB.ready = true;
      return DB;
    });
  };

  DB.acc = function (id) {
    return DB.accounts[id] || { id: id, name: '（不明なアカウント）', handle: 'unknown', type: 'commoner' };
  };
  DB.eraOf = function (threadId) { var t = DB.threads[threadId]; return t && DB.eraById[t.era]; };
  DB.threadCount = function () { return Object.keys(DB.threads).length; };

  // 投稿の画像：実物の画像（出典つき）→ 生成画像（イメージ）→ なし
  DB.imageFor = function (img) {
    if (!img || !img.key) return null;
    var real = DB.images[img.key];
    if (real && real.file) return { src: real.file, real: true, credit: real, caption: img.caption || real.title };
    var gen = DB.genImages[img.key];
    if (gen && gen.file) return { src: gen.file, real: false, caption: img.caption };
    return null;
  };
  DB.portraitFor = function (acc) {
    var real = DB.images['portrait-' + acc.id];
    return real && real.file ? real : null;
  };
  DB.tagsInText = tagsInText;
  window.DB = DB;
})();
