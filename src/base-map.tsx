"use client";
import {useEffect,useRef,useState} from "react";
import OLMap from "ol/Map.js";
import View from "ol/View.js";
import TileLayer from "ol/layer/Tile.js";
import OSM from "ol/source/OSM.js";
import proj4 from "proj4";
import {register} from "ol/proj/proj4.js";
proj4.defs("EPSG:25830","+proj=utm +zone=30 +ellps=GRS80 +units=m +no_defs +type=crs");
register(proj4);
export function BaseMap({x,y,res,w,h}:{x:number;y:number;res:number;w:number;h:number}){
 const ref=useRef<HTMLDivElement>(null),map=useRef<OLMap|null>(null);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{if(!ref.current)return;const source=new OSM();source.on("tileloaderror",()=>setFailed(true));source.on("tileloadend",()=>setFailed(false));const m=new OLMap({target:ref.current,controls:[],interactions:[],layers:[new TileLayer({source})],view:new View({projection:"EPSG:25830",center:[675850,4612950],resolution:30,constrainResolution:false,minResolution:0.1,maxResolution:1000})});map.current=m;return()=>{m.setTarget(undefined);m.dispose();map.current=null;};},[]);
 useEffect(()=>{const m=map.current;if(m){m.updateSize();m.getView().setCenter([x,y]);m.getView().setResolution(res);}},[x,y,res,w,h]);
 return <><div ref={ref} className="cp-base" aria-hidden="true"/>{failed&&<span className="cp-base-warning">Mapa base: conexión no disponible temporalmente</span>}</>;
}
