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

    renderWorkTab();
  }

  /* ---------- 오케스트레이션 탭 (업무용·가정용 방) ---------- */
  var lastRenderedRoom = null;
  var workAutoOpened = false;
  var familyOrchSeen = false;   // 가정용 방에서 이 보드를 한 번이라도 열어 봤는지 (NEW 배지용)

  function renderWorkTab() {
    var tab = $("#tabWork");
    var tabs = $("#tabs");
    if (!tab || !tabs) return;
    var on = isOrchRoom(state.roomCode);
    var onWork = state.roomCode === WORK_ROOM;
    tab.hidden = !on;
    tabs.classList.toggle("is-wide", on);

    // 방마다 보드 이름과 안내 문구를 바꾼다.
    var title = $("#workTitle");
    var desc = $("#workDesc");
    if (title) title.textContent = onWork ? "🎬 업무 오케스트레이션" : "🎬 가족 오케스트레이션";
    if (desc) desc.textContent = onWork
      ? "발제 → 토론·기획 → 기획 검증 → 제작·편집 → 시안 검수 → 업로드. 에이전트가 어느 구역에서 무엇을 했는지 한 줄기로 봅니다."
      : "발제 → 의견 모으기 → 계획 검증 → 준비·섭외 → 최종 확인 → 마무리. 가족 피클이 어느 구역에서 무엇을 조사하고 정리했는지 한 줄기로 봅니다.";

    // 가정용 방에는 새로 열린 보드임을 작게 알려 준다 (한 번 열어 보면 사라짐)
    var badge = $("#tabWorkNew");
    if (badge) badge.hidden = !(on && !onWork && !familyOrchSeen);

    if (lastRenderedRoom !== state.roomCode) {
      lastRenderedRoom = state.roomCode;
      workAutoOpened = false;
      workSel = null;
      workRevise = "";
      workReviseDraft = "";
      workZone = "all";
      workLogRole = "지휘자";
      if (!on && currentView === "work") setView("map");
    }
    // 업무용 방에 들어오면(잠금 해제 후 데이터가 올라오면) 오케스트레이션을 먼저 보여 준다.
    // 방문당 한 번만 — 이후에는 사용자가 고른 탭을 그대로 존중한다.
    // 가정용 방은 라운지·회의실 대화가 중심이므로 기본 탭(오피스 맵)을 그대로 둔다.
    if (onWork && !workAutoOpened && !state.gateRoom && state.dataLoaded) {
      workAutoOpened = true;
      if (currentView === "map") setView("work");
    }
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
    if (view === "work") {
      familyOrchSeen = true;
      var newBadge = $("#tabWorkNew");
      if (newBadge) newBadge.hidden = true;
    }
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
    else if (view === "work") renderWork();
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
   * 오케스트레이션 (업무용·가정용 방)
   *   업무 : 발제 → 토론·기획 → 기획 검증 → 제작·편집 → 시안 검수 → 업로드 완료
   *   가정 : 발제 → 의견 모으기 → 계획 검증 → 준비·섭외 → 최종 확인 → 마무리
   *   단계 id 는 두 방이 같은 것을 쓴다 (보기 이름만 방에 맞게 바뀐다).
   * ============================================================ */
  var WORK_ROOM = "gannali-work";
  var FAMILY_ROOM = "gannali-family";
  var ORCH_ROOMS = [WORK_ROOM, FAMILY_ROOM];   // 공개 체험용 방은 기존 6탭 유지
  function isOrchRoom(code) { return ORCH_ROOMS.indexOf(code) >= 0; }
  function isFamilyRoom() { return state.roomCode === FAMILY_ROOM; }

  var WORK_STEPS = [
    { id: "proposal",     no: 1, label: "발제",       hint: "안건을 올리고 목표·타깃·제약을 적습니다." },
    { id: "discussion",   no: 2, label: "토론·기획",  hint: "라운지·회의실에서 역할별 의견을 모으고 기획안을 만듭니다." },
    { id: "plan_review",  no: 3, label: "기획 검증",  hint: "지휘자 기획안을 참여자가 승인하거나 수정을 요청합니다." },
    { id: "production",   no: 4, label: "제작·편집",  hint: "작업실에서 컷 이미지·카피·편집을 만듭니다." },
    { id: "final_review", no: 5, label: "시안 검수",  hint: "최종 시안을 확인하고 업로드를 승인합니다." },
    { id: "published",    no: 6, label: "업로드 완료", hint: "채널에 올리고 링크와 성과를 회수합니다." }
  ];
  var FAMILY_STEPS = [
    { id: "proposal",     no: 1, label: "발제",        hint: "무엇을 정할지 올리고 날짜·인원·예산 같은 조건을 적습니다." },
    { id: "discussion",   no: 2, label: "의견 모으기", hint: "라운지·회의실에서 가족 의견과 후보를 모읍니다." },
    { id: "plan_review",  no: 3, label: "계획 검증",   hint: "정리된 계획안을 가족이 확인하고 승인하거나 고칠 점을 남깁니다." },
    { id: "production",   no: 4, label: "준비·섭외",   hint: "예약·장보기 목록·준비물·역할 나누기를 실제로 채웁니다." },
    { id: "final_review", no: 5, label: "최종 확인",   hint: "시간·장소·준비물을 마지막으로 한 번 더 확인합니다." },
    { id: "published",    no: 6, label: "마무리",      hint: "끝난 뒤 정리와 사진·기록을 남깁니다." }
  ];
  function steps() { return isFamilyRoom() ? FAMILY_STEPS : WORK_STEPS; }
  var WORK_ZONES = [
    { id: "lounge",  name: "라운지", icon: "☕" },
    { id: "meeting", name: "회의실", icon: "🏛️" },
    { id: "studio",  name: "작업실", icon: "🎬" },
    { id: "command", name: "지휘실", icon: "🎯" }
  ];
  var WORK_ROLES = ["지휘자", "리서치", "카피라이터", "팩트체커", "디자이너", "참여자"];
  var FAMILY_ROLES = ["지휘자", "일정·조사", "요리·메뉴", "정리·기록", "참여자"];
  function roles() { return isFamilyRoom() ? FAMILY_ROLES : WORK_ROLES; }
  var WORK_AGENTS = [
    { name: "퍼프리", role: "지휘자" },
    { name: "Hermes", role: "리서치" },
    { name: "Orca", role: "카피라이터" },
    { name: "Codex", role: "디자이너" },
    { name: "T3", role: "디자이너" },
    { name: "용재", role: "참여자" }
  ];
  var FAMILY_AGENTS = [
    { name: "퍼프리", role: "지휘자" },
    { name: "오이", role: "일정·조사" },
    { name: "쿠마", role: "정리·기록" },
    { name: "용재", role: "참여자" },
    { name: "정욱", role: "참여자" },
    { name: "하린", role: "참여자" }
  ];
  function agents() { return isFamilyRoom() ? FAMILY_AGENTS : WORK_AGENTS; }
  var WORK_TOPICS = [
    { id: "sns_carousel", name: "SNS 캐러셀", icon: "🎠" },
    { id: "shorts", name: "숏폼 영상", icon: "🎞️" },
    { id: "blog", name: "블로그·원고", icon: "📝" },
    { id: "product_detail", name: "상세페이지", icon: "🛍️" },
    { id: "etc", name: "기타 업무", icon: "📌" }
  ];
  var FAMILY_TOPICS = [
    { id: "family_event", name: "가족 모임·외식", icon: "🍽️" },
    { id: "family_trip", name: "여행·나들이", icon: "🚗" },
    { id: "family_errands", name: "살림·장보기", icon: "🛒" },
    { id: "family_archive", name: "사진·문서 정리", icon: "🗂️" },
    { id: "etc", name: "기타", icon: "📌" }
  ];
  function topics() { return isFamilyRoom() ? FAMILY_TOPICS : WORK_TOPICS; }

  var workSel = null;          // 선택한 안건 id
  var workZone = "all";        // 타임라인 구역 필터
  var workRevise = "";         // 열려 있는 수정 요청 입력창 (plan | final)
  var workReviseDraft = "";
  var workLogAgent = "퍼프리";
  var workLogRole = "지휘자";
  var workLogZone = "meeting";
  var workLogDraft = "";
  var workLogArtifact = "";
  var workApiOpen = false;

  function stepIndex(stage) {
    var S = steps();
    for (var i = 0; i < S.length; i++) if (S[i].id === stage) return i;
    return 0;
  }
  function stepLabel(stage) {
    var i = stepIndex(stage);
    return (i + 1) + ". " + steps()[i].label;
  }
  function zoneOf(id) {
    for (var i = 0; i < WORK_ZONES.length; i++) if (WORK_ZONES[i].id === id) return WORK_ZONES[i];
    return { id: id, name: id || "기타", icon: "📌" };
  }
  function topicOf(id) {
    var all = WORK_TOPICS.concat(FAMILY_TOPICS);
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return { id: id, name: id || "안건", icon: "📌" };
  }
  function statusMeta(s) {
    if (s === "waiting_approval") return { cls: "wait", label: "⏳ 승인 대기" };
    if (s === "revision_requested") return { cls: "rev", label: "✏️ 수정 요청" };
    if (s === "completed") return { cls: "done", label: "✅ 완료" };
    return { cls: "live", label: "🟢 진행 중" };
  }
  function actorLabel() {
    var m = HQ.memberById(state.me);
    return m ? m.name : "대장님";
  }
  function safeUrl(u) {
    u = String(u || "").trim();
    return /^https?:\/\//i.test(u) ? u : "";
  }
  function presetOf(name) {
    var n = String(name || "").trim().toLowerCase();
    var list = agents();
    for (var i = 0; i < list.length; i++) {
      if (list[i].name.toLowerCase() === n) return list[i];
    }
    return null;
  }
  function kv(label, value) {
    var row = el("div", "wf-kv");
    row.appendChild(el("span", "wf-kv-l", label));
    row.appendChild(el("span", "wf-kv-v", value));
    return row;
  }
  function workPanel(title, icon) {
    var s = el("section", "wf-panel");
    s.appendChild(el("h4", "wf-panel-title", icon + " " + title));
    return s;
  }

  function renderWork() {
    var root = $("#workRoot");
    if (!root) return;

    // 실시간 업데이트로 다시 그려도 읽던 위치가 튀지 않게
    var scrollY = window.scrollY || window.pageYOffset || 0;
    var activeId = document.activeElement && document.activeElement.id ? document.activeElement.id : "";
    var caret = null;
    if (activeId) {
      try {
        var prev = document.getElementById(activeId);
        if (prev && prev.selectionStart != null) caret = [prev.selectionStart, prev.selectionEnd];
      } catch (e) {}
    }

    clear(root);
    if (!isOrchRoom(state.roomCode)) {
      root.appendChild(el("div", "wf-empty", "오케스트레이션 보드는 업무용·가정용 방에서 동작합니다."));
      return;
    }

    var list = HQ.workflowList();
    var wf = null;
    if (list.length) {
      for (var i = 0; i < list.length; i++) if (list[i].id === workSel) wf = list[i];
      if (!wf) wf = list[0];
      workSel = wf.id;
    }

    root.appendChild(buildWorkBar(list, wf));
    if (!wf) {
      root.appendChild(buildWorkEmpty());
    } else {
      root.appendChild(buildWorkflowCard(wf));
      root.appendChild(buildTimeline(wf));
      root.appendChild(buildApiPanel(wf));
    }

    if (activeId) {
      try {
        var next = document.getElementById(activeId);
        if (next) {
          next.focus();
          if (caret) next.setSelectionRange(caret[0], caret[1]);
        }
      } catch (e) {}
    }
    if (Math.abs((window.scrollY || 0) - scrollY) > 2) {
      window.scrollTo(0, scrollY);
      requestAnimationFrame(function () { window.scrollTo(0, scrollY); });
    }
  }

  function buildWorkBar(list, wf) {
    var bar = el("div", "wf-bar");
    var chips = el("div", "wf-chips");
    if (!list.length) chips.appendChild(el("span", "hint", "아직 안건이 없어요."));
    list.forEach(function (w) {
      var sm = statusMeta(w.status);
      var b = el("button", "wf-chip" + (wf && w.id === wf.id ? " is-on" : ""));
      b.type = "button";
      b.appendChild(el("span", "wf-chip-dot " + sm.cls));
      b.appendChild(el("span", "wf-chip-title", w.title));
      b.appendChild(el("span", "wf-chip-stage", stepLabel(w.stage)));
      b.title = w.title + " · " + sm.label;
      b.addEventListener("click", function () {
        if (workSel === w.id) return;
        workSel = w.id; workRevise = ""; workZone = "all";
        renderWork();
      });
      chips.appendChild(b);
    });
    bar.appendChild(chips);
    var add = el("button", "btn-ghost wf-new", "＋ 새 오케스트레이션 안건");
    add.type = "button";
    add.addEventListener("click", openWorkflowSheet);
    bar.appendChild(add);
    return bar;
  }

  function buildWorkEmpty() {
    var fam = isFamilyRoom();
    var box = el("div", "wf-empty-card");
    box.appendChild(el("div", "wf-empty-ico", "🎬"));
    box.appendChild(el("h3", "wf-empty-title", fam ? "첫 가족 안건을 띄워 보세요" : "첫 안건을 띄워 보세요"));
    box.appendChild(el("p", "wf-empty-desc", fam
      ? "발제 → 의견 모으기 → 계획 검증 → 준비·섭외 → 최종 확인 → 마무리까지, 6단계 문을 지나며 가족 피클이 일합니다. 승인 문은 가족만 열 수 있어요."
      : "발제 → 토론·기획 → 기획 검증 → 제작·편집 → 시안 검수 → 업로드까지, 6단계 문을 지나며 에이전트가 일합니다. 승인 문은 참여자만 열 수 있어요."));
    var b = el("button", "btn-primary", "＋ 새 오케스트레이션 안건");
    b.type = "button";
    b.addEventListener("click", openWorkflowSheet);
    box.appendChild(b);
    return box;
  }

  function buildWorkflowCard(wf) {
    var card = el("article", "wf-card");
    var head = el("header", "wf-card-head");
    var sm = statusMeta(wf.status);
    var tp = topicOf(wf.topic_type);

    var tags = el("div", "wf-tags");
    tags.appendChild(el("span", "wf-type", tp.icon + " " + tp.name));
    tags.appendChild(el("span", "wf-status " + sm.cls, sm.label));
    tags.appendChild(el("span", "wf-stage-tag", "현재 " + stepLabel(wf.stage)));
    head.appendChild(tags);

    head.appendChild(el("h3", "wf-title", wf.title));

    var meta = el("div", "wf-meta");
    meta.appendChild(el("span", "", "발제 " + timeLabel(wf.created_at)));
    meta.appendChild(el("span", "", "최근 " + timeLabel(wf.updated_at || wf.created_at)));
    meta.appendChild(el("span", "", "기획 승인 " + (wf.approved_plan_by || "—")));
    meta.appendChild(el("span", "", "최종 승인 " + (wf.approved_final_by || "—")));
    head.appendChild(meta);
    card.appendChild(head);

    card.appendChild(buildSteps(wf));

    var gate = buildGate(wf);
    if (gate) card.appendChild(gate);

    var grid = el("div", "wf-grid");
    grid.appendChild(buildBrief(wf));
    grid.appendChild(buildSummary(wf));
    card.appendChild(grid);

    card.appendChild(buildPlanPanel(wf));
    card.appendChild(buildDeliverables(wf));
    return card;
  }

  function buildSteps(wf) {
    var S = steps();
    var now = stepIndex(wf.stage);
    var wrap = el("div", "wf-steps-wrap");
    var pct = (now / (S.length - 1)) * 100;
    var track = el("div", "wf-progress");
    var fill = el("div", "wf-progress-fill");
    fill.style.width = pct + "%";
    track.appendChild(fill);
    wrap.appendChild(track);

    var ol = el("ol", "wf-steps");
    S.forEach(function (s, i) {
      var li = el("li", "wf-step" + (i < now ? " is-done" : i === now ? " is-now" : ""));
      var b = el("button", "wf-step-btn");
      b.type = "button";
      b.title = s.no + ". " + s.label + " — " + s.hint;
      b.appendChild(el("span", "wf-step-no", i < now ? "✓" : String(s.no)));
      b.appendChild(el("span", "wf-step-label", s.label));
      b.setAttribute("aria-current", i === now ? "step" : "false");
      b.addEventListener("click", function () {
        if (wf.stage === s.id) return;
        if (!confirm("안건 단계를 옮길까요?\n\n" + stepLabel(wf.stage) + "  →  " + s.no + ". " + s.label)) return;
        HQ.setWorkflowStage(wf.id, s.id, s.no + ". " + s.label);
        toast(s.no + ". " + s.label + " 단계로 옮겼어요");
      });
      li.appendChild(b);
      ol.appendChild(li);
    });
    wrap.appendChild(ol);
    wrap.appendChild(el("p", "wf-step-hint", "🧭 " + S[now].hint));
    return wrap;
  }

  function buildGate(wf) {
    var fam = isFamilyRoom();
    var isPlan = wf.stage === "plan_review";
    var isFinal = wf.stage === "final_review";
    if (!isPlan && !isFinal) return null;
    var kind = isFinal ? "final" : "plan";

    var box = el("div", "wf-gate" + (isFinal ? " is-final" : ""));
    var top = el("div", "wf-gate-top");
    top.appendChild(el("span", "wf-gate-ico", isFinal ? "🚀" : "✅"));
    var txt = el("div", "wf-gate-text");
    txt.appendChild(el("div", "wf-gate-title", isFinal
      ? (fam ? "5. 최종 확인 — 마무리해도 될까요" : "5. 시안 검수 — 업로드 승인이 필요해요")
      : (fam ? "3. 계획 검증 — 계획안 승인이 필요해요" : "3. 기획 검증 — 기획안 승인이 필요해요")));
    txt.appendChild(el("div", "wf-gate-desc", isFinal
      ? (fam ? "시간·장소·준비물을 확인한 뒤 승인하면 6. 마무리로 넘어갑니다." : "시안을 확인한 뒤 승인하면 6. 업로드 완료로 넘어갑니다.")
      : (fam ? "정리된 계획안을 확인하세요. 승인하면 4. 준비·섭외가 시작됩니다." : "지휘자 기획안을 확인하세요. 승인하면 4. 제작·편집이 시작됩니다.")));
    top.appendChild(txt);
    top.appendChild(el("span", "wf-gate-owner", "승인자 · " + actorLabel()));
    box.appendChild(top);

    if (wf.status === "revision_requested") {
      box.appendChild(el("div", "wf-gate-note", "✏️ 수정 요청이 접수됐어요. 에이전트가 반영한 뒤 다시 승인을 요청합니다."));
    }

    var actions = el("div", "wf-gate-actions");
    var approve = el("button", "btn-approve", isFinal
      ? (fam ? "🚀 마무리 승인" : "🚀 최종 업로드 승인")
      : (fam ? "✅ 계획안 승인" : "✅ 기획안 승인"));
    approve.type = "button";
    approve.addEventListener("click", function () {
      var msg = isFinal
        ? (fam ? "마무리 단계로 넘어갈까요?\n\n6. 마무리로 넘어갑니다." : "최종 업로드를 승인할까요?\n\n6. 업로드 완료로 넘어갑니다.")
        : (fam ? "계획안을 승인할까요?\n\n4. 준비·섭외 단계로 넘어갑니다." : "기획안을 승인할까요?\n\n4. 제작·편집 단계로 넘어갑니다.");
      if (!confirm(msg)) return;
      workRevise = ""; workReviseDraft = "";
      if (isFinal) HQ.approveFinal(wf.id); else HQ.approvePlan(wf.id);
      toast(isFinal
        ? (fam ? "마무리 승인했어요 🚀" : "업로드를 승인했어요 🚀")
        : (fam ? "계획안을 승인했어요 ✅" : "기획안을 승인했어요 ✅"));
    });
    var revise = el("button", "btn-ghost", isFinal
      ? (fam ? "✏️ 고칠 점 남기기" : "✏️ 시안 수정 요청")
      : (fam ? "✏️ 고칠 점 남기기" : "✏️ 수정 요청"));
    revise.type = "button";
    revise.addEventListener("click", function () {
      workRevise = (workRevise === kind) ? "" : kind;
      renderWork();
    });
    actions.appendChild(approve);
    actions.appendChild(revise);
    box.appendChild(actions);

    if (workRevise === kind) {
      var form = el("div", "wf-revise");
      var ta = el("textarea");
      ta.id = "wfRevise";
      ta.rows = 3;
      ta.maxLength = 600;
      ta.value = workReviseDraft;
      ta.placeholder = isFinal
        ? (fam
          ? "예: 넷째 주 토요일은 안 되니 금요일 저녁으로 바꿔 주세요."
          : "예: 3번 컷 제품 사진이 어두워요. 밝은 컷으로 바꿔 주세요.")
        : (fam
          ? "예: 아이들까지 8명으로 잡아 주세요. 주차되는 곳이면 좋겠어요."
          : "예: 5컷 영양 수치는 라벨 실측값으로 바꿔 주세요.");
      ta.addEventListener("input", function () { workReviseDraft = ta.value; });
      form.appendChild(ta);
      var row = el("div", "wf-revise-actions");
      var send = el("button", "btn-primary", fam ? "요청 보내기" : "수정 요청 보내기");
      send.type = "button";
      send.addEventListener("click", function () {
        var text = ta.value.trim();
        if (!text) { ta.focus(); toast("수정할 부분을 적어 주세요"); return; }
        workRevise = ""; workReviseDraft = "";
        HQ.requestWorkflowRevision(wf.id, kind, text);
        toast(fam ? "요청을 보냈어요 ✏️" : "수정 요청을 보냈어요 ✏️");
      });
      var cancel = el("button", "btn-ghost", "취소");
      cancel.type = "button";
      cancel.addEventListener("click", function () { workRevise = ""; workReviseDraft = ""; renderWork(); });
      row.appendChild(send);
      row.appendChild(cancel);
      form.appendChild(row);
      box.appendChild(form);
    }
    return box;
  }

  function buildBrief(wf) {
    var p = workPanel("안건 브리프", "📌");
    if (wf.brief) p.appendChild(el("p", "wf-text", wf.brief));
    else p.appendChild(el("p", "hint", isFamilyRoom()
      ? "브리프가 아직 없어요. 발제 단계에서 정하려는 것과 조건(날짜·인원·예산 등)을 적어 두세요."
      : "브리프가 아직 없어요. 발제 단계에서 목표·타깃·제약을 적어 두세요."));
    return p;
  }

  function buildSummary(wf) {
    var p = workPanel("지휘자 요약", "🎯");
    if (wf.commander_summary) p.appendChild(el("p", "wf-text", wf.commander_summary));
    else p.appendChild(el("p", "hint", "2단계(" + steps()[1].label + ")가 끝나면 지휘자가 3줄 요약을 올립니다."));
    return p;
  }

  function buildPlanPanel(wf) {
    var p = workPanel("기획안", "🗂️");
    var doc = wf.plan_doc;
    if (!doc || (typeof doc === "object" && !Object.keys(doc).length)) {
      p.appendChild(el("p", "hint", isFamilyRoom()
        ? "계획안은 2단계(" + steps()[1].label + ")에서 지휘자가 정리해 올립니다."
        : "기획안은 2단계(" + steps()[1].label + ")에서 지휘자가 정리해 올립니다."));
      return p;
    }
    if (typeof doc === "string") {
      p.appendChild(el("p", "wf-text", doc));
      return p;
    }
    var known = false;
    if (doc.goal) { p.appendChild(kv("목표", doc.goal)); known = true; }
    if (doc.target) { p.appendChild(kv("타깃", doc.target)); known = true; }
    if (doc.format) { p.appendChild(kv("형식", doc.format)); known = true; }
    if (doc.hook) { p.appendChild(kv("훅", doc.hook)); known = true; }
    if (Array.isArray(doc.slides) && doc.slides.length) {
      known = true;
      var ol = el("ol", "wf-slides");
      doc.slides.forEach(function (s, i) {
        var li = el("li", "wf-slide");
        var no = el("span", "wf-slide-no", String(s.no || (i + 1)));
        li.appendChild(no);
        var body = el("div", "wf-slide-body");
        var line = el("div", "wf-slide-title");
        if (s.role) line.appendChild(el("span", "wf-slide-role", s.role));
        line.appendChild(document.createTextNode(s.title || ""));
        body.appendChild(line);
        if (s.body) body.appendChild(el("div", "wf-slide-text", s.body));
        li.appendChild(body);
        ol.appendChild(li);
      });
      p.appendChild(ol);
    }
    if (doc.caption) { p.appendChild(kv("캡션", doc.caption)); known = true; }
    if (Array.isArray(doc.hashtags) && doc.hashtags.length) {
      known = true;
      var tags = el("div", "wf-hashtags");
      doc.hashtags.forEach(function (t) { tags.appendChild(el("span", "wf-hashtag", t)); });
      p.appendChild(tags);
    }
    if (Array.isArray(doc.checks) && doc.checks.length) {
      known = true;
      p.appendChild(el("div", "wf-kv-l wf-checks-title", "검수 체크리스트"));
      var ul = el("ul", "wf-checks");
      doc.checks.forEach(function (c) { ul.appendChild(el("li", "", c)); });
      p.appendChild(ul);
    }
    if (!known) {
      var pre = el("pre", "wf-json");
      try { pre.textContent = JSON.stringify(doc, null, 2); } catch (e) { pre.textContent = String(doc); }
      p.appendChild(pre);
    }
    return p;
  }

  function buildDeliverables(wf) {
    var p = workPanel("산출물", "📦");
    var d = wf.deliverables;
    if (!d || (typeof d === "object" && !Object.keys(d).length)) {
      p.appendChild(el("p", "hint", isFamilyRoom()
        ? "4단계(" + steps()[3].label + ")에서 예약 확인·장보기 목록·준비물이 여기에 쌓입니다."
        : "4단계(" + steps()[3].label + ")에서 컷 이미지·카피·업로드 링크가 여기에 쌓입니다."));
      return p;
    }
    if (typeof d === "string") {
      p.appendChild(el("p", "wf-text", d));
      return p;
    }
    if (d.channel) p.appendChild(kv("채널", d.channel));
    if (d.aspect) p.appendChild(kv("규격", d.aspect));
    if (d.status) p.appendChild(kv("상태", d.status));
    if (d.pipeline) p.appendChild(kv("흐름", d.pipeline));
    if (d.note) p.appendChild(kv("메모", d.note));
    if (Array.isArray(d.assets) && d.assets.length) {
      var grid = el("div", "wf-assets");
      d.assets.forEach(function (a) {
        var url = safeUrl(a && a.url);
        var name = (a && a.name) || url || "산출물";
        if (url) {
          var link = el("a", "wf-asset");
          link.href = url;
          link.target = "_blank";
          link.rel = "noopener";
          if (/\.(png|jpe?g|webp|gif)$/i.test(url)) {
            var im = new Image();
            im.src = url; im.alt = name; im.loading = "lazy";
            link.appendChild(im);
          }
          link.appendChild(el("span", "wf-asset-name", name));
          grid.appendChild(link);
        } else {
          grid.appendChild(el("span", "wf-asset-name", name));
        }
      });
      p.appendChild(grid);
    }
    if (d.upload_url) {
      var u = safeUrl(d.upload_url);
      if (u) {
        var al = el("a", "wf-upload-link", "🔗 업로드된 게시물 열기");
        al.href = u; al.target = "_blank"; al.rel = "noopener";
        p.appendChild(al);
      }
    }
    return p;
  }

  function buildTimeline(wf) {
    var sec = el("section", "wf-timeline");
    var head = el("div", "tl-head");
    head.appendChild(el("h4", "wf-panel-title", "🧭 역할별 에이전트 타임라인"));
    var logs = HQ.logsOf(wf.id);
    head.appendChild(el("span", "tl-count", String(logs.length)));
    sec.appendChild(head);
    sec.appendChild(el("p", "panel-desc", "라운지·회의실·작업실·지휘실에서 누가 어떤 의견을 냈고 무엇을 올렸는지 시간순으로 봅니다."));

    var zones = el("div", "tl-zones");
    var all = el("button", "tl-zone" + (workZone === "all" ? " is-on" : ""));
    all.type = "button";
    all.textContent = "🗂️ 전체 " + logs.length;
    all.addEventListener("click", function () { workZone = "all"; renderWork(); });
    zones.appendChild(all);
    WORK_ZONES.forEach(function (z) {
      var n = logs.filter(function (l) { return l.zone === z.id; }).length;
      var b = el("button", "tl-zone" + (workZone === z.id ? " is-on" : ""));
      b.type = "button";
      b.textContent = z.icon + " " + z.name + " " + n;
      b.addEventListener("click", function () { workZone = z.id; renderWork(); });
      zones.appendChild(b);
    });
    sec.appendChild(zones);

    var list = el("ol", "tl-list");
    var filtered = workZone === "all" ? logs : logs.filter(function (l) { return l.zone === workZone; });
    if (!filtered.length) list.appendChild(el("li", "tl-empty", "이 구역에는 아직 기록이 없어요."));
    filtered.forEach(function (l) {
      var z = zoneOf(l.zone);
      var li = el("li", "tl-item");
      li.dataset.role = l.agent_role || "참여자";
      li.appendChild(el("span", "tl-dot"));
      var body = el("div", "tl-body");
      var meta = el("div", "tl-meta");
      meta.appendChild(el("b", "tl-name", l.agent_name || "게스트"));
      meta.appendChild(el("span", "role-chip", l.agent_role || "참여자"));
      if (/^orca/i.test(l.agent_name || "") || /^orca-/i.test(l.agent_role || "")) {
        meta.appendChild(el("span", "orca-chip", "🤖 Orca"));
      }
      meta.appendChild(el("span", "zone-chip", z.icon + " " + z.name));
      if (l.stage) meta.appendChild(el("span", "stage-chip", stepLabel(l.stage)));
      meta.appendChild(el("span", "tl-time", timeLabel(l.created_at)));
      body.appendChild(meta);
      body.appendChild(el("p", "tl-msg", l.message));
      var art = safeUrl(l.artifact_url);
      if (art) {
        var a = el("a", "tl-art", "📎 산출물 열기");
        a.href = art; a.target = "_blank"; a.rel = "noopener";
        body.appendChild(a);
      }
      li.appendChild(body);
      list.appendChild(li);
    });
    sec.appendChild(list);
    sec.appendChild(buildLogForm(wf));
    return sec;
  }

  function buildLogForm(wf) {
    var form = el("form", "tl-form");
    form.appendChild(el("div", "tl-form-title", "✍️ 에이전트 의견·테스트 메시지 올리기"));

    var row1 = el("div", "tl-form-row");
    var agent = el("input", "tl-agent");
    agent.id = "wfLogAgent";
    agent.type = "text";
    agent.maxLength = 40;
    agent.placeholder = "에이전트 이름";
    agent.value = workLogAgent;
    agent.setAttribute("list", "wfAgentList");
    row1.appendChild(agent);

    var roleSel = el("select", "tl-select");
    roles().forEach(function (r) {
      var o = el("option", "", r);
      o.value = r;
      if (r === workLogRole) o.selected = true;
      roleSel.appendChild(o);
    });
    row1.appendChild(roleSel);

    var zoneSel = el("select", "tl-select");
    WORK_ZONES.forEach(function (z) {
      var o = el("option", "", z.icon + " " + z.name);
      o.value = z.id;
      if (z.id === workLogZone) o.selected = true;
      zoneSel.appendChild(o);
    });
    row1.appendChild(zoneSel);
    form.appendChild(row1);

    agent.addEventListener("input", function () {
      workLogAgent = agent.value;
      var p = presetOf(agent.value);
      if (p) { roleSel.value = p.role; workLogRole = p.role; }
    });
    roleSel.addEventListener("change", function () { workLogRole = roleSel.value; });
    zoneSel.addEventListener("change", function () { workLogZone = zoneSel.value; });

    var dl = el("datalist");
    dl.id = "wfAgentList";
    agents().forEach(function (a) {
      var o = el("option");
      o.value = a.name;
      dl.appendChild(o);
    });
    form.appendChild(dl);

    var msg = el("input", "tl-msg-input");
    msg.id = "wfLogMsg";
    msg.type = "text";
    msg.maxLength = 1200;
    msg.placeholder = isFamilyRoom()
      ? "예: 집에서 30분 거리 후보 3곳을 찾았습니다. 주차·룸 여부까지 비교해 정리했습니다."
      : "예: 3컷 제품 사진 밝기 확인했습니다. 다음 컷으로 넘어갑니다.";
    msg.value = workLogDraft;
    msg.addEventListener("input", function () { workLogDraft = msg.value; });
    form.appendChild(msg);

    var row2 = el("div", "tl-form-row");
    var art = el("input", "tl-art-input");
    art.id = "wfLogArt";
    art.type = "url";
    art.placeholder = "산출물 URL (선택 · https://…)";
    art.value = workLogArtifact;
    art.addEventListener("input", function () { workLogArtifact = art.value; });
    row2.appendChild(art);

    var send = el("button", "btn-primary", "타임라인에 올리기");
    send.type = "submit";
    row2.appendChild(send);
    form.appendChild(row2);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var text = msg.value.trim();
      if (!text) { msg.focus(); toast("내용을 적어 주세요"); return; }
      var payload = {
        workflow_id: wf.id,
        stage: wf.stage,
        zone: zoneSel.value,
        agent_name: agent.value.trim() || "게스트",
        agent_role: roleSel.value,
        message: text,
        artifact_url: safeUrl(art.value)
      };
      workLogDraft = "";
      workLogArtifact = "";
      HQ.addWorkflowLog(payload);
      toast("타임라인에 남겼어요");
    });

    return form;
  }

  function codeBlock(text) {
    var wrap = el("div", "wf-code-wrap");
    var pre = el("pre", "wf-code");
    pre.textContent = text;
    var btn = el("button", "copy-btn", "복사");
    btn.type = "button";
    btn.addEventListener("click", function () {
      var done = function () { toast("API 예시를 복사했어요"); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
      } else fallbackCopy(text, done);
    });
    wrap.appendChild(pre);
    wrap.appendChild(btn);
    return wrap;
  }

  function apiSnippet(wf) {
    var base = (state.db.url || "https://YOUR-PROJECT.supabase.co").replace(/\/+$/, "");
    var key = state.db.key || "$SUPABASE_ANON_KEY";
    var id = wf.id;
    var stage = wf.stage;
    var room = state.roomCode;
    var fam = isFamilyRoom();
    var ex = (fam ? FAMILY_AGENTS : WORK_AGENTS)[1] || { name: "에이전트", role: "참여자" };
    return [
      "# 갠날이 오피스 · " + (fam ? "가정용 방" : "업무용 방") + " 오케스트레이션 API",
      "# 공개 anon(publishable) 키 기준 — 이 페이지가 이미 쓰는 키입니다. 개인 비밀키가 아닙니다.",
      'SB="' + base + '"',
      'KEY="' + key + '"',
      "",
      "# 1) 안건 목록 읽기 (최근 수정순)",
      'curl -s "$SB/rest/v1/office_workflows?room_code=eq.' + room + '&select=*&order=updated_at.desc" \\',
      '  -H "apikey: $KEY" -H "Authorization: Bearer $KEY"',
      "",
      "# 2) 이 안건 하나 읽기 (계획안·산출물·승인 기록 포함)",
      'curl -s "$SB/rest/v1/office_workflows?id=eq.' + id + '&select=*" \\',
      '  -H "apikey: $KEY" -H "Authorization: Bearer $KEY"',
      "",
      "# 3) 토론·조사 로그 올리기 (INSERT · id는 비워도 되고 직접 만들어도 됩니다)",
      'curl -s -X POST "$SB/rest/v1/office_workflow_logs" \\',
      '  -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \\',
      '  -H "Content-Type: application/json" -H "Prefer: return=minimal" \\',
      "  -d '{\"id\":\"" + (fam ? "oei" : "hermes") + "-$(date +%s)\",\"workflow_id\":\"" + id + "\",",
      "       \"room_code\":\"" + room + "\",\"stage\":\"" + stage + "\",\"zone\":\"meeting\",",
      "       \"agent_name\":\"" + ex.name + "\",\"agent_role\":\"" + ex.role + "\",",
      "       \"message\":\"조사·정리 결과 요약\",\"artifact_url\":\"\"}'",
      "",
      "# 4) 단계·상태 바꾸기 (PATCH)",
      'curl -s -X PATCH "$SB/rest/v1/office_workflows?id=eq.' + id + '" \\',
      '  -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \\',
      '  -H "Content-Type: application/json" \\',
      "  -d '{\"stage\":\"production\",\"status\":\"active\",\"updated_at\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}'",
      "",
      "# 5) 새 로그를 실시간으로 받기 (웹 JS)",
      "supabase.channel('" + (fam ? "family" : "work") + "').on('postgres_changes',",
      "  { event: 'INSERT', schema: 'public', table: 'office_workflow_logs' },",
      "  function (p) { console.log(p.new) }).subscribe()"
    ].join("\n");
  }

  function buildApiPanel(wf) {
    var sec = el("section", "wf-api");
    var toggle = el("button", "wf-api-toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", workApiOpen ? "true" : "false");
    toggle.appendChild(el("span", "wf-api-ico", "🔌"));
    toggle.appendChild(el("span", "wf-api-title", isFamilyRoom()
      ? "에이전트 연동 API — 퍼프리 · 오이 · 쿠마 · 가족 피클"
      : "에이전트 연동 API — Hermes · Codex · Orca · T3 · 퍼프리"));
    toggle.appendChild(el("span", "wf-api-state", workApiOpen ? "접기 ▲" : "펼치기 ▼"));
    toggle.addEventListener("click", function () {
      workApiOpen = !workApiOpen;
      renderWork();
    });
    sec.appendChild(toggle);
    if (!workApiOpen) return sec;

    var body = el("div", "wf-api-body");
    body.appendChild(el("p", "wf-api-desc", "외부 에이전트는 이 REST API로 안건을 읽고, 토론 로그·산출물을 올리고, 단계를 바꿀 수 있습니다. 앱을 열지 않아도 같은 안건을 봅니다."));
    body.appendChild(codeBlock(apiSnippet(wf)));

    body.appendChild(el("div", "wf-kv-l wf-api-sub", "필드 규격"));
    var fields = [
      ["workflow_id", "office_workflows.id (예: " + wf.id + ")"],
      ["zone", "lounge | meeting | studio | command"],
      ["agent_role", roles().join(" | ")],
      ["stage", "proposal | discussion | plan_review | production | final_review | published"],
      ["status", "active | waiting_approval | revision_requested | completed"],
      ["artifact_url", "산출물 주소 (http/https만 허용)"]
    ];
    var dl = el("dl", "wf-spec");
    fields.forEach(function (f) {
      dl.appendChild(el("dt", "", f[0]));
      dl.appendChild(el("dd", "", f[1]));
    });
    body.appendChild(dl);
    body.appendChild(el("p", "wf-api-note", isFamilyRoom()
      ? "⚠️ 이 보드는 공개 anon 키로 동작하는 화면 잠금 수준입니다. 가족 연락처·주소·계좌 같은 개인정보는 안건에 적지 마세요."
      : "⚠️ 이 보드는 공개 anon 키로 동작하는 화면 잠금 수준입니다. 민감한 계약 정보·개인정보는 안건에 적지 마세요."));
    sec.appendChild(body);
    return sec;
  }

  function openWorkflowSheet() {
    var fam = isFamilyRoom();
    var frag = document.createDocumentFragment();
    frag.appendChild(el("p", "panel-desc", fam
      ? "가족 안건을 새로 띄웁니다. 가정용 방을 여는 가족 피클에게 실시간으로 보입니다."
      : "안건을 새로 띄웁니다. 업무용 방을 여는 모든 피클에게 실시간으로 보입니다."));

    function field(labelText, node, help) {
      var f = el("div", "field");
      f.appendChild(el("label", "", labelText));
      f.appendChild(node);
      if (help) f.appendChild(el("div", "help", help));
      return f;
    }

    var titleIn = el("input");
    titleIn.type = "text";
    titleIn.maxLength = 140;
    titleIn.placeholder = fam
      ? "예: 연말 가족 모임 — 장소·메뉴·일정 정하기"
      : "예: [2호] 저당 불고기 유튜브 숏폼 3편";
    frag.appendChild(field("안건 제목", titleIn));

    var typeSel = el("select");
    topics().forEach(function (t) {
      var o = el("option", "", t.icon + " " + t.name);
      o.value = t.id;
      typeSel.appendChild(o);
    });
    frag.appendChild(field("유형", typeSel));

    var briefIn = el("textarea");
    briefIn.rows = 4;
    briefIn.maxLength = 2000;
    briefIn.placeholder = fam
      ? "정하려는 것과 조건을 3~4줄로. 예) 12월 넷째 주 토요일 저녁, 6명, 일산 근처, 1인 5만원 안. 주차되는 곳."
      : "목표·타깃·제약을 3~4줄로. 예) 인스타 8컷으로 저당 불고기 3종 소개. 영양 수치 확정 전 업로드 금지.";
    frag.appendChild(field("브리프", briefIn));

    var stageSel = el("select");
    var S = steps();
    [
      { id: "proposal", name: S[0].no + ". " + S[0].label },
      { id: "discussion", name: S[1].no + ". " + S[1].label },
      { id: "plan_review", name: S[2].no + ". " + S[2].label + "(승인 대기)" }
    ].forEach(function (s) {
      var o = el("option", "", s.name);
      o.value = s.id;
      stageSel.appendChild(o);
    });
    frag.appendChild(field("시작 단계", stageSel, "이미 계획안이 있으면 3단계로 바로 띄워 승인부터 받을 수 있어요."));

    var actions = el("div", "sheet-actions");
    var create = el("button", "btn-primary", "안건 띄우기");
    create.type = "button";
    create.addEventListener("click", function () {
      var title = titleIn.value.trim();
      if (!title) { titleIn.focus(); toast("안건 제목을 적어 주세요"); return; }
      var wf = HQ.addWorkflow({
        title: title,
        topic_type: typeSel.value,
        stage: stageSel.value,
        brief: briefIn.value.trim()
      });
      if (!wf) return;
      workSel = wf.id;
      workRevise = "";
      workZone = "all";
      closeSheet();
      setView("work");
      toast("새 안건을 띄웠어요 🎬");
    });
    actions.appendChild(create);
    frag.appendChild(actions);

    openSheet("🎬 새 오케스트레이션 안건", frag);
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
    if (join && res && res.ok && code !== WORK_ROOM) {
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
