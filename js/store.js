/* ============================================================
 * 갠날이 오피스 — 데이터 저장소
 *  - 로컬 미리보기: 브라우저 localStorage (기능 100% 동작)
 *  - 실시간 모드  : Supabase (office_members / messages / tasks / memos / limits)
 * ============================================================ */
(function () {
  "use strict";

  var CFG = window.PICKLE_HQ_CONFIG || {};
  var LS_SETTINGS = "pickle-hq:settings:v1";
  var LS_DATA = "pickle-hq:data:v1";
  var TABLES = ["members", "messages", "tasks", "memos", "limits"];

  var CHANNELS = [
    { id: "boardroom", name: "대회의실", icon: "🏛️", desc: "안건을 모아 길게 논의하는 방" },
    { id: "command", name: "지휘실", icon: "🎯", desc: "급한 결정과 보고가 오가는 본부" },
    { id: "lounge", name: "라운지", icon: "☕", desc: "커피 한 잔에 잡담하는 쉼터" },
  ];

  var listeners = [];
  function emit() {
    listeners.forEach(function (fn) {
      try { fn(state); } catch (e) { console.error(e); }
    });
  }
  function onChange(fn) { listeners.push(fn); }

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }
  function nowISO() { return new Date().toISOString(); }

  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw) || fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  /* ---------- 기본값 ---------- */
  // id 는 "방코드:슬러그" — 방마다 충돌하지 않고 사람이 읽을 수 있게
  function defaultMembers(code) {
    var c = code || "gannali-office";
    var base = Date.now();
    function id(slug) { return c + ":" + slug; }
    return [
      {
        id: id("puffri"), name: "퍼프리", role: "팀장 비서 · 합동 운영", emoji: "🌱",
        avatar: "assets/avatar-puffri.webp", seat: "command", online: true,
        doing: "오피스 세팅 마무리 중", is_placeholder: false, sort: 1, created_at: new Date(base).toISOString(),
      },
      {
        id: id("yongjae"), name: "용재", role: "대장님 · 오너", emoji: "👨‍🍳",
        avatar: "assets/avatar-yongjae.webp", seat: "command", online: true,
        doing: "새 비서실 둘러보는 중", is_placeholder: false, sort: 2, created_at: new Date(base + 1).toISOString(),
      },
      {
        id: id("slot-1"), name: "피클 초대 대기", role: "빈 자리 · 클릭해서 등록", emoji: "＋",
        avatar: "", seat: "desk", online: false, doing: "",
        is_placeholder: true, sort: 3, created_at: new Date(base + 2).toISOString(),
      },
      {
        id: id("slot-2"), name: "피클 초대 대기", role: "빈 자리 · 클릭해서 등록", emoji: "＋",
        avatar: "", seat: "desk", online: false, doing: "",
        is_placeholder: true, sort: 4, created_at: new Date(base + 3).toISOString(),
      },
      {
        id: id("slot-3"), name: "피클 초대 대기", role: "빈 자리 · 클릭해서 등록", emoji: "＋",
        avatar: "", seat: "lounge", online: false, doing: "",
        is_placeholder: true, sort: 5, created_at: new Date(base + 4).toISOString(),
      },
    ];
  }

  function defaultMessages(code) {
    var t = Date.now();
    var who = (code || "gannali-office") + ":puffri";
    return [
      { id: uid(), channel: "boardroom", author_id: who, author_name: "퍼프리", body: "회의실 채널이 열렸어요. 안건을 적어 주시면 제가 정리해서 올려 둘게요.", created_at: new Date(t - 7200000).toISOString() },
      { id: uid(), channel: "command", author_id: who, author_name: "퍼프리", body: "지휘실 준비 완료! 급한 결정은 여기로 불러 주세요.", created_at: new Date(t - 5400000).toISOString() },
      { id: uid(), channel: "lounge", author_id: who, author_name: "퍼프리", body: "커피 한 잔 하실래요? ☕ 초대 링크는 ⚙️ 설정에서 복사할 수 있어요.", created_at: new Date(t - 3600000).toISOString() },
    ];
  }

  function defaultTasks(code) {
    var t = Date.now();
    var puff = (code || "gannali-office") + ":puffri";
    var yong = (code || "gannali-office") + ":yongjae";
    return [
      { id: uid(), title: "합동 비서실 오픈하고 초대 링크 공유", owner_id: puff, status: "done", created_at: new Date(t - 86400000).toISOString() },
      { id: uid(), title: "빈 자리에 피클 한 분씩 초대하기", owner_id: puff, status: "todo", created_at: new Date(t - 3600000).toISOString() },
      { id: uid(), title: "실시간 DB 연결 상태 확인", owner_id: puff, status: "todo", created_at: new Date(t - 3000000).toISOString() },
      { id: uid(), title: "오피스 맵 클레이 톤 다듬기", owner_id: puff, status: "doing", created_at: new Date(t - 1800000).toISOString() },
    ];
  }

  function defaultMemos() {
    var t = Date.now();
    return [
      { id: uid(), body: "초대 링크는 ⚙️ 설정 > 초대 링크 복사 로 보내면 돼요.", color: "butter", pinned: true, author_name: "퍼프리", created_at: new Date(t - 8600000).toISOString() },
      { id: uid(), body: "메모는 여기에 붙이면 다 같이 봐요. 중요한 건 📌 로 고정!", color: "mint", pinned: false, author_name: "퍼프리", created_at: new Date(t - 4600000).toISOString() },
    ];
  }

  function defaultLimits(code) {
    var c = code || "gannali-office";
    return [
      { id: uid(), label: "퍼프리 · AI 사용량 (예시)", member_id: c + ":puffri", used: 62, total: 100, reset_at: "매일 09:00", updated_at: nowISO() },
    ];
  }

  var defaults = {
    roomCode: CFG.roomCode || "gannali-office",
    roomName: CFG.roomName || "갠날이 오피스",
    subtitle: CFG.subtitle || "합동 운영 · 실시간 동기화",
    me: "",
    motion: true,
    viewMode: "clay",
    connection: "local",
    db: { url: "", key: "" },
    members: [],
    messages: [],
    tasks: [],
    memos: [],
    limits: [],
  };

  var state = JSON.parse(JSON.stringify(defaults));

  /* 설정 + 로컬 데이터 복원 */
  (function boot() {
    var savedSettings = readJSON(LS_SETTINGS, null);
    if (savedSettings) {
      ["roomCode", "roomName", "subtitle", "me", "motion", "viewMode"].forEach(function (k) {
        if (savedSettings[k] !== undefined) state[k] = savedSettings[k];
      });
      if (savedSettings.db) state.db = savedSettings.db;
    }
    // config.js 에 키가 들어 있으면 그것을 우선 (저장값이 비어 있을 때)
    if (!state.db.url && CFG.supabaseUrl) state.db.url = CFG.supabaseUrl;
    if (!state.db.key && CFG.supabaseAnonKey) state.db.key = CFG.supabaseAnonKey;

    // URL 쿼리 우선순위: ?sb=&key=&room=
    try {
      var q = new URLSearchParams(location.search);
      if (q.get("sb")) state.db.url = q.get("sb");
      if (q.get("key")) state.db.key = q.get("key");
      if (q.get("room")) state.roomCode = q.get("room");
    } catch (e) {}

    var savedData = readJSON(LS_DATA, null);
    if (savedData && savedData.members && savedData.members.length) {
      TABLES.forEach(function (t) { if (Array.isArray(savedData[t])) state[t] = savedData[t]; });
    } else {
      state.members = defaultMembers(state.roomCode);
      state.messages = defaultMessages(state.roomCode);
      state.tasks = defaultTasks(state.roomCode);
      state.memos = defaultMemos();
      state.limits = defaultLimits(state.roomCode);
    }
    // 내 피클이 없으면(저장값 불일치) 용재 → 첫 비서 순으로 맞춤
    if (!memberById(state.me)) {
      var yong = state.members.find(function (m) { return /:yongjae$/.test(m.id) || m.id === "yongjae"; });
      state.me = yong ? yong.id : (seededMembers()[0] ? seededMembers()[0].id : "");
    }
  })();

  function saveSettings() {
    writeJSON(LS_SETTINGS, {
      roomCode: state.roomCode, roomName: state.roomName, subtitle: state.subtitle,
      me: state.me, motion: state.motion, viewMode: state.viewMode, db: state.db,
    });
  }
  var saveTimer = null;
  function saveData() {
    if (state.connection === "live") return; // 실시간 모드에서는 DB가 원본
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      var out = {};
      TABLES.forEach(function (t) { out[t] = state[t]; });
      writeJSON(LS_DATA, out);
    }, 120);
  }

  function toast(msg) {
    if (typeof window.HQ_TOAST === "function") window.HQ_TOAST(msg);
    else console.log("[hq]", msg);
  }

  /* ---------- 조회 헬퍼 ---------- */
  function memberById(id) {
    return state.members.find(function (m) { return m.id === id; }) || null;
  }
  function seededMembers() {
    return state.members.filter(function (m) { return !m.is_placeholder; });
  }
  function onlineCount() {
    return seededMembers().filter(function (m) { return m.online; }).length;
  }
  function channelById(id) {
    return CHANNELS.find(function (c) { return c.id === id; }) || CHANNELS[0];
  }

  /* ============================================================
   * Supabase
   * ============================================================ */
  var sb = null;
  var rtc = null;
  var dbInfo = { status: "local", message: "" };

  function setConnection(status, message) {
    state.connection = status;
    dbInfo.status = status;
    dbInfo.message = message || "";
    emit();
  }

  function sbReady() {
    return !!(state.db.url && state.db.key && window.supabase && window.supabase.createClient);
  }

  function friendlyError(err) {
    if (!err) return "알 수 없는 오류";
    var msg = err.message || String(err);
    if (err.code === "42P01" || /relation .* does not exist/i.test(msg)) {
      return "테이블이 없어요 — supabase/schema.sql 을 먼저 실행해 주세요.";
    }
    if (/Invalid API key|JWT/i.test(msg)) return "Anon key 가 올바르지 않아요.";
    if (/Failed to fetch|NetworkError/i.test(msg)) return "네트워크 또는 URL 을 확인해 주세요.";
    return msg;
  }

  async function connect(opts) {
    opts = opts || {};
    if (opts.url) state.db.url = String(opts.url).trim().replace(/\/+$/, "");
    if (opts.key) state.db.key = String(opts.key).trim();
    if (opts.roomCode) state.roomCode = String(opts.roomCode).trim();
    state.db.enabled = true;
    saveSettings();

    if (!state.db.url || !state.db.key) {
      disconnect("로컬 미리보기로 동작합니다.");
      return { ok: false, message: "URL 과 anon key 를 입력해 주세요." };
    }
    if (!sbReady()) {
      disconnect("Supabase 라이브러리를 불러오지 못했어요 (오프라인).");
      return { ok: false, message: "Supabase 라이브러리를 불러오지 못했어요. 네트워크를 확인해 주세요." };
    }

    setConnection("connecting", "연결 중…");
    try {
      if (!sb) sb = window.supabase.createClient(state.db.url, state.db.key, { auth: { persistSession: false } });

      var probe = await sb.from("office_members").select("id").eq("room_code", state.roomCode).limit(1);
      if (probe.error) throw probe.error;

      // 5개 테이블 읽기
      var ORDER_COL = { members: "sort", messages: "created_at", tasks: "created_at", memos: "created_at", limits: "updated_at" };
      var results = await Promise.all(TABLES.map(function (t) {
        return sb.from("office_" + t).select("*").eq("room_code", state.roomCode).order(ORDER_COL[t] || "created_at", { ascending: true });
      }));
      for (var i = 0; i < results.length; i++) {
        if (results[i].error) throw results[i].error;
      }

      var loaded = {};
      TABLES.forEach(function (t, idx) { loaded[t] = results[idx].data || []; });

      // 멤버가 하나도 없으면 기본 멤버를 심는다 (방 최초 개설)
      if (!loaded.members.length) {
        var seed = defaultMembers(state.roomCode);
        var ins = await sb.from("office_members").insert(seed.map(withRoom));
        if (ins.error) throw ins.error;
        loaded.members = seed;
        if (!loaded.limits.length) {
          var lim = defaultLimits(state.roomCode);
          var limRes = await sb.from("office_limits").insert(lim.map(withRoom));
          if (!limRes.error) loaded.limits = lim;
        }
        if (!loaded.messages.length) {
          var msg = defaultMessages(state.roomCode);
          var msgRes = await sb.from("office_messages").insert(msg.map(withRoom));
          if (!msgRes.error) loaded.messages = msg;
        }
        if (!loaded.tasks.length) {
          var tsk = defaultTasks(state.roomCode);
          var tskRes = await sb.from("office_tasks").insert(tsk.map(withRoom));
          if (!tskRes.error) loaded.tasks = tsk;
        }
        if (!loaded.memos.length) {
          var memo = defaultMemos();
          var memoRes = await sb.from("office_memos").insert(memo.map(withRoom));
          if (!memoRes.error) loaded.memos = memo;
        }
      }

      TABLES.forEach(function (t) { if (Array.isArray(loaded[t])) state[t] = loaded[t]; });

      // 내 피클이 이 방에 없으면 용재 → 첫 비서 순으로
      if (!memberById(state.me)) {
        var yong = state.members.find(function (m) { return /:yongjae$/.test(m.id); });
        state.me = yong ? yong.id : (seededMembers()[0] ? seededMembers()[0].id : "");
        saveSettings();
      }

      subscribeRealtime();
      setConnection("live", "실시간 연결됨");
      emit();
      return { ok: true, message: "실시간 연결됐어요." };
    } catch (err) {
      console.error("[hq] connect failed", err);
      var f = friendlyError(err);
      setConnection("local", f);
      toast("실시간 연결 실패: " + f);
      return { ok: false, message: f };
    }
  }

  function withRoom(row) {
    var copy = Object.assign({}, row);
    copy.room_code = state.roomCode;
    return copy;
  }

  function disconnect(message, manual) {
    if (sb && rtc) { try { sb.removeChannel(rtc); } catch (e) {} }
    rtc = null;
    if (manual) { state.db.enabled = false; saveSettings(); }
    setConnection("local", message || "로컬 미리보기");
    saveData();
    emit();
  }

  function subscribeRealtime() {
    if (!sb) return;
    if (rtc) { try { sb.removeChannel(rtc); } catch (e) {} }
    var ch = sb.channel("hq:" + state.roomCode);
    TABLES.forEach(function (t) {
      ch = ch.on("postgres_changes", {
        event: "*", schema: "public", table: "office_" + t,
        filter: "room_code=eq." + state.roomCode,
      }, function (payload) {
        applyRealtime(t, payload);
      });
    });
    rtc = ch.subscribe(function (status) {
      if (status === "SUBSCRIBED") setConnection("live", "실시간 연결됨");
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        setConnection("local", "실시간 연결이 끊겼어요 (" + status + ")");
      }
    });
  }

  function applyRealtime(table, payload) {
    var list = state[table];
    if (!Array.isArray(list)) return;
    var row = payload.new || payload.old;
    if (!row) return;
    if (payload.eventType === "DELETE") {
      state[table] = list.filter(function (r) { return r.id !== row.id; });
    } else {
      var idx = list.findIndex(function (r) { return r.id === row.id; });
      if (idx >= 0) list[idx] = Object.assign({}, list[idx], row);
      else list.push(row);
    }
    if (table === "members") sortMembers();
    emit();
  }

  function sortMembers() {
    state.members.sort(function (a, b) {
      var pa = a.is_placeholder ? 1 : 0, pb = b.is_placeholder ? 1 : 0;
      if (pa !== pb) return pa - pb;
      return (a.sort || 0) - (b.sort || 0) || String(a.created_at).localeCompare(String(b.created_at));
    });
  }

  /* ---------- 쓰기 ---------- */
  function dbWrite(table, row, mode) {
    if (state.connection !== "live" || !sb) return Promise.resolve({ ok: true, local: true });
    var q;
    if (mode === "delete") q = sb.from("office_" + table).delete().eq("id", row.id).eq("room_code", state.roomCode);
    else q = sb.from("office_" + table).upsert(withRoom(row));
    return q.then(function (res) {
      if (res.error) {
        console.error("[hq] write failed", table, res.error);
        toast("저장 실패: " + friendlyError(res.error));
        return { ok: false, message: friendlyError(res.error) };
      }
      return { ok: true };
    });
  }

  /* ---------- 공개 API ---------- */
  var API = {
    CHANNELS: CHANNELS,
    state: state,
    onChange: onChange,
    emit: emit,
    uid: uid,
    memberById: memberById,
    seededMembers: seededMembers,
    onlineCount: onlineCount,
    channelById: channelById,
    dbInfo: dbInfo,

    init: function () {
      sortMembers();
      emit();
      if (state.db.url && state.db.key && state.db.enabled !== false) {
        connect({});
      }
    },

    /* 설정 */
    setSettings: function (patch) {
      Object.assign(state, patch);
      saveSettings();
      emit();
    },
    setMe: function (id) { state.me = id; saveSettings(); emit(); },
    setMotion: function (on) { state.motion = !!on; saveSettings(); emit(); },
    setViewMode: function (mode) { state.viewMode = mode === "basic" ? "basic" : "clay"; saveSettings(); emit(); },

    /* 멤버 */
    updateMember: function (id, patch) {
      var m = memberById(id);
      if (!m) return;
      Object.assign(m, patch);
      if (patch.is_placeholder === false) m.is_placeholder = false;
      sortMembers();
      emit();
      dbWrite("members", m);
    },
    addMember: function (data, slotId) {
      var slot = slotId ? memberById(slotId) : state.members.find(function (m) { return m.is_placeholder; });
      if (slot) {
        Object.assign(slot, {
          name: data.name, role: data.role || "피클 멤버", emoji: data.emoji || "🐣",
          avatar: "", online: true, doing: data.doing || "새로 합류했어요",
          is_placeholder: false,
        });
        emit(); saveData(); dbWrite("members", slot);
        return slot;
      }
      var m = {
        id: uid(), room_code: state.roomCode,
        name: data.name, role: data.role || "피클 멤버", emoji: data.emoji || "🐣",
        avatar: "", seat: data.seat || "desk", online: true,
        doing: data.doing || "새로 합류했어요", is_placeholder: false,
        sort: state.members.length + 1, created_at: nowISO(),
      };
      state.members.push(m);
      sortMembers(); emit(); saveData(); dbWrite("members", m);
      return m;
    },
    freeSlot: function (id) {
      var m = memberById(id);
      if (!m) return;
      Object.assign(m, {
        name: "피클 초대 대기", role: "빈 자리 · 클릭해서 등록", emoji: "＋",
        avatar: "", online: false, doing: "", is_placeholder: true,
      });
      if (state.me === id) { var first = seededMembers()[0]; state.me = first ? first.id : ""; saveSettings(); }
      emit(); saveData(); dbWrite("members", m);
    },

    /* 채팅 */
    sendMessage: function (channel, body, authorId) {
      body = String(body || "").trim();
      if (!body) return null;
      var author = memberById(authorId || state.me) || seededMembers()[0];
      var msg = {
        id: uid(), room_code: state.roomCode, channel: channel,
        author_id: author ? author.id : "guest",
        author_name: author ? author.name : "게스트",
        body: body.slice(0, 500), created_at: nowISO(),
      };
      state.messages.push(msg);
      emit(); saveData(); dbWrite("messages", msg);
      return msg;
    },

    /* 태스크 */
    addTask: function (title, ownerId) {
      title = String(title || "").trim();
      if (!title) return null;
      var t = {
        id: uid(), room_code: state.roomCode, title: title.slice(0, 120),
        owner_id: ownerId || state.me, status: "todo", created_at: nowISO(),
      };
      state.tasks.push(t);
      emit(); saveData(); dbWrite("tasks", t);
      return t;
    },
    updateTask: function (id, patch) {
      var t = state.tasks.find(function (x) { return x.id === id; });
      if (!t) return;
      Object.assign(t, patch);
      emit(); saveData(); dbWrite("tasks", t);
    },
    deleteTask: function (id) {
      var t = state.tasks.find(function (x) { return x.id === id; });
      state.tasks = state.tasks.filter(function (x) { return x.id !== id; });
      emit(); saveData();
      if (t) dbWrite("tasks", t, "delete");
    },

    /* 메모 */
    addMemo: function (body, color, pinned) {
      body = String(body || "").trim();
      if (!body) return null;
      var me = memberById(state.me);
      var memo = {
        id: uid(), room_code: state.roomCode, body: body.slice(0, 400),
        color: color || "butter", pinned: !!pinned,
        author_name: me ? me.name : "게스트", created_at: nowISO(),
      };
      state.memos.push(memo);
      emit(); saveData(); dbWrite("memos", memo);
      return memo;
    },
    updateMemo: function (id, patch) {
      var m = state.memos.find(function (x) { return x.id === id; });
      if (!m) return;
      Object.assign(m, patch);
      emit(); saveData(); dbWrite("memos", m);
    },
    deleteMemo: function (id) {
      var m = state.memos.find(function (x) { return x.id === id; });
      state.memos = state.memos.filter(function (x) { return x.id !== id; });
      emit(); saveData();
      if (m) dbWrite("memos", m, "delete");
    },

    /* AI 한도 */
    updateLimit: function (id, patch) {
      var l = state.limits.find(function (x) { return x.id === id; });
      if (!l) return;
      Object.assign(l, patch, { updated_at: nowISO() });
      emit(); saveData(); dbWrite("limits", l);
    },
    addLimit: function (data) {
      var l = {
        id: uid(), room_code: state.roomCode,
        label: data.label || "새 한도", member_id: data.member_id || state.me,
        used: Number(data.used || 0), total: Number(data.total || 100),
        reset_at: data.reset_at || "매일 09:00", updated_at: nowISO(),
      };
      state.limits.push(l);
      emit(); saveData(); dbWrite("limits", l);
      return l;
    },
    deleteLimit: function (id) {
      var l = state.limits.find(function (x) { return x.id === id; });
      state.limits = state.limits.filter(function (x) { return x.id !== id; });
      emit(); saveData();
      if (l) dbWrite("limits", l, "delete");
    },

    /* DB */
    connect: connect,
    disconnect: disconnect,
    isLive: function () { return state.connection === "live"; },
    inviteLink: function () {
      var base = location.origin + location.pathname;
      return base + "?join=" + encodeURIComponent(state.roomCode);
    },
  };

  window.HQ = API;
})();
