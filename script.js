// Interactive 3-axis CNC Simulator + canonical App.page API shared with Open Agentic Web tools.
import { CncData, CncEngine } from "./cnc-engine.js";

class CncApp {
  constructor() {
    this.state = {
      presetId: "alu_pocket",
      material: "aluminum_6061",
      toolDiameterMm: 6,
      gcode: CncData.PRESETS.alu_pocket.gcode,
      view: "iso", // iso | top | side
      version: 1,
      playing: true,
      progress: 0,
      speed: 1.0,
      lastAudit: null,
      lastFeeds: null,
    };
    this.dom = {};
    this.raf = null;
    this.lastTs = 0;
  }

  init() {
    if (typeof document === "undefined") return;
    this.dom = {
      canvas: document.getElementById("cnc-canvas"),
      gcode: document.getElementById("gcode-input"),
      preset: document.getElementById("preset-select"),
      material: document.getElementById("mat-select"),
      toolDia: document.getElementById("tool-dia"),
      flutes: document.getElementById("tool-flutes"),
      doc: document.getElementById("tool-doc"),
      droX: document.getElementById("dro-x"),
      droY: document.getElementById("dro-y"),
      droZ: document.getElementById("dro-z"),
      droF: document.getElementById("dro-f"),
      droS: document.getElementById("dro-s"),
      verdict: document.getElementById("audit-verdict"),
      auditSummary: document.getElementById("audit-summary"),
      warnings: document.getElementById("audit-warnings"),
      feedsOut: document.getElementById("feeds-output"),
      btnPlay: document.getElementById("btn-play"),
    };
    if (!this.dom.canvas) return;
    this.ctx = this.dom.canvas.getContext("2d");

    // Populate dropdowns from CncData
    this.dom.preset.innerHTML = "";
    for (const p of Object.values(CncData.PRESETS)) {
      const o = document.createElement("option");
      o.value = p.id; o.textContent = p.name;
      this.dom.preset.appendChild(o);
    }
    this.dom.material.innerHTML = "";
    for (const [id, m] of Object.entries(CncData.MATERIALS)) {
      const o = document.createElement("option");
      o.value = id; o.textContent = m.label;
      this.dom.material.appendChild(o);
    }

    this.dom.gcode.value = this.state.gcode;
    this.bindEvents();
    this.runAudit();
    this.runFeeds();
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  bindEvents() {
    this.dom.preset.addEventListener("change", () => {
      this.loadPreset(this.dom.preset.value);
    });
    document.getElementById("btn-audit").addEventListener("click", () => {
      this.loadGcode(this.dom.gcode.value, { material: this.dom.material.value });
    });
    this.dom.btnPlay.addEventListener("click", () => {
      this.state.playing = !this.state.playing;
      this.dom.btnPlay.textContent = this.state.playing ? "⏸ Pause" : "▶ Play";
    });
    document.getElementById("btn-reset").addEventListener("click", () => {
      this.state.progress = 0;
      this.state.playing = true;
      this.dom.btnPlay.textContent = "⏸ Pause";
    });
    document.querySelectorAll("[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.state.view = btn.dataset.view;
        document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });
    document.getElementById("btn-calc-feeds").addEventListener("click", () => {
      this.runFeeds();
    });
  }

  runAudit() {
    const res = CncEngine.inspectGcode(this.state.gcode);
    this.state.lastAudit = res;
    if (!this.dom.verdict) return res;
    if (!res.ok) {
      this.dom.verdict.className = "badge danger";
      this.dom.verdict.textContent = "INVALID G-CODE";
      this.dom.auditSummary.textContent = res.reason;
      this.dom.warnings.innerHTML = "";
      return res;
    }
    this.dom.verdict.className =
      res.riskVerdict === "FAIL_CRASH_RISK" ? "badge danger"
        : res.riskVerdict === "PASS_WITH_NOTES" ? "badge warn" : "badge ok";
    this.dom.verdict.textContent = res.riskVerdict.replace(/_/g, " ");
    this.dom.auditSummary.textContent =
      `${res.moveCount} moves · Cut ${res.cutDistanceMm} mm · Rapid ${res.rapidDistanceMm} mm · ` +
      `Cycle ${res.estimatedCycleSeconds}s (${res.estimatedCycleMinutes} min) · Est. Quote $${res.costEstimateUsd.totalUsd}`;
    this.dom.warnings.innerHTML = "";
    if (res.warnings.length === 0) {
      const li = document.createElement("li");
      li.className = "ok-item";
      li.textContent = "No safety violations, rapid plunges, or envelope breaches detected.";
      this.dom.warnings.appendChild(li);
    } else {
      res.warnings.forEach((w) => {
        const li = document.createElement("li");
        li.className = w.severity === "CRITICAL" ? "crit-item" : "warn-item";
        li.textContent = `[L${w.line} · ${w.severity}] ${w.message}`;
        this.dom.warnings.appendChild(li);
      });
    }
    return res;
  }

  runFeeds() {
    const args = {
      material: this.dom.material ? this.dom.material.value : this.state.material,
      toolType: "carbide",
      toolDiameterMm: this.dom.toolDia ? Number(this.dom.toolDia.value) : this.state.toolDiameterMm,
      flutes: this.dom.flutes ? parseInt(this.dom.flutes.value, 10) : 3,
      depthOfCutMm: this.dom.doc ? Number(this.dom.doc.value) : 2,
    };
    const res = CncEngine.calculateFeedsSpeeds(args);
    this.state.lastFeeds = res;
    if (this.dom.feedsOut) {
      if (!res.ok) {
        this.dom.feedsOut.textContent = res.reason;
      } else {
        this.dom.feedsOut.textContent =
          `RPM: ${res.recommendedRpm} · Feed: ${res.recommendedFeedMmMin} mm/min · Plunge: ${res.plungeFeedMmMin} mm/min · ` +
          `Chip Load: ${res.chipLoadMmPerTooth} mm/t · MRR: ${res.mrrCm3Min} cm³/min · Power: ${res.estimatedSpindlePowerKw} kW`;
      }
    }
    return res;
  }

  // ===== Public Page API called by both UI and site-actions.js =====
  getState() {
    const audit = this.state.lastAudit && this.state.lastAudit.ok
      ? {
          riskVerdict: this.state.lastAudit.riskVerdict,
          moveCount: this.state.lastAudit.moveCount,
          cutDistanceMm: this.state.lastAudit.cutDistanceMm,
          rapidDistanceMm: this.state.lastAudit.rapidDistanceMm,
          estimatedCycleSeconds: this.state.lastAudit.estimatedCycleSeconds,
          costEstimateUsd: this.state.lastAudit.costEstimateUsd,
          warningCount: this.state.lastAudit.warningCount,
          boundsMm: this.state.lastAudit.boundsMm,
          toolsUsed: this.state.lastAudit.toolsUsed,
        }
      : null;
    return {
      version: this.state.version,
      presetId: this.state.presetId,
      material: this.state.material,
      toolDiameterMm: this.state.toolDiameterMm,
      machineEnvelopeMm: CncData.ENVELOPE,
      availablePresets: Object.values(CncData.PRESETS).map((p) => ({ id: p.id, name: p.name, material: p.material })),
      availableMaterials: Object.entries(CncData.MATERIALS).map(([id, m]) => ({ id, label: m.label })),
      currentGcodePreview: this.state.gcode.split("\n").slice(0, 12).join("\n"),
      lastAudit: audit,
      lastFeeds: this.state.lastFeeds,
      notSupported: [
        "Direct serial/USB hardware streaming to physical GRBL/LinuxCNC machines",
        "Automated CAD/STEP/STL CAM toolpath generation",
        "5-axis simultaneous kinematics and fixture collision mesh checks",
        "Payment processing or live shop order booking",
      ],
    };
  }

  loadPreset(presetId) {
    const p = CncData.PRESETS[presetId];
    if (!p) return { ok: false, reason: `Unknown preset "${presetId}".` };
    this.state.presetId = p.id;
    this.state.material = p.material;
    this.state.toolDiameterMm = p.toolDiameterMm;
    if (this.dom.preset) this.dom.preset.value = p.id;
    if (this.dom.material) this.dom.material.value = p.material;
    if (this.dom.toolDia) this.dom.toolDia.value = String(p.toolDiameterMm);
    return this.loadGcode(p.gcode, { material: p.material, presetId: p.id });
  }

  loadGcode(gcodeText, opts = {}) {
    const audit = CncEngine.inspectGcode(gcodeText);
    if (!audit.ok) return { ok: false, reason: audit.reason };
    this.state.gcode = gcodeText;
    if (opts.material && CncData.MATERIALS[opts.material]) {
      this.state.material = opts.material;
      if (this.dom.material) this.dom.material.value = opts.material;
    }
    if (opts.presetId) this.state.presetId = opts.presetId;
    this.state.version += 1;
    this.state.progress = 0;
    this.state.playing = true;
    if (this.dom.gcode) this.dom.gcode.value = gcodeText;
    if (this.dom.btnPlay) this.dom.btnPlay.textContent = "⏸ Pause";
    this.runAudit();
    const { moves, ...summary } = audit;
    return { ok: true, version: this.state.version, audit: summary };
  }

  inspectProgram(gcodeText, shopRateUsdHr) {
    const res = CncEngine.inspectGcode(gcodeText || this.state.gcode, { shopRateUsdHr });
    if (!res.ok) return res;
    const { moves, ...summary } = res;
    return summary;
  }

  calcFeeds(args) {
    const res = CncEngine.calculateFeedsSpeeds(args);
    if (res.ok) this.state.lastFeeds = res;
    return res;
  }

  // ===== 3D Isometric / Top / Side Canvas Renderer =====
  project(x, y, z, w, h) {
    if (this.state.view === "top") {
      const s = Math.min(w, h) / 170;
      return { px: w / 2 + x * s, py: h / 2 - y * s };
    }
    if (this.state.view === "side") {
      const s = Math.min(w, h) / 150;
      return { px: w / 2 + x * s, py: h * 0.56 - z * s * 2.2 };
    }
    // Crisp 3D isometric
    const s = Math.min(w, h) / 190;
    const ix = (x - y) * 0.866;
    const iy = (x + y) * 0.42 - z * 1.35;
    return { px: w / 2 + ix * s, py: h * 0.53 + iy * s };
  }

  drawStock(ctx, w, h) {
    const hx = CncData.DEFAULT_STOCK.widthMm / 2;
    const hy = CncData.DEFAULT_STOCK.depthMm / 2;
    const zBot = -CncData.DEFAULT_STOCK.heightMm;
    const corners = [
      [-hx, -hy, 0], [hx, -hy, 0], [hx, hy, 0], [-hx, hy, 0],
      [-hx, -hy, zBot], [hx, -hy, zBot], [hx, hy, zBot], [-hx, hy, zBot],
    ].map(([x, y, z]) => this.project(x, y, z, w, h));

    ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
    ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
    ctx.lineWidth = 1.25;
    const poly = (idxs, fill) => {
      ctx.beginPath();
      ctx.moveTo(corners[idxs[0]].px, corners[idxs[0]].py);
      idxs.slice(1).forEach((i) => ctx.lineTo(corners[i].px, corners[i].py));
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      ctx.stroke();
    };
    if (this.state.view === "iso") {
      poly([4, 5, 6, 7], "rgba(30, 41, 59, 0.55)");
      poly([1, 2, 6, 5], "rgba(71, 85, 105, 0.30)");
      poly([2, 3, 7, 6], "rgba(51, 65, 85, 0.38)");
      poly([0, 1, 2, 3], "rgba(148, 163, 184, 0.16)");
    } else {
      poly([0, 1, 2, 3], "rgba(148, 163, 184, 0.14)");
      if (this.state.view === "side") poly([0, 1, 5, 4], "rgba(71, 85, 105, 0.28)");
    }
  }

  render() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const w = this.dom.canvas.width, h = this.dom.canvas.height;
    ctx.fillStyle = "#0b1324";
    ctx.fillRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    this.drawStock(ctx, w, h);

    const audit = this.state.lastAudit;
    if (!audit || !audit.ok || !audit.moves.length) return;
    const moves = audit.moves;
    const total = moves.length;
    const exactIdx = this.state.progress * total;
    const fullIdx = Math.floor(exactIdx);
    const frac = exactIdx - fullIdx;

    // Ghost full toolpath
    ctx.setLineDash([4, 4]);
    for (const m of moves) {
      const a = this.project(m.x1, m.y1, m.z1, w, h);
      const b = this.project(m.x2, m.y2, m.z2, w, h);
      ctx.strokeStyle = m.type === "rapid" ? "rgba(251, 191, 36, 0.25)" : "rgba(56, 189, 248, 0.28)";
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(a.px, a.py); ctx.lineTo(b.px, b.py); ctx.stroke();
    }
    ctx.setLineDash([]);

    // Active traced path + spindle head position
    let cur = { x: moves[0].x1, y: moves[0].y1, z: moves[0].z1, feed: 0, rpm: 0, type: "rapid" };
    for (let i = 0; i < Math.min(total, fullIdx + 1); i++) {
      const m = moves[i];
      const t = i < fullIdx ? 1 : frac;
      const ex = m.x1 + (m.x2 - m.x1) * t;
      const ey = m.y1 + (m.y2 - m.y1) * t;
      const ez = m.z1 + (m.z2 - m.z1) * t;
      const a = this.project(m.x1, m.y1, m.z1, w, h);
      const b = this.project(ex, ey, ez, w, h);
      ctx.strokeStyle = m.type === "rapid" ? "#f59e0b" : "#38bdf8";
      ctx.lineWidth = m.type === "rapid" ? 2 : 3.2;
      ctx.beginPath(); ctx.moveTo(a.px, a.py); ctx.lineTo(b.px, b.py); ctx.stroke();
      cur = { x: ex, y: ey, z: ez, feed: m.feed, rpm: m.rpm, type: m.type };
    }

    // Spindle cutter marker
    const sp = this.project(cur.x, cur.y, cur.z, w, h);
    const spTop = this.project(cur.x, cur.y, cur.z + 24, w, h);
    ctx.strokeStyle = cur.type === "rapid" ? "#fbbf24" : "#10b981";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(sp.px, sp.py); ctx.lineTo(spTop.px, spTop.py); ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(sp.px, sp.py, 5, 0, Math.PI * 2); ctx.fill();

    // Legend
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "bold 12px Segoe UI, sans-serif";
    ctx.fillText(`VIEW: ${this.state.view.toUpperCase()}  |  BLUE = G01 CUT  ·  AMBER = G00 RAPID  ·  ${Math.round(this.state.progress * 100)}%`, 16, 24);

    if (this.dom.droX) {
      this.dom.droX.textContent = cur.x.toFixed(2);
      this.dom.droY.textContent = cur.y.toFixed(2);
      this.dom.droZ.textContent = cur.z.toFixed(2);
      this.dom.droF.textContent = String(cur.feed);
      this.dom.droS.textContent = String(cur.rpm);
    }
  }

  loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    if (this.state.playing) {
      this.state.progress += dt * 0.14 * this.state.speed;
      if (this.state.progress >= 1) this.state.progress = 0;
    }
    this.render();
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }
}

export const App = { page: new CncApp() };
if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.page.init());
  } else {
    App.page.init();
  }
}
