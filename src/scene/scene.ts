// @ts-nocheck
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { load, heatMap, updateThermalHud } from '../ui/load';
import { solveThermalField, sampleThermalRGB } from '../calc/thermal';
import {state, PRESETS, CONTROLLER_PRESETS, AWG_LIST, AWG_SPECS, DIMS, CHEM, SHAPE_META, DECK_PRESETS, getBlockFootprint, circleIntersectsRect, rectsOverlap2D, rangesOverlap1D, pointInPoly, distToSegment, circleInsidePoly, getPolyBounds, getPolarity, scanMaxPolyCells, recommendPowerAwg, getCalc, getAlternativeBuilds} from "../calc/battery";
    function disposeGroup(group) {
      while (group.children.length) {
        const obj = group.children[0];
        group.remove(obj);
        obj.traverse((child) => {
          if (child.geometry) child.geometry.dispose();
          if (child.material) {
            if (Array.isArray(child.material)) {
              child.material.forEach(m => {
                if (m.map && !m.map.userData?.shared) m.map.dispose();
                m.dispose();
              });
            } else {
              if (child.material.map && !child.material.map.userData?.shared) child.material.map.dispose();
              child.material.dispose();
            }
          }
        });
      }
    }

    // Кэш текстур гравировки на крышках контроллеров/BMS/DC-DC
    const _labelTexCache = new Map();
    function getControllerLabelTexture(title, subtitle, accentHex = '#F59E0B', leftTag = 'IO / USB / HALL', rightTag = 'B+ B- UVW') {
      const key = `${title}|${subtitle}|${accentHex}|${leftTag}|${rightTag}`;
      if (_labelTexCache.has(key)) return _labelTexCache.get(key);

      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 512, 256);

      ctx.strokeStyle = 'rgba(241, 245, 249, 0.24)';
      ctx.lineWidth = 3;
      ctx.strokeRect(14, 14, 484, 228);

      ctx.fillStyle = accentHex;
      ctx.fillRect(28, 30, 8, 66);

      ctx.fillStyle = '#F1F5F9';
      ctx.font = '700 30px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(title.slice(0, 24), 48, 28);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 20px "IBM Plex Mono", monospace';
      ctx.fillText(subtitle.slice(0, 32), 48, 68);

      ctx.fillStyle = '#64748B';
      ctx.font = '700 18px "IBM Plex Mono", monospace';
      ctx.fillText(leftTag, 28, 198);

      ctx.fillStyle = accentHex;
      ctx.textAlign = 'right';
      ctx.fillText(rightTag, 484, 198);

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      tex.userData.shared = true;
      _labelTexCache.set(key, tex);
      return tex;
    }

    function addTopLabel(group, title, sub, planeL, planeW, offsetX, posY, accentHex, leftTag, rightTag) {
      if (planeL <= 0.2 || planeW <= 0.2) return;
      const tex = getControllerLabelTexture(title, sub, accentHex, leftTag, rightTag);
      const labelMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(planeL, planeW),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
      );
      labelMesh.rotation.x = -Math.PI / 2;
      labelMesh.position.set(offsetX, posY, 0);
      group.add(labelMesh);
    }

    const SCALE = 0.1;

    const _cellColor = new THREE.Color();

    function heatColor(temp, base, out) {
      if (!heatMap) return out.copy(base);
      const t = Number.isFinite(temp) ? temp : load.ambient;
      if (t >= 60) return out.setRGB(0.94, 0.25, 0.25);
      if (t >= 45) {
        const k = (t - 45) / 15;
        return out.setRGB(0.96 - 0.06 * k, 0.85 - 0.42 * k, 0.22 + 0.02 * k);
      }
      const k = Math.max(0, Math.min(1, (t - 32) / 13));
      return out.setRGB(
        0.16 + (0.06 - 0.16) * k,
        0.47 + (0.73 - 0.47) * k,
        0.96 + (0.45 - 0.96) * k
      );
    }

    function cellHeat(m) {
      const floors = state.floors === 2 ? 2 : 1;
      const per = m.cells.length;
      const out = new Float32Array(per * floors);
      if (!per) return out;
      const t = thermalInput(load, {
        p: Math.max(1, m.p),
        iNom: Math.max(1, m.iNom),
        dcir: Math.max(0.1, m.dcir)
      });
      const rects = Object.values(state.blocks)
        .filter(b => b && b.enabled && b.isController)
        .map(getBlockFootprint);
      const factors = [];
      for (const cell of m.cells) {
        let nearest = Infinity;
        for (const fp of rects) {
          const dx = Math.max(fp.minX - cell.cx, 0, cell.cx - fp.maxX);
          const dy = Math.max(fp.minY - cell.cy, 0, cell.cy - fp.maxY);
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < nearest) nearest = d;
        }
        factors.push(rects.length ? 1.32 - 0.82 * Math.min(1, nearest / 260) : 0.8);
      }
      for (let fl = 0; fl < floors; fl++) {
        for (let i = 0; i < per; i++) out[fl * per + i] = factors[i] * (fl === 0 ? 1 : 1.07);
      }
      return temperatures(t.ambient, t.rise, out);
    }


    // Генератор детализированной 3D-модели контроллера / BMS / DC-DC
    function createVisualBlockMesh(blk) {
      const preset = blk.preset ? CONTROLLER_PRESETS[blk.preset] : null;
      const cfg = { ...preset, ...blk };
      const family = cfg.id === 'bms' ? 'bms' : (cfg.id === 'dcdc' ? 'dcdc' : (cfg.family || 'fardriver'));

      const L = Math.max(1, cfg.l || 180) * SCALE;
      const W = Math.max(1, cfg.w || 120) * SCALE;
      const H = Math.max(1, cfg.h || 60) * SCALE;

      const group = new THREE.Group();
      group.name = cfg.id || 'controller_block';

      const matDarkBody = new THREE.MeshStandardMaterial({
        color: family === 'flipsky' ? 0x252D3A : (family === 'ubox' ? 0x202632 : 0x1A202A),
        roughness: 0.42,
        metalness: 0.55
      });
      const matAluFin = new THREE.MeshStandardMaterial({
        color: 0x475569,
        roughness: 0.32,
        metalness: 0.78
      });
      const matCopper = new THREE.MeshStandardMaterial({
        color: 0xD97706,
        roughness: 0.28,
        metalness: 0.85
      });
      const matSteel = new THREE.MeshStandardMaterial({
        color: 0xCBD5E1,
        roughness: 0.25,
        metalness: 0.9
      });
      const matPlasticDark = new THREE.MeshStandardMaterial({
        color: 0x0F172A,
        roughness: 0.65,
        metalness: 0.1
      });
      const matJstWhite = new THREE.MeshStandardMaterial({
        color: 0xE2E8F0,
        roughness: 0.5
      });

      const titleStr = (preset && blk.preset !== 'custom') ? preset.name : (blk.title || 'BLOCK');
      const subStr = (preset && blk.preset !== 'custom' && preset.spec)
        ? preset.spec
        : `${Math.round(cfg.l)}×${Math.round(cfg.w)}×${Math.round(cfg.h)} мм`;

      if (family === 'fardriver') {
        const bodyL = cfg.bodyL ? Math.min(L, cfg.bodyL * SCALE) : L * 0.935;
        const bodyW = cfg.bodyW ? Math.min(W, cfg.bodyW * SCALE) : W * 0.88;
        const finH = cfg.finH ? Math.min(H * 0.45, cfg.finH * SCALE) : H * 0.28;
        const coreH = Math.max(0.5, H - finH);
        const termZoneL = Math.min(L * 0.15, 2.2);
        const mainBodyL = Math.max(1.0, bodyL - termZoneL);

        // Нижняя плита-радиатор с продольными рёбрами
        const basePlateH = finH * 0.35;
        const basePlate = new THREE.Mesh(new THREE.BoxGeometry(bodyL, basePlateH, bodyW), matAluFin);
        basePlate.position.set(0, finH - basePlateH / 2, 0);
        group.add(basePlate);

        const finCount = Math.max(7, Math.round(bodyW / 0.95));
        const finThick = (bodyW / finCount) * 0.48;
        const finRibH = Math.max(0.1, finH - basePlateH);
        const finGeo = new THREE.BoxGeometry(bodyL * 0.98, finRibH, finThick);
        for (let i = 0; i < finCount; i++) {
          const zPos = -bodyW / 2 + (bodyW / finCount) * (i + 0.5);
          const rib = new THREE.Mesh(finGeo, matAluFin);
          rib.position.set(0, finRibH / 2, zPos);
          group.add(rib);
        }

        // 4 монтажных ушка с отверстиями по углам
        const earL = Math.max(1.2, (L - bodyL) * 0.5 + 1.0);
        const earW = Math.max(1.1, (W - bodyW) * 0.5 + 0.8);
        const earH = 0.45;
        const earGeo = new THREE.BoxGeometry(earL, earH, earW);
        const holeGeo = new THREE.CylinderGeometry(0.28, 0.28, earH + 0.04, 12);
        const sx = Math.max(0, (L - earL) / 2);
        const sz = Math.max(0, (W - earW) / 2);
        [[-sx, -sz], [-sx, sz], [sx, -sz], [sx, sz]].forEach(([ex, ez]) => {
          const ear = new THREE.Mesh(earGeo, matAluFin);
          ear.position.set(ex, finH * 0.45, ez);
          const hole = new THREE.Mesh(holeGeo, matPlasticDark);
          hole.position.set(ex, finH * 0.45, ez);
          group.add(ear, hole);
        });

        // Основной литой герметичный корпус
        const coreMesh = new THREE.Mesh(new THREE.BoxGeometry(mainBodyL, coreH, bodyW), matDarkBody);
        coreMesh.position.set(-termZoneL / 2, finH + coreH / 2, 0);
        group.add(coreMesh);

        // Клеммная колодка на торце +X (B+, B-, U, V, W с болтами М4/М6)
        const blockDeckH = coreH * 0.48;
        const termBase = new THREE.Mesh(new THREE.BoxGeometry(termZoneL, blockDeckH, bodyW * 0.94), matPlasticDark);
        termBase.position.set(bodyL / 2 - termZoneL / 2, finH + blockDeckH / 2, 0);
        group.add(termBase);

        const poles = 5;
        const slotW = (bodyW * 0.9) / poles;
        const barrierGeo = new THREE.BoxGeometry(termZoneL * 0.96, coreH * 0.36, 0.14);
        const padGeo = new THREE.BoxGeometry(termZoneL * 0.72, 0.12, slotW * 0.68);
        const studR = cfg.terminals === 'M6' ? 0.32 : 0.22;
        const studGeo = new THREE.CylinderGeometry(studR, studR, 0.45, 12);

        for (let i = 0; i <= poles; i++) {
          const bz = -bodyW * 0.45 + i * slotW;
          const barrier = new THREE.Mesh(barrierGeo, matPlasticDark);
          barrier.position.set(bodyL / 2 - termZoneL / 2, finH + blockDeckH + coreH * 0.16, bz);
          group.add(barrier);

          if (i < poles) {
            const cz = bz + slotW / 2;
            const padMat = i === 0
              ? new THREE.MeshStandardMaterial({ color: 0xEF4444, roughness: 0.4 })
              : (i === 1 ? matSteel : matCopper);
            const pad = new THREE.Mesh(padGeo, padMat);
            pad.position.set(bodyL / 2 - termZoneL / 2, finH + blockDeckH + 0.06, cz);
            const stud = new THREE.Mesh(studGeo, matSteel);
            stud.position.set(bodyL / 2 - termZoneL / 2, finH + blockDeckH + 0.28, cz);
            group.add(pad, stud);
          }
        }

        // Гермоввод и цветной жгут управления с торца -X
        const gland = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.8, 12), matPlasticDark);
        gland.rotation.z = Math.PI / 2;
        gland.position.set(-bodyL / 2 - 0.35, finH + coreH * 0.45, 0);
        group.add(gland);

        const harnessColors = [0xEF4444, 0x3B82F6, 0x10B981, 0xF59E0B, 0x94A3B8];
        harnessColors.forEach((col, idx) => {
          const a = (idx / harnessColors.length) * Math.PI * 2;
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-bodyL / 2 - 0.7, finH + coreH * 0.45, 0),
            new THREE.Vector3(-bodyL / 2 - 1.5, finH + coreH * 0.42 + Math.sin(a) * 0.25, Math.cos(a) * 0.35),
            new THREE.Vector3(-bodyL / 2 - 2.1, finH + coreH * 0.35 + Math.sin(a) * 0.4, Math.cos(a) * 0.6)
          ]);
          group.add(new THREE.Mesh(
            new THREE.TubeGeometry(curve, 8, 0.09, 6, false),
            new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })
          ));
        });

        addTopLabel(group, titleStr, subStr, mainBodyL * 0.92, bodyW * 0.88, -termZoneL / 2, H + 0.02, '#F59E0B', 'HARNESS / BT', 'B+ B- U V W');
      } else if (family === 'flipsky') {
        const pcbH = Math.min(0.32, H * 0.14);
        const bodyH = Math.max(0.4, H - pcbH);

        // Медная прослойка Alu PCB снизу
        const basePcb = new THREE.Mesh(new THREE.BoxGeometry(L, pcbH, W), matCopper);
        basePcb.position.set(0, pcbH / 2, 0);
        group.add(basePcb);

        // Фрезерованный алюминиевый корпус
        const topBody = new THREE.Mesh(new THREE.BoxGeometry(L * 0.99, bodyH, W * 0.99), matDarkBody);
        topBody.position.set(0, pcbH + bodyH / 2, 0);
        group.add(topBody);

        // Продольные рёбра охлаждения для старших моделей (75200 / Pro)
        if (L >= 11.5) {
          const ribCount = 5;
          const ribGeo = new THREE.BoxGeometry(L * 0.86, 0.16, 0.22);
          for (let i = 0; i < ribCount; i++) {
            const rz = -W * 0.34 + (W * 0.68 / (ribCount - 1)) * i;
            const rib = new THREE.Mesh(ribGeo, matAluFin);
            rib.position.set(0, H + 0.06, rz);
            group.add(rib);
          }
        }

        // 2 силовых и 3 фазных силиконовых вывода с торца +X
        const wireDefs = [
          { z: -W * 0.34, col: 0xEF4444, r: 0.24 },
          { z: -W * 0.17, col: 0x0F172A, r: 0.24 },
          { z:  W * 0.04, col: 0x3B82F6, r: 0.21 },
          { z:  W * 0.20, col: 0x10B981, r: 0.21 },
          { z:  W * 0.36, col: 0xF59E0B, r: 0.21 }
        ];
        wireDefs.forEach((wd) => {
          const wy = pcbH + bodyH * 0.45;
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(L / 2 - 0.1, wy, wd.z),
            new THREE.Vector3(L / 2 + 1.1, wy, wd.z * 1.03),
            new THREE.Vector3(L / 2 + 2.0, wy - 0.18, wd.z * 1.06)
          ]);
          group.add(new THREE.Mesh(
            new THREE.TubeGeometry(curve, 8, wd.r, 8, false),
            new THREE.MeshStandardMaterial({ color: wd.col, roughness: 0.55 })
          ));
        });

        // Порт USB и колодки JST GH на торце -X
        const usbPort = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.36, 0.92), matSteel);
        usbPort.position.set(-L / 2 - 0.18, pcbH + bodyH * 0.52, -W * 0.24);
        group.add(usbPort);

        [-W * 0.02, W * 0.24].forEach((jz) => {
          const jst = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 1.15), matJstWhite);
          jst.position.set(-L / 2 - 0.16, pcbH + bodyH * 0.48, jz);
          group.add(jst);
        });

        addTopLabel(group, titleStr, subStr, L * 0.9, W * 0.86, 0, H + (L >= 11.5 ? 0.16 : 0.03), '#F59E0B', 'USB / JST / HALL', 'B+ B- PHASE');
      } else if (family === 'ubox') {
        const hsH = cfg.heatsinkH ? Math.min(H * 0.55, cfg.heatsinkH * SCALE) : 0;
        const capH = cfg.hasCaps ? Math.min(1.1, H * 0.35) : 0;
        const bodyH = Math.max(1.2, H - hsH - capH);

        const mainBox = new THREE.Mesh(new THREE.BoxGeometry(L, bodyH, W), matDarkBody);
        mainBox.position.set(0, bodyH / 2, 0);
        group.add(mainBox);

        if (hsH > 0) {
          const plateH = hsH * 0.32;
          const hsPlate = new THREE.Mesh(new THREE.BoxGeometry(L * 0.98, plateH, W * 0.98), matAluFin);
          hsPlate.position.set(0, bodyH + plateH / 2, 0);
          group.add(hsPlate);

          const ribCount = Math.max(6, Math.round(W / 0.7));
          const ribH = Math.max(0.1, hsH - plateH);
          const ribGeo = new THREE.BoxGeometry(L * 0.96, ribH, (W / ribCount) * 0.45);
          for (let i = 0; i < ribCount; i++) {
            const rz = -W * 0.45 + (W * 0.9 / (ribCount - 1)) * i;
            const rib = new THREE.Mesh(ribGeo, matAluFin);
            rib.position.set(0, bodyH + plateH + ribH / 2, rz);
            group.add(rib);
          }
        }

        if (cfg.hasCaps) {
          const capR = 0.62;
          const capGeo = new THREE.CylinderGeometry(capR, capR, capH, 14);
          const capTopGeo = new THREE.CylinderGeometry(capR * 0.88, capR * 0.88, 0.06, 14);
          [-W * 0.24, W * 0.24].forEach((cz) => {
            const cap = new THREE.Mesh(capGeo, matPlasticDark);
            cap.position.set(L * 0.18, bodyH + capH / 2, cz);
            const capTop = new THREE.Mesh(capTopGeo, matSteel);
            capTop.position.set(L * 0.18, bodyH + capH + 0.02, cz);
            group.add(cap, capTop);
          });
        }

        // Разъём XT90 + 3 золотые пули 4 мм на торце +X
        const wy = bodyH * 0.5;
        [-W * 0.32, -W * 0.18].forEach((pz, idx) => {
          const pWire = new THREE.Mesh(
            new THREE.CylinderGeometry(0.2, 0.2, 1.5, 8),
            new THREE.MeshStandardMaterial({ color: idx === 0 ? 0xEF4444 : 0x0F172A, roughness: 0.5 })
          );
          pWire.rotation.z = Math.PI / 2;
          pWire.position.set(L / 2 + 0.75, wy, pz);
          group.add(pWire);
        });

        const xt90 = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 0.85, 1.6),
          new THREE.MeshStandardMaterial({ color: 0xEAB308, roughness: 0.45 })
        );
        xt90.position.set(L / 2 + 1.85, wy, -W * 0.25);
        group.add(xt90);

        [W * 0.05, W * 0.22, W * 0.38].forEach((fz, idx) => {
          const fCols = [0x3B82F6, 0x10B981, 0xF59E0B];
          const fWire = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.18, 1.6, 8),
            new THREE.MeshStandardMaterial({ color: fCols[idx], roughness: 0.5 })
          );
          fWire.rotation.z = Math.PI / 2;
          fWire.position.set(L / 2 + 0.8, wy, fz);
          const bullet = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.65, 10), matCopper);
          bullet.rotation.z = Math.PI / 2;
          bullet.position.set(L / 2 + 1.85, wy, fz);
          group.add(fWire, bullet);
        });

        const usbC = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.32, 0.85), matSteel);
        usbC.position.set(-L / 2 - 0.12, wy, -W * 0.22);
        const auxJst = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 1.4), matJstWhite);
        auxJst.position.set(-L / 2 - 0.14, wy, W * 0.18);
        group.add(usbC, auxJst);

        const topLabelY = (hsH > 0 ? bodyH + hsH : bodyH) + 0.03;
        const labelL = cfg.hasCaps ? L * 0.62 : L * 0.9;
        const labelX = cfg.hasCaps ? -L * 0.14 : 0;
        addTopLabel(group, titleStr, subStr, labelL, W * 0.86, labelX, topLabelY, '#10B981', 'USB-C / CAN / 12V', 'XT90 + BULLETS');
      } else if (family === 'bms') {
        // Детализированная плата BMS с ребристым радиатором, белой гребёнкой балансировки и выводами B-/P-
        const pcbH = Math.min(0.25, H * 0.18);
        const finH = Math.max(0.3, H - pcbH);
        const pcb = new THREE.Mesh(
          new THREE.BoxGeometry(L, pcbH, W),
          new THREE.MeshStandardMaterial({ color: 0x064E3B, roughness: 0.5 })
        );
        pcb.position.set(0, pcbH / 2, 0);
        group.add(pcb);

        const matOrangeAlu = new THREE.MeshStandardMaterial({ color: 0xD97706, roughness: 0.35, metalness: 0.72 });
        const hsBase = new THREE.Mesh(new THREE.BoxGeometry(L * 0.94, finH * 0.45, W * 0.92), matOrangeAlu);
        hsBase.position.set(0, pcbH + finH * 0.225, 0);
        group.add(hsBase);

        const ribCount = Math.max(6, Math.round(L / 1.1));
        const ribGeo = new THREE.BoxGeometry((L * 0.9 / ribCount) * 0.52, finH * 0.55, W * 0.92);
        for (let i = 0; i < ribCount; i++) {
          const rx = -L * 0.45 + (L * 0.9 / (ribCount - 1)) * i;
          const rib = new THREE.Mesh(ribGeo, matOrangeAlu);
          rib.position.set(rx, pcbH + finH * 0.725, 0);
          group.add(rib);
        }

        // Балансировочный разъём сбоку
        const balConn = new THREE.Mesh(new THREE.BoxGeometry(L * 0.38, 0.36, 0.55), matJstWhite);
        balConn.position.set(-L * 0.15, pcbH + 0.22, W / 2 + 0.22);
        group.add(balConn);

        // Силовые выводы B- / P-
        [-W * 0.26, W * 0.26].forEach((wz, idx) => {
          const wire = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.22, 1.5, 8),
            new THREE.MeshStandardMaterial({ color: idx === 0 ? 0x3B82F6 : 0x0F172A, roughness: 0.5 })
          );
          wire.rotation.z = Math.PI / 2;
          wire.position.set(L / 2 + 0.75, pcbH + 0.3, wz);
          group.add(wire);
        });

        addTopLabel(group, 'SMART BMS', subStr, L * 0.86, W * 0.82, 0, H + 0.03, '#F59E0B', 'BAL B0..Bn', 'B- / P-');
      } else if (family === 'dcdc') {
        // Понижающий преобразователь DC-DC 12V с ребристым корпусом и проводами
        const body = new THREE.Mesh(new THREE.BoxGeometry(L, H * 0.68, W), matAluFin);
        body.position.set(0, H * 0.34, 0);
        group.add(body);

        const ribCount = Math.max(5, Math.round(W / 0.75));
        const ribGeo = new THREE.BoxGeometry(L * 0.94, H * 0.32, (W / ribCount) * 0.48);
        for (let i = 0; i < ribCount; i++) {
          const rz = -W * 0.44 + (W * 0.88 / (ribCount - 1)) * i;
          const rib = new THREE.Mesh(ribGeo, matAluFin);
          rib.position.set(0, H * 0.84, rz);
          group.add(rib);
        }

        [-W * 0.28, 0, W * 0.28].forEach((wz, idx) => {
          const cols = [0xEF4444, 0x0F172A, 0xF59E0B];
          const wMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.14, 1.3, 8),
            new THREE.MeshStandardMaterial({ color: cols[idx], roughness: 0.5 })
          );
          wMesh.rotation.z = Math.PI / 2;
          wMesh.position.set(L / 2 + 0.65, H * 0.4, wz);
          group.add(wMesh);
        });

        addTopLabel(group, 'DC-DC 12V', subStr, L * 0.86, W * 0.8, 0, H + 0.03, '#A78BFA', 'IN 48-96V', 'OUT 12V');
      } else {
        // Свой контроллер (ручной ввод L×W×H)
        const box = new THREE.Mesh(new THREE.BoxGeometry(L, H, W), matDarkBody);
        box.position.set(0, H / 2, 0);
        group.add(box);
        addTopLabel(group, titleStr, subStr, L * 0.88, W * 0.84, 0, H + 0.03, '#F59E0B', 'IO / HALL', 'B+ B- UVW');
      }

      // Опциональный каркас допуска изгиба проводов и ответных разъёмов
      if (blk.isController && blk.useWirePad) {
        const clearPower = (blk.padL || 28) * SCALE;
        const clearSignal = Math.round((blk.padL || 28) * 0.5) * SCALE;
        const sidePad = (blk.padW || 0) * SCALE;
        const totalClearL = L + clearPower + clearSignal;
        const totalClearW = W + sidePad;
        const shiftX = (clearPower - clearSignal) / 2;

        const clearGeo = new THREE.BoxGeometry(totalClearL, H, totalClearW);
        const clearEdges = new THREE.LineSegments(
          new THREE.EdgesGeometry(clearGeo),
          new THREE.LineBasicMaterial({ color: 0xF59E0B, transparent: true, opacity: 0.65 })
        );
        clearEdges.position.set(shiftX, H / 2, 0);
        group.add(clearEdges);
      }

      group.position.set((blk.x || 0) * SCALE, (blk.z || 0) * SCALE, (blk.y || 0) * SCALE);
      const deg = ((Number(blk.rotDeg) || 0) % 360 + 360) % 360;
      if (deg !== 0) {
        group.rotation.y = (deg * Math.PI) / 180;
      }
      return group;
    }

    const wrap3D = document.getElementById('canvas-3d-wrap');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0A0C10);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 500);
    camera.position.set(42, 36, 46);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.style.display = 'block';
renderer.domElement.style.width = '100%';
renderer.domElement.style.height = '100%';
wrap3D.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
controls.target.set(0, 4, 0);
controls.addEventListener('change', () => invalidate());
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => invalidate()).observe(wrap3D);
}

    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const dl = new THREE.DirectionalLight(0xffffff, 1.1);
    dl.position.set(30, 55, 35);
    scene.add(dl);
    const dlRim = new THREE.DirectionalLight(0xa8c5ff, 0.45);
    dlRim.position.set(-35, 25, -30);
    scene.add(dlRim);
    const grid3D = new THREE.GridHelper(100, 20, 0x242C3A, 0x151A23);
    grid3D.material.transparent = true;
    grid3D.material.opacity = 0.45;
    scene.add(grid3D);

    const group3D = new THREE.Group();
    scene.add(group3D);

        let _lastThermal = null;
    const _heatTexCache = new Map();
    const _heatMatCache = new Map();
    function clearHeatCache() {
      for (const tex of _heatTexCache.values()) tex.dispose();
      _heatTexCache.clear();
      for (const mat of _heatMatCache.values()) mat.dispose();
      _heatMatCache.clear();
    }
    function heatRgbBoost(t, tMin, tMax) {
      const span = Math.max(8, tMax - tMin);
      const norm = Math.max(0, Math.min(1, (t - tMin) / span));
      const mapped = 20 + Math.pow(norm, 0.82) * 55;
      const [r, g, b] = sampleThermalRGB(mapped, 20, 75);
      const lift = v => Math.min(1, Math.pow(v, 0.85) * 1.18);
      return [lift(r), lift(g), lift(b)];
    }
    function getCachedCellHeatMat(tB, tM, tT, tMin, tMax) {
      const q = v => Math.round(v * 2) / 2;
      const key = `${q(tB)}|${q(tM)}|${q(tT)}|${q(tMin)}|${q(tMax)}`;
      const hit = _heatMatCache.get(key);
      if (hit) return hit;
      let tex = _heatTexCache.get(key);
      if (!tex) {
        tex = makeCellHeatTex(tB, tM, tT, tMin, tMax);
        _heatTexCache.set(key, tex);
      }
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.34,
        metalness: 0.06,
        emissive: new THREE.Color(0x2a0d04),
        emissiveIntensity: 0.22
      });
      _heatMatCache.set(key, mat);
      return mat;
    }
    function makeCellHeatTex(tB, tM, tT, tMin, tMax) {
      const c = document.createElement('canvas'); c.width = 4; c.height = 32;
      const x = c.getContext('2d'), g = x.createLinearGradient(0, 32, 0, 0);
      const col = t => {
        const [r,gr,b] = heatRgbBoost(t, tMin, tMax);
        return `rgb(${r*255|0},${gr*255|0},${b*255|0})`;
      };
      g.addColorStop(0, col(tB)); g.addColorStop(0.5, col(tM)); g.addColorStop(1, col(tT));
      x.fillStyle = g; x.fillRect(0, 0, 4, 32);
      const tex = new THREE.CanvasTexture(c);
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    }
    function computeThermal(m) {
      const toB = k => (!k || !k.enabled) ? null : {cx:k.x||0,cy:k.y||0,cz:(k.z||0)+(k.h||20)/2,hx:(k.l||100)/2,hy:(k.w||60)/2,hz:(k.h||20)/2};
      const res = solveThermalField(load, {
        p:m.p||1, iNom:m.iNom||50, dcir:m.dcir||7.6, capAh:m.capAh||35, vNom:m.vNom||72,
        floors:state.floors===2?2:1, dBase:m.dBase||21.15, hBase:m.hBase||70.15, stepMm:m.stepX||22.45,
        deckL:m.batL||496, deckW:m.batW||204, chemKey:m.chemKey||'liion', cells:m.cells,
        bmsBox:toB(state.blocks?.bms), ctrlBox:toB(state.blocks?.ctrl1)||toB(state.blocks?.ctrl2)
      });
      _lastThermal = res;
      if (typeof updateThermalHud === 'function') {
        updateThermalHud({min:res.cellsMinC, avg:res.cellsAvgC, max:res.cellsPeakC});
      }
      return res;
    }

window.draw3D = function () {
      let m;
      try { m = getCalc(); } catch (e) { console.error('getCalc:', e); return; }
      try {
      disposeGroup(group3D);
      clearHeatCache();

      if (state.layers.box && state.poly.length >= 3) {
        const shape = new THREE.Shape();
        state.poly.forEach((pt, i) => {
          if (i === 0) shape.moveTo(pt.x * SCALE, -pt.y * SCALE);
          else shape.lineTo(pt.x * SCALE, -pt.y * SCALE);
        });
        shape.closePath();

        const extGeo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.1, (m.boxH + m.spacerH) * SCALE), bevelEnabled: false });
        extGeo.rotateX(-Math.PI / 2);

        const col = m.fits ? 0x10B981 : 0xEF4444;
        const mesh = new THREE.Mesh(extGeo, new THREE.MeshBasicMaterial({
          color: col, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide
        }));
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(extGeo), new THREE.LineBasicMaterial({ color: col })));
        group3D.add(mesh);
      }

      const cellR = (m.dBase / 2) * SCALE;
      const cellH = m.hBase * SCALE;
      const floors = state.floors === 2 ? 2 : 1;
      const th = computeThermal(m);
      const cellGeo = new THREE.CylinderGeometry(cellR, cellR, cellH, 16);
      const badMat = new THREE.MeshStandardMaterial({ color: 0xEF4444, roughness: 0.35 });
      const plainMat = new THREE.MeshStandardMaterial({ color: m.chemKey === 'lifepo4' ? 0xD97706 : 0x10B981, roughness: 0.35, metalness: 0.12 });
      for (let fl = 0; fl < floors; fl++) {
        const zBot = fl * (m.hBase + 3.0) + 2.0;
        const y = (zBot + m.hBase / 2) * SCALE;
        for (const cell of m.cells) {
          let mat = plainMat;
          if (!cell.ok) mat = badMat;
          else if (heatMap) {
            mat = getCachedCellHeatMat(
              th.evalPoint(cell.cx, cell.cy, zBot + 3, fl, 0.05),
              th.evalPoint(cell.cx, cell.cy, zBot + m.hBase * 0.5, fl, 0.5),
              th.evalPoint(cell.cx, cell.cy, zBot + m.hBase - 3, fl, 0.95),
              th.cellsMinC,
              th.cellsPeakC
            );
          }
          const mesh = new THREE.Mesh(cellGeo, mat);
          mesh.position.set(cell.cx * SCALE, y, cell.cy * SCALE);
          group3D.add(mesh);
        }
      }

      if (state.holders && state.layers.holders && m.cells.length > 0) {
        let minCx = Infinity, maxCx = -Infinity, minCy = Infinity, maxCy = -Infinity;
        for (const cl of m.cells) {
          if (cl.cx < minCx) minCx = cl.cx;
          if (cl.cx > maxCx) maxCx = cl.cx;
          if (cl.cy < minCy) minCy = cl.cy;
          if (cl.cy > maxCy) maxCy = cl.cy;
        }
        const hLen = (maxCx - minCx) + m.dBase + 2;
        const hWid = (maxCy - minCy) + m.dBase + 2;
        const hCx = (minCx + maxCx) / 2;
        const hCy = (minCy + maxCy) / 2;

        const hMat = new THREE.MeshStandardMaterial({ color: 0x1E293B });
        const hGeo = new THREE.BoxGeometry(hLen * SCALE, 0.5, hWid * SCALE);
        const bot = new THREE.Mesh(hGeo, hMat);
        bot.position.set(hCx * SCALE, 0.25, hCy * SCALE);
        const top = new THREE.Mesh(hGeo, hMat);
        top.position.set(hCx * SCALE, m.cellsTopZ * SCALE, hCy * SCALE);
        group3D.add(bot, top);
      }

      if (state.layers.nickel && !m.isAutoFilled) {
        const nMat = new THREE.MeshStandardMaterial({ color: 0xCBD5E1, metalness: 0.85, roughness: 0.25 });
        const stripLen = state.rot ? m.batL * 0.94 : m.batW * 0.94;
        const sGeo = state.rot ? new THREE.BoxGeometry(stripLen * SCALE, 0.08, 0.7) : new THREE.BoxGeometry(0.7, 0.08, stripLen * SCALE);
        const sCount = state.rot ? m.rows : m.cols;
        for (let i = 0; i < sCount; i++) {
          const st = new THREE.Mesh(sGeo, nMat);
          const pos = -((sCount - 1) * m.stepX) / 2 + i * m.stepX;
          if (state.rot) st.position.set(state.batPos.x * SCALE, (m.cellsTopZ + 0.6) * SCALE, (state.batPos.y + pos) * SCALE);
          else st.position.set((state.batPos.x + pos) * SCALE, (m.cellsTopZ + 0.6) * SCALE, state.batPos.y * SCALE);
          group3D.add(st);
        }
      }

      // Отрисовка блоков: переключение между «3D визуализация» (детали, рёбра, разъёмы, наклейки)
      // и «3D инженерный вид» (простые габаритные прямоугольники по точным размерам)
      if (state.layers.elec) {
        const tintHeat = (obj, blk) => {
          if (!heatMap || !_lastThermal || (blk.id !== 'bms' && !blk.isController)) return;
          const tB = blk.id === 'bms' ? _lastThermal.bmsPeakC : _lastThermal.ctrlPeakC;
          const [r, g, b] = heatRgbBoost(tB, _lastThermal.cellsMinC, Math.max(_lastThermal.cellsPeakC, tB));
          const col = new THREE.Color(r, g, b);
          obj.traverse(ch => { if (ch.isMesh && ch.material?.isMeshStandardMaterial && !ch.material.map) {
            ch.material = ch.material.clone(); ch.material.color.lerp(col, 0.82);
            ch.material.roughness = 0.38; ch.material.metalness = 0.25;
            ch.material.emissive = new THREE.Color(0xd9480f);
            ch.material.emissiveIntensity = Math.max(0.15, Math.min(0.55, (tB - 30) / 80));
          }});
        };
        if (state.view3DStyle === 'visual') {
          for (const blk of m.activeBlocks) { const bm = createVisualBlockMesh(blk); tintHeat(bm, blk); group3D.add(bm); }
        } else {
          for (const blk of m.activeBlocks) {
            const fp = getBlockFootprint(blk);
            const bodyGeo = new THREE.BoxGeometry(fp.baseL * SCALE, blk.h * SCALE, fp.baseW * SCALE);
            const bodyMesh = new THREE.Mesh(
              bodyGeo,
              new THREE.MeshStandardMaterial({ color: blk.color, roughness: 0.4, metalness: 0.2 })
            );
            bodyMesh.position.set(blk.x * SCALE, (blk.z + blk.h / 2) * SCALE, blk.y * SCALE);
            bodyMesh.add(new THREE.LineSegments(
              new THREE.EdgesGeometry(bodyGeo),
              new THREE.LineBasicMaterial({ color: 0x94A3B8, transparent: true, opacity: 0.55 })
            ));
            group3D.add(bodyMesh);

            if (fp.extraL > 0 || fp.extraW > 0) {
              const padGeo = new THREE.BoxGeometry(fp.totalL * SCALE, blk.h * SCALE, fp.totalW * SCALE);
              const padMesh = new THREE.Mesh(
                padGeo,
                new THREE.MeshBasicMaterial({
                  color: 0xF59E0B,
                  transparent: true,
                  opacity: 0.10,
                  depthWrite: false
                })
              );
              padMesh.position.set(fp.cx * SCALE, (blk.z + blk.h / 2) * SCALE, fp.cy * SCALE);
              padMesh.add(new THREE.LineSegments(
                new THREE.EdgesGeometry(padGeo),
                new THREE.LineBasicMaterial({ color: 0xF59E0B, transparent: true, opacity: 0.65 })
              ));
              group3D.add(padMesh);
            }
          }
        }
      }

      if (state.layers.wires) {
        const tubeR = Math.max(0.14, (m.wireSpec.odMm / 2) * SCALE);
        const startX = (state.batPos.x + m.batL / 2) * SCALE;
        const wy = (m.hBase * 0.7) * SCALE;

        const ctrlTargets = [state.blocks.ctrl1, state.blocks.ctrl2].filter(c => c && c.enabled);
        if (ctrlTargets.length === 0) ctrlTargets.push(null);

        ctrlTargets.forEach((targetBlk, cIdx) => {
          const fp = targetBlk ? getBlockFootprint(targetBlk) : null;
          const endX = fp ? (fp.minX + 12) * SCALE : (startX + 6);
          const endY = targetBlk ? (targetBlk.z + targetBlk.h * 0.45) * SCALE : (m.hBase * 0.5) * SCALE;
          const endZ = targetBlk ? targetBlk.y * SCALE : 0;
          const baseOffset = cIdx === 0 ? -12 : 12;

          [-14, 14].forEach((oz, idx) => {
            const curve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(startX, wy, (state.batPos.y + baseOffset + oz) * SCALE),
              new THREE.Vector3((startX + endX) / 2, Math.max(wy, endY) + 1.2, (state.batPos.y + baseOffset + oz * 0.5) * SCALE),
              new THREE.Vector3(endX, endY, endZ + (idx === 0 ? -1.4 : 1.4))
            ]);
            group3D.add(new THREE.Mesh(
              new THREE.TubeGeometry(curve, 14, tubeR, 10, false),
              new THREE.MeshStandardMaterial({ color: idx === 0 ? 0xEF4444 : 0x1E293B, roughness: 0.45 })
            ));
          });
        });
      }
      } catch (e) {
        console.error('draw3D error:', e);
        const st = document.querySelector('.thermal-stats');
        if (st) st.textContent = 'ERR: ' + (e && e.message ? e.message : String(e));
      }
      invalidate();
    };
export { wrap3D, camera, renderer, controls };
export function invalidate() {
  const w = wrap3D.clientWidth;
  const h = wrap3D.clientHeight;
  if (w < 2 || h < 2) return;
  const size = renderer.getSize(new THREE.Vector2());
  if (size.x !== w || size.y !== h) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  renderer.render(scene, camera);
}
