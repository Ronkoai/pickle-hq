/* ============================================================
 * 갠날이 오피스 — 화면
 * ============================================================ */
(function () {
  "use strict";

  var HQ = window.HQ;
  var state = HQ.state;

  /* ---------- 맵 좌표 (이미지 대비 %) ---------- */
  var ROOMS = {
    command: {
      name: "지휘실", icon: "🎯", x: 44, y: 18.5,
      desc: "대장님과 팀장 비서가 앉는 본부 책상. 급한 결정은 여기서.",
      seats: [{ x: 44.5, y: 43 }, { x: 60, y: 41 }],
      channel: "command",
    },
    boardroom: {
      name: "대회의실", icon: "🏛️", x: 21.5, y: 41,
      desc: "안건을 모아 길게 논의하는 긴 테이블. 여덟 자리.",
      seats: [{ x: 26, y: 53 }, { x: 33, y: 48.5 }],
      channel: "boardroom",
    },
    desk: {
      name: "작업석", icon: "💻", x: 52, y: 55, hidden: true,
      desc: "공동 작업 보드가 놓인 책상 3개. 각자 맡은 일을 처리해요.",
      seats: [{ x: 41, y: 57 }, { x: 63.5, y: 52 }, { x: 57, y: 64 }],
      channel: "boardroom",
    },
    lounge: {
      name: "라운지", icon: "☕", x: 84.5, y: 73.5,
      desc: "소파와 커피 테이블이 있는 쉼터. 잡담은 여기서.",
      seats: [{ x: 77, y: 68 }, { x: 69.5, y: 75 }],
      channel: "lounge",
    },
  };
  var SEAT_KEYS = ["command", "boardroom", "desk", "lounge"];

  var MEMO_COLORS = {
    butter: "#FFF2C9",
    peach: "#FFE3D3",
    mint: "#DDF2E3",
    sky: "#DCEBFB",
    lilac: "#EBE2FA",
    rose: "#FBE0E4",
  };

  var currentView = "map";
  var chatChannel = "boardroom";
  var sheetClose = null;

  /* ---------- DOM helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function timeLabel(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    var now = new Date();
    var sameDay = d.toDateString() === now.toDateString();
    var hm = d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
    if (sameDay) return hm;
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + hm;
  }

  function toast(msg) {
    var root = $("#toastRoot");
    if (!root) return;
    var t = el("div", "toast", msg);
    root.appendChild(t);
    setTimeout(function () {
      t.style.transition = "opacity .3s ease";
      t.style.opacity = "0";
      setTimeout(function () { t.remove(); }, 320);
    }, 2400);
  }
  window.HQ_TOAST = toast;

  function avatarNode(member, size) {
    var box = el("span", "msg-avatar");
    if (member && member.avatar) {
      var img = new Image();
      img.src = member.avatar;
      img.alt = "";
      box.appendChild(img);
    } else {
      box.textContent = (member && member.emoji) || "🐣";
    }
    return box;
  }

  function membersIn(roomKey) {
    return state.members.filter(function (m) { return (m.seat || "desk") === roomKey; });
  }

  function seatPosition(member) {
    var key = member.seat || "desk";
    var room = ROOMS[key] || ROOMS.desk;
    var peers = membersIn(key);
    var idx = peers.findIndex(function (m) { return m.id === member.id; });
    if (idx < 0) idx = 0;
    var seat = room.seats[idx % room.seats.length];
    var wrap = Math.floor(idx / room.seats.length);
    return { x: seat.x + wrap * 2.6, y: seat.y + wrap * 2.2 };
  }

  /* ============================================================
   * 헤더 / 탭
   * ============================================================ */
  function renderHeader() {
    var info = HQ.roomInfo(state.roomCode);
    $("#roomTitle").textContent = "갠날이 오피스";
    $("#bannerRoom").textContent = state.roomName || "갠날이 오피스";
    $("#roomSubtitle").textContent = state.subtitle || "합동 운영 · 실시간 동기화";
    document.title = "갠날이 오피스 · " + info.label + " · 합동 비서실";

    var lockBtn = $("#lockRoomBtn");
    if (info.locked && info.unlocked) {
      lockBtn.hidden = false;
      lockBtn.title = info.label + " 방 잠그기";
    } else {
      lockBtn.hidden = true;
    }

    renderRoomSwitch();
    renderGate();

    var badge = $("#connBadge");
    var text = $("#connText");
    badge.classList.remove("is-live", "is-local");
    if (state.connection === "live") {
      badge.classList.add("is-live");
      text.textContent = "🟢 실시간 연결";
      badge.title = "Supabase 실시간 동기화 중 · 클릭해서 설정";
    } else if (state.connection === "connecting") {
      badge.classList.add("is-local");
      text.textContent = "🟡 연결 중…";
    } else if (state.connection === "gated") {
      badge.classList.add("is-local");
      text.textContent = "🔒 잠긴 방";
      badge.title = "비밀번호를 넣으면 이 방이 열립니다";
    } else {
      badge.classList.add("is-local");
      text.textContent = "🟡 로컬 미리보기";
      badge.title = "이 브라우저에만 저장 중 · 클릭해서 실시간 DB 연결";
    }

    var count = HQ.seededMembers().length;
    $("#bannerCount").textContent = count;
    $("#onlineCount").textContent = HQ.onlineCount();
    $("#roomsOn").textContent = "3개 방 가동";
  }

  /* ---------- 방 전환 (상단 스위처) ---------- */
  function renderRoomSwitch() {
    var wrap = $("#roomSwitch");
    if (!wrap) return;
    var rooms = state.rooms || [];
    var sig = rooms.map(function (r) {
      return [r.code, r.label, r.icon, r.locked, r.unlocked, r.active].join(":");
    }).join("|");
    if (wrap.dataset.sig === sig) return;
    wrap.dataset.sig = sig;
    clear(wrap);

    rooms.forEach(function (r) {
      var b = el("button", "room-tab" + (r.active ? " is-active" : "") +
        (r.unlocked ? " is-open" : "") + (r.locked && !r.unlocked ? " is-locked" : ""));
      b.type = "button";
      b.dataset.room = r.code;
      b.setAttribute("aria-pressed", r.active ? "true" : "false");
      b.appendChild(el("span", "rt-ico", r.icon));
      b.appendChild(el("span", "rt-label", r.label));
      if (r.locked) b.appendChild(el("span", "rt-lock", r.unlocked ? "🔓" : "🔒"));
      b.title = r.name + (r.locked ? (r.unlocked ? " · 이 탭에서 열림" : " · 비밀번호 필요") : " · 공개");
      b.addEventListener("click", function () { selectRoom(r.code); });
      wrap.appendChild(b);
    });
  }

  function selectRoom(code) {
    if (code === state.roomCode && state.dataLoaded && !state.gateRoom) return;
    HQ.enterRoom(code);
  }

  /* ---------- 잠금 게이트 ---------- */
  var gateSig = "";

  function renderGate() {
    var root = $("#gateRoot");
    if (!root) return;
    var code = state.gateRoom;
    if (!code) {
      if (!root.hidden) root.hidden = true;
      gateSig = "";
      document.body.classList.remove("is-gated");
      var appEl = $("#app");
      if (appEl) { appEl.removeAttribute("aria-hidden"); appEl.removeAttribute("inert"); }
      return;
    }
    var info = HQ.roomInfo(code);
    var setup = !info.hasPin;
    var sig = [code, setup ? "setup" : "unlock", info.source].join("|");
    document.body.classList.add("is-gated");
    var appNode = $("#app");
    if (appNode) { appNode.setAttribute("aria-hidden", "true"); appNode.setAttribute("inert", ""); }
    root.hidden = false;
    if (gateSig === sig) return;   // 입력 중 재렌더로 값이 지워지지 않게
    gateSig = sig;

    $("#gateIcon").textContent = info.icon || "🔒";
    $("#gateTitle").textContent = setup ? info.label + " 방을 처음 엽니다" : info.label + " 방은 잠겨 있어요";
    $("#gateDesc").textContent = setup
      ? (info.source === "local"
        ? "로컬 미리보기 모드예요. 이 브라우저에만 적용되는 비밀번호를 지금 정해 주세요. (실시간 DB에 연결하면 모두에게 적용됩니다)"
        : "이 방에는 아직 비밀번호가 없어요. 지금 정하는 비밀번호로 이 방이 잠깁니다.")
      : "비밀번호를 넣으면 이 탭에서만 열려요. 탭을 닫으면 다시 잠깁니다.";
    $("#gatePinLabel").textContent = setup ? "새 비밀번호 (4자리 이상)" : "비밀번호";
    $("#gatePin").placeholder = setup ? "새 비밀번호" : "비밀번호를 입력하세요";
    $("#gateConfirmWrap").hidden = !setup;
    $("#gatePin").value = "";
    $("#gatePin2").value = "";
    $("#gateSubmit").textContent = setup ? "🔐 정하고 열기" : "🔓 열기";
    $("#gateErr").textContent = "";
    $("#gateReset").hidden = !(info.source === "local");

    var pin = $("#gatePin");
    if (!pin.value) setTimeout(function () { try { pin.focus(); } catch (e) {} }, 60);
  }

  async function submitGate(e) {
    if (e) e.preventDefault();
    var code = state.gateRoom;
    if (!code) return;
    var info = HQ.roomInfo(code);
    var pin = $("#gatePin").value;
    var err = $("#gateErr");
    var btn = $("#gateSubmit");
    err.textContent = "";
    if (!pin) { err.textContent = "비밀번호를 입력해 주세요."; $("#gatePin").focus(); return; }

    var setup = !info.hasPin;
    if (setup) {
      if (pin.length < 4) { err.textContent = "4자리 이상으로 정해 주세요."; return; }
      if (pin !== $("#gatePin2").value) { err.textContent = "두 번 입력한 비밀번호가 달라요."; return; }
    }

    btn.disabled = true;
    var res;
    try {
      res = setup ? await HQ.setRoomPin(code, pin) : await HQ.unlockRoom(code, pin);
      if (res && !res.ok) {
        btn.disabled = false;
        err.textContent = res.message || "열지 못했어요.";
        $("#gatePin").select();
        return;
      }
      var opened = await HQ.enterRoom(code);
      btn.disabled = false;
      if (opened && opened.ok) {
        $("#gatePin").value = "";
        $("#gatePin2").value = "";
        toast(info.label + " 방을 열었어요");
        if (pendingJoin) { pendingJoin = false; openInviteSheet(null); }
      }
    } catch (ex) {
      btn.disabled = false;
      err.textContent = "열지 못했어요: " + (ex && ex.message ? ex.message : ex);
    }
  }

  function setView(view) {
    currentView = view;
    $$("#tabs .tab").forEach(function (b) {
      b.classList.toggle("is-active", b.dataset.view === view);
      b.setAttribute("aria-selected", b.dataset.view === view ? "true" : "false");
    });
    $$(".view").forEach(function (v) {
      v.classList.toggle("is-active", v.dataset.view === view);
    });
    renderView(view);
  }

  function renderView(view) {
    if (view === "map") renderMap();
    else if (view === "chat") renderChat();
    else if (view === "tasks") renderTasks();
    else if (view === "members") renderMembers();
    else if (view === "limits") renderLimits();
    else if (view === "memos") renderMemos();
  }

  function renderAll() {
    renderHeader();
    renderView(currentView);
  }

  /* ============================================================
   * 오피스 맵
   * ============================================================ */
  function renderMap() {
    var img = $("#mapImg");
    var src = state.viewMode === "basic" ? "assets/office-map-basic.webp" : "assets/office-map.webp";
    if (img.getAttribute("src") !== src) img.src = src;
    $("#mapStage").dataset.viewmode = state.viewMode;

    $$("#viewModeSeg button").forEach(function (b) {
      b.classList.toggle("is-active", b.dataset.viewmode === state.viewMode);
    });
    var motionBtn = $("#motionBtn");
    motionBtn.setAttribute("aria-pressed", state.motion ? "true" : "false");
    $("#motionState").textContent = state.motion ? "ON" : "OFF";

    var overlay = $("#mapOverlay");
    clear(overlay);

    // 방 핀
    SEAT_KEYS.forEach(function (key) {
      var room = ROOMS[key];
      if (room.hidden) return;
      var pin = el("button", "pin");
      pin.type = "button";
      pin.style.left = room.x + "%";
      pin.style.top = room.y + "%";
      var people = membersIn(key).filter(function (m) { return !m.is_placeholder; });
      var live = people.filter(function (m) { return m.online; }).length;
      if (live) pin.classList.add("is-hot");
      pin.appendChild(el("span", "pin-emoji", room.icon));
      pin.appendChild(el("span", "pin-name", room.name));
      if (people.length) pin.appendChild(el("span", "pin-count", String(people.length)));
      pin.setAttribute("aria-label", room.name + " 둘러보기, " + people.length + "명");
      pin.addEventListener("click", function () { openRoomSheet(key); });
      overlay.appendChild(pin);
    });

    // 좌석 아바타
    state.members.forEach(function (m) {
      var pos = seatPosition(m);
      var btn = el("button", "seat");
      btn.type = "button";
      btn.style.left = pos.x + "%";
      btn.style.top = pos.y + "%";
      if (m.is_placeholder) btn.classList.add("is-empty");
      if (state.motion) btn.classList.add("is-breathing");
      if (!m.online) btn.classList.add("is-offline");
      if (m.id === state.me) btn.classList.add("is-me");

      var inner = el("div", "seat-inner");
      if (m.is_placeholder) {
        inner.appendChild(el("span", "seat-empty", "＋"));
      } else if (m.avatar) {
        var im = new Image();
        im.className = "seat-img";
        im.src = m.avatar;
        im.alt = m.name;
        inner.appendChild(im);
        var dot = el("span", "seat-dot");
        inner.appendChild(dot);
      } else {
        var em = el("span", "seat-emoji", m.emoji || "🐣");
        inner.appendChild(em);
        inner.appendChild(el("span", "seat-dot"));
      }
      var name = el("span", "seat-name");
      name.textContent = m.is_placeholder ? "＋ 초대" : m.name;
      inner.appendChild(name);
      btn.appendChild(inner);

      btn.setAttribute("aria-label", m.is_placeholder ? "빈 자리 — 피클 초대하기" : m.name + " — " + (m.doing || "대기 중"));
      btn.addEventListener("click", function () {
        if (m.is_placeholder) openInviteSheet(m.id);
        else openMemberSheet(m.id);
      });
      overlay.appendChild(btn);
    });

    var bubble = el("div", "map-bubble");
    bubble.id = "mapBubble";
    overlay.appendChild(bubble);

    // 방 스트립
    var strip = $("#roomStrip");
    clear(strip);
    SEAT_KEYS.forEach(function (key) {
      var room = ROOMS[key];
      if (room.hidden) return;
      var people = membersIn(key);
      var chip = el("button", "room-chip");
      chip.type = "button";
      chip.appendChild(el("span", "rc-ico", room.icon));
      var box = el("span", "rc-box");
      box.appendChild(el("span", "rc-name", room.name));
      box.appendChild(el("span", "rc-sub", people.filter(function (m) { return !m.is_placeholder; }).length + "명 대기"));
      chip.appendChild(box);
      chip.addEventListener("click", function () { openRoomSheet(key); });
      strip.appendChild(chip);
    });
  }

  function showBubble(text) {
    var bubble = $("#mapBubble");
    if (!bubble) return;
    bubble.textContent = text;
    bubble.classList.add("is-on");
    clearTimeout(showBubble._t);
    showBubble._t = setTimeout(function () { bubble.classList.remove("is-on"); }, 2600);
  }

  function openRoomSheet(key) {
    var room = ROOMS[key];
    if (!room) return;
    var people = membersIn(key).filter(function (m) { return !m.is_placeholder; });
    var body = document.createDocumentFragment();
    body.appendChild(el("p", "panel-desc", room.desc));

    var list = el("div", "room-sheet-members");
    if (!people.length) {
      list.appendChild(el("span", "hint", "아직 이 방에 앉은 피클이 없어요."));
    }
    people.forEach(function (m) {
      var chip = el("span", "rs-member");
      if (m.avatar) { var im = new Image(); im.src = m.avatar; im.alt = ""; chip.appendChild(im); }
      else chip.appendChild(el("span", "", m.emoji || "🐣"));
      chip.appendChild(el("span", "", m.name));
      list.appendChild(chip);
    });
    body.appendChild(list);

    var actions = el("div", "sheet-actions");
    var enter = el("button", "btn-primary", "🚪 이 방으로 입장");
    enter.type = "button";
    enter.addEventListener("click", function () {
      if (!state.me) return;
      HQ.updateMember(state.me, { seat: key, online: true });
      closeSheet();
      showBubble("🚪 " + room.name + "에 입장했어요");
      toast(room.name + "으로 이동했어요");
    });
    var channelBtn = el("button", "btn-ghost", "💬 " + (HQ.channelById(room.channel).name) + " 열기");
    channelBtn.type = "button";
    channelBtn.addEventListener("click", function () {
      chatChannel = room.channel;
      closeSheet();
      setView("chat");
    });
    var hi = el("button", "btn-ghost", "👋 인사하기");
    hi.type = "button";
    hi.addEventListener("click", function () {
      var me = HQ.memberById(state.me);
      HQ.sendMessage(room.channel, (me ? me.name : "게스트") + "님이 " + room.name + "에서 인사드립니다 👋", state.me);
      closeSheet();
      chatChannel = room.channel;
      setView("chat");
      toast("인사를 보냈어요");
    });
    actions.appendChild(enter);
    actions.appendChild(channelBtn);
    actions.appendChild(hi);
    body.appendChild(actions);

    openSheet(room.icon + " " + room.name, body);
  }

  function openMemberSheet(id) {
    var m = HQ.memberById(id);
    if (!m) return;
    var frag = document.createDocumentFragment();

    var top = el("div", "mc-top");
    top.appendChild(avatarNode(m));
    var info = el("div");
    var nm = el("div", "mc-name", m.name);
    if (m.id === state.me) nm.appendChild(el("span", "mc-badge me", "나"));
    info.appendChild(nm);
    info.appendChild(el("div", "mc-role", m.role || "피클 멤버"));
    top.appendChild(info);
    frag.appendChild(top);

    frag.appendChild(el("div", "notice", "📍 " + (ROOMS[m.seat] ? ROOMS[m.seat].name : "작업석") + " · " + (m.doing || "대기 중")));

    var field = el("div", "field");
    field.appendChild(el("label", "", "현재 위치"));
    var sel = el("select");
    SEAT_KEYS.forEach(function (k) {
      var o = el("option", "", ROOMS[k].icon + " " + ROOMS[k].name);
      o.value = k;
      if ((m.seat || "desk") === k) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener("change", function () {
      HQ.updateMember(m.id, { seat: sel.value });
      toast(ROOMS[sel.value].name + "으로 옮겼어요");
    });
    field.appendChild(sel);
    frag.appendChild(field);

    var field2 = el("div", "field");
    field2.appendChild(el("label", "", "현재 하는 일"));
    var inp = el("input");
    inp.type = "text";
    inp.maxLength = 80;
    inp.value = m.doing || "";
    inp.placeholder = "예: 작업실 보드 정리 중";
    inp.addEventListener("change", function () {
      HQ.updateMember(m.id, { doing: inp.value.trim() });
    });
    field2.appendChild(inp);
    frag.appendChild(field2);

    var actions = el("div", "sheet-actions");
    var hi = el("button", "btn-primary", "👋 인사하기");
    hi.type = "button";
    hi.addEventListener("click", function () {
      var me = HQ.memberById(state.me);
      var roomChannel = (ROOMS[m.seat] || ROOMS.desk).channel;
      HQ.sendMessage(roomChannel, (me ? me.name : "게스트") + ": " + m.name + "님, 안녕하세요! 오늘도 잘 부탁드려요 👋", state.me);
      closeSheet();
      chatChannel = roomChannel;
      setView("chat");
      toast(m.name + "님께 인사를 보냈어요");
    });
    var edit = el("button", "btn-ghost", "✏️ 이름·역할 수정");
    edit.type = "button";
    edit.addEventListener("click", function () { openProfileSheet(m.id); });
    actions.appendChild(hi);
    actions.appendChild(edit);
    frag.appendChild(actions);

    openSheet((m.emoji || "🐣") + " " + m.name, frag);
  }

  function openProfileSheet(id) {
    var m = HQ.memberById(id);
    if (!m) return;
    var frag = document.createDocumentFragment();

    var nameField = el("div", "field");
    nameField.appendChild(el("label", "", "이름"));
    var nameIn = el("input");
    nameIn.type = "text"; nameIn.maxLength = 24; nameIn.value = m.name;
    nameField.appendChild(nameIn);
    frag.appendChild(nameField);

    var roleField = el("div", "field");
    roleField.appendChild(el("label", "", "역할"));
    var roleIn = el("input");
    roleIn.type = "text"; roleIn.maxLength = 40; roleIn.value = m.role || "";
    roleIn.placeholder = "예: 스케줄 비서 · 가족";
    roleField.appendChild(roleIn);
    frag.appendChild(roleField);

    var emojiField = el("div", "field");
    emojiField.appendChild(el("label", "", "이모지 (사진 대신 쓸 캐릭터)"));
    var picker = el("div", "emoji-picker");
    var chosen = m.emoji || "🐣";
    ["🌱", "👨‍🍳", "🐻", "🐰", "🐱", "🐶", "🦊", "🐣", "🌸", "⭐", "🍀", "☕"].forEach(function (em) {
      var b = el("button", "", em);
      b.type = "button";
      if (em === chosen) b.classList.add("is-active");
      b.addEventListener("click", function () {
        chosen = em;
        $$(".emoji-picker button", picker).forEach(function (x) { x.classList.remove("is-active"); });
        b.classList.add("is-active");
      });
      picker.appendChild(b);
    });
    emojiField.appendChild(picker);
    frag.appendChild(emojiField);

    var actions = el("div", "sheet-actions");
    var save = el("button", "btn-primary", "저장");
    save.type = "button";
    save.addEventListener("click", function () {
      var nm = nameIn.value.trim() || m.name;
      HQ.updateMember(m.id, { name: nm, role: roleIn.value.trim() || m.role, emoji: chosen });
      closeSheet();
      toast("프로필을 저장했어요");
    });
    actions.appendChild(save);
    if (m.id !== state.me && /:puffri$/.test(m.id) === false) {
      var free = el("button", "btn-ghost", "자리 비우기");
      free.type = "button";
      free.addEventListener("click", function () {
        if (!confirm(m.name + "님의 자리를 빈 자리로 되돌릴까요?")) return;
        HQ.freeSlot(m.id);
        closeSheet();
        toast("빈 자리로 되돌렸어요");
      });
      actions.appendChild(free);
    }
    frag.appendChild(actions);

    openSheet("✏️ 프로필 수정", frag);
  }

  function openInviteSheet(slotId) {
    var frag = document.createDocumentFragment();
    frag.appendChild(el("p", "panel-desc", "빈 자리에 피클을 앉혀 보세요. 이름·역할·이모지를 정하면 오피스 맵과 비서현황에 바로 나타나요."));

    var slots = state.members.filter(function (m) { return m.is_placeholder; });
    var targetId = slotId || (slots[0] && slots[0].id);

    if (slots.length) {
      var slotField = el("div", "field");
      slotField.appendChild(el("label", "", "앉힐 자리"));
      var slotList = el("div", "slot-list");
      slots.forEach(function (s) {
        var item = el("button", "slot-item");
        item.type = "button";
        if (s.id === targetId) item.style.borderColor = "#C58C50";
        item.appendChild(el("span", "si-emoji", s.emoji || "＋"));
        var box = el("span");
        box.appendChild(el("div", "si-name", ROOMS[s.seat] ? ROOMS[s.seat].name + " · 빈 자리" : "빈 자리"));
        box.appendChild(el("div", "si-role", "클릭해서 이 자리에 등록"));
        item.appendChild(box);
        item.addEventListener("click", function () {
          targetId = s.id;
          $$(".slot-item", slotList).forEach(function (x) { x.style.borderColor = "#EEDFCE"; });
          item.style.borderColor = "#C58C50";
        });
        slotList.appendChild(item);
      });
      slotField.appendChild(slotList);
      frag.appendChild(slotField);
    }

    var nameField = el("div", "field");
    nameField.appendChild(el("label", "", "이름"));
    var nameIn = el("input");
    nameIn.type = "text"; nameIn.maxLength = 24;
    nameIn.placeholder = "예: 정욱 피클";
    nameField.appendChild(nameIn);
    frag.appendChild(nameField);

    var roleField = el("div", "field");
    roleField.appendChild(el("label", "", "역할 (선택)"));
    var roleIn = el("input");
    roleIn.type = "text"; roleIn.maxLength = 40;
    roleIn.placeholder = "예: 가족 · 리서치 담당";
    roleField.appendChild(roleIn);
    frag.appendChild(roleField);

    var emojiField = el("div", "field");
    emojiField.appendChild(el("label", "", "이모지"));
    var picker = el("div", "emoji-picker");
    var chosen = "🐻";
    ["🐻", "🐰", "🐱", "🐶", "🦊", "🐣", "🐼", "🐨", "🌸", "🌱", "⭐", "☕"].forEach(function (em) {
      var b = el("button", "", em);
      b.type = "button";
      if (em === chosen) b.classList.add("is-active");
      b.addEventListener("click", function () {
        chosen = em;
        $$(".emoji-picker button", picker).forEach(function (x) { x.classList.remove("is-active"); });
        b.classList.add("is-active");
      });
      picker.appendChild(b);
    });
    emojiField.appendChild(picker);
    frag.appendChild(emojiField);

    frag.appendChild(el("div", "notice", "실시간 DB(Supabase)를 연결하면 이 초대 링크로 들어온 다른 피클도 같은 방에 합류해요. 연결 전에는 이 브라우저에만 저장됩니다."));

    var actions = el("div", "sheet-actions");
    var join = el("button", "btn-primary", "이 자리에 입주");
    join.type = "button";
    join.addEventListener("click", function () {
      var nm = nameIn.value.trim();
      if (!nm) { nameIn.focus(); toast("이름을 적어 주세요"); return; }
      var m = HQ.addMember({ name: nm, role: roleIn.value.trim(), emoji: chosen }, targetId);
      if (m) {
        HQ.setMe(m.id);
        closeSheet();
        toast(nm + "님 자리를 만들었어요! 🎉");
      }
    });
    actions.appendChild(join);
    frag.appendChild(actions);

    openSheet("＋ 피클 초대", frag);
  }

  /* ============================================================
   * 회의실 (채팅)
   * ============================================================ */
  function renderChat() {
    var wrap = $("#chatChannels");
    clear(wrap);
    HQ.CHANNELS.forEach(function (ch) {
      var b = el("button", "channel-btn" + (chatChannel === ch.id ? " is-active" : ""));
      b.type = "button";
      b.textContent = ch.icon + " " + ch.name;
      b.addEventListener("click", function () {
        chatChannel = ch.id;
        renderChat();
        scrollChat(true);
      });
      wrap.appendChild(b);
    });

    var log = $("#chatLog");
    clear(log);
    var msgs = state.messages
      .filter(function (m) { return (m.channel || "boardroom") === chatChannel; })
      .slice()
      .sort(function (a, b) { return String(a.created_at).localeCompare(String(b.created_at)); });

    if (!msgs.length) {
      var empty = el("div", "chat-empty");
      empty.appendChild(el("div", "", HQ.channelById(chatChannel).icon + " " + HQ.channelById(chatChannel).name));
      empty.appendChild(el("div", "", "첫 메시지를 남겨 보세요."));
      log.appendChild(empty);
    } else {
      msgs.forEach(function (m) {
        var row = el("div", "msg" + (m.author_id === state.me ? " is-mine" : ""));
        var author = HQ.memberById(m.author_id) || { name: m.author_name, emoji: "🐣" };
        row.appendChild(avatarNode(author));
        var body = el("div", "msg-body");
        var meta = el("div", "msg-meta");
        meta.appendChild(el("span", "msg-name", m.author_name || author.name || "게스트"));
        meta.appendChild(el("span", "", timeLabel(m.created_at)));
        body.appendChild(meta);
        body.appendChild(el("div", "msg-text", m.body));
        row.appendChild(body);
        log.appendChild(row);
      });
    }

    var as = $("#chatAs");
    var prev = as.value;
    clear(as);
    var opts = HQ.seededMembers();
    if (!opts.length) opts = state.members.slice(0, 1);
    opts.forEach(function (m) {
      var o = el("option", "", (m.emoji || "🐣") + " " + m.name + (m.id === state.me ? " (나)" : ""));
      o.value = m.id;
      as.appendChild(o);
    });
    as.value = HQ.memberById(state.me) ? state.me : (prev || (opts[0] && opts[0].id) || "");

    $("#chatForm").querySelector("input").placeholder = HQ.channelById(chatChannel).name + "에 메시지 보내기";
  }

  function scrollChat(force) {
    var log = $("#chatLog");
    if (!log) return;
    log.scrollTop = log.scrollHeight;
  }

  function sendChat(e) {
    e.preventDefault();
    var input = $("#chatInput");
    var as = $("#chatAs");
    var text = input.value.trim();
    if (!text) return;
    if (as.value) HQ.setMe(as.value);
    HQ.sendMessage(chatChannel, text, as.value || state.me);
    input.value = "";
    input.focus();
    setTimeout(function () { scrollChat(true); }, 30);
  }

  /* ============================================================
   * 작업실
   * ============================================================ */
  var STATUS = [
    { id: "todo", name: "할 일", icon: "📌" },
    { id: "doing", name: "진행 중", icon: "🔥" },
    { id: "done", name: "완료", icon: "✅" },
  ];

  function renderTasks() {
    var board = $("#taskBoard");
    clear(board);

    STATUS.forEach(function (st) {
      var col = el("section", "task-col");
      col.dataset.status = st.id;
      var head = el("div", "task-col-head");
      head.appendChild(el("span", "", st.icon + " " + st.name));
      var items = state.tasks.filter(function (t) { return (t.status || "todo") === st.id; });
      head.appendChild(el("span", "count", String(items.length)));
      col.appendChild(head);

      if (!items.length) col.appendChild(el("div", "task-empty", "비어 있어요"));

      items.forEach(function (t) {
        var card = el("div", "task-card" + (st.id === "done" ? " is-done" : ""));
        card.appendChild(el("div", "task-title", t.title));
        var foot = el("div", "task-foot");
        var owner = HQ.memberById(t.owner_id);
        var chip = el("span", "owner-chip", (owner ? (owner.emoji || "🐣") : "🐣") + " " + (owner ? owner.name : "미지정"));
        foot.appendChild(chip);

        var acts = el("div", "task-actions");
        var idx = STATUS.findIndex(function (s) { return s.id === st.id; });
        if (idx > 0) {
          var back = el("button", "mini-btn", "←");
          back.type = "button";
          back.title = "이전 단계로";
          back.addEventListener("click", function () { HQ.updateTask(t.id, { status: STATUS[idx - 1].id }); });
          acts.appendChild(back);
        }
        if (idx < STATUS.length - 1) {
          var next = el("button", "mini-btn", "→");
          next.type = "button";
          next.title = "다음 단계로";
          next.addEventListener("click", function () { HQ.updateTask(t.id, { status: STATUS[idx + 1].id }); });
          acts.appendChild(next);
        }
        var del = el("button", "mini-btn danger", "✕");
        del.type = "button";
        del.title = "삭제";
        del.addEventListener("click", function () {
          if (!confirm("이 할 일을 지울까요?\n\n" + t.title)) return;
          HQ.deleteTask(t.id);
        });
        acts.appendChild(del);
        foot.appendChild(acts);
        card.appendChild(foot);
        col.appendChild(card);
      });
      board.appendChild(col);
    });

    var ownerSel = $("#taskOwner");
    var prev = ownerSel.value;
    clear(ownerSel);
    HQ.seededMembers().forEach(function (m) {
      var o = el("option", "", (m.emoji || "🐣") + " " + m.name);
      o.value = m.id;
      ownerSel.appendChild(o);
    });
    if (prev) ownerSel.value = prev;
    if (!ownerSel.value && state.me) ownerSel.value = state.me;
  }

  function addTask(e) {
    e.preventDefault();
    var input = $("#taskTitle");
    var title = input.value.trim();
    if (!title) { input.focus(); return; }
    HQ.addTask(title, $("#taskOwner").value || state.me);
    input.value = "";
    input.focus();
  }

  /* ============================================================
   * 비서현황
   * ============================================================ */
  function renderMembers() {
    var stats = $("#memberStats");
    clear(stats);
    var total = HQ.seededMembers().length;
    var online = HQ.onlineCount();
    var free = state.members.filter(function (m) { return m.is_placeholder; }).length;
    [
      { n: total, l: "입주 비서" },
      { n: online, l: "온라인" },
      { n: free, l: "빈 자리" },
    ].forEach(function (s) {
      var c = el("div", "stat-card");
      c.appendChild(el("div", "stat-num", String(s.n)));
      c.appendChild(el("div", "stat-lab", s.l));
      stats.appendChild(c);
    });

    var grid = $("#memberGrid");
    clear(grid);
    state.members.forEach(function (m) {
      var card = el("article", "member-card" + (m.is_placeholder ? " is-empty" : ""));
      var top = el("div", "mc-top");
      var av = el("div", "mc-avatar");
      if (m.avatar) { var im = new Image(); im.src = m.avatar; im.alt = ""; av.appendChild(im); }
      else av.textContent = m.emoji || "＋";
      top.appendChild(av);

      var info = el("div");
      var nm = el("div", "mc-name");
      nm.appendChild(document.createTextNode(m.name));
      if (m.id === state.me) nm.appendChild(el("span", "mc-badge me", "나"));
      if (m.is_placeholder) nm.appendChild(el("span", "mc-badge off", "빈 자리"));
      else nm.appendChild(el("span", "mc-badge" + (m.online ? "" : " off"), m.online ? "ON" : "OFF"));
      info.appendChild(nm);
      info.appendChild(el("div", "mc-role", m.role || "피클 멤버"));
      top.appendChild(info);
      card.appendChild(top);

      if (m.is_placeholder) {
        var cta = el("button", "btn-soft", "＋ 이 자리에 피클 등록");
        cta.type = "button";
        cta.addEventListener("click", function () { openInviteSheet(m.id); });
        card.appendChild(cta);
      } else {
        var f1 = el("div", "mc-field");
        f1.appendChild(el("label", "", "위치"));
        var sel = el("select");
        SEAT_KEYS.forEach(function (k) {
          var o = el("option", "", ROOMS[k].name);
          o.value = k;
          if ((m.seat || "desk") === k) o.selected = true;
          sel.appendChild(o);
        });
        sel.addEventListener("change", function () { HQ.updateMember(m.id, { seat: sel.value }); });
        f1.appendChild(sel);
        card.appendChild(f1);

        var f2 = el("div", "mc-field");
        f2.appendChild(el("label", "", "하는 일"));
        var inp = el("input");
        inp.type = "text";
        inp.maxLength = 80;
        inp.value = m.doing || "";
        inp.placeholder = "현재 하는 일";
        inp.addEventListener("change", function () { HQ.updateMember(m.id, { doing: inp.value.trim() }); });
        f2.appendChild(inp);
        card.appendChild(f2);

        var acts = el("div", "mc-actions");
        var toggle = el("button", "btn-soft", m.online ? "🌙 자리 비우기" : "🟢 돌아오기");
        toggle.type = "button";
        toggle.addEventListener("click", function () {
          HQ.updateMember(m.id, { online: !m.online });
          toast(m.name + (m.online ? "님을 오프라인으로" : "님을 온라인으로") + " 바꿨어요");
        });
        var edit = el("button", "btn-ghost", "✏️ 편집");
        edit.type = "button";
        edit.addEventListener("click", function () { openProfileSheet(m.id); });
        acts.appendChild(toggle);
        acts.appendChild(edit);
        card.appendChild(acts);
      }
      grid.appendChild(card);
    });
  }

  /* ============================================================
   * AI 한도
   * ============================================================ */
  function renderLimits() {
    var list = $("#limitList");
    clear(list);
    if (!state.limits.length) {
      list.appendChild(el("div", "memo-empty", "아직 한도 항목이 없어요. ＋ 로 추가해 보세요."));
      return;
    }
    state.limits.forEach(function (l) {
      var card = el("article", "limit-card");
      var member = HQ.memberById(l.member_id);
      var pct = l.total > 0 ? Math.min(100, Math.round((Number(l.used) / Number(l.total)) * 100)) : 0;
      var cls = pct >= 85 ? "danger" : pct >= 60 ? "warn" : "";

      var top = el("div", "lim-top");
      var who = el("div", "lim-who");
      var av = el("div", "lim-avatar");
      if (member && member.avatar) { var im = new Image(); im.src = member.avatar; im.alt = ""; av.appendChild(im); }
      else av.textContent = member ? (member.emoji || "🐣") : "⚡";
      who.appendChild(av);
      var lab = el("div");
      lab.appendChild(el("div", "lim-label", l.label || "AI 사용량"));
      lab.appendChild(el("div", "lim-sub", (member ? member.name : "공용") + " · 리셋 " + (l.reset_at || "미정") + " · " + pct + "%"));
      who.appendChild(lab);
      top.appendChild(who);

      var vals = el("div", "lim-values");
      vals.appendChild(el("span", "lim-used", String(l.used)));
      vals.appendChild(el("span", "lim-total", "/ " + l.total));
      top.appendChild(vals);
      card.appendChild(top);

      var gauge = el("div", "gauge");
      var fill = el("div", "gauge-fill" + (cls ? " " + cls : ""));
      fill.style.width = pct + "%";
      gauge.appendChild(fill);
      card.appendChild(gauge);

      var bottom = el("div", "lim-bottom");
      bottom.appendChild(el("span", "lim-reset", "업데이트 " + timeLabel(l.updated_at)));
      var controls = el("div", "lim-controls");
      var inp = el("input", "lim-input");
      inp.type = "number";
      inp.min = "0";
      inp.step = "1";
      inp.value = String(l.used);
      inp.setAttribute("aria-label", l.label + " 사용량");
      inp.addEventListener("change", function () {
        var v = Math.max(0, Number(inp.value) || 0);
        HQ.updateLimit(l.id, { used: v });
      });
      controls.appendChild(inp);
      var resetBtn = el("button", "mini-btn", "0으로");
      resetBtn.type = "button";
      resetBtn.addEventListener("click", function () { HQ.updateLimit(l.id, { used: 0 }); });
      controls.appendChild(resetBtn);
      var del = el("button", "mini-btn danger", "✕");
      del.type = "button";
      del.addEventListener("click", function () {
        if (!confirm("이 한도 항목을 지울까요?")) return;
        HQ.deleteLimit(l.id);
      });
      controls.appendChild(del);
      bottom.appendChild(controls);
      card.appendChild(bottom);
      list.appendChild(card);
    });
  }

  function openLimitSheet() {
    var frag = document.createDocumentFragment();
    function field(labelText, node) {
      var f = el("div", "field");
      f.appendChild(el("label", "", labelText));
      f.appendChild(node);
      return f;
    }
    var labelIn = el("input");
    labelIn.type = "text"; labelIn.placeholder = "예: 퍼프리 · 주간 크레딧"; labelIn.maxLength = 40;

    var memberSel = el("select");
    HQ.seededMembers().forEach(function (m) {
      var o = el("option", "", (m.emoji || "🐣") + " " + m.name);
      o.value = m.id;
      memberSel.appendChild(o);
    });

    var usedIn = el("input"); usedIn.type = "number"; usedIn.min = "0"; usedIn.value = "0";
    var totalIn = el("input"); totalIn.type = "number"; totalIn.min = "1"; totalIn.value = "100";
    var resetIn = el("input"); resetIn.type = "text"; resetIn.value = "매일 09:00"; resetIn.placeholder = "예: 매일 09:00";

    frag.appendChild(field("항목 이름", labelIn));
    frag.appendChild(field("대상 피클", memberSel));
    var row = el("div", "field-row");
    row.appendChild(field("사용량", usedIn));
    row.appendChild(field("한도", totalIn));
    frag.appendChild(row);
    frag.appendChild(field("리셋 시간", resetIn));

    var actions = el("div", "sheet-actions");
    var add = el("button", "btn-primary", "추가");
    add.type = "button";
    add.addEventListener("click", function () {
      var m = HQ.memberById(memberSel.value);
      HQ.addLimit({
        label: labelIn.value.trim() || ((m ? m.name : "공용") + " · AI 사용량"),
        member_id: memberSel.value,
        used: Number(usedIn.value) || 0,
        total: Number(totalIn.value) || 100,
        reset_at: resetIn.value.trim(),
      });
      closeSheet();
      toast("한도 항목을 추가했어요");
    });
    actions.appendChild(add);
    frag.appendChild(actions);
    openSheet("⚡ 한도 항목 추가", frag);
  }

  /* ============================================================
   * 메모
   * ============================================================ */
  var memoColor = "butter";

  function renderMemos() {
    var board = $("#memoBoard");
    clear(board);
    var memos = state.memos.slice().sort(function (a, b) {
      if (!!b.pinned !== !!a.pinned) return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      return String(b.created_at).localeCompare(String(a.created_at));
    });
    if (!memos.length) {
      board.appendChild(el("div", "memo-empty", "아직 메모가 없어요. 첫 포스트잇을 붙여 보세요."));
    }
    memos.forEach(function (memo) {
      var card = el("article", "memo" + (memo.pinned ? " is-pinned" : ""));
      card.style.background = MEMO_COLORS[memo.color] || MEMO_COLORS.butter;
      card.appendChild(el("div", "memo-body", memo.body));
      card.appendChild(el("div", "memo-meta", (memo.author_name || "게스트") + " · " + timeLabel(memo.created_at)));
      var tools = el("div", "memo-tools");
      var pin = el("button", "", memo.pinned ? "📌" : "📍");
      pin.type = "button";
      pin.title = memo.pinned ? "고정 해제" : "위에 고정";
      pin.addEventListener("click", function () { HQ.updateMemo(memo.id, { pinned: !memo.pinned }); });
      var del = el("button", "", "✕");
      del.type = "button";
      del.title = "삭제";
      del.addEventListener("click", function () {
        if (!confirm("이 메모를 지울까요?")) return;
        HQ.deleteMemo(memo.id);
      });
      tools.appendChild(pin);
      tools.appendChild(del);
      card.appendChild(tools);
      board.appendChild(card);
    });

    var sw = $("#memoSwatches");
    if (!sw.childElementCount) {
      Object.keys(MEMO_COLORS).forEach(function (key) {
        var b = el("button", "swatch" + (key === memoColor ? " is-active" : ""));
        b.type = "button";
        b.style.background = MEMO_COLORS[key];
        b.setAttribute("aria-label", key);
        b.addEventListener("click", function () {
          memoColor = key;
          $$(".swatch").forEach(function (x) { x.classList.remove("is-active"); });
          b.classList.add("is-active");
        });
        sw.appendChild(b);
      });
    }
  }

  function addMemo(e) {
    e.preventDefault();
    var ta = $("#memoBody");
    var body = ta.value.trim();
    if (!body) { ta.focus(); return; }
    HQ.addMemo(body, memoColor, false);
    ta.value = "";
    toast("메모를 붙였어요 📝");
  }

  /* ============================================================
   * 시트(모달)
   * ============================================================ */
  function openSheet(title, body) {
    var root = $("#sheetRoot");
    $("#sheetTitle").textContent = title;
    var host = $("#sheetBody");
    clear(host);
    if (typeof body === "string") host.appendChild(el("div", "", body));
    else host.appendChild(body);
    root.hidden = false;
    document.body.style.overflow = "hidden";
    sheetClose = function () { closeSheet(); };
  }
  function closeSheet() {
    var root = $("#sheetRoot");
    root.hidden = true;
    document.body.style.overflow = "";
    sheetClose = null;
  }

  /* ---------- 설정 ---------- */
  function openSettings() {
    var frag = document.createDocumentFragment();
    function field(labelText, node, help) {
      var f = el("div", "field");
      f.appendChild(el("label", "", labelText));
      f.appendChild(node);
      if (help) f.appendChild(el("div", "help", help));
      return f;
    }

    /* ───── 방 / 잠금 ───── */
    var info = HQ.roomInfo(state.roomCode);
    var roomBox = el("div", "set-room");
    var rTop = el("div", "set-room-top");
    rTop.appendChild(el("span", "set-room-ico", info.icon));
    var rText = el("div", "set-room-box");
    rText.appendChild(el("div", "set-room-name", info.label + " · " + info.name));
    rText.appendChild(el("div", "set-room-code", "room_code: " + state.roomCode));
    rTop.appendChild(rText);
    rTop.appendChild(el("span", "set-chip" + (!info.locked ? "" : (info.unlocked ? " open" : " locked")),
      !info.locked ? "공개" : (info.unlocked ? "열림" : "잠김")));
    roomBox.appendChild(rTop);
    frag.appendChild(roomBox);

    if (!info.locked) {
      frag.appendChild(el("p", "hint", "공개 체험용 방은 링크를 받은 누구나 들어와요. 가정·업무 방은 비밀번호로 잠겨 있습니다."));
    } else if (!info.unlocked) {
      frag.appendChild(el("p", "hint", "이 방은 아직 잠겨 있어요. 위쪽 방 선택에서 비밀번호를 넣어 열 수 있습니다."));
    } else {
      var oldIn = el("input");
      oldIn.type = "password"; oldIn.setAttribute("inputmode", "numeric");
      oldIn.placeholder = "지금 비밀번호"; oldIn.autocomplete = "current-password";
      frag.appendChild(field("비밀번호 변경 — 지금 비밀번호", oldIn));

      var newIn = el("input");
      newIn.type = "password"; newIn.setAttribute("inputmode", "numeric");
      newIn.placeholder = "새 비밀번호 (4자리 이상)"; newIn.autocomplete = "new-password";
      frag.appendChild(field("새 비밀번호", newIn));

      var new2In = el("input");
      new2In.type = "password"; new2In.setAttribute("inputmode", "numeric");
      new2In.placeholder = "새 비밀번호 한 번 더"; new2In.autocomplete = "new-password";
      frag.appendChild(field("새 비밀번호 확인", new2In));

      var pinActions = el("div", "sheet-actions");
      var changeBtn = el("button", "btn-primary", "🔑 비밀번호 변경");
      changeBtn.type = "button";
      changeBtn.addEventListener("click", async function () {
        if (newIn.value.length < 4) { toast("새 비밀번호는 4자리 이상으로 정해 주세요"); newIn.focus(); return; }
        if (newIn.value !== new2In.value) { toast("새 비밀번호 두 번 입력이 달라요"); new2In.focus(); return; }
        changeBtn.disabled = true;
        var res = await HQ.changeRoomPin(state.roomCode, oldIn.value, newIn.value);
        changeBtn.disabled = false;
        if (res && res.ok) {
          oldIn.value = newIn.value = new2In.value = "";
          toast("비밀번호를 바꿨어요" + (res.source === "local" ? " (이 브라우저에만 저장)" : ""));
        } else {
          toast((res && res.message) || "비밀번호를 바꾸지 못했어요");
        }
      });
      var lockNow = el("button", "btn-ghost", "🔒 지금 잠그기");
      lockNow.type = "button";
      lockNow.addEventListener("click", function () {
        closeSheet();
        HQ.lockRoom(state.roomCode);
        toast("방을 잠갔어요");
      });
      pinActions.appendChild(changeBtn);
      pinActions.appendChild(lockNow);
      frag.appendChild(pinActions);

      if (info.source === "local") {
        var resetBtn = el("button", "btn-ghost", "로컬 미리보기 잠금 초기화");
        resetBtn.type = "button";
        resetBtn.style.marginTop = "8px";
        resetBtn.addEventListener("click", function () {
          if (!confirm("이 브라우저에만 저장된 방 잠금을 지울까요? (실시간 DB의 비밀번호는 그대로예요)")) return;
          HQ.resetLocalLock(state.roomCode);
          toast("로컬 잠금을 지웠어요");
          closeSheet();
        });
        frag.appendChild(resetBtn);
      }
      frag.appendChild(el("p", "hint", "비밀번호는 SHA-256 해시로만 저장돼요. 저장소에도, 이 화면에도 평문은 남지 않습니다."));
    }

    frag.appendChild(el("hr", "sep"));

    var nameIn = el("input");
    nameIn.type = "text"; nameIn.maxLength = 30; nameIn.value = state.roomName || "";
    frag.appendChild(field("비서실 이름", nameIn));

    var subIn = el("input");
    subIn.type = "text"; subIn.maxLength = 40; subIn.value = state.subtitle || "";
    frag.appendChild(field("부제", subIn, "예: 합동 운영 · 실시간 동기화"));

    var meSel = el("select");
    HQ.seededMembers().forEach(function (m) {
      var o = el("option", "", (m.emoji || "🐣") + " " + m.name);
      o.value = m.id;
      if (m.id === state.me) o.selected = true;
      meSel.appendChild(o);
    });
    frag.appendChild(field("내 피클", meSel));

    var saveBasics = el("div", "sheet-actions");
    var saveBtn = el("button", "btn-primary", "저장");
    saveBtn.type = "button";
    saveBtn.addEventListener("click", function () {
      HQ.setSettings({ roomName: nameIn.value.trim() || "갠날이 오피스", subtitle: subIn.value.trim() || "합동 운영 · 실시간 동기화" });
      if (meSel.value) HQ.setMe(meSel.value);
      toast("저장했어요");
    });
    saveBasics.appendChild(saveBtn);
    frag.appendChild(saveBasics);

    frag.appendChild(el("hr", "sep"));
    var h = el("div", "panel-title", "🔗 실시간 DB (Supabase 무료)");
    h.style.fontSize = "15px";
    h.style.margin = "16px 0 6px";
    frag.appendChild(h);
    frag.appendChild(el("p", "hint", "URL 과 anon key 를 넣으면 이 페이지를 여는 모든 피클이 같은 방을 실시간으로 함께 씁니다. 비워 두면 이 브라우저에만 저장됩니다."));

    var urlIn = el("input");
    urlIn.type = "url"; urlIn.placeholder = "https://xxxx.supabase.co"; urlIn.value = state.db.url || "";
    frag.appendChild(field("Project URL", urlIn));

    var keyIn = el("input");
    keyIn.type = "text"; keyIn.placeholder = "eyJhbGciOi... (anon public key)"; keyIn.value = state.db.key || "";
    frag.appendChild(field("Anon key", keyIn));

    var status = el("div", "notice" + (state.connection === "live" ? " ok" : ""));
    status.textContent = state.connection === "live"
      ? "🟢 실시간 연결됨 · " + state.roomCode
      : "🟡 로컬 미리보기" + (HQ.dbInfo.message ? " · " + HQ.dbInfo.message : "");
    frag.appendChild(status);

    var dbActions = el("div", "sheet-actions");
    var connectBtn = el("button", "btn-primary", "연결하기");
    connectBtn.type = "button";
    connectBtn.addEventListener("click", async function () {
      connectBtn.disabled = true;
      connectBtn.textContent = "연결 중…";
      var res = await HQ.connect({ url: urlIn.value, key: keyIn.value });
      connectBtn.disabled = false;
      connectBtn.textContent = "연결하기";
      status.textContent = (res.ok ? "🟢 " : "🟡 ") + res.message;
      status.className = "notice" + (res.ok ? " ok" : "");
      if (res.ok) toast("실시간 DB에 연결했어요");
    });
    dbActions.appendChild(connectBtn);

    var localBtn = el("button", "btn-ghost", "로컬 미리보기로");
    localBtn.type = "button";
    localBtn.addEventListener("click", function () {
      HQ.disconnect("로컬 미리보기로 전환했어요.", true);
      status.textContent = "🟡 로컬 미리보기";
      status.className = "notice";
      toast("로컬 미리보기로 전환했어요");
    });
    dbActions.appendChild(localBtn);
    frag.appendChild(dbActions);

    var invite = el("div", "sheet-actions");
    var copyBtn = el("button", "btn-ghost", "🔗 이 방 초대 링크 복사");
    copyBtn.type = "button";
    copyBtn.addEventListener("click", function () {
      var link = HQ.inviteLink();
      var done = function () { toast("초대 링크를 복사했어요: " + link); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(done).catch(function () { fallbackCopy(link, done); });
      } else fallbackCopy(link, done);
    });
    invite.appendChild(copyBtn);

    var schemaBtn = el("button", "btn-ghost", "📄 schema.sql 열기");
    schemaBtn.type = "button";
    schemaBtn.addEventListener("click", function () { window.open("supabase/schema.sql", "_blank", "noopener"); });
    invite.appendChild(schemaBtn);
    frag.appendChild(invite);

    frag.appendChild(el("p", "hint", "초대 링크는 지금 열려 있는 방(" + HQ.roomInfo(state.roomCode).label + ")으로 연결됩니다. 잠긴 방 링크는 비밀번호를 넣어야 열려요."));

    openSheet("⚙️ 설정", frag);
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { toast("복사 실패 — 링크: " + text); }
    ta.remove();
  }

  /* ============================================================
   * 초대 / 방 링크 (?join= , ?room=)
   * ============================================================ */
  var pendingJoin = false;

  async function handleJoinLink() {
    var params = new URLSearchParams(location.search);
    var join = params.get("join");
    var room = params.get("room");
    if (!join && !room) return false;
    var code = join || room;
    try {
      var clean = location.origin + location.pathname;
      history.replaceState({}, "", clean);
    } catch (e) {}
    pendingJoin = !!join;
    var res = await HQ.enterRoom(code);
    if (join && res && res.ok) {
      openInviteSheet(null);
      pendingJoin = false;
    }
    return true;
  }

  /* ============================================================
   * 이벤트 연결 + 시작
   * ============================================================ */
  function bind() {
    $$("#tabs .tab").forEach(function (b) {
      b.addEventListener("click", function () { setView(b.dataset.view); });
    });

    $$("#viewModeSeg button").forEach(function (b) {
      b.addEventListener("click", function () { HQ.setViewMode(b.dataset.viewmode); });
    });

    $("#motionBtn").addEventListener("click", function () {
      HQ.setMotion(!state.motion);
      toast("움직임 " + (state.motion ? "ON" : "OFF"));
    });

    $("#settingsBtn").addEventListener("click", openSettings);
    $("#footSettings").addEventListener("click", openSettings);
    $("#connBadge").addEventListener("click", openSettings);
    $("#lockRoomBtn").addEventListener("click", async function () {
      if (!confirm("이 방을 잠글까요?\n\n이 탭에서 닫히고 공개 체험용 방으로 돌아갑니다.")) return;
      await HQ.lockRoom(state.roomCode);
      toast("방을 잠갔어요");
    });
    $("#gateForm").addEventListener("submit", submitGate);
    $("#gateBack").addEventListener("click", function () {
      pendingJoin = false;
      HQ.enterRoom(HQ.DEFAULT_ROOM);
    });
    $("#gateReset").addEventListener("click", function () {
      var code = state.gateRoom;
      if (!code) return;
      if (!confirm("이 브라우저에만 저장된 방 잠금을 지울까요?\n\n실시간 DB의 비밀번호는 그대로 둡니다.")) return;
      HQ.resetLocalLock(code);
      gateSig = "";
      renderGate();
      toast("로컬 잠금을 지웠어요");
    });
    $("#inviteBtn").addEventListener("click", function () { openInviteSheet(null); });
    $("#limitAddBtn").addEventListener("click", openLimitSheet);

    $("#chatForm").addEventListener("submit", sendChat);
    $("#chatAs").addEventListener("change", function () { if (this.value) HQ.setMe(this.value); });
    $("#taskForm").addEventListener("submit", addTask);
    $("#memoForm").addEventListener("submit", addMemo);

    $("#sheetRoot").addEventListener("click", function (e) {
      if (e.target.dataset && e.target.dataset.close) closeSheet();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && sheetClose) closeSheet();
    });
  }

  function start() {
    bind();
    HQ.onChange(function () {
      var log = $("#chatLog");
      var atBottom = log ? (log.scrollHeight - log.scrollTop - log.clientHeight < 60) : true;
      renderAll();
      if (currentView === "chat" && atBottom) setTimeout(function () { scrollChat(true); }, 0);
    });
    HQ.init();
    setView("map");
    setTimeout(function () { scrollChat(true); }, 100);
    handleJoinLink();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
