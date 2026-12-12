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
  var groups = new Map();
  els.forEach(function (el) {
    var key = null, step = 0;
    if (el.classList.contains("hc-a-line")) { key = el.parentElement && el.parentElement.parentElement; step = 0.12; }
    else if (el.tagName.toLowerCase() === "path") { key = el.parentElement; step = 0.4; }
    if (!key) return;
    var n = groups.get(key) || 0;
    groups.set(key, n + 1);
    var base = el.tagName.toLowerCase() === "path" ? 0.2 : 0;
    if (n || base) el.style.setProperty("--hc-d", (base + n * step).toFixed(2) + "s");
  });
  // What is on screen when the page opens comes in one part after another, like the Next.js hero.
  var first = true, order = 0;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var el = e.target;
      if (first && !el.style.getPropertyValue("--hc-d") && el.classList.contains("hc-a-fade")) {
        el.style.setProperty("--hc-d", (0.55 + order++ * 0.35).toFixed(2) + "s");
      }
      el.classList.add("hc-in");
      io.unobserve(el);
    });
    first = false;
  }, { rootMargin: "0px 0px -8% 0px" });
  requestAnimationFrame(function () { els.forEach(function (el) { io.observe(el); }); });
})();
