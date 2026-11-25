// WEBTALKER · content.js
// Extrae el contenido principal, obtiene la selección y gestiona el Selector de Zonas.
(() => {
  if (window.__webtalkerLoaded) return;
  window.__webtalkerLoaded = true;

  // Elementos que nunca forman parte del contenido principal
  const SKIP =
    'nav,header,footer,aside,form,noscript,script,style,svg,iframe,button,' +
    '[role=navigation],[role=banner],[role=contentinfo],[role=complementary],[aria-hidden=true]';
  // Clases/ids típicos de publicidad, menús, cookies, comentarios…
  const NOISE =
    /(^|[-_\s])(ad|ads|advert|banner|cookie|cookies|sidebar|menu|nav|footer|comment|comments|share|social|promo|related|newsletter|popup|modal)([-_\s]|$)/i;
  const BLOCK = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,pre,td,dd';
  const ZONE = 'p,article,section,div,li,blockquote,h1,h2,h3,h4,h5,h6,td,figure,pre';
  // En modo ZONA no interceptamos controles ni elementos interactivos de la web.
  const INTERACTIVE = [
    'a[href]', 'area[href]', 'button', 'input', 'select', 'textarea', 'label',
    'summary', 'option', '[contenteditable]:not([contenteditable="false"])',
    '[role=button]', '[role=link]', '[role=menuitem]', '[role=menuitemcheckbox]',
    '[role=menuitemradio]', '[role=option]', '[role=tab]', '[role=checkbox]',
    '[role=radio]', '[role=switch]', '[role=slider]', '[role=combobox]',
    '[role=listbox]', '[role=treeitem]', '[aria-haspopup]', '[onclick]'
  ].join(',');
  const ROOTS = 'article,main,[role=main]';

  let blocks = [];          // elementos DOM; el índice coincide con el párrafo de la UI
  let hovered = null;
  let tip = null;
  let pickerOn = false;
  let tipIdleText = 'Pasa el ratón sobre un bloque · ESC cancela';
  let tipWordsTpl = '{n} palabras · clic para leer';

  const attrs = (n) => `${n.id || ''} ${typeof n.className === 'string' ? n.className : ''}`;

  function isVisible(el) {
    if (el.checkVisibility && !el.checkVisibility()) return false;
    return getComputedStyle(el).visibility !== 'hidden';
  }

  function isNoise(el, root) {
    for (let n = el; n && n !== root && n !== document.body; n = n.parentElement) {
      if (n.matches(SKIP)) return true;
      // Solo descartamos contenedores de ruido "cortos" (evita tirar wrappers enteros)
      if (NOISE.test(attrs(n)) && (n === el || n.textContent.length < 1500)) return true;
    }
    return false;
  }

  function pickRoot() {
    let best = null;
    let len = 0;
    document.querySelectorAll(ROOTS).forEach((r) => {
      const l = r.textContent.length;
      if (l > len) { best = r; len = l; }
    });
    return best && len > 400 ? best : document.body;
  }

  function collect(root) {
    const out = [];
    root.querySelectorAll(BLOCK).forEach((el) => {
      if (el.querySelector(BLOCK)) return;           // evita duplicar contenedores
      const text = el.innerText.replace(/\s+/g, ' ').trim();
      if (text.length < 2) return;
      if (!isVisible(el) || isNoise(el, root)) return;
      out.push({ el, text });
    });
    return out;
  }

  function extractMain() {
    const root = pickRoot();
    let items = collect(root);
    if (!items.length) items = collect(document.body);

    blocks = [];
    const texts = [];
    for (const it of items) {
      if (texts[texts.length - 1] === it.text) continue;
      texts.push(it.text);
      blocks.push(it.el);
    }
    return { title: document.title, url: location.href, blocks: texts };
  }

  function getSelectionText() {
    const sel = window.getSelection();
    const text = sel ? sel.toString().trim() : '';
    if (!text) return '';
    const n = sel.anchorNode;
    const base = n && (n.nodeType === 1 ? n : n.parentElement);
    blocks = [(base && base.closest(ZONE)) || base || document.body];
    return text;
  }

  // ---------- resaltado ----------
  function highlight(i) {
    clearHighlight();
    const el = blocks[i];
    if (!el || !el.isConnected) return;
    el.classList.add('wt-reading');
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function highlightSentence(i, sentence) {
    clearHighlight();
    const el = blocks[i];
    if (!el || !el.isConnected || !sentence) return;
    // Mantener un respaldo visible del párrafo si la frase traducida no coincide
    // literalmente con el texto original de la página.
    el.classList.add('wt-reading');
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (!window.CSS?.highlights || !window.Highlight) return;

    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      },
    });
    let normalized = '';
    const positions = [];
    let node;
    while ((node = walker.nextNode())) {
      const value = node.nodeValue || '';
      for (let j = 0; j < value.length; j++) {
        const ch = value[j];
        if (/\s/.test(ch)) {
          if (!normalized.endsWith(' ')) {
            normalized += ' ';
            positions.push({ node, offset: j });
          }
        } else {
          normalized += ch;
          positions.push({ node, offset: j });
        }
      }
    }
    const needle = sentence.replace(/\s+/g, ' ').trim();
    const leading = normalized.length - normalized.trimStart().length;
    const haystack = normalized.trim();
    const start = haystack.indexOf(needle);
    if (start < 0 || !needle) return;
    const startPos = positions[start + leading];
    const endPos = positions[start + leading + needle.length - 1];
    if (!startPos || !endPos) return;
    try {
      const range = document.createRange();
      range.setStart(startPos.node, startPos.offset);
      range.setEnd(endPos.node, endPos.offset + 1);
      CSS.highlights.set('wt-reading-sentence', new Highlight(range));
    } catch (_) { /* El resaltado del párrafo permanece como alternativa. */ }
  }

  function clearHighlight() {
    document.querySelectorAll('.wt-reading').forEach((e) => e.classList.remove('wt-reading'));
    try { CSS.highlights?.delete('wt-reading-sentence'); } catch (_) {}
  }

  // ---------- Selector de Zonas ----------
  function zoneFrom(target) {
    if (!target || target.closest(SKIP)) return null;
    for (let n = target; n && n !== document.body; n = n.parentElement) {
      if (n.matches(ZONE) && n.textContent.trim().length > 1) return n;
    }
    return null;
  }

  function onMove(e) {
    const el = zoneFrom(document.elementFromPoint(e.clientX, e.clientY));
    if (el === hovered) return;
    hovered?.classList.remove('wt-hover');
    hovered = el;
    hovered?.classList.add('wt-hover');
    if (tip) {
      if (hovered) {
        const words = hovered.innerText.split(/\s+/).filter(Boolean).length;
        tip.textContent = tipWordsTpl.replace('{n}', String(words));
      } else {
        tip.textContent = tipIdleText;
      }
    }
  }

  function isInteractiveTarget(target, event) {
    // composedPath también cubre componentes que usan Shadow DOM.
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [target];
    for (const node of path) {
      if (node === document || node === document.documentElement) break;
      if (node instanceof Element && node.matches(INTERACTIVE)) return true;
    }
    return false;
  }

  function onClick(e) {
    if (!pickerOn) return;

    // Los enlaces, botones, menús, formularios y controles siguen funcionando
    // como siempre. ZONA solo captura clics sobre contenido de texto normal.
    if (isInteractiveTarget(e.target, e)) return;

    const el = zoneFrom(e.target) || hovered;
    if (!el) return;
    const text = el.innerText.replace(/\s+/g, ' ').trim();
    if (!text) return;

    e.preventDefault();
    e.stopPropagation();
    stopPicker();

    // Si la zona es un contenedor con varios párrafos, conserva navegación por párrafos
    const sub = el.matches(BLOCK) ? [] : collect(el);
    const subLen = sub.reduce((acc, item) => acc + item.text.length, 0);
    const useSub = sub.length > 0 && subLen >= text.length * 0.7;

    blocks = useSub ? sub.map((x) => x.el) : [el];
    const zoneBlocks = useSub ? sub.map((x) => x.text) : [text];

    chrome.runtime
      .sendMessage({
        type: 'WT_ZONE',
        text,
        blocks: zoneBlocks,
        title: document.title,
        url: location.href,
      })
      .catch(() => {});
  }

  function onKey(e) {
    if (pickerOn && e.key === 'Escape') {
      e.preventDefault();
      stopPicker();
    }
  }

  function startPicker(msg) {
    if (msg?.tipIdle) tipIdleText = msg.tipIdle;
    if (msg?.tipWords) tipWordsTpl = msg.tipWords;
    if (pickerOn) {
      if (tip) tip.textContent = tipIdleText;
      return;
    }
    pickerOn = true;
    tip = document.createElement('div');
    tip.id = 'wt-tip';
    tip.textContent = tipIdleText;
    document.documentElement.appendChild(tip);
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
  }

  function stopPicker() {
    if (!pickerOn) return;
    pickerOn = false;
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
    hovered?.classList.remove('wt-hover');
    hovered = null;
    tip?.remove();
    tip = null;
    chrome.runtime.sendMessage({ type: 'WT_PICKER_CLOSED' }).catch(() => {});
  }

  // ---------- mensajes desde el Side Panel ----------
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    switch (msg?.type) {
      case 'WT_EXTRACT_MAIN':
        sendResponse(extractMain());
        break;
      case 'WT_GET_SELECTION':
        sendResponse({ text: getSelectionText(), title: document.title, url: location.href });
        break;
      case 'WT_HIGHLIGHT':
        highlight(msg.index);
        break;
      case 'WT_HIGHLIGHT_SENTENCE':
        highlightSentence(msg.index, msg.sentence);
        break;
      case 'WT_CLEAR':
        clearHighlight();
        break;
      case 'WT_PICKER':
        if (msg.on) startPicker(msg);
        else stopPicker();
        break;
    }
  });
})();