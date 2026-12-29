"use client";
import React,{useEffect,useRef,useState,useMemo} from "react";
import {Layers,Plus,Minus,LocateFixed,Download,Info,MapPin,ExternalLink,Leaf,FileText,CheckCircle2,X} from "lucide-react";

import {BaseMap} from "./base-map";
import {useSocial, SOCIAL_INITIAL, SocialControls, SocialDetails, SocialLegends, drawSocial, socialAttribution,type SocialChoice} from "./socio";
import {ResearchImport,ResearchDetails,ImportedAnalysis,drawResearch,BarChart,saveFile,type ResearchLayer} from "./research-tools";

const A="./copernicus/";
const N=1530, XMIN=668200,YMAX=4620600;
type Key="tree"|"urban"|"public"|"private"|"unknown"|"boundary"|"grid";
type Layer={key:Key;name:string;year:string;file?:string;color:string;enabled:boolean;opacity:number};
const INITIAL:Layer[]=[
 {key:"tree",name:"Cobertura arbórea",year:"2024 · 10 m",file:"tcd.png",color:"#337e4f",enabled:true,opacity:60},
 {key:"urban",name:"Usos y coberturas del suelo",year:"2021 · Urban Atlas",file:"urban.png",color:"#cc4df2",enabled:false,opacity:85},
 {key:"public",name:"Zonas verdes · acceso público",year:"2021 · 14110",file:"green-14110.png",color:"#8cdc00",enabled:false,opacity:95},
 {key:"private",name:"Zonas verdes · acceso privado",year:"2021 · 14120",file:"green-14120.png",color:"#74b800",enabled:false,opacity:95},
 {key:"unknown",name:"Zonas verdes · acceso desconocido",year:"2021 · 14130",file:"green-14130.png",color:"#5a8f00",enabled:false,opacity:95},
 {key:"boundary",name:"Límite del estudio",year:"EPSG:25830",color:"#164b69",enabled:true,opacity:100},
 {key:"grid",name:"Cuadrícula de análisis",year:"100 × 100 m",color:"#536579",enabled:false,opacity:45},
];
type LegendItem={code:string;label:string;color:string;label_original:string;area_m2:number};
type Feature={code:string;id:string;area_m2:number;class_original:string};
type Meta={extent:number[];epsg:number;pixels:number;grid_rows:number;grid_cols:number;tcd:{valid_pixels:number;zero_pixels:number;nodata_pixels:number;min:number;max:number;mean:number;source_file:string;version:string};urban:{features_original:number;features_clipped:number;covered_render_pixels:number;polygon_area_sum_m2:number;source_file:string;version:string};legend:LegendItem[];tree_legend:{label:string;color:string}[];features:(Feature|null)[]};
type Dataset={meta:Meta;images:Partial<Record<Key,HTMLImageElement>>;tree:Uint8Array;ids:DataView;means:DataView};
const fnum=(x:number,n=0)=>x.toLocaleString("es-ES",{maximumFractionDigits:n});
const fetchOk=async (name:string)=>{const r=await fetch(A+name);if(!r.ok)throw Error("No se pudo cargar "+name);return r;};
const loadImage=(file:string)=>new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error("No se pudo cargar "+file));img.src=A+file;});
let memo:Promise<Dataset>|null=null;
function getData(){
 if(!memo)memo=(async()=>{
   const [meta,tcd,ids,means,imgs]=await Promise.all([
    fetchOk("data.json").then(r=>r.json() as Promise<Meta>),
    fetchOk("tcd-values.bin").then(r=>r.arrayBuffer()),
    fetchOk("ua-ids.bin").then(r=>r.arrayBuffer()),
    fetchOk("tcd-means.bin").then(r=>r.arrayBuffer()),
    Promise.all(INITIAL.filter(l=>l.file).map(async l=>[l.key,await loadImage(l.file!)] as const))
   ]);
   if(meta.pixels!==N||tcd.byteLength!==N*N||ids.byteLength!==2*N*N||means.byteLength!==153*153*4||meta.epsg!==25830||imgs.some(([,img])=>img.naturalWidth!==N||img.naturalHeight!==N))throw Error("Los archivos cartográficos no están alineados.");
   return {meta,tree:new Uint8Array(tcd),ids:new DataView(ids),means:new DataView(means),images:Object.fromEntries(imgs)};
 })().catch(e=>{memo=null;throw e;});
 return memo;
}
const drawOrder:Key[]=["urban","tree","public","private","unknown","grid","boundary"];
export function CopernicusMap({imports,onImports}:{imports:ResearchLayer[];onImports:(l:ResearchLayer[])=>void}){
 const [base,setBase]=useState(true);
 const {data:social,error:socialError}=useSocial();
 const [socialChoices,setSocialChoices]=useState<SocialChoice>(SOCIAL_INITIAL);
 const [layers,setLayers]=useState(INITIAL.map(l=>({...l})));
 const [data,setData]=useState<Dataset|null>(null),[error,setError]=useState(""),[retry,setRetry]=useState(0);
 const [view,setView]=useState({zoom:1,cx:N/2,cy:N/2});
 const [sel,setSel]=useState<{col:number;row:number}|null>(null);
 const [size,setSize]=useState({w:640,h:580});
 const [dragging,setDragging]=useState(false);
 const [legendOpen,setLegendOpen]=useState(false);
 const ref=useRef<HTMLCanvasElement>(null),wrap=useRef<HTMLDivElement>(null);
 const start=useRef<{x:number;y:number;cx:number;cy:number;moved:boolean}|null>(null);
 useEffect(()=>{let active=true;setError("");getData().then(d=>active&&setData(d)).catch((e:Error)=>active&&setError(e.message));return()=>{active=false;};},[retry]);
 useEffect(()=>{if(!wrap.current)return;const ro=new ResizeObserver(([e])=>setSize({w:Math.max(1,e.contentRect.width),h:Math.max(1,e.contentRect.height)}));ro.observe(wrap.current);return()=>ro.disconnect();},[]);
 const scale=Math.min(size.w-24,size.h-24)/N*view.zoom;
 const ox=size.w/2-view.cx*scale,oy=size.h/2-view.cy*scale;
 const reset=()=>{setView({zoom:1,cx:N/2,cy:N/2});setSel(null);};
 const zoom=(factor:number)=>setView(v=>({...v,zoom:Math.min(16,Math.max(1,v.zoom*factor))}));
 useEffect(()=>{
   const c=ref.current;if(!c)return;
   const dpr=Math.min(window.devicePixelRatio||1,2);
   c.width=Math.round(size.w*dpr);c.height=Math.round(size.h*dpr);
   const ctx=c.getContext("2d");if(!ctx)return;
   ctx.setTransform(dpr,0,0,dpr,0,0);if(!base){ctx.fillStyle="#e9eee9";ctx.fillRect(0,0,size.w,size.h);}
   ctx.save();ctx.translate(ox,oy);ctx.scale(scale,scale);ctx.beginPath();ctx.rect(0,0,N,N);ctx.clip();if(!base){ctx.fillStyle="#fff";ctx.fillRect(0,0,N,N);}
   if(data)drawOrder.filter(k=>k!=="grid"&&k!=="boundary").forEach(k=>{
    const l=layers.find(it=>it.key===k)!;if(!l.enabled)return;
    ctx.globalAlpha=l.opacity/100;
    if(data.images[k]){ctx.imageSmoothingEnabled=false;ctx.drawImage(data.images[k]!,0,0,N,N);}
    if(k==="grid"){ctx.strokeStyle=l.color;ctx.lineWidth=0.65/scale;ctx.beginPath();for(let i=0;i<=N;i+=10){ctx.moveTo(i,0);ctx.lineTo(i,N);ctx.moveTo(0,i);ctx.lineTo(N,i);}ctx.stroke();}
    if(k==="boundary"){ctx.strokeStyle=l.color;ctx.lineWidth=3/scale;ctx.strokeRect(0,0,N,N);}
   });
   ctx.globalAlpha=1;drawSocial(ctx,social,socialChoices);
   for(const k of ["grid","boundary"] as const){const l=layers.find(it=>it.key===k)!;if(!l.enabled)continue;ctx.globalAlpha=l.opacity/100;ctx.strokeStyle=l.color;ctx.lineWidth=(k==="grid"?0.65:3)/scale;if(k==="grid"){ctx.beginPath();for(let i=0;i<=N;i+=10){ctx.moveTo(i,0);ctx.lineTo(i,N);ctx.moveTo(0,i);ctx.lineTo(N,i);}ctx.stroke();}else ctx.strokeRect(0,0,N,N);}
   ctx.globalAlpha=1;drawResearch(ctx,imports,scale);
   if(sel){let x=sel.col,y=sel.row;ctx.strokeStyle="#fff";ctx.lineWidth=4/scale;ctx.beginPath();ctx.arc(x+.5,y+.5,6/scale,0,Math.PI*2);ctx.stroke();ctx.strokeStyle="#17382e";ctx.lineWidth=2/scale;ctx.stroke();ctx.strokeStyle="#17382e";ctx.lineWidth=1.6/scale;ctx.strokeRect(Math.floor(x/10)*10,Math.floor(y/10)*10,10,10);}
   ctx.restore();
 },[data,layers,size,scale,ox,oy,sel,base,imports,social,socialChoices]);
 function update(k:Key,patch:Partial<Layer>){setLayers(old=>old.map(l=>l.key===k?{...l,...patch}:l));}
 function point(e:React.PointerEvent<HTMLCanvasElement>){
  let b=e.currentTarget.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top};
 }
 const detail=useMemo(()=>{
   if(!data||!sel)return null;
   const i=sel.row*N+sel.col;const id=data.ids.getUint16(i*2,true);const feature=data.meta.features[id];const code=feature?.code;const category=data.meta.legend.find(x=>x.code===code);
   const gridRow=Math.floor(sel.row/10),gridCol=Math.floor(sel.col/10);
   return {tcd:data.tree[i],feature,category,gridRow:gridRow+1,gridCol:gridCol+1,mean:data.means.getFloat32((gridRow*153+gridCol)*4,true),x:XMIN+(sel.col+.5)*10,y:YMAX-(sel.row+.5)*10};
 },[data,sel]);
 const count=layers.filter(l=>l.enabled).length+Object.values(socialChoices).filter(l=>l.enabled).length;
 return <section className="card cp-map">
  <div className="card-heading cp-header"><div><h3>Cartografía ambiental y socioeconómica de Zaragoza</h3><p className="muted">Copernicus · Ayuntamiento · INE (revisión) · ámbito común</p></div><span className="status real"><i/> Capas reales</span></div>
  <div className="cp-layout">
   <aside className="cp-panel">
    <div className="subheading"><Layers size={18}/> Capas</div>
    <label className="cp-base-toggle"><input type="checkbox" checked={base} onChange={e=>setBase(e.target.checked)}/> Mapa base OpenStreetMap</label><div className="cp-layer-list">{layers.map(l=><div key={l.key} className={"cp-layer "+(l.enabled?"cp-active":"")}><label><input type="checkbox" checked={l.enabled} onChange={e=>update(l.key,{enabled:e.target.checked})}/><span className="cp-swatch" style={{background:l.color}}/><span><b>{l.name}</b><small>{l.year}</small></span></label>{l.enabled&&<label className="cp-opacity"><span>Opacidad {l.opacity}%</span><input aria-label={"Opacidad "+l.name} type="range" min="0" max="100" step="5" value={l.opacity} onChange={e=>update(l.key,{opacity:+e.target.value})}/></label>}</div>)}</div>
    <SocialControls data={social} error={socialError} choices={socialChoices} onChange={setSocialChoices}/><ResearchImport layers={imports} onChange={onImports}/><p className="muted cp-helper">Activa varias capas, ajusta la transparencia y selecciona cualquier punto del mapa.</p>
   </aside>
   <div className="cp-map-body">
    <div className="map-top"><span><MapPin size={16}/> Zaragoza · EPSG:25830</span><span>{count} capas activas</span></div>
    <div ref={wrap} className={"cp-canvas-wrap"+(dragging?" cp-dragging":"")}>
     {base&&<BaseMap x={XMIN+view.cx*10} y={YMAX-view.cy*10} res={10/scale} w={size.w} h={size.h}/>}
     <canvas ref={ref} aria-label="Visor cartográfico de Zaragoza. Pulsa un punto para consultar sus valores." tabIndex={0} style={{width:"100%",height:"100%"}} onKeyDown={e=>{if(e.key==="+"||e.key==="="){e.preventDefault();zoom(1.5)}else if(e.key==="-"){e.preventDefault();zoom(1/1.5)}else if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();setView(v=>({...v,cx:Math.max(0,Math.min(N,v.cx+(e.key==="ArrowLeft"?-1:e.key==="ArrowRight"?1:0)*N/20/v.zoom)),cy:Math.max(0,Math.min(N,v.cy+(e.key==="ArrowUp"?-1:e.key==="ArrowDown"?1:0)*N/20/v.zoom))}))}}} onPointerDown={e=>{let p=point(e);start.current={...p,cx:view.cx,cy:view.cy,moved:false};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(!start.current)return;const p=point(e),s=start.current;if(Math.hypot(p.x-s.x,p.y-s.y)>5)s.moved=true;if(s.moved){setDragging(true);setView(v=>({...v,cx:Math.max(0,Math.min(N,s.cx+(s.x-p.x)/scale)),cy:Math.max(0,Math.min(N,s.cy+(s.y-p.y)/scale))}));}}} onPointerUp={e=>{const s=start.current;start.current=null;setDragging(false);if(!s||s.moved||!data)return;const p=point(e),col=Math.floor((p.x-ox)/scale),row=Math.floor((p.y-oy)/scale);if(col>=0&&col<N&&row>=0&&row<N)setSel({col,row});else setSel(null);}} onPointerCancel={()=>{start.current=null;setDragging(false)}}/>
     {!data&&!error&&<div className="cp-map-message" role="status">Cargando capas oficiales…</div>}
     {error&&<div className="cp-map-message" role="alert">{error}<button className="secondary" onClick={()=>setRetry(r=>r+1)}>Reintentar</button></div>}
     <div className="map-tools"><button title="Acercar" aria-label="Acercar" onClick={()=>zoom(1.5)}><Plus size={20}/></button><button title="Alejar" aria-label="Alejar" onClick={()=>zoom(1/1.5)}><Minus size={20}/></button><button title="Restablecer vista" aria-label="Restablecer vista" onClick={reset}><LocateFixed size={18}/></button></div>
     <div className="north">N<span>▲</span></div>
     <div className="cp-scale"><span>{view.zoom>5?"500 m":view.zoom>2?"1 km":"2 km"}</span><div style={{width:Math.max(8,scale*(view.zoom>5?50:view.zoom>2?100:200))}}/></div>
     <div className="map-attribution">Copernicus CLMS · EEA · Unión Europea · elaboración propia{socialChoices.ine.enabled&&" · INE (provisional)"}{socialChoices.municipal.enabled&&" · Ayuntamiento / Cátedra (ISV)"}{base&&<> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></>}</div>
    </div>
    <div className="cp-map-footer"><button className="secondary" onClick={()=>{const c=ref.current;if(!c)return;const out=document.createElement("canvas");out.width=Math.max(c.width,1000);const credits=["Atlas térmico de Zaragoza · Olena Koval · EPSG:25830 · sin mapa base OSM","Copernicus CLMS / EEA / UE · https://doi.org/10.2909/e677441e-fb94-431c-b4f9-304f10e4dfd8","Urban Atlas · https://doi.org/10.2909/05ae1ee1-e550-4e66-b74d-4926322d981a",...socialAttribution(social,socialChoices),...imports.filter(l=>l.enabled).map(l=>l.name+": "+l.source)];const probe=out.getContext("2d")!;probe.font="15px system-ui";const lines:string[]=[];for(const t of credits){let line="";for(const word of t.split(" ")){if(probe.measureText(line+" "+word).width>out.width-25&&line){lines.push(line);line=word;}else line=(line+" "+word).trim();}if(line)lines.push(line);}out.height=c.height+lines.length*22+20;const x=out.getContext("2d")!;x.fillStyle="#fff";x.fillRect(0,0,out.width,out.height);x.drawImage(c,0,0);x.font="15px system-ui";x.fillStyle="#17382e";lines.forEach((v,i)=>x.fillText(v,10,c.height+20+i*22,out.width-20));out.toBlob(b=>b&&saveFile(b,"mapa-zaragoza-sin-base.png"));}}>Exportar mapa PNG (sin base)</button><span>15,3 × 15,3 km · 234,09 km²</span><span>Arrastra para mover · Pulsa para consultar</span></div>
    <div className="cp-detail" aria-live="polite">
      <div className="cp-detail-head"><h3>{detail?"Información del punto seleccionado":"Consulta de atributos"}</h3>{detail&&<button className="plain" aria-label="Cerrar detalle" onClick={()=>setSel(null)}><X size={18}/></button>}</div>
      {detail?<><div className="cp-values"><div><small>Cobertura arbórea · 10 m</small><strong>{detail.tcd===255?"Sin datos":detail.tcd+" %"}</strong></div><div><small>Media de cobertura · 100 m</small><strong>{fnum(detail.mean,2)} %</strong></div><div><small>Clase Urban Atlas 2021</small><b>{detail.category?.label||"Sin datos"}</b><small>{detail.feature?.code}</small></div></div><dl className="cp-attrs"><dt>Centro del píxel de 10 m (X / Y)</dt><dd>{detail.x} / {detail.y} m</dd><dt>Celda de 100 m</dt><dd>F{String(detail.gridRow).padStart(3,"0")}_C{String(detail.gridCol).padStart(3,"0")} · fila {detail.gridRow}, columna {detail.gridCol}</dd>{detail.feature&&<><dt>Identificador Urban Atlas</dt><dd>{detail.feature.id}</dd><dt>Superficie del polígono recortado</dt><dd>{fnum(detail.feature.area_m2,2)} m²</dd></>}</dl><SocialDetails data={social} choices={socialChoices} row={sel!.row} col={sel!.col}/><ResearchDetails layers={imports} x={sel!.col+.5} y={sel!.row+.5} scale={scale}/><small>Clase consultada en la representación de 10 m (centro del píxel). Cerca de un límite, consulta el polígono original en el GeoPackage. No se muestran temperaturas inventadas.</small></>:<p className="muted">Pulsa sobre el mapa para consultar la cobertura del píxel, la clase de uso del suelo y la celda de 100 m.</p>}
    </div>
   </div>
  </div>
  <ImportedAnalysis layers={imports}/>
  <div className="cp-legend">
    <h3>Leyendas</h3><SocialLegends data={social} choices={socialChoices}/>
    {data?<><div className="cp-legend-group">{layers.find(l=>l.key==="tree")?.enabled&&<div><b>Cobertura arbórea 2024 (%)</b><div className="cp-legend-items">{data.meta.tree_legend.map(l=><span key={l.label}><i style={{background:l.color}}/>{l.label}</span>)}<span><i className="cp-nodata"/>Sin datos (255)</span></div></div>}{layers.filter(l=>["public","private","unknown","boundary","grid"].includes(l.key)&&l.enabled).length>0&&<div className="cp-legend-items">{layers.filter(l=>["public","private","unknown","boundary","grid"].includes(l.key)&&l.enabled).map(l=><span key={l.key}><i style={{background:l.color}}/>{l.name}</span>)}</div>}</div>{layers.find(l=>l.key==="urban")?.enabled&&<div className="cp-urban-legend"><button className="secondary" aria-expanded={legendOpen} onClick={()=>setLegendOpen(v=>!v)}>{legendOpen?"Ocultar":"Mostrar"} leyenda completa Urban Atlas ({data.meta.legend.length} clases presentes)</button>{legendOpen&&<div className="cp-legend-items cp-class-list">{data.meta.legend.map(l=><span key={l.code}><i style={{background:l.color}}/><span>{l.code} · {l.label}</span></span>)}</div>}</div>}{count===0&&<small>Activa una capa para ver su leyenda.</small>}</>:<small>La leyenda estará disponible al finalizar la carga.</small>}
  </div>
  <div className="official-attribution"><b>Fuente:</b> Copernicus Land Monitoring Service (CLMS), European Environment Agency (EEA), con financiación de la Unión Europea. Elaboración propia mediante reproyección, recorte y análisis de los datos originales. <a href="https://doi.org/10.2909/e677441e-fb94-431c-b4f9-304f10e4dfd8" target="_blank" rel="noreferrer">DOI TCD</a> · <a href="https://doi.org/10.2909/05ae1ee1-e550-4e66-b74d-4926322d981a" target="_blank" rel="noreferrer">DOI Urban Atlas</a>. <a href="https://land.copernicus.eu/en/data-policy" target="_blank" rel="noreferrer">Política de datos de CLMS</a>. Proyecto académico independiente, sin respaldo oficial implícito.</div>{social&&<div className="official-attribution"><b>Fuentes socioeconómicas:</b> <a href="https://www.ine.es/dyngs/Prensa/es/ADRH2024.htm" target="_blank" rel="noreferrer">INE · ADRH 2024 (unión cartográfica provisional)</a> · <a href="https://www.zaragoza.es/web/espacio-de-datos/servicio/catalogo/4260" target="_blank" rel="noreferrer">Ayuntamiento de Zaragoza / Cátedra · ISV por manzana 2024</a>. Cada capa tiene su leyenda y fuente exacta. Elaboración cartográfica mediante recorte y representación de polígonos, sin interpolar valores.</div>}
 </section>;
}
const files=[
 ["TCD 2024 · cobertura arbórea 10 m","GeoTIFF numérico · EPSG:25830 · 0–100 %, NoData 255","gis/TCD_2024_Zaragoza_10m_EPSG25830.tif"],
 ["TCD 2024 · media de 100 m","GeoTIFF numérico · media de los 100 subpíxeles","gis/TCD_2024_Zaragoza_100m_EPSG25830.tif"],
 ["Urban Atlas 2021 · usos del suelo","GeoPackage · 6.943 polígonos y atributos conservados","gis/Urban_Atlas_2021_Zaragoza_25830.gpkg"],
 ["Ámbito y cuadrícula de 100 m","GeoPackage · 23.409 celdas, media de TCD y coordenadas","gis/Ambito_y_malla_TCD_100m.gpkg"],
 ["Tabla de la cuadrícula de 100 m","CSV para Excel, R o ArcGIS Pro · 23.409 celdas","gis/malla_TCD_100m.csv"],
 ["Límite para mapas web","GeoJSON · WGS84, EPSG:4326","ambito.geojson"],
 ["Registro de verificación","JSON · coordenadas, conteos, versiones y huellas SHA-256 de originales","gis/verificacion.json"],
 ["Simbología oficial Urban Atlas","SLD · colores por código de uso del suelo","documentacion/Urban_Atlas_simbologia.sld"],
];
export function CopernicusDownloads({onLoad}:{onLoad?:()=>void}){
 return <section className="card cp-downloads"><div className="card-heading"><div><h3>Datos reales preparados para el TFM</h3><p className="muted">Copias derivadas de Copernicus; los archivos originales se mantienen sin cambios.</p></div></div>{files.map(([name,desc,path])=><div className="download-row" key={path}><div className="file-icon"><FileText size={21}/></div><div><b>{name}</b><small>{desc}</small></div>{path.endsWith(".csv")&&onLoad&&<button className="secondary" onClick={onLoad}>Analizar tabla</button>}<a className="secondary" href={A+path} download><Download size={17}/> Descargar</a></div>)}<div className="official-attribution">Fuente: Copernicus Land Monitoring Service (CLMS), European Environment Agency (EEA), con financiación de la Unión Europea. Elaboración propia mediante reproyección, recorte y análisis de los datos originales. <a href="https://land.copernicus.eu/en/data-policy" target="_blank" rel="noreferrer">Condiciones de reutilización</a>. Todos los derivados se recortaron al ámbito de estudio; no contienen las temperaturas de UNIZAR.</div></section>;
}
export function CopernicusDocs(){
 return <section className="card cp-docs"><div className="card-heading"><div><h3>Fuentes, metodología y control de calidad</h3><p className="muted">Actualización 26/12/2026 · Copernicus y UNIZAR</p></div></div>
 <div className="cp-doc-grid">
 <article><h3><Leaf size={18}/> Cobertura arbórea 2024</h3><dl><dt>Producto</dt><dd>Tree Cover Density, 10 m (CLMS)</dd><dt>Versión</dt><dd>Edición 01.00 según XML; el producto 2024 validado es V01_R00. El TIFF RAW exportado no identifica la revisión de tesela.</dd><dt>CRS de entrada</dt><dd>WGS 84 / UTM 30N (EPSG:32630)</dd><dt>CRS de análisis</dt><dd>EPSG:25830 · 10 m</dd><dt>Unidad</dt><dd>% de superficie cubierta por copas (0–100); 255 = NoData</dd></dl><div className="cp-links"><a href="https://doi.org/10.2909/e677441e-fb94-431c-b4f9-304f10e4dfd8" target="_blank" rel="noreferrer">DOI oficial <ExternalLink size={14}/></a><a href={A+"documentacion/TCD_metadatos.xml"} download>Metadatos XML <Download size={14}/></a><a href={A+"documentacion/TCD_manual_v2.6.pdf"} target="_blank" rel="noreferrer">Manual técnico v2.6 (08/10/2026)</a><a href="https://land.copernicus.eu/en/technical-library/validation-report-tree-cover-density-2024" target="_blank" rel="noreferrer">Informe de validación 2024 (fuente oficial)</a></div><small>Informe 2024 localizado en Copernicus; pendiente de incorporar una copia a la Biblioteca. El informe de 2015 no sustituye al de 2024.</small></article>
 <article><h3><Layers size={18}/> Urban Atlas 2021</h3><dl><dt>Producto</dt><dd>Land Cover/Land Use · Zaragoza ES005L2</dd><dt>Versión</dt><dd>V01_R01 · 31/08/2026 (fecha de revisión, no año de datos)</dd><dt>CRS de entrada</dt><dd>ETRS89 / LAEA Europe (EPSG:3035)</dd><dt>CRS de análisis</dt><dd>EPSG:25830 · vectorial</dd><dt>Escala de producto</dt><dd>Unidad mínima de cartografía: 0,25 ha urbana / 1 ha rural.</dd></dl><div className="cp-links"><a href="https://doi.org/10.2909/05ae1ee1-e550-4e66-b74d-4926322d981a" target="_blank" rel="noreferrer">DOI oficial <ExternalLink size={14}/></a><a href={A+"documentacion/Urban_Atlas_metadatos.xml"} download>Metadatos XML <Download size={14}/></a><a href={A+"documentacion/Urban_Atlas_manual_v1.0.3.pdf"} target="_blank" rel="noreferrer">Manual técnico v1.0.3</a><a href={A+"documentacion/Urban_Atlas_validacion_v1.0.pdf"} target="_blank" rel="noreferrer">Informe de validación v1.0 (29/04/2026)</a></div><small>Los códigos 14110, 14120 y 14130 distinguen el acceso público, privado y desconocido; no equivalen a todo el arbolado urbano.</small></article>
 </div>
 <div className="cp-doc-section"><h3>Ámbito y alineación espacial</h3><p>ETRS89 / UTM zona 30N (EPSG:25830). Xmin: 668200; Xmax: 683500; Ymin: 4605300; Ymax: 4620600. 234,09 km². La malla geométrica tiene 153 × 153 celdas de 100 m. La delimitación se ha contrastado con el <a href="https://grupoclima.unizar.es/ICUzgz2026/" target="_blank" rel="noreferrer">visor de UNIZAR</a> y queda pendiente de confirmación definitiva con los GeoTIFF térmicos originales. La máscara térmica aún no se ha aplicado; el recuento previo de 23.104 celdas válidas queda pendiente de verificación con el original.</p><ol><li>TCD: se comprobó la banda de validez y el código 255. Reproyección por vecino más próximo a una rejilla de 10 m (1.530 × 1.530), sin interpolar porcentajes. El valor cero es válido. Para 100 m se calculó la media de los 100 subpíxeles válidos por celda.</li><li>Urban Atlas: reproyección y recorte de polígonos; se conservaron los atributos originales, añadiendo superficie recortada e identificador web. Se aplicó la simbología oficial por código. Las imágenes de visualización son rásteres de 10 m; para análisis vectorial y porcentajes precisos se utiliza el GeoPackage.</li><li>La malla y el límite son derivados geométricos, no resultados térmicos de UNIZAR; la capa térmica original se conserva como visor externo.</li></ol></div>
 <div className="cp-checks"><div><CheckCircle2 size={20}/><b>2.340.900 píxeles TCD válidos</b><small>100 % de cobertura. Ningún NoData dentro del ámbito.</small></div><div><CheckCircle2 size={20}/><b>6.943 polígonos Urban Atlas</b><small>De 24.913 elementos de origen; cobertura visual de todo el rectángulo.</small></div><div><CheckCircle2 size={20}/><b>23.409 celdas de 100 m</b><small>Rejilla provisional alineada con los límites del visor térmico.</small></div></div>
 <div className="notice"><Info size={20}/><span><b>Limitación temporal:</b> Urban Atlas representa 2021, TCD 2024 y el visor térmico 2026. Las modificaciones urbanas y del arbolado entre fechas pueden influir en la relación analizada. El resultado representa una comparación entre años, no una prueba causal. No existen aún temperaturas vinculadas a la tabla de 100 m.</span></div>
 <p className="muted cp-attribution">Fuente: Copernicus Land Monitoring Service (CLMS), European Environment Agency (EEA), con financiación de la Unión Europea. Elaboración propia mediante reproyección, recorte y análisis de los datos originales. <a href="https://land.copernicus.eu/en/data-policy" target="_blank" rel="noreferrer">Política de datos CLMS</a>. No implica respaldo oficial de la Unión Europea o UNIZAR.</p>
 </section>;
}

export function ScientificCharts(){
 const [data,setData]=useState<Dataset|null>(null),[error,setError]=useState("");
 useEffect(()=>{let active=true;getData().then(d=>active&&setData(d)).catch(e=>active&&setError(e.message));return()=>{active=false;};},[]);
 const stats=useMemo(()=>{if(!data)return null;const counts=[0,0,0,0,0,0],grid=[0,0,0,0,0,0],bin=(v:number)=>v===0?0:Math.min(5,Math.ceil(v/20));for(const v of data.tree)if(v<=100)counts[bin(v)]++;for(let i=0;i<153*153;i++){const v=data.means.getFloat32(i*4,true);if(Number.isFinite(v)&&v>=0&&v<=100)grid[bin(v)]++;}const labels=["0 %",">0–20 %",">20–40 %",">40–60 %",">60–80 %",">80–100 %"];return {counts:counts.map((value,i)=>({label:labels[i],value})),grid:grid.map((value,i)=>({label:labels[i],value})),classes:[...data.meta.legend].sort((a,b)=>b.area_m2-a.area_m2).map(c=>({label:c.code+" · "+c.label,value:c.area_m2/1e6,color:c.color})),green:data.meta.legend.filter(c=>["14110","14120","14130"].includes(c.code)).map(c=>({label:c.label,value:c.area_m2/1e6,color:c.color}))};},[data]);
 const src="Copernicus CLMS / EEA / UE · elaboración propia · ámbito de estudio";const tcdSrc=src+" · https://doi.org/10.2909/e677441e-fb94-431c-b4f9-304f10e4dfd8";const uaSrc=src+" · https://doi.org/10.2909/05ae1ee1-e550-4e66-b74d-4926322d981a";
 return <section className="card research-science"><div className="card-heading"><div><h3>Gráficos con datos oficiales</h3><p className="muted">Resultados descriptivos de Copernicus; no incluyen anomalías térmicas.</p></div><span className="status real"><i/> Datos reales</span></div>{error?<p role="alert">{error}</p>:!stats?<p>Cargando datos verificados…</p>:<div className="research-chart-grid"><BarChart title="Cobertura arbórea 2024 · 10 m" rows={stats.counts} unit="píxeles" source={tcdSrc} filename="TCD-2024-pixeles"/><BarChart title="Cobertura media por celda de 100 m" rows={stats.grid} unit="celdas" source={tcdSrc+" · malla provisional"} filename="TCD-2024-celdas"/><BarChart title="Zonas verdes por tipo de acceso · 2021" rows={stats.green} unit="km²" source={uaSrc+" · Urban Atlas"} filename="Urban-Atlas-acceso"/><BarChart title="Usos del suelo · Urban Atlas 2021" rows={stats.classes} unit="km²" source={uaSrc+" · áreas vectoriales recortadas"} filename="Urban-Atlas-usos"/></div>}<div className="notice">Los datos térmicos de UNIZAR están pendientes. No se calcula la correlación con temperatura ni se presentan resultados simulados como reales. Urban Atlas 2021 y TCD 2024 representan años distintos.</div></section>;
}
