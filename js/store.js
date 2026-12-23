// 記録はすべて端末内（localStorage）に保存する
(function () {
  var P = window.APP_CONFIG.STORAGE_PREFIX;
  function load(key, def) {
    try { var v = localStorage.getItem(P + key); return v ? JSON.parse(v) : def; } catch (e) { return def; }
  }
  function save(key, val) {
    try { localStorage.setItem(P + key, JSON.stringify(val)); } catch (e) { /* 容量不足などは無視 */ }
  }
  var DAY = 86400000;
  function tidOf(key) { return String(key).split(':')[0]; }

  var Store = {
    // 投稿のキー：本投稿は「スレッドID」、返信は「ID:r番号」、引用は「ID:q番号」
    pen: load('pen', {}),            // key -> 「勉強になるね」を押した時刻
    doyu: load('doyu', {}),          // key -> 「どゆこと？」を押した時刻
    noteAt: load('noteAt', {}),      // threadId -> ノートに入った時刻（復習の起点）
    seen: load('seen', {}),          // threadId -> 流れに初めて出た時刻（数字の伸びの起点）
    follows: load('follows', {}),    // accountId -> フォローした時刻
    viewed: load('viewed', {}),      // eraId -> 最後に見た時刻
    polls: load('polls', {}),        // postKey -> 選んだ番号
    quiz: load('quiz', {}),          // quizKey -> {pick, ok, at}
    review: load('review', {}),      // threadId -> 済んだ復習回数
    ui: load('ui', { era: 'recommend' }),
    _seenDirty: false,

    isPen: function (key) { return !!this.pen[key]; },
    isDoyu: function (key) { return !!this.doyu[key]; },
    // ノートの2つの欄：そのスレッドのどこかで押していれば入る
    penThread: function (tid) { for (var k in this.pen) if (tidOf(k) === tid) return true; return false; },
    doyuThread: function (tid) { for (var k in this.doyu) if (tidOf(k) === tid) return true; return false; },
    inNote: function (tid) { return this.penThread(tid) || this.doyuThread(tid); },
    noteThreads: function () {
      var s = {};
      for (var a in this.pen) s[tidOf(a)] = 1;
      for (var b in this.doyu) s[tidOf(b)] = 1;
      return Object.keys(s);
    },
    _syncNote: function (tid) {
      if (this.inNote(tid)) { if (!this.noteAt[tid]) this.noteAt[tid] = Date.now(); }
      else { delete this.noteAt[tid]; delete this.review[tid]; }
      save('noteAt', this.noteAt); save('review', this.review);
    },
    togglePen: function (key) {
      if (this.pen[key]) delete this.pen[key]; else this.pen[key] = Date.now();
      save('pen', this.pen); this._syncNote(tidOf(key));
      return !!this.pen[key];
    },
    // 「どゆこと？」は押すたびに開閉するだけで、記録は消さない
    addDoyu: function (key) {
      var first = !this.doyu[key];
      if (first) { this.doyu[key] = Date.now(); save('doyu', this.doyu); this._syncNote(tidOf(key)); }
      return first;
    },
    removeDoyuThread: function (tid) {
      for (var k in this.doyu) if (tidOf(k) === tid) delete this.doyu[k];
      save('doyu', this.doyu); this._syncNote(tid);
    },
    // クイズに正解したら「どゆこと？」から「勉強になるね」へ移す
    resolveDoyu: function (tid) {
      var moved = false;
      for (var k in this.doyu) {
        if (tidOf(k) !== tid) continue;
        if (!this.pen[k]) this.pen[k] = Date.now();
        delete this.doyu[k]; moved = true;
      }
      if (moved) { save('doyu', this.doyu); save('pen', this.pen); this._syncNote(tid); }
      return moved;
    },
    seenAt: function (tid) {
      if (!this.seen[tid]) { this.seen[tid] = Date.now(); this._seenDirty = true; }
      return this.seen[tid];
    },
    flushSeen: function () { if (this._seenDirty) { save('seen', this.seen); this._seenDirty = false; } },

    isFollowing: function (id) { return !!this.follows[id]; },
    toggleFollow: function (id) {
      if (this.follows[id]) delete this.follows[id]; else this.follows[id] = Date.now();
      save('follows', this.follows);
      return !!this.follows[id];
    },
    markViewed: function (era) { this.viewed[era] = Date.now(); save('viewed', this.viewed); },
    setPoll: function (key, idx) { this.polls[key] = idx; save('polls', this.polls); },
    setQuiz: function (key, pick, ok) { this.quiz[key] = { pick: pick, ok: ok, at: Date.now() }; save('quiz', this.quiz); },
    setEra: function (era) { this.ui.era = era; save('ui', this.ui); },

    // ノートに入れてから1日後、3日後、7日後に復習クイズを出す。「どゆこと？」の投稿を先に
    dueReviews: function (now) {
      now = now || Date.now();
      var days = window.APP_CONFIG.REVIEW_DAYS, out = [], self = this;
      this.noteThreads().forEach(function (id) {
        var done = self.review[id] || 0;
        if (done >= days.length) return;
        var start = self.noteAt[id] || now;
        var dueAt = start + days[done] * DAY;
        if (now >= dueAt) out.push({ threadId: id, stage: done, dueAt: dueAt, doyu: self.doyuThread(id) });
      });
      out.sort(function (a, b) { return (b.doyu - a.doyu) || (a.dueAt - b.dueAt); });
      return out;
    },
    completeReview: function (id, stage) {
      if ((this.review[id] || 0) === stage) { this.review[id] = stage + 1; save('review', this.review); }
    }
  };

  // 前の版の「いいね」を「勉強になるね」に移す
  var old = load('likes', null);
  if (old) {
    for (var id in old) { if (!Store.pen[id]) Store.pen[id] = old[id]; if (!Store.noteAt[id]) Store.noteAt[id] = old[id]; }
    save('pen', Store.pen); save('noteAt', Store.noteAt);
    try { localStorage.removeItem(P + 'likes'); } catch (e) { /* 無視 */ }
  }
  window.Store = Store;
})();
