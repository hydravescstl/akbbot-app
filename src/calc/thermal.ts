export type Load = {
  ambient: number; style: number; cooling: number;
  regen: boolean; amps: number; stops: number; weakening: number;
};

export interface ThermalPackInput {
  p: number; iNom: number; dcir: number;
  capAh?: number; vNom?: number; floors?: 1 | 2;
  dBase?: number; hBase?: number; stepMm?: number;
  deckL?: number; deckW?: number; chemKey?: string;
  cells?: Array<{ cx: number; cy: number }>;
  bmsBox?: { cx: number; cy: number; cz: number; hx: number; hy: number; hz: number } | null;
  ctrlBox?: { cx: number; cy: number; cz: number; hx: number; hy: number; hz: number } | null;
}

export interface ThermalResult {
  cellsMinC: number; cellsAvgC: number; cellsPeakC: number;
  bmsPeakC: number; ctrlPeakC: number;
  evalPoint: (px: number, py: number, pz: number, floorHint: number, uz?: number) => number;
}

export function thermalInput(s: Load, pack: { p: number; iNom: number; dcir: number }) {
  const drive = (pack.iNom / Math.max(1, pack.p)) ** 2 * s.style;
  const braking = s.regen ? (s.amps / Math.max(1, pack.p)) ** 2 * Math.min(0.5, (s.stops * 3) / 60) : 0;
  return { ambient: s.ambient, rise: (drive * (1 + s.weakening) + braking) * (pack.dcir / 1000) * s.cooling };
}
export function temperatures(ambient: number, rise: number, factors: ArrayLike<number>) {
  return Float32Array.from(factors, k => ambient + rise * k);
}

export const THERMAL_LUT: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.00, 43, 58, 138],   // #2b3a8a 20°C
  [0.27, 30, 127, 168],  // #1e7fa8 35°C
  [0.45, 40, 168, 107],  // #28a86b 45°C
  [0.64, 201, 184, 42],  // #c9b82a 55°C
  [0.82, 224, 108, 31],  // #e06c1f 65°C
  [1.00, 217, 45, 32],   // #d92d20 75°C+
];

export function sampleThermalRGB(tempC: number, scaleMin = 20, scaleMax = 75): [number, number, number] {
  const x = Math.max(0, Math.min(1, (tempC - scaleMin) / Math.max(1, scaleMax - scaleMin)));
  for (let i = 0; i < THERMAL_LUT.length - 1; i++) {
    const a = THERMAL_LUT[i], b = THERMAL_LUT[i + 1];
    if (x <= b[0]) {
      const k = (x - a[0]) / Math.max(1e-5, b[0] - a[0]);
      return [(a[1]+(b[1]-a[1])*k)/255, (a[2]+(b[2]-a[2])*k)/255, (a[3]+(b[3]-a[3])*k)/255];
    }
  }
  const l = THERMAL_LUT[THERMAL_LUT.length - 1];
  return [l[1]/255, l[2]/255, l[3]/255];
}

function rTempFactor(tC: number, alpha: number, bChem: number) {
  const tK = Math.max(253.15, Math.min(393.15, tC + 273.15));
  return Math.max(0.62, Math.min(2.8, alpha*(1+0.003*(tC-25)) + (1-alpha)*Math.exp(bChem*(1/tK-1/298.15))));
}

function aabbDist(px:number,py:number,pz:number,b:{cx:number;cy:number;cz:number;hx:number;hy:number;hz:number},sXY:number,sZ:number){
  const dx = Math.max(0, Math.abs(px-b.cx)-b.hx)/sXY;
  const dy = Math.max(0, Math.abs(py-b.cy)-b.hy)/sXY;
  const dz = Math.max(0, Math.abs(pz-b.cz)-b.hz)/sZ;
  return Math.sqrt(dx*dx+dy*dy+dz*dz);
}

export function solveThermalField(s: Load, pack: ThermalPackInput): ThermalResult {
  const floors = pack.floors === 2 ? 2 : 1;
  const p = Math.max(1, pack.p || 1), iMax = Math.max(1, pack.iNom || 50);
  const vNom = Math.max(12, pack.vNom || 72), capAh = Math.max(1, pack.capAh || 35);
  const dCell = Math.max(10, pack.dBase || 21.15), hCell = Math.max(20, pack.hBase || 70.15);
  const stepMm = Math.max(dCell, pack.stepMm || dCell + 1.3);
  const deckL = Math.max(100, pack.deckL || 496), deckW = Math.max(60, pack.deckW || 204);
  const isLfp = pack.chemKey === 'lifepo4', cells = pack.cells || [];

  const st = s.style <= 0.2 ? {kDrv:.16,kPh:1.25,t:2400} : s.style <= 0.5 ? {kDrv:.30,kPh:1.45,t:1800} : {kDrv:.52,kPh:1.65,t:900};
  const fw = s.weakening <= 0.05 ? {kBat:1,kPh:1} : s.weakening <= 0.3 ? {kBat:1.12,kPh:1.18} : {kBat:1.25,kPh:1.4};
  const cool = s.cooling >= 3
    ? {rth:22,rBms:1.4,rCtrl:.42,wCool:.24,lWall:38,gFl2:1.24,sBot:.25,sXY:62,sZ:42,cBms:.46,cCtrl:.40}
    : s.cooling >= 1.5
      ? {rth:11,rBms:.72,rCtrl:.24,wCool:.36,lWall:32,gFl2:1.18,sBot:.70,sXY:48,sZ:34,cBms:.32,cCtrl:.26}
      : {rth:5.8,rBms:.40,rCtrl:.14,wCool:.20,lWall:26,gFl2:1.08,sBot:.85,sXY:35,sZ:25,cBms:.20,cCtrl:.16};

  const dReg = s.regen ? Math.min(0.45, (Math.max(0, s.stops)*3)/60) : 0;
  const iDrv = iMax * st.kDrv * fw.kBat;
  const iPackRms = Math.sqrt(iDrv*iDrv + dReg*1.15*s.amps*s.amps);
  const iCellRms = iPackRms / p;
  const iPhRms = Math.sqrt((iMax*st.kDrv*st.kPh*fw.kPh)**2 + dReg*(1.35*s.amps)**2);
  const tEff = Math.min(st.t, (0.85*capAh*3600)/Math.max(5, 0.85*iDrv));

  const cTh = (isLfp ? 0.145*1080 : 0.070*930) * 1.25;
  const flAvg = floors === 1 ? 1 : 0.5*(1+cool.gFl2);
  const etaP = 1 - Math.exp(-tEff/(cool.rth*flAvg*cTh));
  const etaB = 1 - Math.exp(-tEff/(cool.rBms*450));
  const etaC = 1 - Math.exp(-tEff/(cool.rCtrl*2200));

  let tPack=s.ambient+10, qCore=0, qBus=0, dtBase=0;
  for (let i=0;i<6;i++){
    const r = Math.max(1,pack.dcir||(isLfp?12:7.6))*rTempFactor(tPack,isLfp?.35:.45,isLfp?3400:2800);
    qCore = iCellRms*iCellRms*r*1e-3; qBus = iCellRms*iCellRms*0.55e-3;
    dtBase = (qCore+qBus)*cool.rth*etaP; tPack = s.ambient + dtBase*flAvg;
  }
  let tBms=s.ambient+10, dtBms=0;
  for (let i=0;i<5;i++){
    const q = iPackRms*iPackRms*0.8e-3*(1+0.0045*(tBms-25))+2;
    dtBms = q*cool.rBms*etaB; tBms = s.ambient + dtBms;
  }
  let tCtrl=s.ambient+15, dtCtrl=0;
  for (let i=0;i<5;i++){
    const q = 3*iPhRms*iPhRms*0.52e-3*(1+0.0055*(tCtrl-25))+0.0017*vNom*iPhRms+6;
    dtCtrl = q*cool.rCtrl*etaC; tCtrl = s.ambient + dtCtrl;
  }

  const aEnd = Math.PI*(0.5*dCell*1e-3)**2;
  const dTAx = ((qCore*hCell*1e-3)/(2*(isLfp?18:26)*aEnd))*cool.sBot;
  const dTTop = qBus*2.8, dTBot = qBus*(1-0.6*cool.sBot);

  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for (const c of cells){ if(c.cx<minX)minX=c.cx; if(c.cx>maxX)maxX=c.cx; if(c.cy<minY)minY=c.cy; if(c.cy>maxY)maxY=c.cy; }
  if(!Number.isFinite(minX)){minX=-deckL/2;maxX=deckL/2;minY=-deckW/2;maxY=deckW/2;}
  const bxMin=minX-Math.max(20,(deckL-(maxX-minX))/2), bxMax=maxX+Math.max(20,(deckL-(maxX-minX))/2);
  const byMin=minY-Math.max(20,(deckW-(maxY-minY))/2), byMax=maxY+Math.max(20,(deckW-(maxY-minY))/2);

  const sXY=1.28*stepMm, sZ=0.95*hCell, cut=3*sXY, invXY=1/(2*sXY*sXY), invZ=1/(2*sZ*sZ);
  const ents: Array<{cx:number;cy:number;cz:number;fl:number}> = [];
  for (let fl=0;fl<floors;fl++){ const z0=fl*(hCell+3)+2; for (const c of cells) ents.push({cx:c.cx,cy:c.cy,cz:z0+.5*hCell,fl}); }

  const evalBg = (px:number,py:number,pz:number,fl:number,ex:number) => {
    let w=0;
    for (let j=0;j<ents.length;j++){
      if(j===ex)continue; const c=ents[j]; const dx=px-c.cx; if(Math.abs(dx)>cut)continue;
      const dy=py-c.cy; if(Math.abs(dy)>cut)continue; const dz=pz-c.cz;
      w+=Math.exp(-(dx*dx+dy*dy)*invXY-dz*dz*invZ);
    }
    if(ex<0) w=Math.max(0,w-0.85);
    const phi=0.72+0.36*Math.min(1.25,Math.max(0,w/4.5));
    const ew=Math.exp(-Math.max(0,px-bxMin)/cool.lWall)+Math.exp(-Math.max(0,bxMax-px)/cool.lWall)
            +Math.exp(-Math.max(0,py-byMin)/cool.lWall)+Math.exp(-Math.max(0,byMax-py)/cool.lWall);
    const fWall=Math.max(0.55,Math.min(1,1-cool.wCool*Math.min(1.3,ew)));
    let dt=dtBase*(fl===0?1:cool.gFl2)*phi*fWall;
    if(pack.bmsBox) dt+=cool.cBms*dtBms*Math.exp(-aabbDist(px,py,pz,pack.bmsBox,cool.sXY,cool.sZ));
    if(pack.ctrlBox) dt+=cool.cCtrl*dtCtrl*Math.exp(-aabbDist(px,py,pz,pack.ctrlBox,cool.sXY,cool.sZ));
    return s.ambient+dt;
  };
  const evalAx = (uz:number,fl:number) => {
    const u=Math.max(0,Math.min(1,uz));
    let cond=dTAx*(2*u-u*u-0.667);
    if(fl>0) cond=cond*0.35+dTTop*0.35*Math.exp(-(u*u)/0.0968);
    return cond + dTTop*Math.exp(-((1-u)**2)/0.08) + dTBot*Math.exp(-(u*u)/0.08);
  };

  let cMin=Infinity,cMax=-Infinity,sum=0,cnt=0;
  const r=dCell/2;
  for (let i=0;i<ents.length;i++){
    const c=ents[i], z0=c.cz-.5*hCell;
    for (const u of [0.05,0.5,0.95]){
      const ax=evalAx(u,c.fl), pz=z0+u*hCell;
      for (const a of [0,Math.PI/2,Math.PI,1.5*Math.PI]){
        const tp=evalBg(c.cx+r*Math.cos(a),c.cy+r*Math.sin(a),pz,c.fl,i)+ax;
        if(tp<cMin)cMin=tp; if(tp>cMax)cMax=tp; sum+=tp; cnt++;
      }
    }
  }
  return {
    cellsMinC: cnt?cMin:s.ambient, cellsAvgC: cnt?sum/cnt:s.ambient, cellsPeakC: cnt?cMax:s.ambient,
    bmsPeakC: tBms+(pack.bmsBox?0.25*dtBase:0), ctrlPeakC: tCtrl+(pack.ctrlBox?0.18*dtBase:0),
    evalPoint: (px,py,pz,fl,uz=0.5) => evalBg(px,py,pz,fl,-1)+evalAx(uz,fl),
  };
}
