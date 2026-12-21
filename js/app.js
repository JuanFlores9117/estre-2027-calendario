import { CIRCUITS, renderCircuitSVG } from "./circuits.js";
import { renderRaceEmblem } from "./logos.js";
import {
  downloadICS,
  buildGoogleCalendarUrl,
  computeRaceDiffs,
  sendAppNotification
} from "./calendar-sync.js";

const STORAGE_KEYS = {
  CACHED_DATA: "estre2027_cached_data_v1",
  ALERT_IDS: "estre2027_alert_ids_v1",
  SETTINGS: "estre2027_settings_v1",
  NOTIFIED_EVENTS: "estre2027_notified_v1"
};

const DEFAULT_FEED_URL = "./data/races.json";

const state = {
  data: null,
  changedIds: new Set(),
  filter: "all",
  month: "all",
  search: "",
  showClashes: false,
  alertIds: new Set(),
  settings: {
    notify24h: true,
    notify1h: true,
    notifyUpdates: true,
    feedUrl: ""
  },
  deferredInstallPrompt: null,
  activeRaceId: null
};

// Elements
const els = {
  syncText: document.getElementById("syncText"),
  statusDot: document.getElementById("statusDot"),
  btnSyncNow: document.getElementById("btnSyncNow"),
  btnOpenAlerts: document.getElementById("btnOpenAlerts"),
  btnOpenMobileGuide: document.getElementById("btnOpenMobileGuide"),
  alertCountBadge: document.getElementById("alertCountBadge"),
  updateBanner: document.getElementById("updateBanner"),
  updateDiffList: document.getElementById("updateDiffList"),
  btnDismissUpdate: document.getElementById("btnDismissUpdate"),
  heroNextRace: document.getElementById("heroNextRace"),
  filterPills: document.getElementById("filterPills"),
  searchInput: document.getElementById("searchInput"),
  toggleClashes: document.getElementById("toggleClashes"),
  monthStrip: document.getElementById("monthStrip"),
  resultsCount: document.getElementById("resultsCount"),
  raceGrid: document.getElementById("raceGrid"),
  raceModal: document.getElementById("raceModal"),
  raceModalBody: document.getElementById("raceModalBody"),
  closeRaceModal: document.getElementById("closeRaceModal"),
  alertsModal: document.getElementById("alertsModal"),
  closeAlertsModal: document.getElementById("closeAlertsModal"),
  installModal: document.getElementById("installModal"),
  closeInstallModal: document.getElementById("closeInstallModal"),
  nativeInstallBox: document.getElementById("nativeInstallBox"),
  btnNativeInstall: document.getElementById("btnNativeInstall"),
  toast: document.getElementById("toast"),
  // Alerts modal controls
  btnDownloadAllICS: document.getElementById("btnDownloadAllICS"),
  btnDownloadFilteredICS: document.getElementById("btnDownloadFilteredICS"),
  btnRequestNotif: document.getElementById("btnRequestNotif"),
  notifPermissionText: document.getElementById("notifPermissionText"),
  chkAlert24h: document.getElementById("chkAlert24h"),
  chkAlert1h: document.getElementById("chkAlert1h"),
  chkAlertUpdates: document.getElementById("chkAlertUpdates"),
  btnTestNotif: document.getElementById("btnTestNotif"),
  btnAlertAllOfficial: document.getElementById("btnAlertAllOfficial"),
  inputFeedUrl: document.getElementById("inputFeedUrl"),
  btnSaveFeedUrl: document.getElementById("btnSaveFeedUrl"),
  feedMetaInfo: document.getElementById("feedMetaInfo")
};

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.add("hidden"), 3000);
}

function getSeriesAccent(series) {
  const map = {
    WEC: "#E10600",
    IMSA: "#0077FF",
    IGTC: "#00C875",
    N24: "#C8FF00",
    LM24: "#FACC15",
    FIA: "#F59E0B",
    GTWC: "#EC4899",
    NLS: "#C8FF00"
  };
  return map[series] || "#C8FF00";
}

function loadPreferences() {
  try {
    const savedAlerts = JSON.parse(localStorage.getItem(STORAGE_KEYS.ALERT_IDS) || "null");
    if (Array.isArray(savedAlerts)) {
      state.alertIds = new Set(savedAlerts);
    }
    const savedSettings = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || "null");
    if (savedSettings) {
      state.settings = { ...state.settings, ...savedSettings };
    }
  } catch {
    // ignore storage errors
  }

  els.chkAlert24h.checked = state.settings.notify24h;
  els.chkAlert1h.checked = state.settings.notify1h;
  els.chkAlertUpdates.checked = state.settings.notifyUpdates;
  els.inputFeedUrl.value = state.settings.feedUrl || "";
}

function savePreferences() {
  localStorage.setItem(STORAGE_KEYS.ALERT_IDS, JSON.stringify([...state.alertIds]));
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
  els.alertCountBadge.textContent = state.alertIds.size;
}

function seedDefaultAlertsIfEmpty(races) {
  if (!localStorage.getItem(STORAGE_KEYS.ALERT_IDS)) {
    // Follow official + special GT by default so alerts work out of the box
    races
      .filter((r) => r.programType === "official" || r.programType === "special-gt")
      .forEach((r) => state.alertIds.add(r.id));
    savePreferences();
  } else {
    els.alertCountBadge.textContent = state.alertIds.size;
  }
}

async function fetchRaceData(manual = false) {
  const feedUrl = (state.settings.feedUrl || "").trim() || DEFAULT_FEED_URL;
  els.statusDot.className = "status-dot syncing";
  els.btnSyncNow.classList.add("spinning");
  els.syncText.textContent = "Buscando actualizaciones…";

  let cached = null;
  try {
    cached = JSON.parse(localStorage.getItem(STORAGE_KEYS.CACHED_DATA) || "null");
  } catch {
    cached = null;
  }

  try {
    const bust = feedUrl.includes("?") ? `&t=${Date.now()}` : `?t=${Date.now()}`;
    const res = await fetch(`${feedUrl}${bust}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const fresh = await res.json();

    const { diffs, changedIds } = computeRaceDiffs(cached, fresh);
    state.data = fresh;
    state.changedIds = changedIds;
    localStorage.setItem(STORAGE_KEYS.CACHED_DATA, JSON.stringify(fresh));

    els.statusDot.className = "status-dot";
    els.syncText.textContent = `Al día · v${fresh.version}`;
    els.feedMetaInfo.textContent = `Última actualización del feed: ${new Date(fresh.lastUpdated).toLocaleString("es-AR")} · Fuente: ${feedUrl}`;

    if (diffs.length > 0) {
      renderUpdateBanner(diffs);
      if (state.settings.notifyUpdates) {
        sendAppNotification("🔄 Calendario Kévin Estre 2027", diffs[0], "estre-update");
      }
      showToast("🔄 ¡Se detectaron cambios en el calendario!");
    } else if (manual) {
      showToast("✅ Calendario al día, sin cambios nuevos.");
    }
  } catch (err) {
    if (cached) {
      state.data = cached;
      els.statusDot.className = "status-dot offline";
      els.syncText.textContent = `Modo offline · v${cached.version}`;
      if (manual) showToast("⚠️ Sin conexión. Mostrando copia guardada.");
    } else {
      els.statusDot.className = "status-dot offline";
      els.syncText.textContent = "Error al cargar datos";
    }
  } finally {
    els.btnSyncNow.classList.remove("spinning");
    if (state.data) {
      seedDefaultAlertsIfEmpty(state.data.races);
      renderAll();
      checkUpcomingRaceAlerts();
    }
  }
}

function renderUpdateBanner(diffs) {
  els.updateDiffList.innerHTML = diffs.map((d) => `<li>${d}</li>`).join("");
  els.updateBanner.classList.remove("hidden");
}

function getFilteredRaces() {
  if (!state.data) return [];
  const q = state.search.trim().toLowerCase();

  return state.data.races.filter((r) => {
    if (!state.showClashes && r.programType === "conflict-gt") return false;

    if (state.filter === "WEC" && r.series !== "WEC" && r.series !== "LM24") return false;
    if (state.filter === "IMSA" && r.series !== "IMSA") return false;
    if (state.filter === "special-gt" && r.programType !== "special-gt") return false;
    if (state.filter === "candidate-gt" && r.programType !== "candidate-gt" && r.programType !== "conflict-gt") return false;
    if (state.filter === "alerts" && !state.alertIds.has(r.id)) return false;

    if (state.month !== "all" && String(r.monthIndex) !== state.month) return false;

    if (q) {
      const hay = `${r.name} ${r.subtitle} ${r.circuitName} ${r.location} ${r.car} ${r.team} ${r.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

function findNextRace() {
  if (!state.data) return null;
  const now = Date.now();
  const eligible = state.data.races.filter((r) => r.programType !== "conflict-gt");
  const upcoming = eligible.find((r) => new Date(r.raceISO).getTime() > now);
  return upcoming || eligible[eligible.length - 1];
}

function formatCountdown(targetISO) {
  const diff = new Date(targetISO).getTime() - Date.now();
  if (diff <= 0) {
    return { d: "00", h: "00", m: "00", s: "00", live: true };
  }
  const totalSec = Math.floor(diff / 1000);
  const d = String(Math.floor(totalSec / 86400)).padStart(2, "0");
  const h = String(Math.floor((totalSec % 86400) / 3600)).padStart(2, "0");
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
  const s = String(totalSec % 60).padStart(2, "0");
  return { d, h, m, s, live: false };
}

function renderHero() {
  const next = findNextRace();
  if (!next) return;

  const cd = formatCountdown(next.raceISO);
  const accent = getSeriesAccent(next.series);
  const isAlertOn = state.alertIds.has(next.id);

  els.heroNextRace.innerHTML = `
    <div class="hero-official-bar">
      <img src="./assets/ke-logo-dark.png" alt="Kévin Estre Official" class="hero-ke-wordmark" />
      <span class="hero-season-tag">TEMPORADA 2027 · WEC · IMSA · MANTHEY GT3</span>
    </div>
    <div class="hero-grid">
      <div>
        <div class="hero-kicker">
          <span class="live-pulse"></span>
          <span>${cd.live ? "FIN DE SEMANA DE CARRERA" : "PRÓXIMA LARGADA · CUENTA REGRESIVA"}</span>
        </div>
        <div class="hero-title-row">
          <div class="hero-emblem">${renderRaceEmblem(next)}</div>
          <div>
            <h2 class="hero-title">${next.flag} ${next.name}</h2>
            <p class="hero-sub">${next.dateRange} · ${next.circuitName} · <strong>${next.car} (${next.carNumber})</strong></p>
          </div>
        </div>

        <div class="countdown-grid" id="heroCountdown" data-iso="${next.raceISO}">
          <div class="cd-box"><span class="cd-val" id="cdDays">${cd.d}</span><span class="cd-lbl">Días</span></div>
          <div class="cd-box"><span class="cd-val" id="cdHours">${cd.h}</span><span class="cd-lbl">Horas</span></div>
          <div class="cd-box"><span class="cd-val" id="cdMins">${cd.m}</span><span class="cd-lbl">Min</span></div>
          <div class="cd-box"><span class="cd-val" id="cdSecs">${cd.s}</span><span class="cd-lbl">Seg</span></div>
        </div>

        <div class="hero-actions">
          <button class="btn-grello" data-open-race="${next.id}">🗺️ Mapa y Telemetría</button>
          <button class="btn-secondary btn-sm" data-toggle-alert="${next.id}">
            ${isAlertOn ? "🔔 Alerta Activa" : "🔕 Activar Alerta"}
          </button>
          <button class="btn-secondary btn-sm" data-ics-race="${next.id}">📅 Agregar .ICS</button>
        </div>
      </div>

      <div class="hero-map-box" data-open-race="${next.id}" title="Tocar para ver mapa interactivo del circuito">
        ${renderCircuitSVG(next.circuitId, accent, false)}
        <div style="text-align:center;font-size:11px;color:var(--text-secondary);margin-top:4px;">
          ${CIRCUITS[next.circuitId]?.lengthKm || ""} · Tocar para ampliar
        </div>
      </div>
    </div>
  `;
}

function updateLiveCountdowns() {
  const heroEl = document.getElementById("heroCountdown");
  if (heroEl) {
    const cd = formatCountdown(heroEl.dataset.iso);
    const d = document.getElementById("cdDays");
    const h = document.getElementById("cdHours");
    const m = document.getElementById("cdMins");
    const s = document.getElementById("cdSecs");
    if (d) d.textContent = cd.d;
    if (h) h.textContent = cd.h;
    if (m) m.textContent = cd.m;
    if (s) s.textContent = cd.s;
  }
}

function getStatusBadge(race) {
  if (state.changedIds.has(race.id)) {
    return `<span class="status-tag updated">ACTUALIZADO</span>`;
  }
  if (race.programType === "candidate-gt") {
    return `<span class="status-tag posible">Posible Manthey GT3</span>`;
  }
  if (race.programType === "conflict-gt") {
    return `<span class="status-tag clash">⚠️ Choque Watkins Glen</span>`;
  }
  if (race.programType === "special-gt") {
    return `<span class="status-tag" style="color:var(--grello);border:1px solid rgba(200,255,0,0.3)">Especial GT3</span>`;
  }
  return `<span class="status-tag">Oficial 2027</span>`;
}

function renderRaceList() {
  const list = getFilteredRaces();
  els.resultsCount.textContent = `Mostrando ${list.length} carrera${list.length === 1 ? "" : "s"}`;

  if (list.length === 0) {
    els.raceGrid.innerHTML = `
      <div class="settings-card" style="grid-column: 1 / -1; text-align:center;">
        <h3>No hay carreras con ese filtro</h3>
        <p>Probá limpiando el buscador o cambiando el mes / categoría.</p>
      </div>`;
    return;
  }

  els.raceGrid.innerHTML = list
    .map((r) => {
      const accent = getSeriesAccent(r.series);
      const alertOn = state.alertIds.has(r.id);
      const cardClasses = [
        "race-card",
        r.programType === "special-gt" ? "is-special-gt" : "",
        r.programType === "candidate-gt" ? "is-candidate-gt" : "",
        r.programType === "conflict-gt" ? "is-clash" : "",
        state.changedIds.has(r.id) ? "is-updated" : ""
      ]
        .filter(Boolean)
        .join(" ");

      return `
        <article class="${cardClasses}" data-race-id="${r.id}" data-series="${r.series}">
          <div class="card-top">
            <div class="card-emblem">${renderRaceEmblem(r)}</div>
            <div class="card-head-info">
              <div class="card-tags">
                <span class="series-tag tag-${r.series}">${r.category}</span>
                ${getStatusBadge(r)}
              </div>
              <h3 class="card-title">${r.flag} ${r.name}</h3>
              <p class="card-subtitle">${r.subtitle}</p>
            </div>
            <button class="bell-toggle-btn ${alertOn ? "active" : ""}" data-bell-id="${r.id}" title="${alertOn ? "Quitar alerta" : "Activar alerta"}" aria-label="Alerta para ${r.name}">
              ${alertOn ? "🔔" : "🔕"}
            </button>
          </div>

          <div class="card-mid">
            <div class="card-meta-list">
              <div class="meta-line">📅 <strong>${r.dateRange} 2027</strong></div>
              <div class="meta-line">📍 ${r.circuitName}</div>
              <div class="meta-line">🏎️ <strong>${r.car}</strong> · ${r.team}</div>
            </div>
            <div class="card-circuit-preview">
              ${renderCircuitSVG(r.circuitId, accent, false)}
            </div>
          </div>

          <div class="card-times">
            <div class="time-pill">
              <span>Clasif (ART)</span>
              <strong>${r.qualyDisplay}</strong>
            </div>
            <div class="time-pill">
              <span>Largada (ART)</span>
              <strong>${r.raceDisplay}</strong>
            </div>
            <span class="card-open-hint">Mapa →</span>
          </div>
        </article>
      `;
    })
    .join("");
}

function openRaceModal(raceId) {
  const race = state.data?.races.find((r) => r.id === raceId);
  if (!race) return;

  state.activeRaceId = raceId;
  const circuit = CIRCUITS[race.circuitId] || CIRCUITS.lemans;
  const accent = getSeriesAccent(race.series);
  const alertOn = state.alertIds.has(race.id);
  const gcalUrl = buildGoogleCalendarUrl(race);

  els.raceModalBody.innerHTML = `
    <div class="modal-body-pad">
      <div class="card-top" style="padding-right:34px;">
        <div class="card-emblem" style="width:86px;height:60px;">${renderRaceEmblem(race)}</div>
        <div class="card-head-info">
          <div class="card-tags">
            <span class="series-tag tag-${race.series}">${race.category}</span>
            ${getStatusBadge(race)}
          </div>
          <h2 id="modalRaceTitle" class="modal-title">${race.flag} ${race.name}</h2>
          <p class="card-subtitle">${race.dateRange} 2027 · ${race.location}</p>
        </div>
      </div>

      <div class="detail-circuit-stage">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="font-family:var(--font-display);font-size:14px;">🗺️ ${circuit.name}</strong>
          <span style="font-family:var(--font-mono);font-size:11px;color:${accent};">Giro ${circuit.direction}</span>
        </div>
        <div id="interactiveCircuitBox">
          ${renderCircuitSVG(race.circuitId, accent, true)}
        </div>
        <div class="corner-chips" id="cornerChips">
          ${circuit.corners
            .map((c, i) => `<button class="corner-chip" data-corner-name="${c.name}">${i + 1}. ${c.name}</button>`)
            .join("")}
        </div>
        <div class="detail-circuit-stats">
          <div class="stat-box"><small>Longitud</small><strong>${circuit.lengthKm}</strong></div>
          <div class="stat-box"><small>Curvas</small><strong>${circuit.turns}</strong></div>
          <div class="stat-box"><small>Récord ref.</small><strong>${circuit.record}</strong></div>
        </div>
      </div>

      <div class="settings-card">
        <h3>🏎️ Auto y Cronograma (Argentina ART · UTC-3)</h3>
        <p style="margin-bottom:8px;"><strong>${race.car}</strong> — ${race.team}</p>
        <div class="card-times" style="grid-template-columns:1fr 1fr;">
          <div class="time-pill"><span>Clasificación</span><strong>${race.qualyDisplay}</strong></div>
          <div class="time-pill"><span>Largada</span><strong>${race.raceDisplay}</strong></div>
        </div>
        <p style="margin-top:10px;margin-bottom:0;">${race.notes}</p>
      </div>

      <div class="btn-row">
        <button class="btn-grello" id="modalToggleAlertBtn">
          ${alertOn ? "🔔 Alerta Activada (Quitar)" : "🔕 Activar Alerta en App"}
        </button>
        <button class="btn-secondary" id="modalDownloadICSBtn">📅 Descargar .ICS (con alarmas)</button>
        <a class="btn-secondary" href="${gcalUrl}" target="_blank" rel="noopener">🗓️ Google Calendar</a>
        <a class="btn-secondary" href="${race.watchUrl}" target="_blank" rel="noopener">🏁 Web Oficial</a>
      </div>
    </div>
  `;

  // Wire modal interactive corner highlights
  const chips = els.raceModalBody.querySelectorAll(".corner-chip");
  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      chips.forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      const targetName = chip.dataset.cornerName;
      els.raceModalBody.querySelectorAll(".circuit-corner-group").forEach((g) => {
        const circle = g.querySelector(".corner-ring");
        if (!circle) return;
        const isMatch = g.dataset.corner === targetName;
        circle.setAttribute("r", isMatch ? "10.5" : "7.5");
        circle.setAttribute("fill", isMatch ? accent : "#0B0D10");
        const txt = g.querySelector("text");
        if (txt) txt.setAttribute("fill", isMatch ? "#0B0D10" : "#FFFFFF");
        if (isMatch && g.parentNode) g.parentNode.appendChild(g);
      });
    });
  });

  document.getElementById("modalToggleAlertBtn").addEventListener("click", () => {
    toggleRaceAlert(race.id);
    openRaceModal(race.id);
  });

  document.getElementById("modalDownloadICSBtn").addEventListener("click", () => {
    downloadICS([race], `${race.id}.ics`);
    showToast(`📅 Descargado ${race.id}.ics con alarmas 24h y 30m`);
  });

  els.raceModal.classList.remove("hidden");
}

function toggleRaceAlert(raceId) {
  if (state.alertIds.has(raceId)) {
    state.alertIds.delete(raceId);
    showToast("🔕 Alerta desactivada");
  } else {
    state.alertIds.add(raceId);
    showToast("🔔 Alerta activada para esta carrera");
  }
  savePreferences();
  renderHero();
  renderRaceList();
}

function updateNotifStatusUI() {
  if (!("Notification" in window)) {
    els.notifPermissionText.textContent = "Este navegador no soporta notificaciones Web. Usá el archivo .ICS para alarmas nativas.";
    els.btnRequestNotif.disabled = true;
    return;
  }
  const perm = Notification.permission;
  if (perm === "granted") {
    els.notifPermissionText.textContent = "Estado: ✅ Activadas en este dispositivo";
    els.btnRequestNotif.textContent = "Activas";
  } else if (perm === "denied") {
    els.notifPermissionText.textContent = "Estado: ⛔ Bloqueadas (habilitalas en ajustes del navegador o usá .ICS)";
  } else {
    els.notifPermissionText.textContent = "Estado: Pendiente de permiso";
  }
}

function checkUpcomingRaceAlerts() {
  if (!state.data || !("Notification" in window) || Notification.permission !== "granted") return;

  let notified = {};
  try {
    notified = JSON.parse(localStorage.getItem(STORAGE_KEYS.NOTIFIED_EVENTS) || "{}");
  } catch {
    notified = {};
  }

  const now = Date.now();
  for (const r of state.data.races) {
    if (!state.alertIds.has(r.id)) continue;
    const raceMs = new Date(r.raceISO).getTime();
    const diffHours = (raceMs - now) / 3600000;

    if (state.settings.notify24h && diffHours > 1 && diffHours <= 24 && !notified[`${r.id}-24h`]) {
      sendAppNotification(`🏁 Mañana: ${r.name}`, `Largada ${r.raceDisplay} ART · ${r.car} (${r.team})`, `${r.id}-24h`);
      notified[`${r.id}-24h`] = true;
    }

    if (state.settings.notify1h && diffHours > 0 && diffHours <= 1.2 && !notified[`${r.id}-1h`]) {
      sendAppNotification(`🔥 ¡Por largar! ${r.name}`, `En menos de 1 hora (${r.raceDisplay} ART) · ${r.car}`, `${r.id}-1h`);
      notified[`${r.id}-1h`] = true;
    }
  }

  localStorage.setItem(STORAGE_KEYS.NOTIFIED_EVENTS, JSON.stringify(notified));
}

function renderAll() {
  renderHero();
  renderRaceList();
  updateNotifStatusUI();
}

function setupEventListeners() {
  // Filter pills
  els.filterPills.addEventListener("click", (e) => {
    const btn = e.target.closest(".filter-pill");
    if (!btn) return;
    els.filterPills.querySelectorAll(".filter-pill").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.filter = btn.dataset.filter;
    renderRaceList();
  });

  // Month strip
  els.monthStrip.addEventListener("click", (e) => {
    const btn = e.target.closest(".month-btn");
    if (!btn) return;
    els.monthStrip.querySelectorAll(".month-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.month = btn.dataset.month;
    renderRaceList();
  });

  els.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    renderRaceList();
  });

  els.toggleClashes.addEventListener("change", (e) => {
    state.showClashes = e.target.checked;
    renderRaceList();
  });

  // Card clicks & bell toggle delegation
  els.raceGrid.addEventListener("click", (e) => {
    const bell = e.target.closest("[data-bell-id]");
    if (bell) {
      e.stopPropagation();
      toggleRaceAlert(bell.dataset.bellId);
      return;
    }
    const card = e.target.closest("[data-race-id]");
    if (card) {
      openRaceModal(card.dataset.raceId);
    }
  });

  // Hero delegation
  els.heroNextRace.addEventListener("click", (e) => {
    const openBtn = e.target.closest("[data-open-race]");
    if (openBtn) return openRaceModal(openBtn.dataset.openRace);

    const bellBtn = e.target.closest("[data-toggle-alert]");
    if (bellBtn) return toggleRaceAlert(bellBtn.dataset.toggleAlert);

    const icsBtn = e.target.closest("[data-ics-race]");
    if (icsBtn) {
      const r = state.data?.races.find((x) => x.id === icsBtn.dataset.icsRace);
      if (r) {
        downloadICS([r], `${r.id}.ics`);
        showToast(`📅 Descargado ${r.id}.ics`);
      }
    }
  });

  // Modals close
  els.closeRaceModal.addEventListener("click", () => els.raceModal.classList.add("hidden"));
  els.closeAlertsModal.addEventListener("click", () => els.alertsModal.classList.add("hidden"));
  els.closeInstallModal.addEventListener("click", () => els.installModal.classList.add("hidden"));

  [els.raceModal, els.alertsModal, els.installModal].forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) backdrop.classList.add("hidden");
    });
  });

  // Header & Bottom Nav actions
  els.btnSyncNow.addEventListener("click", () => fetchRaceData(true));
  els.btnDismissUpdate.addEventListener("click", () => els.updateBanner.classList.add("hidden"));

  const openAlerts = () => {
    updateNotifStatusUI();
    els.alertsModal.classList.remove("hidden");
  };
  const openInstall = () => els.installModal.classList.remove("hidden");

  els.btnOpenAlerts.addEventListener("click", openAlerts);
  els.btnOpenMobileGuide.addEventListener("click", openInstall);
  document.getElementById("navBtnAlerts").addEventListener("click", openAlerts);
  document.getElementById("navBtnInstall").addEventListener("click", openInstall);
  document.getElementById("navBtnNext").addEventListener("click", () => {
    const next = findNextRace();
    if (next) openRaceModal(next.id);
  });
  document.getElementById("navBtnExportAll").addEventListener("click", () => {
    if (!state.data) return;
    const races = state.data.races.filter((r) => r.programType !== "conflict-gt");
    downloadICS(races, "kevin-estre-2027-completo.ics");
    showToast("📅 Calendario 2027 completo (.ics) descargado con alarmas");
  });

  // Alerts modal buttons
  els.btnDownloadAllICS.addEventListener("click", () => {
    if (!state.data) return;
    const races = state.data.races.filter((r) => r.programType !== "conflict-gt");
    downloadICS(races, "kevin-estre-2027-completo.ics");
    showToast("📅 Descargado calendario 2027 completo (.ics)");
  });

  els.btnDownloadFilteredICS.addEventListener("click", () => {
    const filtered = getFilteredRaces();
    if (filtered.length === 0) return showToast("⚠️ No hay carreras en el filtro actual");
    downloadICS(filtered, "kevin-estre-2027-seleccion.ics");
    showToast(`📅 Descargadas ${filtered.length} carreras (.ics)`);
  });

  els.btnRequestNotif.addEventListener("click", async () => {
    if (!("Notification" in window)) return;
    const res = await Notification.requestPermission();
    updateNotifStatusUI();
    if (res === "granted") {
      await sendAppNotification("🏎️ Alertas activadas", "Te avisaremos antes de las carreras de Kévin Estre 2027.");
      showToast("✅ Notificaciones activadas");
    } else {
      showToast("⚠️ Permiso denegado. Podés usar el .ICS.");
    }
  });

  els.btnTestNotif.addEventListener("click", async () => {
    if (!("Notification" in window)) return showToast("⚠️ Navegador sin soporte");
    if (Notification.permission !== "granted") {
      const res = await Notification.requestPermission();
      updateNotifStatusUI();
      if (res !== "granted") return showToast("⚠️ Activá el permiso primero");
    }
    const next = findNextRace();
    await sendAppNotification(
      "🔔 Prueba de Alerta · Estre 2027",
      next ? `Próxima: ${next.name} (${next.dateRange} · ${next.raceDisplay} ART)` : "Alertas listas para 2027"
    );
    showToast("🔔 Notificación de prueba enviada");
  });

  els.btnAlertAllOfficial.addEventListener("click", () => {
    if (!state.data) return;
    state.data.races
      .filter((r) => r.programType === "official" || r.programType === "special-gt")
      .forEach((r) => state.alertIds.add(r.id));
    savePreferences();
    renderAll();
    showToast("⭐ Todas las carreras oficiales y especiales GT3 activadas");
  });

  [els.chkAlert24h, els.chkAlert1h, els.chkAlertUpdates].forEach((chk) => {
    chk.addEventListener("change", () => {
      state.settings.notify24h = els.chkAlert24h.checked;
      state.settings.notify1h = els.chkAlert1h.checked;
      state.settings.notifyUpdates = els.chkAlertUpdates.checked;
      savePreferences();
    });
  });

  els.btnSaveFeedUrl.addEventListener("click", () => {
    state.settings.feedUrl = els.inputFeedUrl.value.trim();
    savePreferences();
    fetchRaceData(true);
  });

  // PWA Install Prompt
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    els.nativeInstallBox.classList.remove("hidden");
  });

  els.btnNativeInstall.addEventListener("click", async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    const choice = await state.deferredInstallPrompt.userChoice;
    if (choice.outcome === "accepted") {
      showToast("🎉 ¡App instalada en tu celu!");
      els.nativeInstallBox.classList.add("hidden");
    }
    state.deferredInstallPrompt = null;
  });

  // Re-check for updates automatically when returning to app on mobile
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      fetchRaceData(false);
    }
  });
}

async function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.register("./sw.js");
      reg.addEventListener("updatefound", () => {
        const newWorker = reg.installing;
        if (newWorker) {
          newWorker.addEventListener("statechange", () => {
            if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
              showToast("✨ Nueva versión de la app lista. Recargando…");
              setTimeout(() => window.location.reload(), 1500);
            }
          });
        }
      });
    } catch (err) {
      console.warn("SW registration skipped:", err);
    }
  }
}

// Init
loadPreferences();
setupEventListeners();
registerServiceWorker();
fetchRaceData(false);
setInterval(updateLiveCountdowns, 1000);
setInterval(checkUpcomingRaceAlerts, 60000);
