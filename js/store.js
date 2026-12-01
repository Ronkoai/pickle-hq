/* ============================================================
 * 갠날이 오피스 — 데이터 저장소
 *  - 로컬 미리보기: 브라우저 localStorage (방마다 따로 저장)
 *  - 실시간 모드  : Supabase (office_members / messages / tasks / memos / limits)
 *  - 방 잠금      : office_rooms
 *      pin_hash = SHA-256(방코드 + ":" + 비밀번호)  ← 평문은 어디에도 저장하지 않음
 * ============================================================ */
(function () {
  "use strict";

  var CFG = window.PICKLE_HQ_CONFIG || {};
  var LS_SETTINGS = "pickle-hq:settings:v1";
  var LS_DATA_LEGACY = "pickle-hq:data:v1";     // 예전 단일 방 저장분 (gannali-office 로 이어받음)
  var LS_ROOMS = "pickle-hq:rooms:v1";          // 로컬 모드 방 잠금 정보 (pin_hash 만)
  var SS_UNLOCKED = "pickle-hq:unlocked:v1";    // 이 탭에서 연 잠금 방 (탭 닫으면 자동 잠금)
  var TABLES = ["members", "messages", "tasks", "memos", "limits", "workflows", "workflowlogs"];
  /* 오케스트레이션 테이블은 나중에 추가됐다 — 아직 없는 프로젝트에서도 방 전체가
     로컬 미리보기로 떨어지지 않게 따로 다룬다. */
  var TABLE_NAME = { workflows: "office_workflows", workflowlogs: "office_workflow_logs" };
  var OPTIONAL_TABLES = ["workflows", "workflowlogs"];
  function tableName(t) { return TABLE_NAME[t] || ("office_" + t); }
  var DEFAULT_ROOM = CFG.roomCode || "gannali-office";

  var ROOM_FALLBACK = [
    {
      code: "gannali-office", name: "갠날이 오피스", label: "공개 체험용", icon: "🌐",
      subtitle: "합동 운영 · 실시간 동기화", locked: false,
      desc: "누구나 둘러보는 공개 오피스. 링크를 받은 사람이 체험하는 방이에요.",
    },
    {
      code: "gannali-family", name: "갠날이 오피스 · 가정", label: "가정용", icon: "🏠",
      subtitle: "가족 전용 · 비밀번호 잠금", locked: true,
      desc: "가족 대화와 가족 피클의 공간.",
    },
    {
      code: "gannali-work", name: "갠날이 오피스 · 업무", label: "업무용", icon: "💼",
      subtitle: "업무 전용 · 비밀번호 잠금", locked: true,
      desc: "실제 업무와 비즈니스 협업 공간.",
    },
  ];

  function roomDefs() {
    return (CFG.rooms && CFG.rooms.length) ? CFG.rooms : ROOM_FALLBACK;
  }
  function roomDef(code) {
    var list = roomDefs();
    for (var i = 0; i < list.length; i++) if (list[i].code === code) return list[i];
    // 목록에 없는 방 코드(예: ?room=내방)도 그대로 쓸 수 있게
    return { code: code, name: code, label: code, icon: "🌐", subtitle: "사용자 지정 방", locked: false, desc: "" };
  }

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

  /* ============================================================
   * SHA-256 (Web Crypto 우선, 없으면 같은 결과를 내는 순수 JS)
   * ============================================================ */
  var SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  function utf8Bytes(str) {
    var out = [], i, c, c2, cp;
    str = String(str);
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        c2 = str.charCodeAt(i + 1);
        if (c2 >= 0xdc00 && c2 <= 0xdfff) {
          cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
          out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
          i++;
        } else {
          out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        }
      } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }

  function sha256Bytes(bytes) {
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var l = bytes.length;
    var withOne = l + 1;
    var total = withOne + 8;
    var padded = total + ((64 - (total % 64)) % 64);
    var m = new Array(padded);
    var i;
    for (i = 0; i < l; i++) m[i] = bytes[i] & 255;
    m[l] = 0x80;
    for (i = l + 1; i < padded; i++) m[i] = 0;
    var bits = l * 8;
    var hi = Math.floor(bits / 4294967296);
    var lo = bits >>> 0;
    m[padded - 8] = (hi >>> 24) & 255;
    m[padded - 7] = (hi >>> 16) & 255;
    m[padded - 6] = (hi >>> 8) & 255;
    m[padded - 5] = hi & 255;
    m[padded - 4] = (lo >>> 24) & 255;
    m[padded - 3] = (lo >>> 16) & 255;
    m[padded - 2] = (lo >>> 8) & 255;
    m[padded - 1] = lo & 255;

    var w = new Array(64);
    for (var off = 0; off < padded; off += 64) {
      for (i = 0; i < 16; i++) {
        w[i] = ((m[off + i * 4] << 24) | (m[off + i * 4 + 1] << 16) | (m[off + i * 4 + 2] << 8) | m[off + i * 4 + 3]) | 0;
      }
      for (i = 16; i < 64; i++) {
        var x = w[i - 15], y = w[i - 2];
        var s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        var s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + SHA256_K[i] + w[i]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0;
        d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var hex = "";
    for (i = 0; i < 8; i++) {
      hex += ("00000000" + (H[i] >>> 0).toString(16)).slice(-8);
    }
    return hex;
  }

  function bufToHex(buf) {
    var view = new Uint8Array(buf), out = "";
    for (var i = 0; i < view.length; i++) out += ("0" + view[i].toString(16)).slice(-2);
    return out;
  }

  function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest) {
      try {
        return window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(bufToHex).catch(function () {
          return sha256Bytes(utf8Bytes(text));
        });
      } catch (e) { /* 아래 fallback */ }
    }
    return Promise.resolve(sha256Bytes(utf8Bytes(text)));
  }

  function hashPin(code, pin) { return sha256Hex(String(code) + ":" + String(pin)); }

  /* ============================================================
   * 기본 예시 데이터 (방마다 한 벌)
   * ============================================================ */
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
    roomCode: DEFAULT_ROOM,
    roomName: roomDef(DEFAULT_ROOM).name,
    subtitle: roomDef(DEFAULT_ROOM).subtitle,
    me: "",
    motion: true,
    viewMode: "clay",
    connection: "local",
    db: { url: "", key: "" },
    rooms: [],
    gateRoom: null,
    dataLoaded: false,
    members: [],
    messages: [],
    tasks: [],
    memos: [],
    limits: [],
    workflows: [],
    workflowlogs: [],
  };

  var state = JSON.parse(JSON.stringify(defaults));

  var meByRoom = {};
  var roomNames = {};
  var roomSubs = {};
  var locks = {};          // code -> { room_code, name, is_locked, pin_hash, source }
  var pendingRoom = "";    // ?room= / ?join= 으로 들어온 방

  function dataKey(code) { return "pickle-hq:data:v1:" + code; }

  /* ---------- 방 이름 ---------- */
  function roomName(code) { return roomNames[code] || roomDef(code).name || code; }
  function roomSub(code) { return roomSubs[code] || roomDef(code).subtitle || ""; }

  /* ---------- 잠금 정보 ---------- */
  function localRooms() { return readJSON(LS_ROOMS, {}); }
  function localLock(code) {
    var map = localRooms();
    var row = map[code];
    if (row) {
      return { room_code: code, name: row.name || roomName(code), is_locked: !!row.is_locked, pin_hash: row.pin_hash || null, source: "local" };
    }
    var d = roomDef(code);
    return { room_code: code, name: roomName(code), is_locked: !!d.locked, pin_hash: null, source: "local" };
  }
  function saveLocalLock(info) {
    var map = localRooms();
    map[info.room_code] = { name: info.name, is_locked: !!info.is_locked, pin_hash: info.pin_hash || null, updated_at: nowISO() };
    writeJSON(LS_ROOMS, map);
  }

  function unlockedList() {
    try { return JSON.parse(sessionStorage.getItem(SS_UNLOCKED) || "[]") || []; } catch (e) { return []; }
  }
  function isUnlocked(code) { return unlockedList().indexOf(code) !== -1; }
  function markUnlocked(code) {
    var list = unlockedList();
    if (list.indexOf(code) === -1) list.push(code);
    try { sessionStorage.setItem(SS_UNLOCKED, JSON.stringify(list)); } catch (e) {}
  }
  function forgetUnlocked(code) {
    var list = unlockedList().filter(function (c) { return c !== code; });
    try { sessionStorage.setItem(SS_UNLOCKED, JSON.stringify(list)); } catch (e) {}
  }

  function updateRooms() {
    state.rooms = roomDefs().map(function (d) {
      var l = locks[d.code];
      return {
        code: d.code,
        name: roomName(d.code),
        label: d.label,
        icon: d.icon,
        subtitle: roomSub(d.code),
        locked: l ? !!l.is_locked : !!d.locked,
        hasPin: !!(l && l.pin_hash),
        unlocked: isUnlocked(d.code),
        active: d.code === state.roomCode,
      };
    });
  }

  /* ---------- 설정 / 로컬 데이터 복원 ---------- */
  function saveSettings() {
    writeJSON(LS_SETTINGS, {
      roomCode: state.roomCode,
      meByRoom: meByRoom,
      roomNames: roomNames,
      subtitles: roomSubs,
      me: state.me,
      motion: state.motion,
      viewMode: state.viewMode,
      db: state.db,
    });
  }

  (function boot() {
    var s = readJSON(LS_SETTINGS, null);
    if (s) {
      ["motion", "viewMode"].forEach(function (k) { if (s[k] !== undefined) state[k] = s[k]; });
      if (s.db) state.db = s.db;
      if (s.meByRoom) meByRoom = s.meByRoom;
      if (s.roomNames) roomNames = s.roomNames;
      if (s.subtitles) roomSubs = s.subtitles;
      var savedRoom = s.roomCode || DEFAULT_ROOM;
      // 예전 설정(단일 방)에서 옮겨오기
      if (s.roomName && !roomNames[savedRoom]) roomNames[savedRoom] = s.roomName;
      if (s.subtitle && !roomSubs[savedRoom]) roomSubs[savedRoom] = s.subtitle;
      if (s.me && !meByRoom[savedRoom]) meByRoom[savedRoom] = s.me;
      // 시작 방은 항상 공개 방 — 기본 주소는 누구에게나 공개 방으로 열린다.
      // (지난 방은 기억하지 않는다. 특정 방은 ?room= / ?join= 로 바로 열기)
      state.roomCode = DEFAULT_ROOM;
    }
    // config.js 값 (저장값이 비어 있을 때)
    if (!state.db.url && CFG.supabaseUrl) state.db.url = CFG.supabaseUrl;
    if (!state.db.key && CFG.supabaseAnonKey) state.db.key = CFG.supabaseAnonKey;

    // URL: ?sb=&key= 및 ?room= / ?join=
    try {
      var q = new URLSearchParams(location.search);
      if (q.get("sb")) state.db.url = q.get("sb");
      if (q.get("key")) state.db.key = q.get("key");
      pendingRoom = q.get("room") || q.get("join") || "";
      if (pendingRoom) state.roomCode = pendingRoom;
    } catch (e) {}

    state.roomName = roomName(state.roomCode);
    state.subtitle = roomSub(state.roomCode);
    updateRooms();

    // 이 브라우저에 열려 있던 방 데이터를 먼저 그려 두고, 실시간 연결이 오면 덮어쓴다.
    // (잠긴 방인데 아직 안 열었으면 데이터는 읽지 않는다)
    if (!roomDef(state.roomCode).locked || isUnlocked(state.roomCode)) {
      loadLocalRoom(state.roomCode);
    }
  })();

  function clearData() {
    state.members = [];
    state.messages = [];
    state.tasks = [];
    state.memos = [];
    state.limits = [];
    state.workflows = [];
    state.workflowlogs = [];
  }

  function loadLocalRoom(code) {
    var saved = readJSON(dataKey(code), null);
    if (!saved && code === DEFAULT_ROOM) saved = readJSON(LS_DATA_LEGACY, null); // 예전 단일 방 저장분
    if (saved && Array.isArray(saved.members) && saved.members.length) {
      TABLES.forEach(function (t) { if (Array.isArray(saved[t])) state[t] = saved[t]; });
    } else {
      state.members = defaultMembers(code);
      state.messages = defaultMessages(code);
      state.tasks = defaultTasks(code);
      state.memos = defaultMemos();
      state.limits = defaultLimits(code);
      state.workflows = [];
      state.workflowlogs = [];
    }
    sortMembers();
    ensureMe();
  }

  var saveTimer = null;
  function saveData() {
    if (state.connection === "live") return; // 실시간 모드에서는 DB가 원본
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { flushRoom(state.roomCode); }, 120);
  }
  function flushRoom(code) {
    if (state.connection === "live" || !code) return;
    var out = {};
    TABLES.forEach(function (t) { out[t] = state[t]; });
    writeJSON(dataKey(code), out);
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
  function ensureMe() {
    var want = meByRoom[state.roomCode];
    if (want && memberById(want)) { state.me = want; return; }
    var yong = state.members.find(function (m) { return /:yongjae$/.test(m.id); });
    var first = seededMembers()[0];
    state.me = yong ? yong.id : (first ? first.id : "");
    meByRoom[state.roomCode] = state.me;
    saveSettings();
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
  function liveWanted() {
    return !!(state.db.url && state.db.key && state.db.enabled !== false);
  }

  function friendlyError(err) {
    if (!err) return "알 수 없는 오류";
    var msg = err.message || String(err);
    if (err.code === "42P01" || /relation .* does not exist/i.test(msg)) {
      return "테이블이 없어요 — supabase/schema.sql 을 먼저 실행해 주세요.";
    }
    if (/Invalid API key|JWT/i.test(msg)) return "Anon key 가 올바르지 않아요.";
    if (/Failed to fetch|NetworkError/i.test(msg)) return "네트워크 또는 URL 을 확인해 주세요.";
    if (/timeout/i.test(msg)) return "응답이 없어 로컬 미리보기로 이어갑니다.";
    return msg;
  }

  function client() {
    if (!sb && sbReady()) sb = window.supabase.createClient(state.db.url, state.db.key, { auth: { persistSession: false } });
    return sb;
  }

  /* ---------- 방 잠금 정보 읽기 (office_rooms) ---------- */
  async function resolveLock(code) {
    if (liveWanted() && client()) {
      try {
        var q = sb.from("office_rooms").select("room_code,name,is_locked,pin_hash").eq("room_code", code).maybeSingle();
        var res = await withTimeout(q, 5000);
        if (!res.error && res.data) {
          locks[code] = {
            room_code: code,
            name: res.data.name || roomName(code),
            is_locked: !!res.data.is_locked,
            pin_hash: res.data.pin_hash || null,
            source: "db",
          };
          updateRooms();
          return locks[code];
        }
        if (res.error && res.error.code !== "PGRST116") {
          // office_rooms 가 아직 없으면 이 브라우저 기준으로만 잠근다 (앱은 계속 동작)
          dbInfo.roomsTable = false;
        }
      } catch (e) { dbInfo.roomsTable = false; }
    }
    locks[code] = localLock(code);
    updateRooms();
    return locks[code];
  }

  async function saveLock(info) {
    var lock = locks[info.room_code] || { source: "local" };
    var useDb = lock.source === "db" && liveWanted() && client();
    if (useDb) {
      var row = {
        room_code: info.room_code,
        name: info.name || roomName(info.room_code),
        is_locked: !!info.is_locked,
        pin_hash: info.pin_hash || null,
        updated_at: nowISO(),
      };
      var res = await sb.from("office_rooms").upsert(row);
      if (!res.error) {
        locks[info.room_code] = Object.assign({ source: "db" }, row);
        updateRooms();
        return { ok: true, source: "db" };
      }
      console.error("[hq] room lock save failed", res.error);
      saveLocalLock(row);
      locks[info.room_code] = Object.assign({ source: "local" }, row);
      updateRooms();
      return { ok: true, source: "local", message: friendlyError(res.error) };
    }
    saveLocalLock(info);
    locks[info.room_code] = Object.assign({ source: "local" }, {
      room_code: info.room_code, name: info.name || roomName(info.room_code),
      is_locked: !!info.is_locked, pin_hash: info.pin_hash || null,
    });
    updateRooms();
    return { ok: true, source: "local" };
  }

  /* ---------- 방 데이터 ---------- */
  function teardownRealtime() {
    if (sb && rtc) { try { sb.removeChannel(rtc); } catch (e) {} }
    rtc = null;
  }

  async function loadLiveRoom(guard) {
    var c = client();
    if (!c) throw new Error("Supabase 라이브러리를 불러오지 못했어요.");

    var probe = await c.from("office_members").select("id").eq("room_code", state.roomCode).limit(1);
    if (probe.error) throw probe.error;

    var ORDER_COL = { members: "sort", messages: "created_at", tasks: "created_at", memos: "created_at", limits: "updated_at", workflows: "updated_at", workflowlogs: "created_at" };
    var results = await Promise.all(TABLES.map(function (t) {
      return c.from(tableName(t)).select("*").eq("room_code", state.roomCode).order(ORDER_COL[t] || "created_at", { ascending: true });
    }));
    var optionalMissing = {};
    var loaded = {};
    for (var i = 0; i < TABLES.length; i++) {
      if (results[i].error) {
        if (OPTIONAL_TABLES.indexOf(TABLES[i]) >= 0) {
          optionalMissing[TABLES[i]] = true;
          loaded[TABLES[i]] = [];
          continue;
        }
        throw results[i].error;
      }
      loaded[TABLES[i]] = results[i].data || [];
    }
    if (guard && !guard()) return;

    // 이 방을 처음 연 경우 기본 멤버·예시를 심는다
    if (!loaded.members.length) {
      var seed = defaultMembers(state.roomCode);
      var ins = await c.from("office_members").insert(seed.map(withRoom));
      if (ins.error) throw ins.error;
      loaded.members = seed;
      if (!loaded.limits.length) {
        var lim = defaultLimits(state.roomCode);
        var limRes = await c.from("office_limits").insert(lim.map(withRoom));
        if (!limRes.error) loaded.limits = lim;
      }
      if (!loaded.messages.length) {
        var msg = defaultMessages(state.roomCode);
        var msgRes = await c.from("office_messages").insert(msg.map(withRoom));
        if (!msgRes.error) loaded.messages = msg;
      }
      if (!loaded.tasks.length) {
        var tsk = defaultTasks(state.roomCode);
        var tskRes = await c.from("office_tasks").insert(tsk.map(withRoom));
        if (!tskRes.error) loaded.tasks = tsk;
      }
      if (!loaded.memos.length) {
        var memo = defaultMemos();
        var memoRes = await c.from("office_memos").insert(memo.map(withRoom));
        if (!memoRes.error) loaded.memos = memo;
      }
    }
    TABLES.forEach(function (t) { if (Array.isArray(loaded[t])) state[t] = loaded[t]; });
    if (guard && !guard()) return;
    sortMembers();
    ensureMe();
    subscribeRealtime();
  }

  function withRoom(row) {
    var copy = Object.assign({}, row);
    copy.room_code = state.roomCode;
    return copy;
  }

  /* ---------- 방 입장 (잠금 확인 → 데이터 로드) ---------- */
  var enterSeq = 0;

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error("timeout")); }, ms);
      promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }

  async function enterRoom(code, opts) {
    opts = opts || {};
    code = code || state.roomCode;
    var seq = ++enterSeq;
    var prev = state.roomCode;
    clearTimeout(saveTimer);
    if (prev && prev !== code) flushRoom(prev);

    teardownRealtime();
    state.roomCode = code;
    state.roomName = roomName(code);
    state.subtitle = roomSub(code);
    state.gateRoom = null;
    state.dataLoaded = false;
    updateRooms();
    saveSettings();
    clearData();
    if (state.connection === "gated") setConnection(liveWanted() ? "connecting" : "local", liveWanted() ? "연결 중…" : "");
    emit();

    // 공개 방은 잠금 확인을 기다리지 않고 바로 그린다 (기본 주소가 빈 화면이 되지 않게)
    var preLoaded = false;
    if (!roomDef(code).locked) {
      loadLocalRoom(code);
      state.dataLoaded = true;
      preLoaded = true;
      emit();
    }

    // 잠금 확인 — DB 응답이 늦으면(1.2초) 이 브라우저의 잠금 정보로 먼저 판단하고,
    // DB 응답이 오면 게이트를 다시 그린다.
    var lock = await Promise.race([
      resolveLock(code),
      new Promise(function (res) {
        setTimeout(function () { res(locks[code] || localLock(code)); }, 1200);
      }),
    ]);
    if (!locks[code]) locks[code] = lock;
    if (seq !== enterSeq) return { ok: false, stale: true };
    if (lock.is_locked && !isUnlocked(code)) {
      state.gateRoom = code;
      state.dataLoaded = false;
      if (preLoaded) clearData();   // 설정상 공개라도 DB가 잠갔다면 데이터를 비운다
      setConnection("gated", "잠긴 방이라 비밀번호가 필요해요");
      emit();
      return { ok: false, locked: true, room: code };
    }

    // 이 브라우저에 있는 데이터로 바로 그린다 (연결이 느려도 빈 화면을 보지 않게)
    if (!preLoaded) {
      loadLocalRoom(code);
      state.dataLoaded = true;
      emit();
    }

    if (liveWanted() && sbReady()) {
      var guard = function () { return seq === enterSeq; };
      try {
        setConnection("connecting", "연결 중…");
        await withTimeout(loadLiveRoom(guard), 9000);
        if (!guard()) return { ok: false, stale: true };
        setConnection("live", "실시간 연결됨");
      } catch (err) {
        if (!guard()) return { ok: false, stale: true };
        console.error("[hq] connect failed", err);
        var f = friendlyError(err);
        setConnection("local", f);
        toast("실시간 연결 실패: " + f);
      }
    } else {
      setConnection("local", state.db.url && state.db.key ? "로컬 미리보기" : "");
    }
    updateRooms();
    emit();
    return { ok: true, room: code };
  }

  function subscribeRealtime() {
    var c = client();
    if (!c) return;
    teardownRealtime();
    var roomCode = state.roomCode;
    var ch = c.channel("hq:" + roomCode);
    TABLES.forEach(function (t) {
      ch = ch.on("postgres_changes", {
        event: "*", schema: "public", table: tableName(t),
        filter: "room_code=eq." + roomCode,
      }, function (payload) {
        if (state.roomCode !== roomCode) return;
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
    if (row.room_code && row.room_code !== state.roomCode) return;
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
    if (mode === "delete") q = sb.from(tableName(table)).delete().eq("id", row.id).eq("room_code", state.roomCode);
    else q = sb.from(tableName(table)).upsert(withRoom(row));
    return q.then(function (res) {
      if (res.error) {
        console.error("[hq] write failed", table, res.error);
        toast("저장 실패: " + friendlyError(res.error));
        return { ok: false, message: friendlyError(res.error) };
      }
      return { ok: true };
    });
  }

  /* ============================================================
   * 오케스트레이션 (office_workflows · office_workflow_logs)
   * ============================================================ */
  var STAGE_STATUS = {
    plan_review: "waiting_approval",
    final_review: "waiting_approval",
    published: "completed",
  };
  function stageStatus(stage) { return STAGE_STATUS[stage] || "active"; }
  function findWorkflow(id) {
    return state.workflows.find(function (w) { return w.id === id; }) || null;
  }
  function actorName(byName) {
    var m = memberById(state.me);
    return String(byName || (m && m.name) || "참여자").slice(0, 40);
  }

  /* ============================================================
   * 공개 API
   * ============================================================ */
  var API = {
    CHANNELS: CHANNELS,
    DEFAULT_ROOM: DEFAULT_ROOM,
    state: state,
    onChange: onChange,
    emit: emit,
    uid: uid,
    memberById: memberById,
    seededMembers: seededMembers,
    onlineCount: onlineCount,
    channelById: channelById,
    dbInfo: dbInfo,
    pendingRoom: function () { return pendingRoom; },
    roomDefs: roomDefs,

    init: function () {
      sortMembers();
      updateRooms();
      emit();
      enterRoom(state.roomCode);
    },

    /* 방 전환 / 잠금 */
    enterRoom: enterRoom,
    roomInfo: function (code) {
      var l = locks[code] || localLock(code);
      return {
        code: code, name: roomName(code), label: roomDef(code).label, icon: roomDef(code).icon,
        desc: roomDef(code).desc || "",
        locked: !!l.is_locked, hasPin: !!l.pin_hash, unlocked: isUnlocked(code),
        source: l.source || "local", isLiveSource: (l.source === "db"),
      };
    },
    isUnlocked: isUnlocked,
    unlockRoom: async function (code, pin) {
      var lock = locks[code] || await resolveLock(code);
      if (!lock.is_locked) { markUnlocked(code); updateRooms(); emit(); return { ok: true }; }
      if (!lock.pin_hash) {
        return { ok: false, needSetup: true, message: "이 방은 아직 비밀번호가 없어요. 지금 정하면 이 방이 잠깁니다." };
      }
      var h = await hashPin(code, pin);
      if (h === lock.pin_hash) {
        markUnlocked(code); updateRooms(); emit();
        return { ok: true };
      }
      return { ok: false, message: "비밀번호가 맞지 않아요." };
    },
    setRoomPin: async function (code, pin) {
      pin = String(pin || "");
      if (pin.length < 4) return { ok: false, message: "비밀번호는 4자리 이상으로 정해 주세요." };
      var h = await hashPin(code, pin);
      var res = await saveLock({ room_code: code, name: roomName(code), is_locked: true, pin_hash: h });
      markUnlocked(code);
      updateRooms(); emit();
      return res;
    },
    changeRoomPin: async function (code, oldPin, newPin) {
      var lock = locks[code] || await resolveLock(code);
      if (lock.pin_hash) {
        var oldHash = await hashPin(code, oldPin);
        if (oldHash !== lock.pin_hash) return { ok: false, message: "지금 비밀번호가 맞지 않아요." };
      }
      return API.setRoomPin(code, newPin);
    },
    lockRoom: async function (code) {
      code = code || state.roomCode;
      forgetUnlocked(code);
      updateRooms(); emit();
      if (code === state.roomCode) return enterRoom(DEFAULT_ROOM);
      return { ok: true };
    },
    resetLocalLock: function (code) {
      var map = localRooms();
      if (map[code]) { delete map[code]; writeJSON(LS_ROOMS, map); }
      locks[code] = localLock(code);
      forgetUnlocked(code);
      updateRooms(); emit();
      return { ok: true };
    },

    /* 설정 */
    setSettings: function (patch) {
      if (patch.roomName !== undefined) {
        roomNames[state.roomCode] = patch.roomName;
        state.roomName = patch.roomName;
      }
      if (patch.subtitle !== undefined) {
        roomSubs[state.roomCode] = patch.subtitle;
        state.subtitle = patch.subtitle;
      }
      if (patch.roomCode && patch.roomCode !== state.roomCode) {
        saveSettings();
        return enterRoom(patch.roomCode);
      }
      saveSettings();
      updateRooms();
      emit();
    },
    setMe: function (id) {
      state.me = id;
      meByRoom[state.roomCode] = id;
      saveSettings();
      emit();
    },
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

    /* 오케스트레이션 */
    workflowList: function () {
      return state.workflows.slice().sort(function (a, b) {
        return String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at));
      });
    },
    workflowById: function (id) { return findWorkflow(id); },
    logsOf: function (id) {
      return state.workflowlogs
        .filter(function (l) { return l.workflow_id === id; })
        .sort(function (a, b) { return String(a.created_at).localeCompare(String(b.created_at)); });
    },
    addWorkflow: function (doc) {
      doc = doc || {};
      var title = String(doc.title || "").trim();
      if (!title) return null;
      var stage = doc.stage || "proposal";
      var wf = {
        id: uid(), room_code: state.roomCode,
        title: title.slice(0, 140),
        topic_type: doc.topic_type || "sns_carousel",
        stage: stage, status: stageStatus(stage),
        brief: String(doc.brief || "").slice(0, 2000),
        plan_doc: doc.plan_doc || null,
        deliverables: doc.deliverables || null,
        commander_summary: String(doc.commander_summary || "").slice(0, 1000),
        approved_plan_by: "", approved_final_by: "",
        created_at: nowISO(), updated_at: nowISO(),
      };
      state.workflows.push(wf);
      emit(); saveData(); dbWrite("workflows", wf);
      API.addWorkflowLog({
        workflow_id: wf.id, zone: "command", stage: wf.stage,
        agent_name: "퍼프리", agent_role: "지휘자",
        message: "새 안건을 띄웠어요 — " + wf.title,
      });
      return wf;
    },
    updateWorkflow: function (id, patch) {
      var wf = findWorkflow(id);
      if (!wf) return null;
      Object.assign(wf, patch || {});
      wf.updated_at = nowISO();
      emit(); saveData(); dbWrite("workflows", wf);
      return wf;
    },
    setWorkflowStage: function (id, stage, note) {
      var wf = findWorkflow(id);
      if (!wf) return null;
      wf.stage = stage;
      wf.status = stageStatus(stage);
      wf.updated_at = nowISO();
      emit(); saveData(); dbWrite("workflows", wf);
      API.addWorkflowLog({
        workflow_id: id, zone: "command", stage: stage,
        agent_name: "퍼프리", agent_role: "지휘자",
        message: "단계를 옮겼어요 → " + (note || stage),
      });
      return wf;
    },
    approvePlan: function (id, byName) {
      var wf = findWorkflow(id);
      if (!wf) return null;
      var who = actorName(byName);
      wf.stage = "production";
      wf.status = "active";
      wf.approved_plan_by = who;
      wf.updated_at = nowISO();
      emit(); saveData(); dbWrite("workflows", wf);
      API.addWorkflowLog({
        workflow_id: id, zone: "command", stage: "production",
        agent_name: "퍼프리", agent_role: "지휘자",
        message: "✅ 기획안 승인 — " + who + " 님 승인으로 4단계 제작·편집에 들어갑니다.",
      });
      API.sendMessage("command", "✅ [기획 승인] " + wf.title + " — " + who + " 님 승인", state.me);
      return wf;
    },
    approveFinal: function (id, byName) {
      var wf = findWorkflow(id);
      if (!wf) return null;
      var who = actorName(byName);
      wf.stage = "published";
      wf.status = "completed";
      wf.approved_final_by = who;
      wf.updated_at = nowISO();
      emit(); saveData(); dbWrite("workflows", wf);
      API.addWorkflowLog({
        workflow_id: id, zone: "command", stage: "published",
        agent_name: "퍼프리", agent_role: "지휘자",
        message: "🚀 최종 업로드 승인 — " + who + " 님 승인으로 업로드 단계가 완료됐습니다.",
      });
      API.sendMessage("command", "🚀 [업로드 승인] " + wf.title + " — " + who + " 님 승인", state.me);
      return wf;
    },
    requestWorkflowRevision: function (id, kind, feedback, byName) {
      var wf = findWorkflow(id);
      if (!wf) return null;
      var who = actorName(byName);
      var text = String(feedback || "").trim();
      var label = kind === "final" ? "시안" : "기획안";
      wf.status = "revision_requested";
      wf.updated_at = nowISO();
      emit(); saveData(); dbWrite("workflows", wf);
      API.addWorkflowLog({
        workflow_id: id, zone: "command", stage: wf.stage,
        agent_name: who, agent_role: "참여자",
        message: "✏️ " + label + " 수정 요청: " + (text || "(내용 없음)"),
      });
      API.sendMessage("command", "✏️ [" + label + " 수정 요청] " + wf.title + "\n" + (text || ""), state.me);
      return wf;
    },
    addWorkflowLog: function (row) {
      row = row || {};
      var message = String(row.message || "").trim();
      if (!row.workflow_id || !message) return null;
      var item = {
        id: row.id || uid(), workflow_id: row.workflow_id, room_code: state.roomCode,
        stage: row.stage || "", zone: row.zone || "meeting",
        agent_name: (row.agent_name || "게스트").slice(0, 40),
        agent_role: row.agent_role || "참여자",
        message: message.slice(0, 1200),
        artifact_url: row.artifact_url || "",
        created_at: nowISO(),
      };
      state.workflowlogs.push(item);
      emit(); saveData(); dbWrite("workflowlogs", item);
      return item;
    },

    /* DB */
    connect: async function (opts) {
      opts = opts || {};
      if (opts.url) state.db.url = String(opts.url).trim().replace(/\/+$/, "");
      if (opts.key) state.db.key = String(opts.key).trim();
      state.db.enabled = true;
      saveSettings();
      if (!state.db.url || !state.db.key) {
        state.db.enabled = false;
        saveSettings();
        disconnect("로컬 미리보기로 동작합니다.");
        return { ok: false, message: "URL 과 anon key 를 입력해 주세요." };
      }
      if (!sbReady()) {
        disconnect("Supabase 라이브러리를 불러오지 못했어요 (오프라인).", true);
        return { ok: false, message: "Supabase 라이브러리를 불러오지 못했어요. 네트워크를 확인해 주세요." };
      }
      sb = null;
      var res = await enterRoom(state.roomCode);
      if (res.locked) return { ok: true, message: "실시간 연결됨 · 잠긴 방이라 비밀번호가 필요해요." };
      if (state.connection === "live") return { ok: true, message: "실시간 연결됐어요." };
      return { ok: false, message: dbInfo.message || "실시간 연결에 실패했어요." };
    },
    disconnect: disconnect,
    isLive: function () { return state.connection === "live"; },
    inviteLink: function (code) {
      var base = location.origin + location.pathname;
      return base + "?join=" + encodeURIComponent(code || state.roomCode);
    },
  };

  function disconnect(message, offline) {
    teardownRealtime();
    if (offline) { state.db.enabled = false; saveSettings(); }
    setConnection("local", message || "로컬 미리보기");
    loadLocalRoom(state.roomCode);
    updateRooms();
    emit();
  }

  window.HQ = API;
})();
