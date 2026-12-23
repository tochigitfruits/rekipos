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

  var Store = {
    likes: load('likes', {}),        // threadId -> いいねした時刻
    follows: load('follows', {}),    // accountId -> フォローした時刻
    viewed: load('viewed', {}),      // eraId -> 最後に見た時刻
    polls: load('polls', {}),        // postKey -> 選んだ番号
    quiz: load('quiz', {}),          // quizKey -> {pick, ok, at}
    review: load('review', {}),      // threadId -> 済んだ復習回数
    ui: load('ui', { era: 'recommend' }),

    isLiked: function (id) { return !!this.likes[id]; },
    toggleLike: function (id) {
      if (this.likes[id]) { delete this.likes[id]; delete this.review[id]; }
      else { this.likes[id] = Date.now(); this.review[id] = 0; }
      save('likes', this.likes); save('review', this.review);
      return !!this.likes[id];
    },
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

    // いいねから1日後、3日後、7日後に復習クイズを出す
    dueReviews: function (now) {
      now = now || Date.now();
      var days = window.APP_CONFIG.REVIEW_DAYS, out = [];
      for (var id in this.likes) {
        var done = this.review[id] || 0;
        if (done >= days.length) continue;
        var dueAt = this.likes[id] + days[done] * DAY;
        if (now >= dueAt) out.push({ threadId: id, stage: done, dueAt: dueAt });
      }
      out.sort(function (a, b) { return a.dueAt - b.dueAt; });
      return out;
    },
    completeReview: function (id, stage) {
      if ((this.review[id] || 0) === stage) { this.review[id] = stage + 1; save('review', this.review); }
    }
  };
  window.Store = Store;
})();
