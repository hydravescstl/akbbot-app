// @ts-nocheck
import {openUrl} from '@tauri-apps/plugin-opener';
import {state, PRESETS, CONTROLLER_PRESETS, AWG_LIST, AWG_SPECS, DIMS, CHEM, SHAPE_META, DECK_PRESETS, getBlockFootprint, circleIntersectsRect, rectsOverlap2D, rangesOverlap1D, pointInPoly, distToSegment, circleInsidePoly, getPolyBounds, getPolarity, scanMaxPolyCells, recommendPowerAwg, getCalc, getAlternativeBuilds} from "../calc/battery";
import {byId, configFields, configStatus, maxConfigSize, buildExportPayload, validConfig} from "../calc/config";
import {wrap3D,camera,renderer,controls,invalidate} from "../scene/scene";
import {setupLoad,load} from "./load";
import {thermalInput} from "../calc/thermal";
window.state=state;
    const tg = window.Telegram?.WebApp;
    if (tg) { tg.ready(); tg.expand(); }
    function haptic() { try { tg?.HapticFeedback?.impactOccurred('light'); } catch (e) {} }
    window.openAuthorTg = function (e) {
      haptic();
      e.preventDefault();
      const url = 'https://t.me/codex484';
      if (window.__TAURI_INTERNALS__) {
        openUrl(url).catch(() => window.alert('Не удалось открыть Telegram. Адрес автора: ' + url));
      } else if (tg && typeof tg.openTelegramLink === 'function') {
        tg.openTelegramLink(url);
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      return false;
    };

    window.applySuggestedBuild = function (s, p, floors, packType) {
      haptic();
      state.s = s;
      state.p = p;
      state.floors = floors === 2 ? 2 : 1;
      state.packType = packType === 'hex' ? 'hex' : 'grid';

      document.getElementById('btn-fl-1').classList.toggle('active', state.floors === 1);
      document.getElementById('btn-fl-2').classList.toggle('active', state.floors === 2);
      document.getElementById('btn-pack-grid').classList.toggle('active', state.packType === 'grid');
      document.getElementById('btn-pack-hex').classList.toggle('active', state.packType === 'hex');
      updateAll();
    };

    window.applyRecommendedAwg = function (awg) {
      haptic();
      const sel = document.getElementById('inp-awg-power');
      if (sel) sel.value = String(awg);
      updateAll();
    };

    function buildBlockCardHtml(blk) {
      const presetOptions = Object.entries(CONTROLLER_PRESETS).map(([k, v]) =>
        `<option value="${k}" ${blk.preset === k ? 'selected' : ''}>${v.name} (${v.l}×${v.w}×${v.h})</option>`
      ).join('');

      const presetMeta = CONTROLLER_PRESETS[blk.preset];
      const fp = getBlockFootprint(blk);
      const deg = ((Number(blk.rotDeg) || 0) % 360 + 360) % 360;

      return `
        <div class="block-card ${blk.enabled ? 'enabled' : ''}">
          <div class="block-card-head">
            <label class="block-title-wrap" style="cursor:pointer;">
              <input type="checkbox" ${blk.enabled ? 'checked' : ''} onchange="toggleBlockEnabled('${blk.id}', this.checked)" />
              <span class="block-dot" style="background:${blk.cssColor}"></span>
              <span>${blk.title}</span>
            </label>
            <span class="sec-hint mono">${blk.enabled ? `${Math.round(fp.totalL)}×${Math.round(fp.totalW)}×${blk.h} мм • ${deg}°` : 'Выкл'}</span>
          </div>

          ${blk.enabled ? `
          <div class="block-body">
            ${blk.isController ? `
              <div class="field">
                <label>Модель контроллера (быстрый выбор)</label>
                <select onchange="selectControllerPreset('${blk.id}', this.value)">
                  ${presetOptions}
                </select>
              </div>
              <div class="toggle-row">
                <label class="summary-row" style="padding:0 8px; min-height:38px; background:var(--surface-elevated); border-radius:var(--r-control); border:1px solid var(--border);">
                  <span style="font-size:11px; color:var(--text);">Допуск проводов (+${blk.padL}×${blk.padW})</span>
                  <input type="checkbox" ${blk.useWirePad ? 'checked' : ''} onchange="updateBlockProp('${blk.id}', 'useWirePad', this.checked, true)" />
                </label>
                <button type="button" class="choice-btn bcalc-btn-sm" onclick="rotateBlockStep('${blk.id}')">
                  Повернуть +90° (${deg}°)
                </button>
              </div>
              ${presetMeta && blk.preset !== 'custom' ? `<div class="sec-hint">${presetMeta.note}</div>` : ''}
            ` : `
              <div class="toggle-row">
                <button type="button" class="choice-btn bcalc-btn-sm" onclick="rotateBlockStep('${blk.id}')">
                  Повернуть +90° (${deg}°)
                </button>
                ${blk.id === 'bms' ? `<button type="button" class="choice-btn accent-btn bcalc-btn-sm" onclick="snapBmsOnTop()">Поставить на АКБ</button>` : '<div></div>'}
              </div>
            `}

            <div class="form-grid-3">
              <div class="field">
                <label>Длина L (мм)</label>
                <input type="number" value="${blk.l}" step="1" oninput="updateBlockDim('${blk.id}', 'l', parseFloat(this.value))" />
              </div>
              <div class="field">
                <label>Ширина W (мм)</label>
                <input type="number" value="${blk.w}" step="1" oninput="updateBlockDim('${blk.id}', 'w', parseFloat(this.value))" />
              </div>
              <div class="field">
                <label>Высота H (мм)</label>
                <input type="number" value="${blk.h}" step="1" oninput="updateBlockDim('${blk.id}', 'h', parseFloat(this.value))" />
              </div>
            </div>

            <div class="form-grid-3">
              <div class="field">
                <label>Коорд. X (мм)</label>
                <input type="number" value="${Math.round(blk.x)}" step="5" oninput="updateBlockProp('${blk.id}', 'x', parseFloat(this.value) || 0, false)" />
              </div>
              <div class="field">
                <label>Коорд. Y (мм)</label>
                <input type="number" value="${Math.round(blk.y)}" step="5" oninput="updateBlockProp('${blk.id}', 'y', parseFloat(this.value) || 0, false)" />
              </div>
              <div class="field">
                <label>Коорд. Z (мм)</label>
                <input type="number" value="${Math.round(blk.z)}" step="2" oninput="updateBlockProp('${blk.id}', 'z', parseFloat(this.value) || 0, false)" />
              </div>
            </div>
          </div>
          ` : ''}
        </div>
      `;
    }

    function renderBlocksUI() {
      const blocksArr = Object.values(state.blocks);
      const deckHost = document.getElementById('blocks-editor-deck');
      if (deckHost) {
        deckHost.innerHTML = blocksArr.map(b => buildBlockCardHtml(b)).join('');
      }
      const d3Host = document.getElementById('blocks-editor-3d');
      if (d3Host && document.getElementById('hud-3d-blocks-panel')?.classList.contains('open')) {
        d3Host.innerHTML = blocksArr.map(b => buildBlockCardHtml(b)).join('');
      }
    }

    window.toggleBlockEnabled = function (id, val) {
      haptic();
      state.blocks[id].enabled = !!val;
      updateAll();
    };

    window.rotateBlockStep = function (id) {
      haptic();
      const blk = state.blocks[id];
      if (!blk) return;
      blk.rotDeg = (((Number(blk.rotDeg) || 0) + 90) % 360);
      updateAll();
    };

    window.selectControllerPreset = function (id, presetKey) {
      haptic();
      const blk = state.blocks[id];
      const p = CONTROLLER_PRESETS[presetKey];
      if (!blk || !p) return;
      blk.preset = presetKey;
      blk.l = p.l;
      blk.w = p.w;
      blk.h = p.h;
      blk.padL = p.padL;
      blk.padW = p.padW;
      updateAll();
    };

    window.updateBlockDim = function (id, axis, val) {
      const blk = state.blocks[id];
      if (!blk) return;
      blk[axis] = Math.max(1, val || 1);
      if (blk.isController) blk.preset = "custom";
      updateAll(true);
    };

    window.updateBlockProp = function (id, prop, val, rerenderBlocks) {
      const blk = state.blocks[id];
      if (!blk) return;
      blk[prop] = val;
      updateAll(!rerenderBlocks);
    };

    window.snapBmsOnTop = function () {
      haptic();
      const m = getCalc();
      state.blocks.bms.x = state.batPos.x;
      state.blocks.bms.y = state.batPos.y;
      state.blocks.bms.z = Math.round(m.cellsTopZ + 2);
      updateAll();
    };

    window.toggle3DBlocksDrawer = function () {
      haptic();
      const panel = document.getElementById('hud-3d-blocks-panel');
      const btn = document.getElementById('btn-3d-blocks-toggle');
      const isOpen = panel.classList.toggle('open');
      btn.classList.toggle('active', isOpen);
      if (isOpen) renderBlocksUI();
    };

    window.set3DStyleMode = function (mode) {
      haptic();
      state.view3DStyle = mode === 'engineering' ? 'engineering' : 'visual';
      document.getElementById('btn-3d-mode-visual')?.classList.toggle('active', state.view3DStyle === 'visual');
      document.getElementById('btn-3d-mode-eng')?.classList.toggle('active', state.view3DStyle === 'engineering');
      if (document.getElementById("sec-3d").classList.contains("active")) draw3D();
    };

    window.applyDeckPreset = function (key) {
      haptic();
      const noteEl = document.getElementById('deck-preset-note');
      if (!key || key === 'custom' || !DECK_PRESETS[key]) {
        if (noteEl) noteEl.style.display = 'none';
        return;
      }
      const dp = DECK_PRESETS[key];
      document.getElementById('box-l').value = dp.l;
      document.getElementById('box-w').value = dp.w;
      document.getElementById('box-h').value = dp.h;
      document.getElementById('inp-spacer').value = 0;

      // Настройка контроллеров внутри деки по ревизии модели
      const c1 = state.blocks.ctrl1;
      const c2 = state.blocks.ctrl2;
      const ctrlCount = dp.ctrls ?? 1;
      const cPresetKey = dp.ctrlPreset || 'flipsky_75100';
      const cSpec = CONTROLLER_PRESETS[cPresetKey] || CONTROLLER_PRESETS.flipsky_75100;

      if (ctrlCount === 0) {
        c1.enabled = false;
        c2.enabled = false;
      } else if (ctrlCount === 1) {
        c1.enabled = true;
        c1.preset = cPresetKey;
        c1.l = cSpec.l; c1.w = cSpec.w; c1.h = cSpec.h;
        c1.padL = cSpec.padL; c1.padW = cSpec.padW;
        c1.rotDeg = 180;
        c1.x = Math.round(dp.l / 2 - (c1.l + (c1.useWirePad ? c1.padL : 0)) / 2 - 6);
        c1.y = 0;
        c1.z = 0;
        c2.enabled = false;
      } else {
        c1.enabled = true;
        c2.enabled = true;
        [c1, c2].forEach((blk, idx) => {
          blk.preset = cPresetKey;
          blk.l = cSpec.l; blk.w = cSpec.w; blk.h = cSpec.h;
          blk.padL = cSpec.padL; blk.padW = cSpec.padW;
          blk.rotDeg = 180;
          blk.x = Math.round(dp.l / 2 - (blk.l + (blk.useWirePad ? blk.padL : 0)) / 2 - 6);
          blk.y = idx === 0 ? -Math.round(dp.w * 0.23) : Math.round(dp.w * 0.23);
          blk.z = 0;
        });
      }

      // Применяем форму отсека (прямоугольник или цилиндрический тубус)
      state.shapeType = dp.shape || 'rect';
      document.querySelectorAll('.shape-grid .choice-btn').forEach(b => b.classList.remove('active'));
      document.getElementById('shp-' + state.shapeType)?.classList.add('active');
      const meta = SHAPE_META[state.shapeType];
      document.getElementById('deck-shape-name').textContent = meta.title;
      const pWrap = document.getElementById('shape-params');
      if (meta.params) {
        pWrap.style.display = 'grid';
        document.getElementById('lbl-p1').textContent = meta.l1;
        document.getElementById('inp-p1').value = dp.p1 || meta.v1;
        document.getElementById('lbl-p2').textContent = meta.l2;
        document.getElementById('inp-p2').value = dp.p2 || meta.v2;
      } else {
        pWrap.style.display = 'none';
      }

      if (noteEl) {
        noteEl.style.display = 'block';
        noteEl.innerHTML = `<strong>${dp.name}:</strong> ${dp.note}`;
      }

      rebuildPresetShape();
      autoCenterBattery();
    };

    window.applyShape = function (type) {
      haptic();
      state.shapeType = type;
      document.querySelectorAll('.shape-grid .choice-btn').forEach(b => b.classList.remove('active'));
      document.getElementById('shp-' + type)?.classList.add('active');

      const meta = SHAPE_META[type];
      document.getElementById('deck-shape-name').textContent = meta.title;
      const pWrap = document.getElementById('shape-params');
      if (meta.params) {
        pWrap.style.display = 'grid';
        document.getElementById('lbl-p1').textContent = meta.l1;
        document.getElementById('inp-p1').value = meta.v1;
        document.getElementById('lbl-p2').textContent = meta.l2;
        document.getElementById('inp-p2').value = meta.v2;
      } else {
        pWrap.style.display = 'none';
      }
      rebuildPresetShape();
    };

    window.rebuildPresetShape = function () {
      const L = Math.max(80, +document.getElementById('box-l').value || 510);
      const W = Math.max(60, +document.getElementById('box-w').value || 220);
      const p1 = Math.max(10, +document.getElementById('inp-p1').value || 140);
      const p2 = Math.max(10, +document.getElementById('inp-p2').value || 180);
      const hl = L / 2, hw = W / 2;

      if (state.shapeType === 'rect') {
        state.poly = [
          { x: -hl, y: -hw }, { x: hl, y: -hw },
          { x:  hl, y:  hw }, { x: -hl, y:  hw }
        ];
      } else if (state.shapeType === 'trap') {
        const fw = Math.min(W, p1) / 2;
        const neckX = Math.max(-hl + 10, hl - Math.min(L - 10, p2));
        state.poly = [
          { x: -hl, y: -hw }, { x: neckX, y: -hw },
          { x: hl, y: -fw },  { x: hl, y: fw },
          { x: neckX, y: hw }, { x: -hl, y: hw }
        ];
      } else if (state.shapeType === 'circle') {
        const rad = Math.max(20, p1 / 2);
        const segs = Math.max(8, Math.min(48, Math.round(p2)));
        state.poly = [];
        for (let i = 0; i < segs; i++) {
          const ang = (i / segs) * Math.PI * 2;
          state.poly.push({ x: Math.round(Math.cos(ang) * rad), y: Math.round(Math.sin(ang) * rad) });
        }
      } else if (state.shapeType === 'tri') {
        const baseHalf = Math.max(20, p1 / 2);
        const hTri = Math.max(20, p2);
        state.poly = [
          { x: -baseHalf, y: hTri / 2 },
          { x:  baseHalf, y: hTri / 2 },
          { x:  0,        y: -hTri / 2 }
        ];
      } else if (state.shapeType === 'notch') {
        const nw = Math.min(W - 20, p1) / 2;
        const nl = Math.min(L - 20, p2);
        state.poly = [
          { x: -hl, y: -hw }, { x: hl, y: -hw },
          { x: hl, y: -nw },  { x: hl - nl, y: -nw },
          { x: hl - nl, y: nw }, { x: hl, y: nw },
          { x: hl, y: hw },  { x: -hl, y: hw }
        ];
      } else if (state.shapeType === 'lshape') {
        const uw = Math.min(W - 15, p1);
        const ul = Math.min(L - 20, p2);
        state.poly = [
          { x: -hl, y: -hw }, { x: hl, y: -hw },
          { x: hl, y: -hw + uw }, { x: hl - ul, y: -hw + uw },
          { x: hl - ul, y: hw }, { x: -hl, y: hw }
        ];
      }
      updateAll();
    };

    window.autoFitMaxP = function () {
      haptic();
      const m = getCalc();
      const cap1Floor = Math.floor(m.maxPolyCapacity / m.floors);
      const totalCap = cap1Floor * m.floors;
      const maxP = Math.max(1, Math.min(30, Math.floor(totalCap / m.s)));
      state.p = maxP;
      updateAll();
    };

    window.autoCenterBattery = function () {
      haptic();
      const b = getPolyBounds(state.poly);
      state.batPos.x = Math.round((b.minX + b.maxX) / 2);
      state.batPos.y = Math.round((b.minY + b.maxY) / 2);
      document.getElementById('bat-x').value = state.batPos.x;
      document.getElementById('bat-y').value = state.batPos.y;
      updateAll();
    };

    window.addMidPoint = function () {
      haptic();
      if (state.poly.length < 3) return;
      let maxLen = -1, bestIdx = 0;
      for (let i = 0; i < state.poly.length; i++) {
        const a = state.poly[i];
        const b = state.poly[(i + 1) % state.poly.length];
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d > maxLen) { maxLen = d; bestIdx = i; }
      }
      const a = state.poly[bestIdx];
      const b = state.poly[(bestIdx + 1) % state.poly.length];
      state.poly.splice(bestIdx + 1, 0, { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) });
      updateAll();
    };

    window.delPoint = function (idx) {
      if (state.poly.length <= 3) return;
      haptic();
      state.poly.splice(idx, 1);
      updateAll();
    };

    function renderPointsTable() {
      const box = document.getElementById('pts-list');
      box.innerHTML = state.poly.map((pt, i) => `
        <div class="pt-row">
          <span class="mono">#${i + 1}</span>
          <input type="number" value="${Math.round(pt.x)}" step="5" onchange="state.poly[${i}].x=+this.value; updateAll();" />
          <input type="number" value="${Math.round(pt.y)}" step="5" onchange="state.poly[${i}].y=+this.value; updateAll();" />
          <button type="button" class="del-pt" onclick="delPoint(${i})">✕</button>
        </div>
      `).join('');
    }

    let cellScreenMap = [];

    function draw2D(m) {
      const canvas = document.getElementById('canvas-2d');
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      const ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);

      const W = rect.width, H = rect.height;
      ctx.clearRect(0, 0, W, H);
      cellScreenMap = [];

      if (m.isAutoFilled && m.cells.length > 0) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const cl of m.cells) {
          if (cl.cx < minX) minX = cl.cx;
          if (cl.cx > maxX) maxX = cl.cx;
          if (cl.cy < minY) minY = cl.cy;
          if (cl.cy > maxY) maxY = cl.cy;
        }
        const spanX = Math.max(m.dBase * 2, maxX - minX + m.dBase * 1.4);
        const spanY = Math.max(m.dBase * 2, maxY - minY + m.dBase * 1.4);
        const sc = Math.min((W - 24) / spanX, (H - 24) / spanY);
        const r = Math.min((m.dBase / 2) * sc * 0.9, 11);
        const ox = W / 2 - ((minX + maxX) / 2) * sc;
        const oy = H / 2 - ((minY + maxY) / 2) * sc;

        for (const cell of m.cells) {
          const x = ox + cell.cx * sc;
          const y = oy + cell.cy * sc;
          cellScreenMap.push({ x, y, r, c: cell.c, rIdx: cell.r });

          const stroke = cell.pol === "+" ? "#F59E0B" : "#10B981";
          const fill = cell.pol === "+" ? "rgba(217, 119, 6, 0.22)" : "rgba(16, 185, 129, 0.20)";

          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = stroke;
          ctx.stroke();

          ctx.fillStyle = stroke;
          ctx.font = "bold 9px monospace";
          ctx.textAlign = "center";
          ctx.fillText(cell.pol, x, y + 3);
        }
        return;
      }

      const r = Math.min((W - 32) / Math.max(1, m.cols * 2.3), (H - 32) / Math.max(1, m.rows * 2.1), 11);
      const spX = r * 2.18;
      const spY = m.packType === "hex" ? spX * 0.8660254 : spX;
      const startX = (W - (m.cols - 1) * spX) / 2;
      const startY = (H - (m.rows - 1) * spY) / 2;

      for (const cell of m.cells) {
        const shift = (m.packType === "hex" && cell.r % 2 === 1) ? 0.5 * spX : 0;
        const x = startX + cell.c * spX + shift;
        const y = startY + cell.r * spY;
        cellScreenMap.push({ x, y, r, c: cell.c, rIdx: cell.r });

        let stroke = cell.pol === "+" ? "#F59E0B" : "#10B981";
        let fill = cell.pol === "+" ? "rgba(217, 119, 6, 0.22)" : "rgba(16, 185, 129, 0.20)";
        if (!cell.ok) { stroke = "#EF4444"; fill = "rgba(239, 68, 68, 0.32)"; }

        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = stroke;
        ctx.stroke();

        ctx.fillStyle = stroke;
        ctx.font = "bold 9px monospace";
        ctx.textAlign = "center";
        ctx.fillText(cell.pol, x, y + 3);
      }
    }

    document.getElementById('canvas-2d').addEventListener('click', (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      for (const item of cellScreenMap) {
        if (Math.hypot(x - item.x, y - item.y) <= item.r + 3) {
          const key = `${item.c}_${item.rIdx}`;
          const cur = getPolarity(item.c, item.rIdx, document.getElementById('inp-pol-mode').value);
          state.customPol[key] = cur === "+" ? "-" : "+";
          haptic();
          updateAll();
          return;
        }
      }
    });

    window.resetCustomPolarity = function () {
      haptic();
      state.customPol = {};
      updateAll();
    };

    window.toggleBuildSteps = function () {
      haptic();
      const el = document.getElementById('build-steps-panel');
      el.style.display = el.style.display === 'none' ? 'flex' : 'none';
    };

    window.stepBuildPhase = function (delta) {
      haptic();
      state.stepPhase = Math.max(0, Math.min(3, state.stepPhase + delta));
      for (let i = 0; i < 4; i++) {
        document.getElementById('bstep-' + i)?.classList.toggle('active', i === state.stepPhase);
      }
    };

    let editorView = { scale: 1, cx: 0, cy: 0, dragIdx: -1, dragBat: false, lastTapTime: 0, lastTapIdx: -1 };

    function drawDeckEditor(m) {
      const canvas = document.getElementById('canvas-deck-editor');
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      const ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);

      const W = rect.width, H = rect.height;
      ctx.clearRect(0, 0, W, H);

      const b = getPolyBounds(state.poly);
      const spanX = Math.max(b.l, m.batL, 200) + 90;
      const spanY = Math.max(b.w, m.batW, 120) + 70;
      const scale = Math.min(W / spanX, H / spanY);
      const cx = W / 2 - ((b.minX + b.maxX) / 2) * scale;
      const cy = H / 2 - ((b.minY + b.maxY) / 2) * scale;
      editorView.scale = scale;
      editorView.cx = cx;
      editorView.cy = cy;

      if (state.poly.length >= 3) {
        ctx.beginPath();
        state.poly.forEach((pt, i) => {
          const sx = cx + pt.x * scale;
          const sy = cy + pt.y * scale;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.fillStyle = m.fits ? "rgba(16, 185, 129, 0.08)" : "rgba(239, 68, 68, 0.1)";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = m.fits ? "#10B981" : "#EF4444";
        ctx.stroke();
      }

      const cellR = Math.max(2, (m.dBase / 2) * scale * 0.92);
      for (const cell of m.cells) {
        const sx = cx + cell.cx * scale;
        const sy = cy + cell.cy * scale;
        ctx.beginPath();
        ctx.arc(sx, sy, cellR, 0, Math.PI * 2);
        ctx.fillStyle = cell.ok ? "rgba(16, 185, 129, 0.68)" : "rgba(239, 68, 68, 0.92)";
        ctx.fill();
      }

      for (const blk of m.activeBlocks) {
        const fp = getBlockFootprint(blk);
        const bx = cx + (blk.x - fp.baseL / 2) * scale;
        const by = cy + (blk.y - fp.baseW / 2) * scale;
        const bw = fp.baseL * scale;
        const bh = fp.baseW * scale;

        if (fp.extraL > 0 || fp.extraW > 0) {
          const tx = cx + fp.minX * scale;
          const ty = cy + fp.minY * scale;
          const tw = fp.totalL * scale;
          const th = fp.totalW * scale;
          ctx.save();
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = blk.cssColor;
          ctx.lineWidth = 1.2;
          ctx.strokeRect(tx, ty, tw, th);
          ctx.restore();
        }

        ctx.fillStyle = blk.id === 'bms' ? "rgba(245, 158, 11, 0.25)" : "rgba(100, 116, 139, 0.36)";
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = blk.cssColor;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(bx, by, bw, bh);

        ctx.fillStyle = "#F1F5F9";
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(blk.short, cx + blk.x * scale, cy + blk.y * scale + 3.5);
      }

      for (let i = 0; i < state.poly.length; i++) {
        const a = state.poly[i];
        const bPt = state.poly[(i + 1) % state.poly.length];
        const mx = cx + ((a.x + bPt.x) / 2) * scale;
        const my = cy + ((a.y + bPt.y) / 2) * scale;
        ctx.beginPath();
        ctx.arc(mx, my, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = "#064E3B";
        ctx.fill();
        ctx.strokeStyle = "#10B981";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = "#34D399";
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("+", mx, my + 3.5);
      }

      state.poly.forEach((pt, i) => {
        const sx = cx + pt.x * scale;
        const sy = cy + pt.y * scale;
        ctx.beginPath();
        ctx.arc(sx, sy, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = editorView.dragIdx === i ? "#FBBF24" : "#D97706";
        ctx.fill();
        ctx.strokeStyle = "#0C0E12";
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    }

    const edCanvas = document.getElementById('canvas-deck-editor');
    function getCanvasXY(e) {
      const rect = edCanvas.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      return { x: t.clientX - rect.left, y: t.clientY - rect.top };
    }

    edCanvas.addEventListener('pointerdown', (e) => {
      const pos = getCanvasXY(e);
      const { scale, cx, cy } = editorView;

      for (let i = 0; i < state.poly.length; i++) {
        const sx = cx + state.poly[i].x * scale;
        const sy = cy + state.poly[i].y * scale;
        if (Math.hypot(pos.x - sx, pos.y - sy) < 20) {
          const now = Date.now();
          if (editorView.lastTapIdx === i && now - editorView.lastTapTime < 350 && state.poly.length > 3) {
            delPoint(i);
            return;
          }
          editorView.lastTapIdx = i;
          editorView.lastTapTime = now;
          editorView.dragIdx = i;
          edCanvas.setPointerCapture(e.pointerId);
          haptic();
          return;
        }
      }

      for (let i = 0; i < state.poly.length; i++) {
        const a = state.poly[i], b = state.poly[(i + 1) % state.poly.length];
        const mx = cx + ((a.x + b.x) / 2) * scale;
        const my = cy + ((a.y + b.y) / 2) * scale;
        if (Math.hypot(pos.x - mx, pos.y - my) < 16) {
          state.poly.splice(i + 1, 0, { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) });
          editorView.dragIdx = i + 1;
          edCanvas.setPointerCapture(e.pointerId);
          haptic();
          updateAll();
          return;
        }
      }

      editorView.dragBat = true;
      editorView.startMouse = pos;
      editorView.startBat = { ...state.batPos };
      edCanvas.setPointerCapture(e.pointerId);
    });

    edCanvas.addEventListener('pointermove', (e) => {
      if (editorView.dragIdx === -1 && !editorView.dragBat) return;
      const pos = getCanvasXY(e);
      const snap = Math.max(1, +document.getElementById('snap-step').value || 5);

      if (editorView.dragIdx !== -1) {
        const rawX = (pos.x - editorView.cx) / editorView.scale;
        const rawY = (pos.y - editorView.cy) / editorView.scale;
        state.poly[editorView.dragIdx].x = Math.round(rawX / snap) * snap;
        state.poly[editorView.dragIdx].y = Math.round(rawY / snap) * snap;
        updateAll();
      } else if (editorView.dragBat) {
        const dx = (pos.x - editorView.startMouse.x) / editorView.scale;
        const dy = (pos.y - editorView.startMouse.y) / editorView.scale;
        state.batPos.x = Math.round((editorView.startBat.x + dx) / snap) * snap;
        state.batPos.y = Math.round((editorView.startBat.y + dy) / snap) * snap;
        document.getElementById('bat-x').value = state.batPos.x;
        document.getElementById('bat-y').value = state.batPos.y;
        updateAll();
      }
    });

    edCanvas.addEventListener('pointerup', () => {
      editorView.dragIdx = -1;
      editorView.dragBat = false;
    });

    window.addSnapshotToCompare = function () {
      haptic();
      const m = getCalc();
      state.snapshots.unshift({
        label: `${m.s}S${m.p}P (${state.presetName}, ${m.packType}, AWG ${m.powerAwg})`,
        info: `${m.vNom}В • ${m.ah}А·ч • ${m.weightKg}кг • ${m.batL}×${m.batW}×${m.maxAssemblyH}мм`
      });
      state.snapshots = state.snapshots.slice(0, 5);
      renderCompare();
    };

    function renderCompare() {
      const box = document.getElementById('compare-list');
      if (!state.snapshots.length) {
        box.innerHTML = '<div class="step-item">Нажмите «+ Зафиксировать», чтобы сравнить варианты сборок</div>';
        return;
      }
      box.innerHTML = state.snapshots.map(s => `<div class="step-item"><strong>${s.label}</strong><br><span class="mono">${s.info}</span></div>`).join('');
    }

    window.updateAll = function (skipBlocksRender = false) {
      const m = getCalc();
      const sVal = Math.max(1, Math.min(60, Number(state.s) || 20));
      const pVal = Math.max(1, Math.min(30, Number(state.p) || 7));

      document.getElementById('hdr-sub').textContent = `${sVal}S${pVal}P • ${m.total} шт. • ${state.presetName}`;
      const fitEl = document.getElementById('hdr-fit');
      fitEl.className = m.fits ? 'fit-pill ok' : 'fit-pill err';
      document.getElementById('hdr-fit-text').textContent = m.fits
        ? `Влезает ${m.realFit}/${m.total}`
        : (!m.heightOk ? `H ${m.maxAssemblyH}>${Math.round(m.hEff)}` : (m.realFit < m.total ? `Влезло ${m.realFit}/${m.total}` : 'Проверь блоки'));

      const statEl = document.getElementById('deck-fit-stat');
      statEl.textContent = `${m.realFit} / ${m.total} внутри${m.isAutoFilled ? ' (авто)' : ''}`;
      statEl.style.color = m.fits ? 'var(--accent)' : 'var(--err)';

      const altWrap = document.getElementById('alt-builds-wrap');
      const altList = document.getElementById('alt-builds-list');
      if (m.realFit < m.total || !m.heightOk) {
        const alts = getAlternativeBuilds(m);
        document.getElementById('alt-builds-cap').textContent = `макс. ${m.maxPolyCapacity} шт.`;
        if (alts.length > 0) {
          altWrap.style.display = 'flex';
          altList.innerHTML = alts.map(a => `
            <div class="alt-build-item">
              <div class="alt-build-info">
                <div class="alt-build-title mono">${a.s}S${a.p}P • ${a.total} шт. <span style="color:var(--primary-bright); font-weight:600;">(${a.tag})</span></div>
                <div class="alt-build-sub mono">${a.vNom} В • ${a.ah} А·ч • ${a.iNom} А • ${a.kw} кВт</div>
              </div>
              <button type="button" class="choice-btn accent-btn bcalc-btn-sm" onclick="applySuggestedBuild(${a.s}, ${a.p}, ${a.floors}, '${a.packType}')">
                Применить
              </button>
            </div>
          `).join('');
        } else {
          altWrap.style.display = 'flex';
          altList.innerHTML = '<div class="step-item">Увеличьте габариты отсека или освободите место от блоков, чтобы разместить сборку.</div>';
        }
      } else {
        altWrap.style.display = 'none';
      }

      document.getElementById('kpi-v').textContent = `${m.vNom} В`;
      document.getElementById('kpi-v-sub').textContent = `${m.vMin}–${m.vMax} В`;
      document.getElementById('kpi-ah').textContent = `${m.ah} А·ч`;
      document.getElementById('kpi-wh').textContent = `${m.wh} Вт·ч`;
      document.getElementById('kpi-a').textContent = `${m.iNom} А`;
      document.getElementById('kpi-kw').textContent = `${m.kwNom} кВт`;

      document.getElementById('ct-v').textContent = `${m.vNom} В`;
      document.getElementById('ct-ah').textContent = `${m.ah} А·ч`;
      document.getElementById('ct-a').textContent = `${m.iNom} А`;
      document.getElementById('ct-dim').textContent = `${m.batL}×${m.batW} мм`;

      document.getElementById('val-s').textContent = sVal;
      document.getElementById('val-p').textContent = pVal;
      document.getElementById('scheme-dim').textContent = `${m.batL} × ${m.batW} × ${m.batH} мм`;

      document.getElementById('sum-sp').textContent = `${sVal}S${pVal}P (${m.total} шт.)`;
      const sumFit = document.getElementById('sum-fit');
      sumFit.textContent = `${m.realFit} из ${m.total} (${m.fits ? 'Да' : 'Нет'})`;
      sumFit.style.color = m.fits ? 'var(--accent)' : 'var(--err)';

      document.getElementById('sum-v').textContent = `${m.vMin} / ${m.vNom} / ${m.vMax} В`;
      document.getElementById('sum-sag').textContent = `-${m.sagNom} В / -${m.sagPeak} В`;
      document.getElementById('sum-uload').textContent = `${m.uLoadNom} В / ${m.uLoadPeak} В`;
      document.getElementById('sum-amp').textContent = `${m.iNom} А / ${m.iPeak} А`;
      document.getElementById('sum-bms').textContent = `от ${m.bmsA} А`;
      document.getElementById('sum-bus').textContent = m.busDesc;
      document.getElementById('sum-wire-cur').textContent = `AWG ${m.powerAwg} (${m.wireSpec.mm2} мм², до ${m.wireSpec.maxContA} А) / бал. AWG ${m.balAwg}`;
      document.getElementById('sum-wire-rec').textContent = m.wireRec.parallelNote
        ? m.wireRec.parallelNote
        : `AWG ${m.wireRec.awg} (${m.wireRec.spec.mm2} мм², до ${m.wireRec.spec.maxContA} А)`;

      document.getElementById('sum-dim').textContent = `${m.batL} × ${m.batW} × ${m.batH} мм`;
      document.getElementById('sum-total-h').textContent = `${m.maxAssemblyH} мм (лимит ${Math.round(m.hEff)} мм)`;
      document.getElementById('sum-weight').textContent = `${m.weightKg} кг`;
      document.getElementById('sum-cost').textContent = `${m.cost} ₽`;

      const wireBox = document.getElementById('wire-rec-box');
      if (m.wireSpec.maxContA < m.iNom) {
        wireBox.style.display = 'flex';
        const recLabel = m.wireRec.parallelNote ? m.wireRec.parallelNote : `AWG ${m.wireRec.awg}`;
        wireBox.innerHTML = `
          <div>Рекомендация по проводам: выбран <strong>AWG ${m.powerAwg}</strong> (до ${m.wireSpec.maxContA} А) при токе сборки <strong>${m.iNom} А</strong>. Для снижения нагрева и просадки рекомендуется <strong>${recLabel}</strong>.</div>
          ${m.powerAwg !== m.wireRec.awg ? `<button type="button" class="choice-btn accent-btn bcalc-btn-sm" onclick="applyRecommendedAwg(${m.wireRec.awg})">Поставить AWG ${m.wireRec.awg}</button>` : ''}
        `;
      } else {
        wireBox.style.display = 'none';
      }

      const blkWarnBox = document.getElementById('blocks-warn-box');
      if (m.blockIssues.length > 0) {
        blkWarnBox.style.display = 'flex';
        blkWarnBox.innerHTML = m.blockIssues.map(txt => `<div>• ${txt}</div>`).join('');
      } else {
        blkWarnBox.style.display = 'none';
      }

      const warnBox = document.getElementById('sag-warning-box');
      if (m.peakBelowMin) {
        warnBox.style.display = 'flex';
        warnBox.textContent = `Внимание: при пиковом токе напряжение падает до ${m.uLoadPeak} В (≤ ${m.vMin} В) — возможна отсечка.`;
      } else {
        warnBox.style.display = 'none';
      }

      const loadPct = Math.max(10, +document.getElementById('sim-load-pct').value || 100);
      const simI = +(m.iNom * (loadPct / 100)).toFixed(1);
      const simSag = +(simI * ((m.rPack + m.rLoop) / 1000)).toFixed(2);
      const simU = +Math.max(0, m.vNom - simSag).toFixed(1);
      const simEff = m.vNom > 0 ? Math.max(0, Math.min(100, (simU / m.vNom) * 100)).toFixed(1) : "0.0";
      const simKw = ((simU * simI) / 1000).toFixed(1);
      const simHours = simI > 0 ? (m.ah / simI) : 0;
      const simMins = Math.round(simHours * 60);

      document.getElementById('sim-crate-lbl').textContent = `${(loadPct / 100).toFixed(1)}×Iном (${loadPct}%)`;
      document.getElementById('sim-i').textContent = `${simI} А`;
      document.getElementById('sim-u').textContent = `${simU} В`;
      document.getElementById('sim-eff').textContent = `${simKw} кВт / ${simEff}%`;
      document.getElementById('sim-time').textContent = `${simHours.toFixed(2)} ч (${simMins} мин)`;

      document.getElementById('custom-chem-box').style.display = m.chemKey === 'custom' ? 'grid' : 'none';

      renderPointsTable();
      if (!skipBlocksRender) renderBlocksUI();
      draw2D(m);
      drawDeckEditor(m);
      if (document.getElementById("sec-3d").classList.contains("active")) draw3D();
    };

    function restoreConfig({state: settings, inputs}) {
      Object.assign(state, settings);
      for (const field of configFields) field.value = inputs[field.id];
      byId('bat-x').value = state.batPos.x;
      byId('bat-y').value = state.batPos.y;
      byId('chk-autofill-poly').checked = state.autoFillPoly;
      byId('chk-avoid-blocks').checked = state.avoidBlocks;
      for (const [layer, checked] of Object.entries(state.layers)) {
        document.querySelector('input[onchange^="state.layers.' + layer + '="]').checked = checked;
      }
      const preset = Object.keys(PRESETS).find(key => PRESETS[key].name === state.presetName);
      const groups = {
        'pre-': preset, 'shp-': state.shapeType, 'bstep-': state.stepPhase,
        'btn-fl-': state.floors, 'btn-pack-': state.packType, 'btn-rot-': state.rot ? 90 : 0,
        'btn-hold-': state.holders ? 'yes' : 'no',
        'btn-3d-mode-': state.view3DStyle === 'visual' ? 'visual' : 'eng'
      };
      for (const [prefix, selected] of Object.entries(groups)) {
        document.querySelectorAll('[id^="' + prefix + '"]').forEach(button =>
          button.classList.toggle('active', button.id === prefix + selected));
      }
      const meta = SHAPE_META[state.shapeType];
      byId('deck-shape-name').textContent = meta.title;
      byId('shape-params').style.display = meta.params ? 'grid' : 'none';
      if (meta.params) {
        byId('lbl-p1').textContent = meta.l1;
        byId('lbl-p2').textContent = meta.l2;
      }
      const deck = DECK_PRESETS[inputs['inp-deck-preset']];
      const note = byId('deck-preset-note');
      note.style.display = deck ? 'block' : 'none';
      note.textContent = deck ? deck.name + ': ' + deck.note : '';
      updateAll();
    }

    function applyImportedPayload(rawData) {
      configStatus.textContent = '';
      if (rawData.length > maxConfigSize) return alert('Код сборки слишком большой.');
      let payload;
      try { payload = JSON.parse(rawData.trim()); }
      catch { return alert('Не удалось прочитать JSON. Проверьте файл или вставьте код целиком.'); }
      if (!validConfig(payload)) return alert('Неверный формат сборки. Проверьте параметры и версию файла.');
      const previous = buildExportPayload();
      try {
        restoreConfig(payload);
        configStatus.textContent = 'Сборка загружена: ' + state.s + 'S' + state.p + 'P';
        haptic();
      } catch {
        restoreConfig(previous);
        alert('Не удалось применить сборку. Прежние настройки восстановлены.');
      }
    }

    byId('config-save').onclick = () => {
      const file = new Blob([JSON.stringify(buildExportPayload())], {type:'application/json'});
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = 'akb_' + state.s + 's' + state.p + 'p.json';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    };
    const configFile = byId('config-file');
    byId('config-load').onclick = () => configFile.click();
    configFile.onchange = async () => {
      const file = configFile.files[0];
      configFile.value = '';
      if (!file) return;
      if (file.size > maxConfigSize) return alert('Выберите JSON-файл сборки до 512 КБ.');
      try { applyImportedPayload(await file.text()); }
      catch { alert('Не удалось прочитать файл сборки.'); }
    };
    let copyTimer;
    const copyButton = byId('config-copy');
    copyButton.onclick = async () => {
      const code = JSON.stringify(buildExportPayload());
      try { await navigator.clipboard.writeText(code); }
      catch { return prompt('Скопируйте код сборки вручную:', code); }
      haptic();
      copyButton.textContent = 'Скопировано!';
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { copyButton.textContent = 'Скопировать код'; }, 2000);
    };
    byId('config-paste').onclick = () => {
      const code = prompt('Вставьте код сборки:');
      if (code !== null) applyImportedPayload(code);
    };

    window.selectPreset = function (key) {
      haptic();
      const p = PRESETS[key];
      if (!p) return;
      state.presetName = p.name;
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      document.getElementById('pre-' + key)?.classList.add('active');
      document.getElementById('inp-size').value = p.size;
      document.getElementById('inp-chem').value = p.chem;
      document.getElementById('inp-mah').value = p.mah;
      document.getElementById('inp-amp-nom').value = p.ampNom;
      document.getElementById('inp-amp-peak').value = p.ampPeak;
      document.getElementById('inp-dcir').value = p.dcir;
      document.getElementById('inp-weight').value = p.weight;
      document.getElementById('inp-price').value = p.price;
      updateAll();
    };

    window.onCellInput = function () {
      state.presetName = "Своя ячейка";
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      updateAll();
    };

    window.stepSP = function (k, d) {
      haptic();
      const maxVal = k === 's' ? 60 : 30;
      state[k] = Math.max(1, Math.min(maxVal, (Number(state[k]) || 1) + d));
      updateAll();
    };

    window.setHolders = function (v) {
      haptic();
      state.holders = v;
      document.getElementById('btn-hold-yes').classList.toggle('active', v);
      document.getElementById('btn-hold-no').classList.toggle('active', !v);
      updateAll();
    };

    window.setPackType = function (t) {
      haptic();
      state.packType = t === 'hex' ? 'hex' : 'grid';
      document.getElementById('btn-pack-grid').classList.toggle('active', state.packType === 'grid');
      document.getElementById('btn-pack-hex').classList.toggle('active', state.packType === 'hex');
      updateAll();
    };

    window.setRot = function (v) {
      haptic();
      state.rot = v;
      document.getElementById('btn-rot-0').classList.toggle('active', !v);
      document.getElementById('btn-rot-90').classList.toggle('active', v);
      updateAll();
    };

    window.setFloors = function (v) {
      haptic();
      state.floors = v === 2 ? 2 : 1;
      document.getElementById('btn-fl-1').classList.toggle('active', state.floors === 1);
      document.getElementById('btn-fl-2').classList.toggle('active', state.floors === 2);
      updateAll();
    };

    window.switchSection = function (id, el) {
      haptic();
      document.querySelectorAll('.bcalc-nav-btn').forEach(n => n.classList.remove('active'));
      document.querySelectorAll('.main').forEach(m => m.classList.remove('active'));
      el.classList.add('active');
      document.getElementById('sec-' + id).classList.add('active');

      const header = document.getElementById('main-header');
      header.classList.toggle('compact', id === '3d');

      if (id === 'build') draw2D(getCalc());
      if (id === 'deck') {
        renderBlocksUI();
        drawDeckEditor(getCalc());
      }
      if (id === '3d') {
        renderBlocksUI();
        requestAnimationFrame(() => {
          const r = wrap3D.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            camera.aspect = r.width / r.height;
            camera.updateProjectionMatrix();
            renderer.setSize(r.width, r.height);
          }
          draw3D();
        });
      }
    };

    window.setCam = function (v) {
      haptic();
      controls.target.set(0, 4, 0);
      if (v === 'iso')  camera.position.set(42, 36, 46);
      if (v === 'top')  camera.position.set(0, 72, 0.1);
      if (v === 'side') camera.position.set(0, 8, 65);
    };

    window.addEventListener('resize', () => {
      const activeSec = document.querySelector('.main.active')?.id;
      if (activeSec === 'sec-build') draw2D(getCalc());
      if (activeSec === 'sec-deck') drawDeckEditor(getCalc());
      if (activeSec === 'sec-3d') {
        const r = wrap3D.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          camera.aspect = r.width / r.height;
          camera.updateProjectionMatrix();
          renderer.setSize(r.width, r.height);
        }
      }
    });

export function start(){ setupLoad(()=>{ const m=getCalc(); const t=thermalInput(load,{p:m.p,iNom:m.iNom,dcir:m.dcir}); const el=document.querySelector("#heat-status"); if(el) { const temp=t.ambient+t.rise; el.textContent="Расчётная температура: "+temp.toFixed(1)+" °C"; el.className=temp >= 60 ? "hot" : temp >= 45 ? "warm" : "normal"; } updateAll(); },()=>{document.documentElement.dataset.mode=mode;}); updateAll(); }
