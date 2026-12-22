// @ts-nocheck
// Port of the v6 sizing and electrical formulas.
    const PRESETS = {
      eve50pl:  { name: "EVE 50PL",      size: "21700", chem: "liion",   mah: 5000, ampNom: 50, ampPeak: 80, dcir: 10, weight: 70,  price: 450 },
      eve40PL:  { name: "EVE 40PL",      size: "21700", chem: "liion",   mah: 4000, ampNom: 60, ampPeak: 90, dcir: 8,  weight: 67,  price: 480 },
      p45b:     { name: "Molicel P45B",  size: "21700", chem: "liion",   mah: 4500, ampNom: 45, ampPeak: 60, dcir: 11, weight: 70,  price: 520 },
      "50s":    { name: "Samsung 50S",   size: "21700", chem: "liion",   mah: 5000, ampNom: 25, ampPeak: 45, dcir: 18, weight: 72,  price: 420 },
      vtc6:     { name: "Sony VTC6",     size: "18650", chem: "liion",   mah: 3000, ampNom: 20, ampPeak: 30, dcir: 16, weight: 48,  price: 380 },
      lfp32700: { name: "LiFePO4 32700", size: "32700", chem: "lifepo4", mah: 6000, ampNom: 30, ampPeak: 50, dcir: 12, weight: 145, price: 320 }
    };

    // База 12 контроллеров с конструктивными параметрами для 3D визуализации и инженерных расчётов
    const CONTROLLER_PRESETS = {
      flipsky_fseSC_75300: {
        id: 'flipsky_fseSC_75300', family: 'flipsky', name: 'Flipsky FSESC 75300',
        spec: '14–84 В (3–20S), 300 А при 50 В / 200 А при 75 В, пик 350 А',
        l: 297, w: 115, h: 45, padL: 0, padW: 0, terminals: '8 AWG',
        note: '8 AWG, IP67. Габариты в сборе с трубками и конденсаторами.'
      },
      fardriver_72680: {
        id: 'fardriver_72680', family: 'fardriver',
        name: 'Fardriver ND72680 (NS30/рад.)', spec: '72V 680A NS30 M6',
        l: 189, w: 121, h: 65, bodyL: 177, bodyW: 106, finH: 22,
        padL: 30, padW: 5, terminals: 'M6',
        note: 'Ушки NS30 + рёбра 22 мм, клеммы М6'
      },
      fardriver_72450: {
        id: 'fardriver_72450', family: 'fardriver',
        name: 'Fardriver ND72450 (NS30 ребрист.)', spec: '72V 450A NS30 M6',
        l: 189, w: 121, h: 63.5, bodyL: 177, bodyW: 106, finH: 19.5,
        padL: 25, padW: 5, terminals: 'M6',
        note: 'Ушки NS30 + радиатор, клеммы М6'
      },
      fardriver_72300: {
        id: 'fardriver_72300', family: 'fardriver',
        name: 'Fardriver ND72300 (18-FET)', spec: '72V 300A 18-FET M4',
        l: 189, w: 121, h: 65, bodyL: 177, bodyW: 106, finH: 16,
        padL: 25, padW: 5, terminals: 'M4',
        note: 'Полноразмерный корпус + ушки, клеммы М4'
      },
      fardriver_72260: {
        id: 'fardriver_72260', family: 'fardriver',
        name: 'Fardriver ND72260 (S12 контур)', spec: '72V 260A S12 M4',
        l: 179.9, w: 117.9, h: 65.2, bodyL: 174, bodyW: 102, finH: 14,
        padL: 25, padW: 5, terminals: 'M4',
        note: 'Внешний контур S12 + крышка клемм М4'
      },
      flipsky_75200_pro_v2: {
        id: 'flipsky_75200_pro_v2', family: 'flipsky',
        name: 'VESC Flipsky 75200 Pro V2', spec: '84V 200A Dual Heatsink',
        l: 130, w: 68, h: 41,
        padL: 30, padW: 0, terminals: 'wires',
        note: 'Алюм. корпус с рёбрами + изгиб 8 AWG'
      },
      flipsky_75200_pro: {
        id: 'flipsky_75200_pro', family: 'flipsky',
        name: 'VESC Flipsky 75200 Pro', spec: '75V 200A Dual COMM',
        l: 130, w: 67.7, h: 40.1,
        padL: 30, padW: 0, terminals: 'wires',
        note: 'Алюм. корпус + 8 AWG и два порта JST'
      },
      flipsky_75200: {
        id: 'flipsky_75200', family: 'flipsky',
        name: 'VESC Flipsky 75200', spec: '75V 200A Alu Case',
        l: 130, w: 67.7, h: 40.1,
        padL: 30, padW: 0, terminals: 'wires',
        note: 'Алюм. корпус + провода 8 AWG'
      },
      flipsky_75100_pro_v2: {
        id: 'flipsky_75100_pro_v2', family: 'flipsky',
        name: 'VESC Flipsky 75100 Pro V2', spec: '75V 100A Alu PCB Pro',
        l: 103, w: 58, h: 27.7,
        padL: 25, padW: 0, terminals: 'wires',
        note: 'Alu PCB + провода 10 AWG'
      },
      flipsky_75100: {
        id: 'flipsky_75100', family: 'flipsky',
        name: 'VESC Flipsky 75100 (V2 Alu)', spec: '75V 100A Alu PCB',
        l: 103, w: 58, h: 24,
        padL: 20, padW: 0, terminals: 'wires',
        note: 'Alu PCB V2 + порты/USB'
      },
      ubox_85_240: {
        id: 'ubox_85_240', family: 'ubox',
        name: 'VESC Spintend Ubox 85/240', spec: '85V 240A Cap Top',
        l: 122, w: 70, h: 34, hasCaps: true,
        padL: 30, padW: 0, terminals: 'xt90',
        note: 'Вкл. конденсаторы сверху + XT90 и пули'
      },
      ubox_85_150: {
        id: 'ubox_85_150', family: 'ubox',
        name: 'VESC Spintend Ubox 85/150 (с рад.)', spec: '85V 150A Alum + Rad',
        l: 102, w: 57, h: 31, heatsinkH: 10,
        padL: 25, padW: 0, terminals: 'xt90',
        note: 'Корпус 21 мм + радиатор 10 мм + XT90'
      },
      ubox_100_100: {
        id: 'ubox_100_100', family: 'ubox',
        name: 'VESC Spintend Ubox 100/100 (с рад.)', spec: '100V 100A Lite + Rad',
        l: 75, w: 58, h: 37, heatsinkH: 15,
        padL: 20, padW: 0, terminals: 'xt90',
        note: 'Lite 22 мм + радиатор 15 мм + XT90'
      },
      custom: {
        id: 'custom', family: 'custom',
        name: 'Свой контроллер (вручную)', spec: 'Custom Controller',
        l: 180, w: 120, h: 60,
        padL: 0, padW: 0, terminals: 'wires',
        note: 'Ручной ввод L × W × H'
      }
    };

    const AWG_LIST = [22, 20, 18, 16, 14, 12, 10, 8, 6, 4, 2];
    const AWG_SPECS = {
      22: { awg: 22, mm2: 0.33, odMm: 1.7,  maxContA: 7,   maxPeakA: 15,  rPerM: 52.9 },
      20: { awg: 20, mm2: 0.52, odMm: 1.9,  maxContA: 11,  maxPeakA: 22,  rPerM: 33.3 },
      18: { awg: 18, mm2: 0.82, odMm: 2.2,  maxContA: 16,  maxPeakA: 32,  rPerM: 21.0 },
      16: { awg: 16, mm2: 1.31, odMm: 2.6,  maxContA: 22,  maxPeakA: 45,  rPerM: 13.2 },
      14: { awg: 14, mm2: 2.08, odMm: 3.1,  maxContA: 32,  maxPeakA: 65,  rPerM: 8.29 },
      12: { awg: 12, mm2: 3.31, odMm: 3.8,  maxContA: 45,  maxPeakA: 90,  rPerM: 5.21 },
      10: { awg: 10, mm2: 5.26, odMm: 4.6,  maxContA: 65,  maxPeakA: 130, rPerM: 3.28 },
      8:  { awg: 8,  mm2: 8.37, odMm: 5.8,  maxContA: 95,  maxPeakA: 190, rPerM: 2.06 },
      6:  { awg: 6,  mm2: 13.3, odMm: 7.4,  maxContA: 135, maxPeakA: 270, rPerM: 1.30 },
      4:  { awg: 4,  mm2: 21.2, odMm: 9.2,  maxContA: 185, maxPeakA: 380, rPerM: 0.815 },
      2:  { awg: 2,  mm2: 33.6, odMm: 11.4, maxContA: 250, maxPeakA: 520, rPerM: 0.513 }
    };

    const DIMS = {
      "21700": { d: 21.25, h: 70.0, weightG: 70 },
      "18650": { d: 18.4,  h: 65.0, weightG: 48 },
      "32700": { d: 32.2,  h: 70.0, weightG: 145 }
    };

    const CHEM = {
      liion:   { min: 3.0, nom: 3.6, max: 4.2 },
      lifepo4: { min: 2.5, nom: 3.2, max: 3.65 }
    };

    const SHAPE_META = {
      rect:   { title: "Прямоугольник", params: false },
      trap:   { title: "Трапеция", params: true, l1: "Ширина спереди (мм)", v1: 140, l2: "Длина сужения (мм)", v2: 180 },
      circle: { title: "Круг / тубус", params: true, l1: "Диаметр (мм)", v1: 220, l2: "Сегментов", v2: 24 },
      tri:    { title: "Треугольник рамы", params: true, l1: "Основание (мм)", v1: 420, l2: "Высота (мм)", v2: 240 },
      notch:  { title: "Вырез спереди", params: true, l1: "Ширина выреза (мм)", v1: 80, l2: "Глубина выреза (мм)", v2: 65 },
      lshape: { title: "Г-образная дека", params: true, l1: "Узкая ширина (мм)", v1: 130, l2: "Длина узкой части (мм)", v2: 200 }
    };

    const DECK_PRESETS = {
      m4_2019: {
        name: "Kugoo M4 / M4 Pro (2018–2019)",
        shape: "rect", l: 505, w: 115, h: 61,
        ctrls: 1, ctrlPreset: "flipsky_75100",
        note: "Прямоугольный тоннель (чистое окно АКБ ~410×115×61 мм). Без проставки 18650 и 21700 ложатся только горизонтально (макс. 13S8P 18650 лёжа или 13S4P 21700)."
      },
      m4_pro_2020: {
        name: "Kugoo M4 Pro 2020+ / M4 Pro Max",
        shape: "rect", l: 515, w: 114, h: 60,
        ctrls: 1, ctrlPreset: "flipsky_75100",
        note: "Наружная дека шире за счёт LED-накладок, но внутренний канал остался 114 мм (под АКБ 420×114×60 мм). Штатно стоит 13S4P 21700."
      },
      max_speed_13: {
        name: "Kugoo Max Speed 13Ah",
        shape: "rect", l: 450, w: 134, h: 75,
        ctrls: 1, ctrlPreset: "flipsky_75100",
        note: "Глубокий короб 450×134×75 мм (под АКБ ~345×134×75 мм). Влезает 13S8P 18650 вертикально (27–29Ah) или 13S6P 21700 впритык."
      },
      max_speed_11: {
        name: "Kugoo Max Speed 11Ah",
        shape: "rect", l: 400, w: 134, h: 75,
        ctrls: 1, ctrlPreset: "flipsky_75100",
        note: "Укороченная версия (-60 мм по длине). Высота 75 мм позволяет ставить 18650 вертикально."
      },
      m5_pro: {
        name: "Kugoo M5 / Kirin M5 Pro",
        shape: "rect", l: 440, w: 142, h: 74,
        ctrls: 1, ctrlPreset: "flipsky_75200",
        note: "Боковой обвес съедает >110 мм от наружной ширины. Под АКБ ~330×142×74 мм (макс. 13S8P–9P 18650 вертикально, до 31.5Ah)."
      },
      g_booster: {
        name: "Kugoo G-Booster (2 мотора)",
        shape: "rect", l: 450, w: 150, h: 72,
        ctrls: 2, ctrlPreset: "flipsky_75100_pro_v2",
        note: "Полые крылья (260 мм) не входят в отсек. Два контроллера и гидролинии съедают 110–140 мм длины; под АКБ 300–340×150×72 мм (13S9P 18650)."
      },
      g1_zero10x: {
        name: "Kugoo Kirin G1 / Zero 10X",
        shape: "rect", l: 475, w: 135, h: 60,
        ctrls: 2, ctrlPreset: "flipsky_75100_pro_v2",
        note: "Низкий профиль 60 мм (под АКБ ~360×135×60 мм между 2 контроллерами). Без проставки только горизонтальная укладка (14S7P–16S7P 18650); для 21700 стоя нужна проставка +12–20 мм."
      },
      g2_pro: {
        name: "KuKirin G2 Pro (2022–2024)",
        shape: "rect", l: 490, w: 126, h: 54,
        ctrls: 1, ctrlPreset: "flipsky_75100",
        note: "Низкий канал 54 мм (под АКБ 400×126×54 мм) — вертикальные банки не встают, максимум 13S6P–7P 18650 в 3 слоя лёжа."
      },
      g2_2025: {
        name: "KuKirin G2 2025 (без упоров)",
        shape: "rect", l: 450, w: 150, h: 75,
        ctrls: 1, ctrlPreset: "flipsky_75100",
        note: "После срезки приварных ограничителей открывается глубокий отсек 350×150×75 мм под вертикальную АКБ до 52V ~30Ah."
      },
      g2_max: {
        name: "KuKirin G2 Max (1000W)",
        shape: "rect", l: 445, w: 148, h: 74,
        ctrls: 1, ctrlPreset: "flipsky_75200",
        note: "Глубокий отсек под 1 контроллер (под АКБ ~330×148×74 мм). Влезает 13S9P 18650 (48V 31.5Ah) или 14S8P 18650 (52V 28Ah)."
      },
      g2_master: {
        name: "KuKirin G2 Master (2×1000W)",
        shape: "rect", l: 470, w: 148, h: 74,
        ctrls: 2, ctrlPreset: "flipsky_75100_pro_v2",
        note: "Два контроллера и жгуты плотно занимают торец; под АКБ остаётся ~310–330×148×74 мм (14S8P или 16S7P 18650)."
      },
      g3: {
        name: "KuKirin G3 (1200W)",
        shape: "rect", l: 405, w: 140, h: 72,
        ctrls: 1, ctrlPreset: "flipsky_75200",
        note: "Цельная рама со скруглением к гусю; чистое место под АКБ ~290–310×135×72 мм (перепаковка 14S7P 18650 до 24.5Ah)."
      },
      g3_pro_case: {
        name: "KuKirin G3 Pro — съёмный кейс",
        shape: "rect", l: 335, w: 168, h: 75,
        ctrls: 0,
        note: "Чистое пространство внутри штатного быстросъёмного кейса (контроллеры в отдельном отсеке). Макс. 14S9P 18650 (31.5Ah)."
      },
      g3_pro_full: {
        name: "KuKirin G3 Pro — вся дека",
        shape: "rect", l: 475, w: 172, h: 76,
        ctrls: 2, ctrlPreset: "flipsky_75200",
        note: "Полная внутренняя полость деки вместе с секцией под два контроллера 2×1200W."
      },
      g4: {
        name: "KuKirin G4 (2000W)",
        shape: "rect", l: 470, w: 150, h: 74,
        ctrls: 1, ctrlPreset: "flipsky_75200_pro_v2",
        note: "Прямоугольный короб с крупным контроллером 2000W (под АКБ ~340×150×74 мм). Влезает 16S8P 18650 (60V 28Ah) или 20S6P 18650 (72V)."
      },
      g4_max_case: {
        name: "KuKirin G4 Max — съёмный кейс",
        shape: "rect", l: 375, w: 178, h: 80,
        ctrls: 0,
        note: "Внутренний объём съёмного пенала (2 контроллера вынесены в отдельную секцию). Влезает 16S11P 18650 или 16S7P 21700."
      },
      g4_max_full: {
        name: "KuKirin G4 Max — вся дека",
        shape: "rect", l: 540, w: 195, h: 85,
        ctrls: 2, ctrlPreset: "flipsky_75200_pro_v2",
        note: "Полный внутренний объём деки без съёмного пенала (до 16S8P 21700 40Ah или 20S6P–7P 21700)."
      },
      s3: {
        name: "Kugoo S3 / S3 Pro (тоннель деки)",
        shape: "rect", l: 385, w: 75, h: 43,
        ctrls: 0,
        note: "Центральный канал между рёбрами жёсткости (контроллер в рулевой стойке). Влезает 10S3P (36V) или 13S3P 18650 (48V 10.5Ah) в 2 слоя лёжа."
      },
      hx_tube: {
        name: "Kugoo HX / X7 (тубус в стойке)",
        shape: "circle", l: 47, w: 47, h: 380, p1: 47, p2: 24,
        ctrls: 0,
        note: "Внутренний диаметр съёмного картриджа Ø47 мм × 380 мм (высота в 3D = длина тубуса). Помещается ровно 4 банки 18650 в сечении (10S2P = 5 этажей)."
      },
      hx_pro_tube: {
        name: "Kugoo HX Pro / X8 (тубус в стойке)",
        shape: "circle", l: 56, w: 56, h: 520, p1: 56, p2: 24,
        ctrls: 0,
        note: "Увеличенный тубус в рулевой колонке (~Ø56×520 мм под 40 банок 18650 в схеме 10S4P, до 14Ah)."
      },
      c1: {
        name: "Kugoo C1 / C1 Pro",
        shape: "rect", l: 370, w: 145, h: 48,
        ctrls: 1, ctrlPreset: "flipsky_75100",
        note: "Плоская дека (под АКБ ~270×145×48 мм). Без проставки потолок 13S4P–5P 18650; с проставкой +25 мм встаёт 13S8P–9P стоя."
      },
      v1: {
        name: "Kugoo V1 / V1 Pro (отсек рамы)",
        shape: "rect", l: 310, w: 80, h: 75,
        ctrls: 1, ctrlPreset: "flipsky_75100",
        note: "Тесный отсек в нижней трубе рамы (под АКБ ~215×80×75 мм, макс. 13S3P–4P 18650 без холдеров)."
      },
      v3_pro: {
        name: "Kugoo Kirin V3 Pro («Колхозник» кейс)",
        shape: "rect", l: 415, w: 122, h: 80,
        ctrls: 0,
        note: "Внутренний объём съёмного кейса рамы (контроллер вынесен в отдельный бокс). Свободно входит 16S8P 18650 (28Ah) или 16S6P 21700 (30Ah)."
      }
    };

    const state = {
      presetName: "EVE 50PL",
      s: 20,
      p: 7,
      holders: true,
      packType: "grid",
      rot: false,
      floors: 1,
      autoFillPoly: true,
      avoidBlocks: true,
      view3DStyle: "visual", // "visual" (3D визуализация с деталями/наклейками/разъёмами) | "engineering" (простые габаритные боксы)
      stepPhase: 0,
      customPol: {},
      snapshots: [],
      batPos: { x: -35, y: 0 },
      shapeType: "rect",
      poly: [
        { x: -255, y: -110 },
        { x:  255, y: -110 },
        { x:  255, y:  110 },
        { x: -255, y:  110 }
      ],
      layers: { box: true, holders: true, nickel: true, wires: true, elec: true },
      blocks: {
        ctrl1: {
          id: "ctrl1",
          short: "К1",
          title: "Контроллер 1",
          isController: true,
          enabled: true,
          preset: "fardriver_72680",
          useWirePad: true,
          rotDeg: 180, // 0, 90, 180, 270 (180° — клеммы смотрят влево в сторону АКБ)
          l: 189, w: 121, h: 65,
          padL: 30, padW: 5,
          x: 155, y: 0, z: 0,
          color: 0x475569,
          cssColor: "#64748B"
        },
        ctrl2: {
          id: "ctrl2",
          short: "К2",
          title: "Контроллер 2",
          isController: true,
          enabled: false,
          preset: "flipsky_75200_pro_v2",
          useWirePad: true,
          rotDeg: 180,
          l: 130, w: 68, h: 41,
          padL: 30, padW: 0,
          x: 155, y: 65, z: 0,
          color: 0x3B82F6,
          cssColor: "#3B82F6"
        },
        bms: {
          id: "bms",
          short: "BMS",
          title: "BMS плата",
          isController: false,
          enabled: true,
          preset: "custom",
          useWirePad: false,
          rotDeg: 0,
          l: 140, w: 80, h: 18,
          padL: 0, padW: 0,
          x: -35, y: 0, z: 74,
          color: 0xD97706,
          cssColor: "#F59E0B"
        },
        dcdc: {
          id: "dcdc",
          short: "DC",
          title: "DC-DC 12V",
          isController: false,
          enabled: true,
          preset: "custom",
          useWirePad: false,
          rotDeg: 180,
          l: 75, w: 45, h: 25,
          padL: 0, padW: 0,
          x: 160, y: -82, z: 0,
          color: 0x8B5CF6,
          cssColor: "#A78BFA"
        }
      }
    };

    function getBlockFootprint(blk) {
      if (blk.preset === "flipsky_fseSC_75300") blk = { ...blk, l: 297, w: 115, h: 45, useWirePad: false };
      const deg = ((Number(blk.rotDeg) || 0) % 360 + 360) % 360;
      const isSwapped = (deg === 90 || deg === 270);
      const baseL = isSwapped ? blk.w : blk.l;
      const baseW = isSwapped ? blk.l : blk.w;

      // Припуск проводов в локальной системе контроллера направлен в +X (силовые) и -X (сигналы)
      const clearPower = (blk.isController && blk.useWirePad) ? (blk.padL || 28) : 0;
      const clearSignal = (blk.isController && blk.useWirePad) ? Math.round((blk.padL || 28) * 0.5) : 0;
      const sidePad = (blk.isController && blk.useWirePad) ? (blk.padW || 0) : 0;

      let minX = blk.x - baseL / 2;
      let maxX = blk.x + baseL / 2;
      let minY = blk.y - baseW / 2;
      let maxY = blk.y + baseW / 2;

      if (deg === 0) {
        maxX += clearPower;
        minX -= clearSignal;
        minY -= sidePad / 2;
        maxY += sidePad / 2;
      } else if (deg === 180) {
        minX -= clearPower;
        maxX += clearSignal;
        minY -= sidePad / 2;
        maxY += sidePad / 2;
      } else if (deg === 90) {
        // В Three.js rotation.y = +90° поворачивает локальную ось +X в сторону -Z (в координатах деки это -Y)
        minY -= clearPower;
        maxY += clearSignal;
        minX -= sidePad / 2;
        maxX += sidePad / 2;
      } else if (deg === 270) {
        maxY += clearPower;
        minY -= clearSignal;
        minX -= sidePad / 2;
        maxX += sidePad / 2;
      }

      const totalL = maxX - minX;
      const totalW = maxY - minY;
      const extraL = totalL - baseL;
      const extraW = totalW - baseW;

      return {
        deg, isSwapped, baseL, baseW, extraL, extraW, totalL, totalW,
        cx: (minX + maxX) / 2,
        cy: (minY + maxY) / 2,
        minX, maxX, minY, maxY,
        zMin: blk.z,
        zMax: blk.z + blk.h
      };
    }

    function circleIntersectsRect(cx, cy, r, rect) {
      const closestX = Math.max(rect.minX, Math.min(cx, rect.maxX));
      const closestY = Math.max(rect.minY, Math.min(cy, rect.maxY));
      const dx = cx - closestX;
      const dy = cy - closestY;
      return (dx * dx + dy * dy) < (r * r - 0.1);
    }

    function rectsOverlap2D(a, b) {
      return a.minX < b.maxX - 0.5 && a.maxX > b.minX + 0.5 &&
             a.minY < b.maxY - 0.5 && a.maxY > b.minY + 0.5;
    }

    function rangesOverlap1D(a0, a1, b0, b1) {
      return a0 < b1 - 0.5 && a1 > b0 + 0.5;
    }

    function pointInPoly(px, py, poly) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x, yi = poly[i].y;
        const xj = poly[j].x, yj = poly[j].y;
        const intersect = ((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-9) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    }

    function distToSegment(px, py, x1, y1, x2, y2) {
      const dx = x2 - x1, dy = y2 - y1;
      const len2 = dx * dx + dy * dy;
      let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    }

    function circleInsidePoly(cx, cy, r, poly) {
      if (!Array.isArray(poly) || poly.length < 3) return false;
      if (!pointInPoly(cx, cy, poly)) return false;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        if (distToSegment(cx, cy, a.x, a.y, b.x, b.y) < r - 0.15) return false;
      }
      return true;
    }

    function getPolyBounds(poly) {
      if (!Array.isArray(poly) || poly.length === 0) {
        return { minX: -100, maxX: 100, minY: -50, maxY: 50, l: 200, w: 100 };
      }
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const pt of poly) {
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
      }
      return { minX, maxX, minY, maxY, l: Math.round(maxX - minX), w: Math.round(maxY - minY) };
    }

    function getPolarity(c, r, mode) {
      const key = `${c}_${r}`;
      if (state.customPol[key]) return state.customPol[key];
      if (mode === "zigzag") {
        return (Math.floor(c / 2) + r) % 2 === 0 ? "+" : "-";
      }
      if (mode === "meander") {
        const idx = r % 2 === 0 ? c : (1000 - c);
        return idx % 2 === 0 ? "+" : "-";
      }
      return (c + r) % 2 === 0 ? "+" : "-";
    }

    function scanMaxPolyCells(poly, stepX, stepY, packType, cellCheckR, obstacleRects, anchorPos) {
      const b = getPolyBounds(poly);
      const phases = [{ ox: anchorPos.x % stepX, oy: anchorPos.y % stepY }];
      const steps = 5;
      for (let ix = 0; ix < steps; ix++) {
        for (let iy = 0; iy < steps; iy++) {
          phases.push({ ox: (ix / steps) * stepX, oy: (iy / steps) * stepY });
        }
      }

      let bestSpots = [];
      for (const ph of phases) {
        const spots = [];
        const startR = Math.floor((b.minY - stepY) / stepY);
        const endR = Math.ceil((b.maxY + stepY) / stepY);
        const startC = Math.floor((b.minX - stepX) / stepX);
        const endC = Math.ceil((b.maxX + stepX) / stepX);

        for (let rIdx = startR; rIdx <= endR; rIdx++) {
          const cy = ph.oy + rIdx * stepY;
          const rowShift = (packType === "hex" && Math.abs(rIdx) % 2 === 1) ? 0.5 * stepX : 0;
          for (let cIdx = startC; cIdx <= endC; cIdx++) {
            const cx = ph.ox + cIdx * stepX + rowShift;
            if (!circleInsidePoly(cx, cy, cellCheckR, poly)) continue;
            let hitObs = false;
            for (const obs of obstacleRects) {
              if (circleIntersectsRect(cx, cy, cellCheckR, obs)) {
                hitObs = true;
                break;
              }
            }
            if (!hitObs) {
              spots.push({ cx, cy, cIdx, rIdx });
            }
          }
        }
        if (spots.length > bestSpots.length) {
          bestSpots = spots;
        }
      }
      return bestSpots;
    }

    function recommendPowerAwg(iNom, iPeak) {
      for (const awg of AWG_LIST) {
        const spec = AWG_SPECS[awg];
        if (spec.maxContA >= iNom && spec.maxPeakA >= iPeak * 0.8) {
          return { awg, spec, parallelNote: null };
        }
      }
      const top = AWG_SPECS[2];
      const parallelNote = iNom > 360 ? "AWG 2 или спарка 2×AWG 4" : "AWG 2 или спарка 2×AWG 6";
      return { awg: 2, spec: top, parallelNote };
    }

    function getCalc() {
      const size = document.getElementById('inp-size').value || "21700";
      const chemKey = document.getElementById('inp-chem').value || "liion";
      const mah = Math.max(1, +document.getElementById('inp-mah').value || 5000);
      const dcir = Math.max(0, +document.getElementById('inp-dcir').value || 10);
      const ampNomCell = Math.max(0.1, +document.getElementById('inp-amp-nom').value || 50);
      const ampPeakCell = Math.max(ampNomCell, +document.getElementById('inp-amp-peak').value || 80);
      const weightG = Math.max(1, +document.getElementById('inp-weight').value || 70);
      const priceRub = Math.max(0, +document.getElementById('inp-price').value || 450);

      const boxL = Math.max(10, +document.getElementById('box-l').value || 510);
      const boxW = Math.max(10, +document.getElementById('box-w').value || 220);
      const boxH = Math.max(10, +document.getElementById('box-h').value || 80);
      const spacerH = Math.max(0, +document.getElementById('inp-spacer').value || 0);
      const polMode = document.getElementById('inp-pol-mode').value || "alt";
      const busMode = document.getElementById('inp-bus-mode').value || "auto";
      const powerAwg = +(document.getElementById('inp-awg-power')?.value || 8);
      const balAwg = +(document.getElementById('inp-awg-bal')?.value || 22);

      const s = Math.max(1, Math.min(60, Number(state.s) || 20));
      const p = Math.max(1, Math.min(30, Number(state.p) || 7));
      const floors = state.floors === 2 ? 2 : 1;
      const holders = !!state.holders;
      const packType = state.packType === "hex" ? "hex" : "grid";

      const dim = DIMS[size] || DIMS["21700"];
      const dBase = dim.d;
      const hBase = dim.h;

      const stepX = dBase + (holders ? 1.2 : 0.2);
      const stepY = packType === "grid" ? stepX : stepX * 0.8660254;
      const pad = holders ? 1.5 : 0.8;

      const sFloor = floors === 2 ? Math.ceil(s / 2) : s;
      const cols = state.rot ? p : sFloor;
      const rows = state.rot ? sFloor : p;

      const layerGap = 3.0;
      const capH = holders ? 4.5 : 3.0;
      const cellsTopZ = 2 + floors * hBase + (floors - 1) * layerGap;
      const batH = Math.round(floors * hBase + (floors - 1) * layerGap + capH);

      const lEff = Math.max(0, boxL - 3.0);
      const wEff = Math.max(0, boxW - 3.0);
      const hEff = Math.max(0, boxH + spacerH - 3.0);

      const activeBlocks = Object.values(state.blocks).filter(b => b.enabled);
      const obstacleRects = [];
      if (state.avoidBlocks) {
        for (const blk of activeBlocks) {
          const fp = getBlockFootprint(blk);
          if (rangesOverlap1D(fp.zMin, fp.zMax, 2, cellsTopZ)) {
            obstacleRects.push(fp);
          }
        }
      }

      const startX = -((cols - 1) * stepX) / 2;
      const startY = -((rows - 1) * stepY) / 2;
      const cellCheckR = (dBase + (holders ? 1.2 : 0.2)) / 2;

      const rigidCells = [];
      let rigidFitCount = 0;

      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const rowShift = (packType === "hex" && r % 2 === 1) ? 0.5 * stepX : 0;
          const cx = state.batPos.x + startX + c * stepX + rowShift;
          const cy = state.batPos.y + startY + r * stepY;
          let ok = circleInsidePoly(cx, cy, cellCheckR, state.poly);
          if (ok && obstacleRects.length > 0) {
            for (const obs of obstacleRects) {
              if (circleIntersectsRect(cx, cy, cellCheckR, obs)) {
                ok = false;
                break;
              }
            }
          }
          const pol = getPolarity(c, r, polMode);
          rigidCells.push({ c, r, cx, cy, ok, pol });
          if (ok) rigidFitCount++;
        }
      }

      const total = s * p;
      const maxSpotsPerFloor = scanMaxPolyCells(state.poly, stepX, stepY, packType, cellCheckR, obstacleRects, state.batPos);
      const maxPolyCapacity = maxSpotsPerFloor.length * floors;

      let cells = rigidCells;
      let fitCount = rigidFitCount;
      let isAutoFilled = false;

      if (state.autoFillPoly && rigidFitCount < cols * rows) {
        isAutoFilled = true;
        const sortedSpots = [...maxSpotsPerFloor].sort((a, b) => {
          const da = Math.hypot(a.cx - state.batPos.x, a.cy - state.batPos.y);
          const db = Math.hypot(b.cx - state.batPos.x, b.cy - state.batPos.y);
          return da - db;
        });
        const limitPerFloor = Math.ceil(total / floors);
        const chosen = sortedSpots.slice(0, limitPerFloor);
        const minC = chosen.reduce((acc, v) => Math.min(acc, v.cIdx), 0);
        const minR = chosen.reduce((acc, v) => Math.min(acc, v.rIdx), 0);

        cells = chosen.map((sp) => {
          const cNorm = sp.cIdx - minC;
          const rNorm = sp.rIdx - minR;
          return {
            c: cNorm,
            r: rNorm,
            cx: sp.cx,
            cy: sp.cy,
            ok: true,
            pol: getPolarity(cNorm, rNorm, polMode)
          };
        });
        fitCount = cells.length;
      }

      let batL = Math.round((cols - 1) * stepX + dBase + (packType === "hex" && rows > 1 ? 0.5 * stepX : 0) + 2 * pad);
      let batW = Math.round((rows - 1) * stepY + dBase + 2 * pad);
      if (isAutoFilled && cells.length > 0) {
        let minCx = Infinity, maxCx = -Infinity, minCy = Infinity, maxCy = -Infinity;
        for (const cl of cells) {
          if (cl.cx < minCx) minCx = cl.cx;
          if (cl.cx > maxCx) maxCx = cl.cx;
          if (cl.cy < minCy) minCy = cl.cy;
          if (cl.cy > maxCy) maxCy = cl.cy;
        }
        batL = Math.round((maxCx - minCx) + dBase + 2 * pad);
        batW = Math.round((maxCy - minCy) + dBase + 2 * pad);
      }

      const blockIssues = [];
      let maxAssemblyH = batH;

      for (let i = 0; i < activeBlocks.length; i++) {
        const blk = activeBlocks[i];
        const fp = getBlockFootprint(blk);
        if (fp.zMax > maxAssemblyH) maxAssemblyH = Math.round(fp.zMax);

        if (fp.zMin < 0 || fp.zMax > hEff) {
          blockIssues.push(`${blk.title}: высота Z=${Math.round(fp.zMax)} мм превышает отсек (${Math.round(hEff)} мм).`);
        }

        const corners = [
          { x: fp.minX, y: fp.minY },
          { x: fp.maxX, y: fp.minY },
          { x: fp.maxX, y: fp.maxY },
          { x: fp.minX, y: fp.maxY }
        ];
        const outOfPoly = corners.some(pt => !pointInPoly(pt.x, pt.y, state.poly));
        if (outOfPoly) {
          blockIssues.push(`${blk.title}: выходит за границы контура деки.`);
        }

        for (let j = i + 1; j < activeBlocks.length; j++) {
          const blk2 = activeBlocks[j];
          const fp2 = getBlockFootprint(blk2);
          if (rectsOverlap2D(fp, fp2) && rangesOverlap1D(fp.zMin, fp.zMax, fp2.zMin, fp2.zMax)) {
            blockIssues.push(`Пересечение блоков: ${blk.title} и ${blk2.title}.`);
          }
        }
      }

      const realFit = Math.min(total, fitCount * floors);
      const heightOk = maxAssemblyH <= hEff;
      const fits = (realFit === total) && heightOk && blockIssues.length === 0;

      let cSpec = CHEM[chemKey] || CHEM.liion;
      if (chemKey === "custom") {
        cSpec = {
          min: +document.getElementById('inp-vmin').value || 3.0,
          nom: +document.getElementById('inp-vnom').value || 3.6,
          max: +document.getElementById('inp-vmax').value || 4.2
        };
      }

      const vMin = +(s * cSpec.min).toFixed(1);
      const vNom = +(s * cSpec.nom).toFixed(1);
      const vMax = +(s * cSpec.max).toFixed(1);

      const ah = +((p * mah) / 1000).toFixed(1);
      const wh = Math.round(ah * vNom);

      const iNom = Math.round(p * ampNomCell);
      const iPeak = Math.round(p * ampPeakCell);
      const kwNom = +((vNom * iNom) / 1000).toFixed(1);

      const wireSpec = AWG_SPECS[powerAwg] || AWG_SPECS[8];
      const wireRec = recommendPowerAwg(iNom, iPeak);
      const rWireMohm = +(wireSpec.rPerM * 0.6).toFixed(2);
      const rPack = (s * dcir) / p;
      const rLoop = +(3.5 + rWireMohm).toFixed(2);

      const sagNom = +((iNom * (rPack + rLoop)) / 1000).toFixed(2);
      const sagPeak = +((iPeak * (rPack + rLoop)) / 1000).toFixed(2);
      const uLoadNom = +Math.max(0, vNom - sagNom).toFixed(1);
      const uLoadPeak = +Math.max(0, vNom - sagPeak).toFixed(1);
      const peakBelowMin = uLoadPeak <= vMin;

      const bmsA = Math.max(20, Math.ceil((iNom * 1.25) / 10) * 10);
      let busDesc = "Никелевая лента 0.2 мм";
      if (busMode === "sandwich" || (busMode === "auto" && iNom > 150)) {
        busDesc = "Сэндвич медь + никель (от 15–20 мм²)";
      }

      const mCells = total * weightG;
      const mHolders = holders ? total * (size === "32700" ? 4.5 : 2.2) : total * 0.4;
      const mBus = mCells * 0.10;
      const mElec = activeBlocks.length * 420;
      const weightKg = ((mCells + mHolders + mBus + mElec) / 1000).toFixed(2);

      const cost = (total * priceRub).toLocaleString('ru-RU');

      return {
        s, p, floors, holders, packType,
        size, chemKey, mah, dcir, ampNomCell, ampPeakCell, weightG, priceRub,
        boxL, boxW, boxH, spacerH, lEff, wEff, hEff,
        dBase, hBase, stepX, stepY, cols, rows, batL, batW, batH, maxAssemblyH, cellsTopZ,
        cells, realFit, total, maxPolyCapacity, isAutoFilled, heightOk, fits,
        blockIssues, activeBlocks, obstacleRects,
        vMin, vNom, vMax, ah, wh, iNom, iPeak, kwNom,
        powerAwg, balAwg, wireSpec, wireRec,
        rPack, rLoop, sagNom, sagPeak, uLoadNom, uLoadPeak, peakBelowMin,
        bmsA, busDesc, weightKg, cost, polMode, busMode, cSpec
      };
    }

    function getAlternativeBuilds(m) {
      const cap1Floor = Math.floor(m.maxPolyCapacity / m.floors);
      const cap2Floor = cap1Floor * 2;
      const h1Floor = Math.round(m.hBase + (m.holders ? 4.5 : 3.0));
      const h2Floor = Math.round(2 * m.hBase + 3.0 + (m.holders ? 4.5 : 3.0));

      const can2Floors = (m.floors === 1) && (h2Floor <= m.hEff) && (cap2Floor > cap1Floor);
      const usableCap = m.floors === 2 ? cap2Floor : cap1Floor;
      const usableFloors = m.floors;

      const candidates = [];
      const seen = new Set();

      const pushCand = (sCand, pCand, flCand, packCand, tag) => {
        sCand = Math.max(1, Math.min(60, Math.round(sCand)));
        pCand = Math.max(1, Math.min(30, Math.round(pCand)));
        const key = `${sCand}_${pCand}_${flCand}_${packCand}`;
        if (seen.has(key)) return;
        if (sCand === m.s && pCand === m.p && flCand === m.floors && packCand === m.packType) return;

        const maxForThis = flCand === 2 ? cap2Floor : cap1Floor;
        const hForThis = flCand === 2 ? h2Floor : h1Floor;
        if (sCand * pCand > maxForThis || hForThis > m.hEff) return;

        seen.add(key);
        const vNom = +(sCand * m.cSpec.nom).toFixed(1);
        const ah = +((pCand * m.mah) / 1000).toFixed(1);
        const iNom = Math.round(pCand * m.ampNomCell);
        const kw = +((vNom * iNom) / 1000).toFixed(1);
        candidates.push({
          s: sCand,
          p: pCand,
          floors: flCand,
          packType: packCand,
          tag,
          total: sCand * pCand,
          vNom,
          ah,
          iNom,
          kw
        });
      };

      if (can2Floors && m.s * m.p <= cap2Floor) {
        pushCand(m.s, m.p, 2, m.packType, "В 2 этажа (сохранить S×P)");
      }

      if (usableCap >= m.s) {
        const maxP = Math.floor(usableCap / m.s);
        if (maxP >= 1) pushCand(m.s, maxP, usableFloors, m.packType, "Тот же вольтаж");
      }

      if (usableCap >= m.p) {
        const maxS = Math.floor(usableCap / m.p);
        if (maxS >= 4) pushCand(maxS, m.p, usableFloors, m.packType, "Та же параллель");
      }

      const stdS = m.chemKey === 'lifepo4' ? [16, 20, 24] : [13, 16, 20, 24];
      for (const sStd of stdS) {
        if (usableCap >= sStd) {
          const pStd = Math.floor(usableCap / sStd);
          if (pStd >= 1) pushCand(sStd, pStd, usableFloors, m.packType, `Стандарт ${sStd}S`);
        }
      }

      if (m.packType === "grid") {
        const hexStepY = m.stepX * 0.8660254;
        const cellCheckR = (m.dBase + (m.holders ? 1.2 : 0.2)) / 2;
        const hexSpots = scanMaxPolyCells(state.poly, m.stepX, hexStepY, "hex", cellCheckR, m.obstacleRects, state.batPos);
        const hexCap = hexSpots.length * m.floors;
        if (hexCap > m.maxPolyCapacity && hexCap >= m.s) {
          const pHex = Math.min(m.p, Math.floor(hexCap / m.s));
          if (pHex >= 1) pushCand(m.s, pHex, m.floors, "hex", "Укладка сотами (hex)");
        }
      }

      return candidates.slice(0, 4);
    }
export {state, PRESETS, CONTROLLER_PRESETS, AWG_LIST, AWG_SPECS, DIMS, CHEM, SHAPE_META, DECK_PRESETS, getBlockFootprint, circleIntersectsRect, rectsOverlap2D, rangesOverlap1D, pointInPoly, distToSegment, circleInsidePoly, getPolyBounds, getPolarity, scanMaxPolyCells, recommendPowerAwg, getCalc, getAlternativeBuilds};