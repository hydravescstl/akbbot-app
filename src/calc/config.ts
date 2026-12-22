// @ts-nocheck
import {state, SHAPE_META, PRESETS, CONTROLLER_PRESETS, getPolyBounds} from "./battery";
    const byId = id => document.getElementById(id);
    const configFields = [
      'inp-size', 'inp-chem', 'inp-mah', 'inp-dcir', 'inp-amp-nom', 'inp-amp-peak',
      'inp-weight', 'inp-price', 'inp-vmin', 'inp-vnom', 'inp-vmax', 'inp-pol-mode',
      'inp-bus-mode', 'inp-awg-power', 'inp-awg-bal', 'inp-deck-preset', 'box-l',
      'box-w', 'box-h', 'inp-spacer', 'inp-p1', 'inp-p2', 'sim-load-pct'
    ].map(byId);
    const configStatus = byId('config-status');
    const maxConfigSize = 512 * 1024;

    function buildExportPayload() {
      const { snapshots, ...settings } = state;
      return { version: 1, state: structuredClone(settings),
        inputs: Object.fromEntries(configFields.map(field => [field.id, field.value])) };
    }

    const configDefaults = buildExportPayload().state;
    function validConfig(payload) {
      const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
      const matches = (value, template) => record(value) && Object.keys(value).length === Object.keys(template).length &&
        Object.keys(template).every(key => Object.hasOwn(value, key));
      const coordinate = value => Number.isFinite(value) && Math.abs(value) <= 10000;
      const point = value => matches(value, {x:0, y:0}) && coordinate(value.x) && coordinate(value.y);
      const count = (value, max) => Number.isInteger(value) && value >= 1 && value <= max;
      if (payload?.version !== 1 || !record(payload.inputs)) return false;
      const settings = payload.state;
      if (!matches(settings, configDefaults) || !count(settings.s, 60) || !count(settings.p, 30) ||
          ![1, 2].includes(settings.floors) || ![0, 1, 2, 3].includes(settings.stepPhase) ||
          !['grid', 'hex'].includes(settings.packType) || !['visual', 'engineering'].includes(settings.view3DStyle) ||
          typeof settings.shapeType !== 'string' || !Object.hasOwn(SHAPE_META, settings.shapeType) ||
          !(settings.presetName === 'Своя ячейка' || Object.values(PRESETS).some(item => item.name === settings.presetName)) ||
          !['holders', 'rot', 'autoFillPoly', 'avoidBlocks'].every(key => typeof settings[key] === 'boolean') ||
          !matches(settings.layers, configDefaults.layers) || !Object.values(settings.layers).every(value => typeof value === 'boolean') ||
          !point(settings.batPos) || !Array.isArray(settings.poly) || settings.poly.length < 3 ||
          settings.poly.length > 512 || !settings.poly.every(point) || !matches(settings.blocks, configDefaults.blocks) ||
          !record(settings.customPol) || !Object.entries(settings.customPol).every(([key, sign]) =>
            /^-?[0-9]+_-?[0-9]+$/.test(key) && ['+', '-'].includes(sign))) return false;

      const bounds = getPolyBounds(settings.poly);
      if ((bounds.maxX - bounds.minX + 80) * (bounds.maxY - bounds.minY + 80) * settings.poly.length > 100000000) return false;
      for (const [id, template] of Object.entries(configDefaults.blocks)) {
        const block = settings.blocks[id];
        if (!matches(block, template)) return false;
        for (const [key, value] of Object.entries(block)) {
          if (key === 'preset' && template.isController) {
            if (typeof value !== 'string' || (value !== 'custom' && !Object.hasOwn(CONTROLLER_PRESETS, value))) return false;
          } else if (['x','y','z','padL','padW','l','w','h'].includes(key)) {
            if (!coordinate(value) || (['l','w','h'].includes(key) && value <= 0)) return false;
          } else if (key === 'rotDeg') {
            if (![0,90,180,270].includes(value)) return false;
          } else if (['enabled','useWirePad'].includes(key)) {
            if (typeof value !== 'boolean') return false;
          } else if (value !== template[key]) return false;
        }
      }
      return configFields.every(field => {
        const value = payload.inputs[field.id];
        if (typeof value !== 'string') return false;
        if (field.options) return Array.from(field.options).some(option => option.value === value);
        const probe = field.cloneNode();
        probe.value = value;
        return probe.value === value && (value === '' || Number.isFinite(probe.valueAsNumber));
      });
    }

export {byId, configFields, configStatus, maxConfigSize, buildExportPayload, validConfig};