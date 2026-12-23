// 投稿の数字（勉強になるね／どゆこと？）を決める。計算はこのファイルの count() だけで行う
(function () {
  var DAY = 86400000;
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) / 4294967295;
  }
  // 重要度（importance 1〜4）→ペンの数の幅
  var PEN = { 4: [18000, 160000], 3: [2100, 9800], 2: [170, 980], 1: [13, 97] };
  // ややこしさ（difficulty 1〜5）→？の数の幅。ペンより1桁小さい目盛り
  var DOYU = { 5: [11000, 38000], 4: [1100, 9700], 3: [110, 980], 2: [11, 98], 1: [2, 9] };

  function inRange(range, key) {
    var lo = range[0], hi = range[1];
    var n = lo + Math.floor(hash(key) * (hi - lo));
    if (n >= 10 && n % 10 === 0) n += 1 + Math.floor(hash(key + '#') * 8);   // きりのいい数にしない
    return n;
  }
  function findReply(t, key) {
    var m = /:r(\d+)$/.exec(key);
    return m ? (t.replies || [])[Number(m[1])] : null;
  }
  // 最初から付いている数（流れに出てから十分たったときの値）
  function seed(kind, key) {
    var tid = key.split(':')[0];
    var t = window.DB.threads[tid];
    if (!t) return 0;
    var base = kind === 'pen'
      ? inRange(PEN[t.importance] || PEN[2], tid + ':pen')
      : inRange(DOYU[t.difficulty] || DOYU[3], tid + ':doyu');
    if (key === tid) return base;
    // 返信と引用は元の投稿の1〜3割。名言の返信だけは元の投稿に近い数
    var r = findReply(t, key);
    var ratio = r && r.meigen ? 0.74 + 0.2 * hash(key + kind + ':m') : 0.1 + 0.2 * hash(key + kind + ':r');
    return Math.max(1, Math.round(base * ratio));
  }
  // 流れに出てからの経過時間で少しずつ増える（2週間で最初の数に届く。時間とともに減ることはない）
  function growth(tid) {
    var hours = Math.max(0, (Date.now() - window.Store.seenAt(tid)) / 3600000);
    return 0.72 + 0.28 * Math.min(1, Math.sqrt(hours / (24 * 14)));
  }
  // あとで本物の合計を足すための場所（今は0）
  function shared(kind, key) { return 0; }

  function mine(kind, key) {
    return kind === 'pen' ? (window.Store.isPen(key) ? 1 : 0) : (window.Store.isDoyu(key) ? 1 : 0);
  }

  // 表示する数 ＝ 最初から付いている数 ＋ 本物の合計（未実装） ＋ 自分が押した1
  function count(kind, key) {
    var tid = key.split(':')[0];
    return Math.floor(seed(kind, key) * growth(tid)) + shared(kind, key) + mine(kind, key);
  }

  function fmt(n) {
    if (n < 10000) return n.toLocaleString('ja-JP');
    var v = Math.floor(n / 1000) / 10;
    return String(v).replace(/\.0$/, '') + '万';
  }

  window.Counts = { count: count, fmt: fmt, seed: seed };
})();
