/* Hotel Central: the Next.js site's reveal animations (fade up, lines rising, photos zooming out, wipes, drawn lines),
   started when each part comes into view. Without JavaScript, or in the Elementor editor, everything is simply shown. */
(function () {
  var root = document.documentElement;
  if (document.body.classList.contains("elementor-editor-active")) {
    root.classList.remove("hc-anim");
    return;
  }
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var sel = ".hc-a-fade, .hc-a-line, .hc-a-o, .hc-a-zoom, .hc-a-clip, .hc-a-draw path";
  var els = Array.prototype.slice.call(document.querySelectorAll(sel));
  if (reduce || !("IntersectionObserver" in window)) {
    els.forEach(function (el) { el.classList.add("hc-in"); });
    return;
  }
  // Lines of one heading rise one after another (0.12 s apart), as RevealLines does; drawn paths 0.4 s apart.
  // A line is watched through its mask (the clipping wrapper), as RevealLines does, because the hidden line itself
  // sits outside the mask and would never count as on screen. Drawn paths are watched through their SVG.
  var groups = new Map(), index = new Map();
  function target(el) {
    if (el.classList.contains("hc-a-line") || el.tagName.toLowerCase() === "path") return el.parentElement || el;
    return el;
  }
  els.forEach(function (el) {
    var key = null;
    if (el.classList.contains("hc-a-line")) key = el.parentElement && el.parentElement.parentElement;
    else if (el.tagName.toLowerCase() === "path") key = el.parentElement;
    if (!key) return;
    var n = groups.get(key) || 0;
    groups.set(key, n + 1);
    index.set(el, n);
  });
  function lineDelay(el, base) {
    var n = index.get(el) || 0;
    var path = el.tagName.toLowerCase() === "path";
    var d = path ? 0.2 + n * 0.4 : base + n * 0.12;
    if (d) el.style.setProperty("--hc-d", d.toFixed(2) + "s");
  }
  // What is on screen when the page opens comes in at once, one part after another, like the Next.js hero:
  // heading lines from 0.55 s, then each fading part 0.35 s after the one before, from 0.9 s.
  var vh = window.innerHeight, fades = 0, rest = [];
  els.forEach(function (el) {
    var r = target(el).getBoundingClientRect();
    if (r.top < vh && r.bottom > 0 && (r.width || r.height)) {
      if (index.has(el)) lineDelay(el, 0.55);
      else if (el.classList.contains("hc-a-fade")) el.style.setProperty("--hc-d", (0.9 + fades++ * 0.35).toFixed(2) + "s");
      requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add("hc-in"); }); });
    } else {
      if (index.has(el)) lineDelay(el, 0);
      rest.push(el);
    }
  });
  var watched = new Map();
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      (watched.get(e.target) || []).forEach(function (el) { el.classList.add("hc-in"); });
      watched.delete(e.target);
      io.unobserve(e.target);
    });
  }, { rootMargin: "0px 0px -8% 0px" });
  rest.forEach(function (el) {
    var t = target(el);
    if (!watched.has(t)) { watched.set(t, []); io.observe(t); }
    watched.get(t).push(el);
  });
})();

/* A sideways-scrolling photo strip with nothing clickable in it must still be reachable from the keyboard. */
(function () {
  if (document.body.classList.contains("elementor-editor-active")) return;
  document.querySelectorAll("main .overflow-x-auto").forEach(function (el) {
    if (el.hasAttribute("tabindex") || el.querySelector("a[href], button, input, select, textarea")) return;
    el.setAttribute("tabindex", "0");
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", document.documentElement.lang.indexOf("bs") === 0 ? "Galerija fotografija" : "Photo gallery");
  });
})();
