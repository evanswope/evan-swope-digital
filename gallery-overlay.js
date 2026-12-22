/* ==========================================================================
   EVAN SWOPE — HOMEPAGE GALLERY LIGHTBOX OVERLAY (gallery-overlay.js)
   Opens full-size photos or filterable grid directly over index.html.
   No header/subheader/body text; zero photo counts; outer squiggle only.
   ========================================================================== */
(function () {
  "use strict";

  const overlay = document.getElementById("gallery-overlay");
  if (!overlay) return;

  const filtersHost = document.getElementById("go-filters");
  const gridBtn = document.getElementById("go-grid-btn");
  const closeBtn = document.getElementById("go-close");
  const singleWrap = document.getElementById("go-single");
  const gridWrap = document.getElementById("go-grid-wrap");
  const gridHost = document.getElementById("go-grid");
  const imgEl = document.getElementById("go-img");
  const prevBtn = document.getElementById("go-prev");
  const nextBtn = document.getElementById("go-next");
  const metaCat = document.getElementById("go-meta-cat");
  const metaTitle = document.getElementById("go-meta-title");
  const metaCaption = document.getElementById("go-meta-caption");

  const state = {
    data: null,
    activeCat: "all",
    mode: "grid", // "grid" | "single"
    visibleItems: [],
    currentIndex: -1,
    lastOpener: null,
    pendingAction: null,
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

  function pauseVideosIn(root) {
    if (!root) return;
    root.querySelectorAll("video").forEach((v) => {
      try {
        v.pause();
      } catch (_) {}
    });
  }

  function getFilteredItems(cat) {
    if (!state.data || !state.data.items) return [];
    if (cat === "all" || cat === "reels") return state.data.items;
    return state.data.items.filter((it) => it.category_id === cat);
  }

  function renderFilters() {
    if (!filtersHost || !state.data) return;
    const defs = [
      { id: "all", label: "All" },
      ...state.data.categories.map((c) => ({ id: c.id, label: c.display_name })),
      { id: "reels", label: "Reels" },
    ];
    filtersHost.replaceChildren(
      ...defs.map((d) =>
        el(
          "button",
          {
            type: "button",
            className: "go-pill" + (state.activeCat === d.id ? " active" : ""),
            "data-cat": d.id,
            text: d.label,
            onClick: () => {
              pauseVideosIn(overlay);
              state.activeCat = d.id;
              state.mode = "grid";
              syncView();
            },
          }
        )
      )
    );
  }

  function renderGrid() {
    if (!gridHost || !state.data) return;
    if (state.activeCat === "reels") {
      gridHost.classList.add("is-reels");
      const reels = state.data.reels || [];
      gridHost.replaceChildren(
        ...reels.map((r) => {
          const card = el("div", { className: "go-reel-card" });
          const btn = el(
            "button",
            {
              type: "button",
              className: "go-reel-btn",
              "aria-label": `Play ${r.title}`,
              onClick: () => {
                pauseVideosIn(overlay);
                const video = el("video", {
                  src: r.video,
                  poster: r.poster,
                  controls: true,
                  autoplay: true,
                  playsinline: true,
                  className: "go-reel-video",
                });
                const label = el("div", { className: "go-reel-label", text: r.title });
                card.replaceChildren(video, label);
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
          card.appendChild(btn);
          return card;
        })
      );
      return;
    }

    gridHost.classList.remove("is-reels");
    const items = getFilteredItems(state.activeCat);
    state.visibleItems = items;
    gridHost.replaceChildren(
      ...items.map((it, idx) =>
        el(
          "button",
          {
            type: "button",
            className: "go-tile",
            "data-cat": it.category_id,
            "aria-label": `Open ${it.title || it.category_name}`,
            onClick: () => {
              state.currentIndex = idx;
              state.mode = "single";
              syncView();
            },
          },
          [
            el("img", { src: it.thumb, alt: it.alt || it.title || "", loading: idx < 9 ? "eager" : "lazy" }),
            el("span", { className: "go-tile-overlay" }, [
              el("span", { className: "go-tile-cat", text: it.category_name }),
              it.title ? el("span", { className: "go-tile-title", text: it.title }) : null,
            ]),
          ]
        )
      )
    );
  }

  function renderSingle() {
    const it = state.visibleItems[state.currentIndex];
    if (!it) return;
    imgEl.src = it.full;
    imgEl.alt = it.alt || it.title || "";
    metaCat.textContent = it.category_name || "";
    metaTitle.textContent = it.title || "";
    const cap = it.caption || "";
    metaCaption.textContent = cap;
    metaCaption.hidden = !cap;
  }

  function syncView() {
    renderFilters();
    if (state.mode === "single") {
      singleWrap.hidden = false;
      gridWrap.hidden = true;
      gridBtn.hidden = false;
      renderSingle();
    } else {
      singleWrap.hidden = true;
      gridWrap.hidden = false;
      gridBtn.hidden = true;
      renderGrid();
      gridWrap.scrollTop = 0;
    }
  }

  function showOverlay(opener) {
    pauseVideosIn(document.getElementById("visual-craft"));
    const mobileNav = document.getElementById("mobile-nav-overlay");
    if (mobileNav) mobileNav.classList.remove("is-active");
    state.lastOpener = opener || document.activeElement;
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    if (closeBtn) closeBtn.focus();
  }

  function openGrid(cat, opener) {
    const targetCat = cat || "all";
    if (!state.data) {
      state.pendingAction = () => openGrid(targetCat, opener);
      return;
    }
    state.activeCat = targetCat;
    state.mode = "grid";
    state.visibleItems = getFilteredItems(targetCat);
    state.currentIndex = -1;
    syncView();
    showOverlay(opener);
  }

  function openPhotoById(photoId, opener) {
    if (!state.data) {
      state.pendingAction = () => openPhotoById(photoId, opener);
      return;
    }
    const items = state.data.items || [];
    const idx = items.findIndex((it) => it.id === photoId);
    if (idx < 0) {
      openGrid("all", opener);
      return;
    }
    state.activeCat = "all";
    state.visibleItems = items;
    state.currentIndex = idx;
    state.mode = "single";
    syncView();
    showOverlay(opener);
  }

  function closeOverlay() {
    if (overlay.hidden) return;
    pauseVideosIn(overlay);
    overlay.hidden = true;
    document.body.style.overflow = "";
    if (state.lastOpener && typeof state.lastOpener.focus === "function") {
      state.lastOpener.focus({ preventScroll: true });
    }
    state.lastOpener = null;
  }

  function stepPhoto(delta) {
    if (state.mode !== "single" || !state.visibleItems.length) return;
    state.currentIndex = (state.currentIndex + delta + state.visibleItems.length) % state.visibleItems.length;
    renderSingle();
  }

  // Wire overlay controls
  if (closeBtn) closeBtn.addEventListener("click", closeOverlay);
  if (prevBtn) prevBtn.addEventListener("click", () => stepPhoto(-1));
  if (nextBtn) nextBtn.addEventListener("click", () => stepPhoto(1));
  if (gridBtn) {
    gridBtn.addEventListener("click", () => {
      pauseVideosIn(overlay);
      state.mode = "grid";
      syncView();
    });
  }
  overlay.addEventListener("click", (e) => {
    if (e.target && e.target.hasAttribute("data-go-close")) closeOverlay();
  });
  document.addEventListener("keydown", (e) => {
    if (overlay.hidden) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeOverlay();
    } else if (e.key === "ArrowLeft" && state.mode === "single") {
      e.preventDefault();
      stepPhoto(-1);
    } else if (e.key === "ArrowRight" && state.mode === "single") {
      e.preventDefault();
      stepPhoto(1);
    }
  });

  // Wire homepage triggers
  document.querySelectorAll("[data-open-photo]").forEach((trigger) => {
    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      openPhotoById(trigger.dataset.openPhoto, trigger);
    });
  });

  document.querySelectorAll("[data-open-gallery]").forEach((trigger) => {
    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      const target = trigger.dataset.openGallery;
      openGrid(target && target !== "grid" ? target : "all", trigger);
    });
  });

  function initData(data) {
    state.data = data;
    if (state.pendingAction) {
      const fn = state.pendingAction;
      state.pendingAction = null;
      fn();
    }
  }

  if (window.GALLERY_DATA) {
    initData(window.GALLERY_DATA);
  } else {
    fetch("assets/gallery/gallery-data.json")
      .then((r) => r.json())
      .then(initData)
      .catch(() => {});
  }
})();
