import {temperatures} from '../calc/thermal';
type Solver = {default:()=>Promise<unknown>; solve_thermal:(a:number,b:number,f:Float32Array)=>Float32Array};
let wasm:Promise<Solver|null>|undefined;
self.onmessage=async(e:MessageEvent<{id:number;ambient:number;rise:number;factors:Float32Array;wasmUrl:string}>)=>{
 const {id,ambient,rise,factors,wasmUrl}=e.data;
 wasm ??= import(/* @vite-ignore */ wasmUrl).then(async(m:Solver)=>{await m.default();return m}).catch(()=>null);
 let result:Float32Array; let engine='TS';
 try { const m=await wasm;if(!m)throw Error();result=m.solve_thermal(ambient,rise,factors);engine='WASM'; }
 catch {result=temperatures(ambient,rise,factors)}
 self.postMessage({id,result,engine});
};

