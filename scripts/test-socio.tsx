/* Prueba reproducible de carga, renderizado estático y consulta; no requiere browser binario. */
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {readFile} from "node:fs/promises";
import {strict as assert} from "node:assert";
import {getSocial,SocialControls,SocialDetails,SocialLegends,SocialDocs,SocialDownloads,drawSocial,socialAttribution,type SocialChoice} from "../src/socio";
(globalThis as any).fetch=async(url:string)=>{const a=await readFile("docs/"+url.replace(/^\.\//,""));return {ok:true,json:async()=>JSON.parse(a.toString()),arrayBuffer:async()=>a.buffer.slice(a.byteOffset,a.byteOffset+a.byteLength)};};
(globalThis as any).Image=class {naturalWidth=0;naturalHeight=0;onload:any;onerror:any;set src(u:string){readFile("docs/"+u.replace(/^\.\//,"")).then(b=>{this.naturalWidth=b.readUInt32BE(16);this.naturalHeight=b.readUInt32BE(20);this.onload();}).catch(()=>this.onerror());}};
(async()=>{const d=await getSocial();assert.equal(d.layers.length,10);const c:SocialChoice={municipal:{key:"soc_isv",enabled:true,opacity:80},ine:{key:"soc_renta_persona_eur",enabled:true,opacity:70}};
let row=0,col=0;for(let i=0;i<1530*1530;i++){const id=d.ids.municipal.getUint16(i*2,true);if(id>0&&typeof d.groups.municipal.records[id]?.isv==="number"){row=Math.floor(i/1530);col=i%1530;break;}}
const markup=renderToStaticMarkup(<><SocialControls data={d} choices={c} error="" onChange={()=>{}}/><SocialDetails data={d} choices={c} col={col} row={row}/><SocialLegends data={d} choices={c}/><SocialDocs/><SocialDownloads/></>);
assert(markup.includes("PROVISIONAL")&&markup.includes("ISV")&&markup.includes("Olena Koval")&&markup.includes("4260"));assert(markup.includes("Sin dato publicado"));assert(socialAttribution(d,c).length===2);const ops:any[]=[];drawSocial({drawImage:(...v:any[])=>ops.push(v)} as any,d,c);assert.equal(ops.length,2);console.log("PRUEBA OK: carga de 10 capas, componentes renderizados, lectura de atributo de píxel, leyenda, atribución, dibujo de dos capas.");})().catch(e=>{console.error(e);process.exit(1);});
