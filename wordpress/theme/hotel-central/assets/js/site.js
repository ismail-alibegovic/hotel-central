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

  // Submenu (About → Central Café, FAQ). The parent stays a link to its own page; a round button next to it folds the
  // submenu. Mouse: opens while the pointer is over the entry, a click keeps it open or closes it. Touch: tap the button.
  // Keyboard: Tab reaches link then button, Enter/Space toggles, ArrowDown opens and moves in, ArrowUp/Down/Home/End move,
  // Escape closes the submenu first (a second Escape closes the menu).
  var closeLabel = document.documentElement.lang && document.documentElement.lang.indexOf("bs") === 0 ? "podmeni" : "submenu";
  menu.querySelectorAll("li.menu-item-has-children").forEach(function (item, n) {
    var link = item.querySelector(":scope > a");
    var sub = item.querySelector(":scope > .sub-menu");
    if (!link || !sub) return;
    var id = "hc-submenu-" + n;
    sub.id = id;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hc-submenu-toggle";
    btn.setAttribute("aria-controls", id);
    btn.setAttribute("aria-label", link.textContent.trim() + ": " + closeLabel);
    btn.innerHTML = "<i aria-hidden=\"true\"></i>";
    link.insertAdjacentElement("afterend", btn);
    var pinned = false;
    var ignoreHover = false;
    var show = function (open) {
      sub.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
    };
    show(false);
    btn.addEventListener("click", function () {
      if (!sub.hidden) { pinned = false; ignoreHover = true; show(false); }
      else { pinned = true; show(true); }
    });
    item.addEventListener("pointerenter", function (e) {
      if (e.pointerType === "mouse" && !ignoreHover && sub.hidden) show(true);
    });
    item.addEventListener("pointerleave", function (e) {
      if (e.pointerType !== "mouse") return;
      ignoreHover = false;
      if (!pinned) show(false);
    });
    var entries = function () { return Array.prototype.slice.call(sub.querySelectorAll("a")); };
    item.addEventListener("keydown", function (e) {
      var inSub = sub.contains(e.target);
      if (e.key === "Escape" && !sub.hidden) {
        e.stopPropagation();
        pinned = false; ignoreHover = true; show(false); btn.focus();
        return;
      }
      if (e.key === "ArrowDown" && !inSub) {
        e.preventDefault();
        if (sub.hidden) { pinned = true; show(true); }
        var first = entries()[0];
        if (first) first.focus();
        return;
      }
      if (inSub && ["ArrowDown", "ArrowUp", "Home", "End"].indexOf(e.key) > -1) {
        e.preventDefault();
        var list = entries();
        var at = list.indexOf(e.target.closest("a"));
        if (e.key === "ArrowDown") list[Math.min(at + 1, list.length - 1)].focus();
        if (e.key === "End") list[list.length - 1].focus();
        if (e.key === "Home") list[0].focus();
        if (e.key === "ArrowUp") (at <= 0 ? btn : list[at - 1]).focus();
      }
    });
  });
})();
