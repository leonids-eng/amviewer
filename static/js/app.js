(() => {
  "use strict";

  const STORAGE_ITEMS_KEY = "amviewer_items_v1";
  const STORAGE_META_KEY = "amviewer_meta_v1";
  const STORAGE_HIDDEN_KEY = "amviewer_hidden_v1";
  const STORAGE_STARRED_KEY = "amviewer_starred_v1";

  const state = {
    items: [],
    generatedAt: "",
    sourceLabel: "",
    daysWindow: 90,
    viewMode: "active", // active | starred | hidden
    genre: "all",
    priorityFilter: "all", // all | profit220 | turnover | highprice
    labelFilter: "",
    search: "",
    sort: "median_price_desc",
    hiddenKeys: new Set(loadJsonArray(STORAGE_HIDDEN_KEY)),
    starredKeys: new Set(loadJsonArray(STORAGE_STARRED_KEY)),
    expandedKeys: new Set(),
  };

  const els = {
    cardList: document.getElementById("card-list"),
    headerCountBadge: document.getElementById("header-count-badge"),
    badgeGenreAll: document.getElementById("badge-genre-all"),
    badgeGenreComic: document.getElementById("badge-genre-comic"),
    badgeGenreLn: document.getElementById("badge-genre-ln"),
    activeBadge: document.getElementById("active-badge"),
    starredBadge: document.getElementById("starred-badge"),
    hiddenBadge: document.getElementById("hidden-badge"),
    labelFilter: document.getElementById("label-filter"),
    sortSelect: document.getElementById("sort-select"),
    searchInput: document.getElementById("search-input"),
    searchClearBtn: document.getElementById("search-clear-btn"),
    metaBar: document.getElementById("meta-bar"),
    uploadModal: document.getElementById("upload-modal"),
    csvFileInput: document.getElementById("csv-file-input"),
    toastContainer: document.getElementById("toast-container"),
  };

  function loadJsonArray(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveSet(key, setObj) {
    localStorage.setItem(key, JSON.stringify([...setObj]));
  }

  function itemKey(item) {
    return `${item.genre || "コミック"}::${item.title || ""}`;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeUrl(url) {
    const s = String(url ?? "").trim();
    if (/^https?:\/\//i.test(s)) return s;
    return "";
  }

  function showToast(msg) {
    const div = document.createElement("div");
    div.className = "toast";
    div.textContent = msg;
    els.toastContainer.appendChild(div);
    setTimeout(() => div.remove(), 2200);
  }

  function fmtYen(val) {
    if (val === null || val === undefined || val === "") return "-";
    const num = Number(val);
    if (Number.isNaN(num)) return "-";
    return `¥${Math.round(num).toLocaleString("ja-JP")}`;
  }

  function fmtSignedYen(val) {
    if (val === null || val === undefined || val === "") return "-";
    const num = Math.round(Number(val));
    if (Number.isNaN(num)) return "-";
    const sign = num > 0 ? "+" : "";
    return `${sign}¥${num.toLocaleString("ja-JP")}`;
  }

  function parseNum(val) {
    if (val === null || val === undefined || val === "") return null;
    const n = Number(String(val).replace(/,/g, "").trim());
    return Number.isFinite(n) ? n : null;
  }

  function decodeCsvBuffer(buffer) {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
      try {
        return new TextDecoder("shift-jis").decode(buffer);
      } catch {
        return new TextDecoder("utf-8").decode(buffer);
      }
    }
  }

  function pickCol(rec, candidates) {
    for (const key of candidates) {
      if (rec[key] !== undefined && rec[key] !== "") return rec[key];
    }
    return "";
  }

  function parseCsvText(text) {
    const cleaned = text.replace(/^\uFEFF/, "");
    const firstLine = cleaned.split(/\r?\n/, 1)[0] || "";
    const delimiter = firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : ",";
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (inQuotes) {
        if (ch === '"') {
          if (cleaned[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = "";
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && cleaned[i + 1] === "\n") i++;
        row.push(field);
        if (row.some((c) => c.trim() !== "")) rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
    if (field !== "" || row.length > 0) {
      row.push(field);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
    }
    if (rows.length < 2) return [];

    const headers = rows[0].map((h) => h.trim());
    return rows.slice(1).map((cols) => {
      const rec = {};
      headers.forEach((h, idx) => {
        rec[h] = (cols[idx] ?? "").trim();
      });
      const title = pickCol(rec, ["作品名", "タイトル", "商品名", "title", "Title"]);
      const genre = pickCol(rec, ["ジャンル", "genre"]) || "コミック";
      const label = pickCol(rec, ["ラベル名", "ラベル", "label"]) || genre;
      const totalVolumes = parseNum(pickCol(rec, ["総巻数", "全巻数", "巻数", "total_volumes"])) ?? 0;
      const shippingSize = pickCol(rec, ["想定配送サイズ", "配送サイズ", "サイズ", "shipping_size"]) || (totalVolumes <= 0 ? "要巻数確認" : "");
      const shippingFee = parseNum(pickCol(rec, ["想定送料", "送料", "shipping_fee"])) ?? 0;
      const salesCount = parseNum(pickCol(rec, ["販売件数(90日)", "販売件数(30日)", "販売件数(全期間)", "販売件数", "成約件数", "sales_count"])) ?? 0;
      const medianPrice = parseNum(pickCol(rec, ["成約価格中央値", "メルカリ想定売価", "中央値", "価格", "median_price"])) ?? 0;
      const pricePerVolRaw = parseNum(pickCol(rec, ["1冊あたり売価", "1冊単価", "price_per_vol"]));
      const pricePerVol = pricePerVolRaw !== null
        ? pricePerVolRaw
        : (totalVolumes > 0 && medianPrice > 0 ? Math.round((medianPrice / totalVolumes) * 10) / 10 : null);
      const minDays = parseNum(pickCol(rec, ["最短売却日数", "min_days"]));
      const avgDays = parseNum(pickCol(rec, ["平均売却日数", "avg_days"]));
      const profit132 = parseNum(pickCol(rec, ["132円仕入利益", "profit_at_132"]));
      const profit220 = parseNum(pickCol(rec, ["220円仕入利益", "profit_at_220"]));
      const reason = pickCol(rec, ["優先判定", "優先フラグ", "相場根拠・仕入れ注意点", "priority_reason"]);
      const needsVolumeCheck = totalVolumes <= 0 || reason.includes("要巻数確認");
      return {
        priority_reason: reason,
        title,
        genre,
        label,
        total_volumes: totalVolumes,
        shipping_size: shippingSize,
        shipping_fee: shippingFee,
        sales_count: salesCount,
        median_price: medianPrice,
        price_per_vol: pricePerVol,
        min_days: minDays,
        avg_days: avgDays,
        profit_at_132: profit132,
        profit_at_220: profit220,
        is_high_turnover: reason.includes("高回転") || (salesCount >= 2 && avgDays !== null && avgDays <= 7),
        is_profitable: profit132 !== null && profit132 > 0,
        needs_volume_check: needsVolumeCheck,
        is_single_sale: salesCount === 1 || reason.includes("単発"),
        is_special_edition: title.includes("[特装/プレミア]"),
        raw_items: [],
      };
    }).filter((it) => it.title !== "");
  }

  function setDataset(items, generatedAt, sourceLabel, daysWindow = 90) {
    state.items = items;
    state.generatedAt = generatedAt;
    state.sourceLabel = sourceLabel;
    state.daysWindow = Number.isFinite(Number(daysWindow)) ? Number(daysWindow) : 90;
    localStorage.setItem(STORAGE_ITEMS_KEY, JSON.stringify(items));
    localStorage.setItem(STORAGE_META_KEY, JSON.stringify({ generatedAt, sourceLabel, daysWindow: state.daysWindow }));
    rebuildLabelDropdown();
    render();
  }

  async function loadLatestJson(silent = false) {
    // 1. HTTP/HTTPS配信時は常に最新の data/latest.json を取得
    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      try {
        const resp = await fetch(`./data/latest.json?t=${Date.now()}`, { cache: "no-store" });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        const items = Array.isArray(data.items) ? data.items : [];
        setDataset(items, data.generated_at || "", "latest.json", data.days_window ?? 90);
        if (!silent) showToast(`最新データを読み込みました (${items.length}件)`);
        return;
      } catch {
        // ネットワーク切断時などは下のフォールバックへ進む
      }
    }

    // 2. file:// 直接起動またはオフライン時: 同梱の data/latest.js を優先読み込み
    const embedded = window.AMVIEWER_LATEST_DATA;
    if (embedded && Array.isArray(embedded.items) && embedded.items.length > 0) {
      setDataset(embedded.items, embedded.generated_at || "", "latest.js (同梱)", embedded.days_window ?? 90);
      if (!silent) showToast(`同梱データを読み込みました (${embedded.items.length}件)`);
      return;
    }

    // 3. 端末キャッシュ（localStorage）フォールバック
    const cached = loadJsonArray(STORAGE_ITEMS_KEY);
    if (cached.length > 0) {
      let meta = {};
      try {
        meta = JSON.parse(localStorage.getItem(STORAGE_META_KEY) || "{}");
      } catch {
        meta = {};
      }
      state.items = cached;
      state.generatedAt = meta.generatedAt || "";
      state.sourceLabel = `${meta.sourceLabel || "端末キャッシュ"} (オフライン)`;
      state.daysWindow = Number.isFinite(Number(meta.daysWindow)) ? Number(meta.daysWindow) : 90;
      rebuildLabelDropdown();
      render();
    } else {
      state.items = [];
      render();
    }
  }

  function rebuildLabelDropdown() {
    const counts = new Map();
    for (const it of state.items) {
      if (state.hiddenKeys.has(itemKey(it))) continue;
      if (state.genre !== "all" && it.genre !== state.genre) continue;
      const lbl = it.label || "その他";
      counts.set(lbl, (counts.get(lbl) || 0) + 1);
    }
    const prev = state.labelFilter;
    els.labelFilter.innerHTML = `<option value="">すべてのラベル</option>`;
    for (const [lbl, cnt] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
      const opt = document.createElement("option");
      opt.value = lbl;
      opt.textContent = `${lbl} (${cnt})`;
      els.labelFilter.appendChild(opt);
    }
    if (counts.has(prev)) {
      els.labelFilter.value = prev;
    } else {
      state.labelFilter = "";
      els.labelFilter.value = "";
    }
  }

  function getFilteredItems() {
    const q = state.search.trim().toLowerCase();
    return state.items.filter((it) => {
      const k = itemKey(it);
      const isHidden = state.hiddenKeys.has(k);
      const isStarred = state.starredKeys.has(k);

      if (state.viewMode === "active" && isHidden) return false;
      if (state.viewMode === "hidden" && !isHidden) return false;
      if (state.viewMode === "starred" && (!isStarred || isHidden)) return false;

      if (state.genre !== "all" && it.genre !== state.genre) return false;
      if (state.labelFilter && it.label !== state.labelFilter) return false;

      if (state.priorityFilter === "profit220" && !(it.profit_at_220 !== null && it.profit_at_220 > 0)) return false;
      if (state.priorityFilter === "turnover" && !it.is_high_turnover) return false;
      if (state.priorityFilter === "highprice" && !(it.median_price >= 5000)) return false;

      if (q) {
        const hay = `${it.title} ${it.label} ${it.genre} ${it.shipping_size} ${it.priority_reason || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function sortItems(items) {
    const arr = [...items];
    const numDesc = (a, b, field) => (b[field] ?? -9999999) - (a[field] ?? -9999999);
    const numAsc = (a, b, field) => (a[field] ?? 9999999) - (b[field] ?? 9999999);

    switch (state.sort) {
      case "profit_220_desc":
        arr.sort((a, b) => numDesc(a, b, "profit_at_220"));
        break;
      case "profit_132_desc":
        arr.sort((a, b) => numDesc(a, b, "profit_at_132"));
        break;
      case "price_per_vol_desc":
        arr.sort((a, b) => numDesc(a, b, "price_per_vol"));
        break;
      case "sales_count_desc":
        arr.sort((a, b) => numDesc(a, b, "sales_count") || numDesc(a, b, "median_price"));
        break;
      case "avg_days_asc":
        arr.sort((a, b) => numAsc(a, b, "avg_days"));
        break;
      case "total_volumes_asc":
        arr.sort((a, b) => {
          const av = a.total_volumes > 0 ? a.total_volumes : 9999999;
          const bv = b.total_volumes > 0 ? b.total_volumes : 9999999;
          return av - bv;
        });
        break;
      case "median_price_desc":
      default:
        arr.sort((a, b) => numDesc(a, b, "median_price"));
        break;
    }
    return arr;
  }

  function updateBadges() {
    let activeCount = 0;
    let hiddenCount = 0;
    let starredCount = 0;
    let comicCount = 0;
    let lnCount = 0;

    for (const it of state.items) {
      const k = itemKey(it);
      if (state.hiddenKeys.has(k)) {
        hiddenCount++;
      } else {
        activeCount++;
        if (it.genre === "コミック") comicCount++;
        if (it.genre === "ラノベ") lnCount++;
        if (state.starredKeys.has(k)) starredCount++;
      }
    }

    els.activeBadge.textContent = activeCount;
    els.starredBadge.textContent = starredCount;
    els.hiddenBadge.textContent = hiddenCount;
    els.badgeGenreAll.textContent = activeCount;
    els.badgeGenreComic.textContent = comicCount;
    els.badgeGenreLn.textContent = lnCount;
  }

  function render() {
    updateBadges();
    const filtered = sortItems(getFilteredItems());
    els.headerCountBadge.textContent = `${filtered.length} 件`;

    const metaParts = [];
    if (state.generatedAt) metaParts.push(`更新: ${state.generatedAt}`);
    if (state.sourceLabel) metaParts.push(`ソース: ${state.sourceLabel}`);
    els.metaBar.textContent = metaParts.length ? metaParts.join(" / ") : "CSV取込または最新読込してください";

    if (filtered.length === 0) {
      els.cardList.innerHTML = `
        <div class="empty-state">
          該当するセット本がありません。<br>
          フィルタ条件を変更するか、下部の「CSV取込」からデータを取り込んでください。
        </div>
      `;
      return;
    }

    const periodLabel = state.daysWindow > 0 ? `${state.daysWindow}日` : "全期間";

    els.cardList.innerHTML = filtered.map((it) => {
      const k = itemKey(it);
      const isStarred = state.starredKeys.has(k);
      const isHidden = state.hiddenKeys.has(k);
      const isExpanded = state.expandedKeys.has(k);
      const isVolUnknown = !it.total_volumes || it.total_volumes <= 0 || Boolean(it.needs_volume_check);
      const isSingleSale = Boolean(it.is_single_sale) || it.sales_count === 1 || String(it.priority_reason || "").includes("単発");
      const isSpecialEdition = Boolean(it.is_special_edition) || String(it.title || "").includes("[特装/プレミア]");
      const searchTitle = String(it.title || "").replace(/\s*\[特装\/プレミア\]\s*/g, "").trim();
      const mercariUrl = `https://jp.mercari.com/search?keyword=${encodeURIComponent(searchTitle + " 全巻")}&status=sold_out%7Ctrading`;
      const daysText = it.min_days !== null && it.avg_days !== null
        ? `最短${it.min_days}日 / 平均${it.avg_days}日`
        : "日数不明";
      const p220Class = isVolUnknown || it.profit_at_220 === null ? "muted" : (it.profit_at_220 > 0 ? "positive" : "negative");
      const p132Class = isVolUnknown || it.profit_at_132 === null ? "muted" : (it.profit_at_132 > 0 ? "positive" : "negative");
      const metaTagText = isVolUnknown
        ? "巻数不明 / 要巻数確認"
        : `全${it.total_volumes}巻 / ${it.shipping_size}`;
      const unitPriceText = isVolUnknown || it.price_per_vol === null
        ? "要巻数確認"
        : fmtYen(it.price_per_vol);
      const profitHtml = isVolUnknown || (it.profit_at_220 === null && it.profit_at_132 === null)
        ? `<span class="metric-value muted">要巻数確認 <small>(-)</small></span>`
        : `<span class="metric-value ${p220Class}">
                ${fmtSignedYen(it.profit_at_220)} <small class="${p132Class}">(${fmtSignedYen(it.profit_at_132)})</small>
              </span>`;
      const rawItems = Array.isArray(it.raw_items) ? it.raw_items : [];
      const rawCount = rawItems.length;
      const rawRowsHtml = rawItems.map((ri) => {
        const safeUrl = sanitizeUrl(ri.url);
        const metaBits = [];
        if (ri.sold_date) metaBits.push(escapeHtml(ri.sold_date));
        if (ri.days_to_sell !== null && ri.days_to_sell !== undefined && ri.days_to_sell !== "") {
          metaBits.push(`${escapeHtml(ri.days_to_sell)}日`);
        }
        const metaHtml = metaBits.length
          ? `<span class="raw-item-meta">${metaBits.join(" / ")}</span>`
          : "";
        const titleHtml = safeUrl
          ? `<a class="raw-item-title" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(ri.title)}</a>`
          : `<span class="raw-item-title">${escapeHtml(ri.title)}</span>`;
        return `
          <li class="raw-item-row">
            <div class="raw-item-main">
              ${titleHtml}
              ${metaHtml}
            </div>
            <span class="raw-item-price">${fmtYen(ri.price)}</span>
          </li>
        `;
      }).join("");

      return `
        <article class="item-card ${isStarred ? "is-starred" : ""}" data-key="${escapeHtml(k)}">
          <div class="card-badges">
            ${isVolUnknown ? `<span class="tag tag-warn">⚠️ 要巻数確認</span>` : (it.profit_at_220 > 0 ? `<span class="tag tag-profit">220円黒字</span>` : (it.is_profitable ? `<span class="tag tag-profit">132円黒字</span>` : ""))}
            ${it.is_high_turnover ? `<span class="tag tag-turnover">🔥 高回転</span>` : ""}
            ${isSingleSale ? `<span class="tag tag-single">⚠️単発</span>` : ""}
            ${isSpecialEdition ? `<span class="tag tag-premium">✨ 特装/プレミア</span>` : ""}
            <span class="tag tag-label">${escapeHtml(it.label)}</span>
            <span class="tag tag-meta">${escapeHtml(metaTagText)}</span>
          </div>

          <h3 class="card-title" data-copy-title="${escapeHtml(it.title)}" title="タップでタイトルをコピー">
            ${escapeHtml(it.title)}
          </h3>

          <div class="metrics-grid">
            <div class="metric-box">
              <span class="metric-label">成約価格中央値</span>
              <span class="metric-value highlight">${fmtYen(it.median_price)}</span>
            </div>
            <div class="metric-box">
              <span class="metric-label">1冊単価 / 販売数(${escapeHtml(periodLabel)})</span>
              <span class="metric-value">${escapeHtml(unitPriceText)} / ${escapeHtml(it.sales_count)}件</span>
            </div>
            <div class="metric-box">
              <span class="metric-label">220円仕入利益 / 132円</span>
              ${profitHtml}
            </div>
            <div class="metric-box">
              <span class="metric-label">売却スピード</span>
              <span class="metric-value">${escapeHtml(daysText)}</span>
            </div>
          </div>

          <div class="raw-items-section">
            <button
              type="button"
              class="raw-toggle-btn ${isExpanded ? "is-open" : ""}"
              data-action="toggle-raw"
              aria-expanded="${isExpanded ? "true" : "false"}"
              ${rawCount === 0 ? "disabled" : ""}
            >
              <span>📋 元データ明細（${rawCount}件）</span>
              <span class="raw-toggle-chevron">${isExpanded ? "▲" : "▼"}</span>
            </button>
            ${rawCount > 0 ? `
              <div class="raw-items-panel" ${isExpanded ? "" : "hidden"}>
                <ul class="raw-items-list">${rawRowsHtml}</ul>
              </div>
            ` : ""}
          </div>

          <div class="card-actions">
            <a class="action-btn" href="${mercariUrl}" target="_blank" rel="noopener">🔍 メルカリ</a>
            <button type="button" class="action-btn ${isStarred ? "starred" : ""}" data-action="star">
              ${isStarred ? "⭐ 候補中" : "☆ 候補"}
            </button>
            <button type="button" class="action-btn danger" data-action="toggle-hide">
              ${isHidden ? "↩️ 復元" : "🗑️ 除外"}
            </button>
          </div>
        </article>
      `;
    }).join("");
  }

  // Event Listeners
  document.getElementById("genre-tabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".pill-btn");
    if (!btn) return;
    document.querySelectorAll("#genre-tabs .pill-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.genre = btn.dataset.genre || "all";
    rebuildLabelDropdown();
    render();
  });

  document.getElementById("priority-tabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".sub-pill-btn");
    if (!btn) return;
    document.querySelectorAll("#priority-tabs .sub-pill-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.priorityFilter = btn.dataset.filter || "all";
    render();
  });

  els.searchInput.addEventListener("input", () => {
    state.search = els.searchInput.value;
    render();
  });

  els.searchClearBtn.addEventListener("click", () => {
    els.searchInput.value = "";
    state.search = "";
    render();
  });

  els.labelFilter.addEventListener("change", () => {
    state.labelFilter = els.labelFilter.value;
    render();
  });

  els.sortSelect.addEventListener("change", () => {
    state.sort = els.sortSelect.value;
    render();
  });

  els.cardList.addEventListener("click", (e) => {
    const titleEl = e.target.closest("[data-copy-title]");
    if (titleEl) {
      const txt = titleEl.dataset.copyTitle || "";
      if (navigator.clipboard && txt) {
        navigator.clipboard.writeText(txt).then(() => showToast(`コピー: ${txt}`));
      }
      return;
    }

    const actionBtn = e.target.closest("[data-action]");
    if (!actionBtn) return;
    const card = actionBtn.closest(".item-card");
    const key = card?.dataset.key;
    if (!key) return;

    if (actionBtn.dataset.action === "toggle-raw") {
      const section = actionBtn.closest(".raw-items-section");
      const panel = section?.querySelector(".raw-items-panel");
      const chevron = actionBtn.querySelector(".raw-toggle-chevron");
      if (!panel) return;
      const willOpen = panel.hidden;
      panel.hidden = !willOpen;
      actionBtn.classList.toggle("is-open", willOpen);
      actionBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
      if (chevron) chevron.textContent = willOpen ? "▲" : "▼";
      if (willOpen) {
        state.expandedKeys.add(key);
      } else {
        state.expandedKeys.delete(key);
      }
      return;
    }

    if (actionBtn.dataset.action === "star") {
      if (state.starredKeys.has(key)) {
        state.starredKeys.delete(key);
        showToast("候補から外しました");
      } else {
        state.starredKeys.add(key);
        showToast("仕入候補に追加しました");
      }
      saveSet(STORAGE_STARRED_KEY, state.starredKeys);
      render();
    } else if (actionBtn.dataset.action === "toggle-hide") {
      if (state.hiddenKeys.has(key)) {
        state.hiddenKeys.delete(key);
        showToast("表示中へ復元しました");
      } else {
        state.hiddenKeys.add(key);
        showToast("除外しました");
      }
      saveSet(STORAGE_HIDDEN_KEY, state.hiddenKeys);
      rebuildLabelDropdown();
      render();
    }
  });

  function setBottomNav(mode) {
    state.viewMode = mode;
    document.querySelectorAll(".bottom-nav .nav-item").forEach((b) => b.classList.remove("active"));
    if (mode === "active") document.getElementById("nav-active").classList.add("active");
    if (mode === "starred") document.getElementById("nav-starred").classList.add("active");
    if (mode === "hidden") document.getElementById("nav-hidden").classList.add("active");
    render();
  }

  document.getElementById("nav-active").addEventListener("click", () => setBottomNav("active"));
  document.getElementById("nav-starred").addEventListener("click", () => setBottomNav("starred"));
  document.getElementById("nav-hidden").addEventListener("click", () => setBottomNav("hidden"));

  document.getElementById("nav-upload").addEventListener("click", () => {
    els.uploadModal.hidden = false;
  });
  document.getElementById("btn-close-modal").addEventListener("click", () => {
    els.uploadModal.hidden = true;
  });
  els.uploadModal.addEventListener("click", (e) => {
    if (e.target === els.uploadModal) els.uploadModal.hidden = true;
  });

  els.csvFileInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = decodeCsvBuffer(reader.result);
      const parsed = parseCsvText(text);
      if (parsed.length === 0) {
        showToast("有効な作品データが見つかりませんでした（aucfan_summary CSVを選択してください）");
        return;
      }
      const now = new Date().toLocaleString("ja-JP");
      setDataset(parsed, now, file.name);
      els.uploadModal.hidden = true;
      els.csvFileInput.value = "";
      showToast(`${file.name} を取り込みました (${parsed.length}件)`);
    };
    reader.readAsArrayBuffer(file);
  });

  document.getElementById("btn-reload-latest").addEventListener("click", () => {
    loadLatestJson(false);
  });

  document.getElementById("btn-export-bookmarks").addEventListener("click", () => {
    const starred = state.items.filter((it) => state.starredKeys.has(itemKey(it)) && !state.hiddenKeys.has(itemKey(it)));
    const target = starred.length > 0 ? starred : sortItems(getFilteredItems());
    if (target.length === 0) {
      showToast("書き出すデータがありません");
      return;
    }
    const headers = ["タイトル", "ジャンル", "総巻数", "想定配送サイズ", "ステータス", "メルカリ想定売価", "相場根拠・仕入れ注意点"];
    const lines = [headers.join(",")];
    const periodText = state.daysWindow > 0 ? `直近${state.daysWindow}日` : "全期間";
    for (const it of target) {
      const isVolUnknown = !it.total_volumes || it.total_volumes <= 0 || Boolean(it.needs_volume_check);
      const unitStr = isVolUnknown || it.price_per_vol === null ? "要巻数確認" : `${it.price_per_vol}円`;
      const note = `[${it.label}] ${periodText}:${it.sales_count}件 / 単価:${unitStr} / 220円利益:${it.profit_at_220 ?? "-"}円`;
      const statusStr = isVolUnknown ? "要巻数確認" : "未計算";
      const row = [it.title, it.genre, it.total_volumes, it.shipping_size, statusStr, it.median_price, note]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`);
      lines.push(row.join(","));
    }
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `amviewer_export_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`${target.length}件をCSV保存しました`);
  });

  if ("serviceWorker" in navigator && (window.location.protocol === "http:" || window.location.protocol === "https:")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  loadLatestJson(true);
})();
