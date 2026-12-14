/*
 * Two buttons in the text editor: copy or delete the item the cursor is in — a question (FAQ), a table row (timetable),
 * a list line (menu, membership). Closed questions are shown open while editing, and saved closed as they were.
 */
(function () {
  tinymce.PluginManager.add("hc_blocks", function (editor) {
    function open() {
      tinymce.each(editor.dom.select("details:not([open])"), function (el) {
        editor.dom.setAttrib(el, "open", "open");
        editor.dom.setAttrib(el, "data-mce-hcopen", "1");
      });
    }
    editor.on("init SetContent", open);
    editor.on("PreProcess", function (e) {
      tinymce.each(e.node.querySelectorAll("details[data-mce-hcopen]"), function (el) {
        el.removeAttribute("open");
      });
    });

    function item() {
      return editor.dom.getParent(editor.selection.getStart(), "details,tr,li");
    }
    function change(fn) {
      var el = item();
      if (!el) {
        editor.windowManager.alert("Kliknite prvo u pitanje, red tabele ili stavku liste.");
        return;
      }
      editor.undoManager.transact(function () {
        fn(el);
      });
      editor.nodeChanged();
      editor.fire("change");
    }
    editor.addButton("hc_copy", {
      text: "+ Stavka",
      tooltip: "Kopiraj ovo pitanje, red ili stavku",
      onclick: function () {
        change(function (el) {
          var copy = el.cloneNode(true);
          editor.dom.insertAfter(copy, el);
          editor.selection.select(copy.querySelector("summary span, td, th, span") || copy, true);
        });
      },
    });
    editor.addButton("hc_delete", {
      text: "− Stavka",
      tooltip: "Obriši ovo pitanje, red ili stavku",
      onclick: function () {
        change(function (el) {
          editor.dom.remove(el);
        });
      },
    });
  });
})();
