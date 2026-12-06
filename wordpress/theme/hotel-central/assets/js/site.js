/* Hotel Central theme: header state on scroll, the menu (open/close, Escape, focus), the spa price list on phones. */
(function () {
  // Day Spa price list: on phones each category folds open on tap (the first one starts open), so the
  // page is not 60 rows long. Not in the Elementor editor, where every row must stay editable.
  if (document.body.classList.contains("elementor-editor-active")) return;
  if (!window.matchMedia("(max-width: 767px)").matches) return;
  document.querySelectorAll(".ds-pricecat").forEach(function (cat, i) {
    var title = cat.querySelector(".ds-pricecat__title .elementor-heading-title");
    if (!title) return;
    var set = function (open) {
      cat.classList.toggle("is-collapsed", !open);
      title.setAttribute("aria-expanded", String(open));
    };
    title.setAttribute("role", "button");
    title.setAttribute("tabindex", "0");
    set(i === 0);
    var toggle = function () { set(cat.classList.contains("is-collapsed")); };
    title.addEventListener("click", toggle);
    title.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
    });
  });
})();

(function () {
  var header = document.querySelector("[data-hc-header]");
  if (!header) return;
  // Pages that do not open with a dark photo hero (privacy policy, a new page) get the solid header from the start.
  var first = document.querySelector(".elementor > .e-con");
  var solid = !first || !first.matches(".hc-hero, .ds-hero, .cfc-hero");
  var onScroll = function () {
    header.classList.toggle("is-scrolled", solid || window.scrollY > 40);
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  var toggle = header.querySelector("[data-hc-menu-toggle]");
  var menu = header.querySelector("[data-hc-menu]");
  if (!toggle || !menu) return;
  var label = toggle.querySelector("[data-open]");
  var set = function (open) {
    menu.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    header.classList.toggle("is-open", open);
    document.documentElement.classList.toggle("hc-no-scroll", open);
    if (label) label.textContent = open ? label.dataset.close : label.dataset.open;
    if (open) {
      var first = menu.querySelector("a");
      if (first) first.focus();
    }
  };
  toggle.addEventListener("click", function () {
    set(menu.hidden);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !menu.hidden) {
      set(false);
      toggle.focus();
    }
  });
  menu.addEventListener("click", function (e) {
    if (e.target.closest("a")) set(false);
  });
})();

/* Booking bar of the home hero: dates (range calendar), rooms, adults / children. Posts to the eZee engine in a new tab. */
(function () {
  var root = document.querySelector("[data-hc-bookbar]");
  if (!root || document.body.classList.contains("elementor-editor-active")) return;
  var L = JSON.parse(root.getAttribute("data-labels"));
  var MAX = { rooms: 16, adults: 10, children: 10 };
  var form = root.querySelector(".hc-bb__form");
  var panel = root.querySelector("[data-panel]");
  var scrim = root.querySelector("[data-scrim]");
  var mq = window.matchMedia("(min-width: 1024px)");
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var sod = function (d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  var addDays = function (d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); };
  var same = function (a, b) { return !!a && !!b && a.getTime() === b.getTime(); };
  var iso = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  var ez = function (d) { return pad(d.getDate()) + "-" + pad(d.getMonth() + 1) + "-" + d.getFullYear(); };
  var fromIso = function (s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
  var nightsOf = function (a, b) { return Math.round((b.getTime() - a.getTime()) / 86400000); };
  var shortFmt = new Intl.DateTimeFormat(L.locale, { day: "numeric", month: "short" });
  var longFmt = new Intl.DateTimeFormat(L.locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  var today = sod(new Date());
  var st = { start: null, end: null, rooms: 1, adults: 2, children: 0, open: null, hint: false, hover: null, focus: today, view: new Date(today.getFullYear(), today.getMonth(), 1) };

  function setVal(name, v) { var el = form.elements[name]; if (el) el.value = v; }
  function paint() {
    var n = st.start && st.end ? nightsOf(st.start, st.end) : 0;
    var dv = st.start && st.end ? shortFmt.format(st.start) + " — " + shortFmt.format(st.end) : st.start ? shortFmt.format(st.start) + " — …" : L.dates;
    var vals = { dates: dv, rooms: st.rooms + " " + (st.rooms === 1 ? L.room : L.roomsPlural), guests: st.adults + " / " + st.children };
    ["dates", "rooms", "guests"].forEach(function (k) {
      var f = root.querySelector('[data-field="' + k + '"]');
      f.querySelector("[data-val]").textContent = vals[k];
      f.setAttribute("aria-expanded", String(st.open === k));
    });
    setVal("eZ_chkin", st.start ? ez(st.start) : "");
    setVal("eZ_chkout", st.end ? ez(st.end) : "");
    setVal("eZ_Nights", n || "");
    setVal("eZ_adult", st.adults);
    setVal("eZ_child", st.children);
    setVal("eZ_room", st.rooms);
  }

  function stepper(key, label, min, max) {
    var v = st[key];
    return '<div class="hc-bb__step"><p>' + label + '</p><div><button type="button" data-act="dec" data-key="' + key + '" aria-label="' + label + ' −"' + (v <= min ? " disabled" : "") + '>−</button><output aria-live="polite">' + v + '</output><button type="button" data-act="inc" data-key="' + key + '" aria-label="' + label + ' +"' + (v >= max ? " disabled" : "") + '>+</button></div></div>';
  }
  function monthHtml(date) {
    var lead = (new Date(date.getFullYear(), date.getMonth(), 1).getDay() + 6) % 7;
    var days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    var h = '<div class="hc-bb__month"><p class="hc-bb__mtitle" aria-live="polite">' + L.months[date.getMonth()] + " " + date.getFullYear() + '</p><div class="hc-bb__grid" role="grid">';
    L.weekdays.forEach(function (w) { h += '<span class="hc-bb__wd" role="columnheader">' + w + "</span>"; });
    for (var i = 0; i < lead; i++) h += "<span></span>";
    for (var d = 1; d <= days; d++) {
      var c = new Date(date.getFullYear(), date.getMonth(), d);
      var dis = c < today, s = same(c, st.start), e = same(c, st.end);
      var last = st.end || (st.start && st.hover && st.hover > st.start ? st.hover : null);
      var between = st.start && last && c > st.start && c < last;
      var focusable = same(c, st.focus);
      h += '<button type="button" class="hc-bb__day' + (between ? " is-between" : "") + (s || e ? " is-edge" : "") + (same(c, today) ? " is-today" : "") + '" data-act="day" data-date="' + iso(c) + '"' + (dis ? " disabled" : "") + ' tabindex="' + (focusable ? 0 : -1) + '" aria-pressed="' + (s || e) + '" aria-label="' + longFmt.format(c) + '"><span>' + d + "</span></button>";
    }
    return h + "</div></div>";
  }
  function render(refocus) {
    var open = st.open;
    panel.hidden = !open;
    scrim.hidden = !open || mq.matches;
    panel.className = "hc-bb__panel" + (open ? " hc-bb__panel--" + open : "");
    paint();
    if (!open) { panel.innerHTML = ""; return; }
    var h = "";
    if (open === "dates") {
      var n = st.start && st.end ? nightsOf(st.start, st.end) : 0;
      h += '<div class="hc-bb__phead"><p class="' + (st.hint ? "is-hint" : "") + '">' + (n ? n + " " + (n === 1 ? L.night : L.nightsPlural) : L.selectDates) + '</p><div><button type="button" data-act="clear">' + L.clear + '</button><button type="button" data-act="done">' + L.done + "</button></div></div>";
      var canPrev = st.view > new Date(today.getFullYear(), today.getMonth(), 1);
      h += '<div class="hc-bb__nav"><button type="button" data-act="prev" aria-label="' + L.prevMonth + '"' + (canPrev ? "" : " disabled") + '>←</button><button type="button" data-act="next" aria-label="' + L.nextMonth + '">→</button></div>';
      h += '<div class="hc-bb__months hc-bb__months--' + (mq.matches ? 2 : 1) + '">';
      for (var m = 0; m < (mq.matches ? 2 : 1); m++) h += monthHtml(new Date(st.view.getFullYear(), st.view.getMonth() + m, 1));
      h += "</div>";
    } else {
      h += open === "rooms" ? stepper("rooms", L.rooms, 1, MAX.rooms) : stepper("adults", L.adults, 1, MAX.adults) + stepper("children", L.children, 0, MAX.children);
      h += '<div class="hc-bb__pfoot"><button type="button" data-act="close">' + L.done + "</button></div>";
    }
    panel.innerHTML = h;
    if (refocus) { var b = panel.querySelector('[data-date="' + iso(st.focus) + '"]'); if (b) b.focus(); }
  }
  function toggle(k) { st.open = st.open === k ? null : k; render(); }
  function pick(d) {
    if (!st.start || st.end || d <= st.start) { st.start = d; st.end = null; } else st.end = d;
    st.hint = false; st.focus = d; render(true);
  }
  function moveFocus(d) {
    if (d < today) return;
    st.focus = d;
    var cols = mq.matches ? 2 : 1, first = st.view, lastDay = new Date(st.view.getFullYear(), st.view.getMonth() + cols, 0);
    if (d < first) st.view = new Date(d.getFullYear(), d.getMonth(), 1);
    else if (d > lastDay) st.view = new Date(d.getFullYear(), d.getMonth() - cols + 1, 1);
    render(true);
  }

  root.querySelectorAll("[data-field]").forEach(function (f) { f.addEventListener("click", function () { toggle(f.getAttribute("data-field")); }); });
  root.querySelector("[data-go]").addEventListener("click", function () {
    if (!st.start || !st.end) { st.hint = true; st.open = "dates"; render(); return; }
    paint();
    form.submit();
  });
  scrim.addEventListener("click", function () { st.open = null; render(); });
  panel.addEventListener("click", function (e) {
    var t = e.target.closest("[data-act]");
    if (!t || t.disabled) return;
    var a = t.getAttribute("data-act");
    if (a === "day") pick(fromIso(t.getAttribute("data-date")));
    else if (a === "prev") { st.view = new Date(st.view.getFullYear(), st.view.getMonth() - 1, 1); render(); }
    else if (a === "next") { st.view = new Date(st.view.getFullYear(), st.view.getMonth() + 1, 1); render(); }
    else if (a === "clear") { st.start = st.end = null; st.hover = null; render(); }
    else if (a === "done") { st.open = st.end ? "guests" : null; render(); }
    else if (a === "close") { st.open = null; render(); }
    else if (a === "inc" || a === "dec") {
      var k = t.getAttribute("data-key"), min = k === "children" ? 0 : 1;
      st[k] = Math.max(min, Math.min(MAX[k], st[k] + (a === "inc" ? 1 : -1)));
      render();
      var again = panel.querySelector('[data-act="' + a + '"][data-key="' + k + '"]');
      if (again && !again.disabled) again.focus();
    }
  });
  panel.addEventListener("mouseover", function (e) {
    var t = e.target.closest(".hc-bb__day");
    if (!t || !st.start || st.end) return;
    st.hover = fromIso(t.getAttribute("data-date"));
    panel.querySelectorAll(".hc-bb__day").forEach(function (b) {
      var c = fromIso(b.getAttribute("data-date"));
      b.classList.toggle("is-between", st.hover > st.start && c > st.start && c < st.hover);
    });
  });
  panel.addEventListener("keydown", function (e) {
    var t = e.target.closest(".hc-bb__day");
    var map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (!t || !(e.key in map)) return;
    e.preventDefault();
    moveFocus(addDays(fromIso(t.getAttribute("data-date")), map[e.key]));
  });
  document.addEventListener("pointerdown", function (e) { if (st.open && !root.contains(e.target)) { st.open = null; render(); } });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && st.open) { st.open = null; render(); } });
  mq.addEventListener("change", function () { if (st.open) render(); });
  paint();
})();

/* Meetings & events enquiry form: validates like the Next.js site and posts to the plugin's REST route. */
(function () {
  var form = document.querySelector("[data-hc-eventform]");
  if (!form || document.body.classList.contains("elementor-editor-active")) return;
  var C = JSON.parse(form.getAttribute("data-config"));
  var status = form.querySelector("[data-status]");
  var btn = form.querySelector(".hc-ef__submit");
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var say = function (msg, bad) { status.textContent = msg; status.classList.toggle("is-bad", !!bad); };
  var showErrors = function (errs) {
    form.querySelectorAll("[data-err]").forEach(function (p) { p.hidden = !errs[p.getAttribute("data-err")]; });
    var first = Object.keys(errs)[0];
    if (first) { var f = form.querySelector('[name="' + first + '"]'); if (f) f.focus(); }
  };
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var fd = new FormData(form), g = function (k) { return String(fd.get(k) || "").trim(); };
    var extras = fd.getAll("services").map(String);
    var L = C.labels;
    var lines = [L.type + ": " + g("type"), L.date + ": " + (g("date") || "—"), L.guests + ": " + (g("guests") || "—"), L.setup + ": " + g("setup"), L.services + " " + (extras.length ? extras.join(", ") : "—")];
    if (g("notes")) lines.push("", g("notes"));
    var payload = { name: g("name"), email: g("email"), phone: g("phone"), subject: C.subject, message: lines.join("\n"), consent: fd.get("consent") === "on", company: g("company"), locale: C.locale };
    var errs = {};
    if (payload.name.length < 2) errs.name = true;
    if (!EMAIL.test(payload.email)) errs.email = true;
    if (!payload.consent) errs.consent = true;
    showErrors(errs);
    if (Object.keys(errs).length) return;
    btn.disabled = true; btn.textContent = C.sending; say("");
    fetch(C.endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then(function (r) {
        if (r.ok) { form.reset(); say(C.success); return; }
        if (r.status === 503) { say(C.unavailable, true); return; }
        if (r.status === 422) return r.json().then(function (j) { showErrors(j.errors || {}); });
        say(C.generic, true);
      })
      .catch(function () { say(C.generic, true); })
      .then(function () { btn.disabled = false; btn.textContent = C.submit; });
  });
})();
