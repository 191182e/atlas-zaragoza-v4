"""Preparar V4 sin reprocesar Copernicus. Uso: /usr/bin/python3 scripts/prepare-socio.py SECCIONES.gpkg MANZANAS.json EDADES.csv docs/social
GDAL/OGR, NumPy, Pillow. No se exportan los grupos anonimizados ni otros atributos sensibles.
"""
import sys,json,csv,math,hashlib
from pathlib import Path
from osgeo import ogr,gdal,osr
import numpy as np
from PIL import Image
ogr.UseExceptions(); gdal.UseExceptions()
ine_path,mzn_path,age_path,out=map(Path,sys.argv[1:]); out.mkdir(parents=True,exist_ok=True)
srs=osr.SpatialReference(); srs.ImportFromEPSG(25830); srs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
wgs=osr.SpatialReference();wgs.ImportFromEPSG(4326);wgs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
trans=osr.CoordinateTransformation(srs,wgs)
extent=[668200,4605300,683500,4620600]; xmin,ymin,xmax,ymax=extent; N=1530
bbox=ogr.CreateGeometryFromWkt(f'POLYGON (({xmin} {ymin},{xmin} {ymax},{xmax} {ymax},{xmax} {ymin},{xmin} {ymin}))')
OUT=ogr.GetDriverByName('GPKG').CreateDataSource(str(out/'socioeconomia_2024_REVISION.gpkg'))
FIELDS={
 'renta_persona_eur':('Renta neta media por persona','€/año','31277'),
 'renta_hogar_eur':('Renta neta media por hogar','€/año','31277'),
 'mediana_uc_eur':('Mediana de renta por unidad de consumo','€/año','31277'),
 'poblacion_seccion':('Población de la sección','personas','31285'),
 'pct_65_mas':('Población de 65 años o más','%','31285'),
 'pct_menor18':('Población menor de 18 años','%','31285'),
 'pct_bajo60_mediana':('Población con ingresos por unidad de consumo inferiores al 60 % de la mediana','%','31282'),
 'gini':('Índice de Gini','% (escala 0–100)','37724'),
 'p80_p20':('Relación P80/P20','índice','37724')}
INE_SRC='Instituto Nacional de Estadística (INE) · ADRH 2024'
MZN_SRC='Ayuntamiento de Zaragoza · Cátedra de Territorio y Visualización de datos · ficha 4260'
MZN_URL='https://www.zaragoza.es/web/espacio-de-datos/servicio/catalogo/4260'
def normalize_polygon(g):
 if not g or g.IsEmpty(): return None
 result=ogr.Geometry(ogr.wkbMultiPolygon)
 def add(it):
  t=ogr.GT_Flatten(it.GetGeometryType())
  if t==ogr.wkbPolygon and it.GetArea()>0:result.AddGeometry(it)
  elif t in (ogr.wkbMultiPolygon,ogr.wkbGeometryCollection):
   for j in range(it.GetGeometryCount()):add(it.GetGeometryRef(j))
 add(g)
 return result if result.GetGeometryCount() else None
def make_ds(group,rows,propkeys):
 lyr=OUT.CreateLayer(group,srs,ogr.wkbMultiPolygon)
 lyr.CreateField(ogr.FieldDefn('web_id',ogr.OFTInteger))
 for k in propkeys:
  lyr.CreateField(ogr.FieldDefn(k,ogr.OFTString if k in ['codigo','municipio','estado','fuente'] else ogr.OFTReal))
 mem=ogr.GetDriverByName('Memory').CreateDataSource(''); ml=mem.CreateLayer('t',srs,ogr.wkbMultiPolygon);ml.CreateField(ogr.FieldDefn('web_id',ogr.OFTInteger))
 props=[None];geo=[]
 for i,(g,p) in enumerate(rows,1):
  props.append(p)
  for layer in (lyr,ml):
   ft=ogr.Feature(layer.GetLayerDefn()); ft.SetField('web_id',i)
   if layer==lyr:
    for k in propkeys:
     if p.get(k) is not None:ft.SetField(k,p[k])
   ft.SetGeometry(g);layer.CreateFeature(ft)
  g2=g.Clone();g2.Transform(trans)
  geo.append({'type':'Feature','geometry':json.loads(g2.ExportToJson(options=['COORDINATE_PRECISION=6'])),'properties':p})
 with (out/(group+'.geojson')).open('w',encoding='utf8') as f:json.dump({'type':'FeatureCollection','features':geo},f,ensure_ascii=False,separators=(',',':'),allow_nan=False)
 with (out/(group+'.csv')).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.DictWriter(f,fieldnames=propkeys,delimiter=';');w.writeheader();w.writerows(p for _,p in rows)
 ds=gdal.GetDriverByName('MEM').Create('',N,N,1,gdal.GDT_UInt16); ds.SetGeoTransform((xmin,10,0,ymax,0,-10));ds.SetProjection(srs.ExportToWkt())
 gdal.RasterizeLayer(ds,[1],ml,options=['ATTRIBUTE=web_id'])
 ar=ds.ReadAsArray().astype('<u2');ar.tofile(out/(group+'-ids.bin'))
 return props,ar
src=ogr.Open(str(ine_path)); l=src.GetLayerByName('secciones_recortadas_2024')
assert l.GetFeatureCount()==502 and l.GetSpatialRef().GetAuthorityCode(None)=='25830'
ine=[]
for f in l:
 g=normalize_polygon(f.GetGeometryRef());assert g and g.IsValid()
 p={'codigo':f['CUSEC'],'municipio':f['NMUN'],'estado':'Unión cartográfica provisional; no publicar todavía','fuente':INE_SRC}
 for k in FIELDS:
  val=f[k];p[k]=val if val is not None and math.isfinite(val) else None
 assert all(p[k] is None or 0<=p[k]<=100 for k in ['pct_65_mas','pct_menor18','pct_bajo60_mediana','gini'])
 ine.append((g,p))
ine_keys=['codigo','municipio','estado','fuente']+list(FIELDS)
ip,ia=make_ds('ine_secciones_PROVISIONAL',ine,ine_keys)
j=json.loads(mzn_path.read_bytes()); assert j['crs']['properties']['name'].endswith('25830') and j['numberReturned']==len(j['features'])==j['numberMatched']
mzn=[]; yearly=[f for f in j['features'] if f['properties']['year']==2024]; invalid=[];outside=0; suppressed=0; covered=0
codes=[f['properties']['cod_man'] for f in yearly];assert len(codes)==len(set(codes))==2840
age_codes={r['COD_MAN'] for r in csv.DictReader(age_path.open())}; assert len(age_codes)==len({c.zfill(8) for c in age_codes})
matches=len({c.zfill(8) for c in age_codes}&set(codes))
for f in yearly:
 p=f['properties'];g=ogr.CreateGeometryFromJson(json.dumps(f['geometry']))
 if not g.IsValid():invalid.append(p['cod_man']);continue
 if not g.Intersects(bbox):outside+=1;continue
 g=normalize_polygon(g.Intersection(bbox))
 if not g:outside+=1;continue
 assert g.IsValid()
 pop=p.get('pob');v=p.get('isv')
 # Conservar ausentes como nulos; no publicar indicadores de grupos ni usar dato suprimido.
 v=float(v) if isinstance(v,(int,float)) and math.isfinite(v) and isinstance(pop,(int,float)) and pop>10 else None
 if v is None:suppressed+=1
 else:covered+=1
 mzn.append((g,{'codigo':p['cod_man'],'estado':'Indicador municipal publicado' if v is not None else 'Sin dato publicado utilizable','fuente':MZN_SRC,'isv':v}))
mp,ma=make_ds('manzanas_ISV_2024',mzn,['codigo','estado','fuente','isv'])
OUT=None
palette=['#edf4f8','#bdd8e7','#86b2cd','#497f9e','#16476a']
isvpalette=['#f6eadb','#eec99c','#df9c61','#bf683e','#873b33']
meta={'groups':{'ine':{'records':ip,'ids':'ine_secciones_PROVISIONAL-ids.bin','count':len(ine),'label':'Secciones 2024 · unión provisional'},'municipal':{'records':mp,'ids':'manzanas_ISV_2024-ids.bin','count':len(mzn),'label':'Manzanas estadísticas · ISV 2024'}},'layers':[]}
def chart(key,group,field,label,unit,url,props,ar,colors):
 values=np.array([np.nan if p is None or p[field] is None else float(p[field]) for p in props]);valid=values[np.isfinite(values)]
 # Intervalos de igual amplitud, extremos calculados en los valores publicados (no datos simulados).
 low=float(valid.min());high=float(valid.max());edges=np.linspace(low,high,6)
 bins=np.searchsorted(edges[1:-1],values,side='right')
 lookup=np.zeros((len(props),4),dtype='uint8');lookup[1:]=[174,181,183,120]
 entries=[]
 for i,c in enumerate(colors):
  rgb=tuple(bytes.fromhex(c[1:]));mask=np.isfinite(values)&(bins==i);lookup[mask]=[*rgb,255]
  entries.append({'color':c,'from':float(edges[i]),'to':float(edges[i+1]),'last':i==4,'count':int(mask.sum())})
 Image.fromarray(lookup[ar],'RGBA').save(out/(key+'.png'),optimize=True)
 meta['layers'].append({'key':key,'group':group,'field':field,'name':label,'unit':unit,'file':key+'.png','source':INE_SRC if group=='ine' else MZN_SRC,'url':url,'year':'2024','legend':entries,'missing':len(props)-1-len(valid),'valid':len(valid),'min':low,'max':high})
for k,(label,unit,t) in FIELDS.items():chart('soc_'+k,'ine',k,label,unit,f'https://www.ine.es/jaxiT3/Tabla.htm?t={t}',ip,ia,palette)
chart('soc_isv','municipal','isv','Vulnerabilidad social · ISV','índice',MZN_URL,mp,ma,isvpalette)
control={'fecha':'2026-12-29','crs':25830,'extent':extent,'ine_secciones':len(ine),'ine_union':'PROVISIONAL: seccionado 2024/2025 por confirmar','municipal_registros_originales':len(j['features']),'municipal_registros_2024':len(yearly),'municipal_invalidas_excluidas':invalid,'municipal_fuera_ambito':outside,'municipal_recortadas':len(mzn),'municipal_isv_validos':covered,'municipal_isv_sin_dato':suppressed,'municipal_edades_codigos':len(age_codes),'municipal_edades_coincidencias_normalizadas_8_digitos':matches,'municipal_edades_no_incorporadas':'Porcentajes fuera de rango y criterio de anonimización pendiente; no reconstruir grupos omitidos','fuentes':{'ine':str(ine_path.name),'isv':str(mzn_path.name),'isv_catalogo':MZN_URL},'sha256_original_isv':hashlib.sha256(mzn_path.read_bytes()).hexdigest()}
meta['control']=control
(out/'meta.json').write_text(json.dumps(meta,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf8')
(out/'control.json').write_text(json.dumps(control,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps(control,ensure_ascii=False,indent=2))
