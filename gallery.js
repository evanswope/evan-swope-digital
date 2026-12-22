/* ==========================================================================
   EVAN SWOPE — DEDICATED GALLERY VIEWER (gallery.js)
   Reads window.GALLERY_DATA from assets/gallery/gallery-data.js
   with fetch fallback to gallery-data.json.
   ========================================================================== */
(function () {
  "use strict";

  const state = {
    data: null,
    activeCat: "all",
    visibleItems: [],
    lbIdx: -1,
  };

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === "className") node.className = v;
        else if (k === "text") node.textContent = v;
        else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
        else node.setAttribute(k, v === true ? "" : String(v));
      }
    }
    if (children) {
      for (const ch of Array.isArray(children) ? children : [children]) {
        if (ch !== null && ch !== undefined && ch !== false) {
          node.appendChild(typeof ch === "string" ? document.createTextNode(ch) : ch);
        }
      }
    }
    return node;
  }

  function createScribbleSvg() {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "scribble-outline");
    svg.setAttribute("aria-hidden", "true");
    const rect = document.createElementNS(NS, "rect");
    svg.appendChild(rect);
    return svg;
  }

  function createPlaySvg() {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 64 64");
    svg.setAttribute("width", "68");
    svg.setAttribute("height", "68");
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", "32");
    c.setAttribute("cy", "32");
    c.setAttribute("r", "25");
    c.setAttribute("fill", "rgba(17,17,17,0.78)");
    c.setAttribute("stroke", "#ff7eb3");
    c.setAttribute("stroke-width", "4");
    const poly = document.createElementNS(NS, "polygon");
    poly.setAttribute("points", "26,20 46,32 26,44");
    poly.setAttribute("fill", "#ff7eb3");
    svg.appendChild(c);
    svg.appendChild(poly);
    return svg;
  }

  function renderReels() {
    const host = document.getElementById("gallery-reels-grid");
    if (!host || !state.data?.reels) return;
    host.replaceChildren(
      ...state.data.reels.map((r, idx) => {
        const tilt = idx % 2 === 0 ? "tilt-left" : "tilt-right";
        const card = el("div", { className: `reel-facade-card ${tilt}` });
        const clip = el("div", { className: "reel-media-clip" });
        clip.appendChild(createScribbleSvg());
        const btn = el(
          "button",
          {
            type: "button",
            className: "reel-facade-btn",
            "aria-label": `Play ${r.title}`,
            onClick: () => {
              const video = el("video", {
                src: r.video,
                poster: r.poster,
                controls: true,
                autoplay: true,
                playsinline: true,
                className: "reel-video-player",
              });
              const label = el("div", { className: "reel-card-label" }, [el("span", { text: r.title })]);
              btn.replaceWith(video, label);
              card.classList.add("is-playing");
              video.play().catch(() => {});
            },
          },
          [
            el("img", { src: r.poster, alt: `${r.title} poster`, loading: "eager" }),
            el("span", { className: "reel-play-btn", "aria-hidden": "true" }, createPlaySvg()),
            el("span", { className: "reel-overlay-meta" }, [
              el("span", { className: "reel-kicker", text: "VIDEO REEL" }),
              el("span", { className: "reel-title", text: r.title }),
            ]),
          ]
        );
        clip.appendChild(btn);
        card.appendChild(clip);
        return card;
      })
    );
  }

  function renderFilters() {
    const host = document.getElementById("gallery-filters");
    if (!host) return;
    const defs = [
      { id: "all", label: "All" },
      ...state.data.categories.map((c) => ({ id: c.id, label: c.display_name })),
    ];
    host.replaceChildren(
      ...defs.map((d) =>
        el(
          "button",
          {
            type: "button",
            className: "g-pill" + (state.activeCat === d.id ? " active" : ""),
            "data-cat": d.id,
            text: d.label,
            onClick: () => {
              state.activeCat = d.id;
              history.replaceState(null, "", d.id === "all" ? "gallery.html" : `#${d.id}`);
              renderFilters();
              renderGrid();
            },
          }
        )
      )
    );
  }

  function renderGrid() {
    const host = document.getElementById("gallery-grid");
    if (!host) return;
    const items =
      state.activeCat === "all"
        ? state.data.items
        : state.data.items.filter((it) => it.category_id === state.activeCat);
    state.visibleItems = items;

    host.replaceChildren(
      ...items.map((it, idx) =>
        el(
          "button",
          {
            type: "button",
            className: "g-card",
            "data-cat": it.category_id,
            "aria-label": `Open ${it.title || it.category_name}`,
            onClick: () => openLb(idx),
          },
          [
            el("span", { className: "g-media-clip" }, [
              el("img", { src: it.thumb, alt: it.alt || it.title, loading: idx < 6 ? "eager" : "lazy" }),
              el("span", { className: "g-card-overlay" }, [
                el("span", { className: "g-card-cat", text: it.category_name }),
                it.title ? el("span", { className: "g-card-title", text: it.title }) : null,
              ]),
            ]),
          ]
        )
      )
    );
  }

  /* ---- Lightbox ---- */
  const lb = document.getElementById("g-lightbox");

  function openLb(idx) {
    state.lbIdx = idx;
    updateLb();
    lb.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeLb() {
    lb.hidden = true;
    document.body.style.overflow = "";
    state.lbIdx = -1;
  }

  function stepLb(delta) {
    if (!state.visibleItems.length) return;
    state.lbIdx = (state.lbIdx + delta + state.visibleItems.length) % state.visibleItems.length;
    updateLb();
  }

  function updateLb() {
    const it = state.visibleItems[state.lbIdx];
    if (!it) return;
    const img = document.getElementById("glb-img");
    img.src = it.full;
    img.alt = it.alt || it.title;
    document.getElementById("glb-counter").textContent = `${state.lbIdx + 1} / ${state.visibleItems.length}`;
    document.getElementById("glb-cat").textContent = it.category_name;
    document.getElementById("glb-title").textContent = it.title || it.category_name;
    const cap = document.getElementById("glb-caption");
    cap.textContent = it.caption || "";
    cap.hidden = !it.caption;
  }

  function wireLightbox() {
    document.getElementById("glb-close").addEventListener("click", closeLb);
    document.getElementById("glb-prev").addEventListener("click", () => stepLb(-1));
    document.getElementById("glb-next").addEventListener("click", () => stepLb(1));
    lb.addEventListener("click", (e) => {
      if (e.target.hasAttribute("data-close-glb")) closeLb();
    });
    document.addEventListener("keydown", (e) => {
      if (state.lbIdx < 0) return;
      if (e.key === "Escape") closeLb();
      else if (e.key === "ArrowLeft") stepLb(-1);
      else if (e.key === "ArrowRight") stepLb(1);
    });
  }

  function applyHash() {
    const h = window.location.hash.replace(/^#/, "").trim();
    if (h && state.data.categories.some((c) => c.id === h)) {
      state.activeCat = h;
    } else {
      state.activeCat = "all";
    }
  }

  function init(data) {
    state.data = data;
    applyHash();
    renderReels();
    renderFilters();
    renderGrid();
    wireLightbox();
    window.addEventListener("hashchange", () => {
      applyHash();
      renderFilters();
      renderGrid();
    });
  }

  if (window.GALLERY_DATA) {
    init(window.GALLERY_DATA);
  } else {
    fetch("assets/gallery/gallery-data.json")
      .then((r) => r.json())
      .then(init)
      .catch((err) => {
        const host = document.getElementById("gallery-grid");
        if (host) host.textContent = "Failed to load gallery data: " + err;
      });
  }
})();
