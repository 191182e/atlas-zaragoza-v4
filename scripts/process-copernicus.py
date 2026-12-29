"""Generate derived GIS and web files. Usage: /usr/bin/python3 scripts/process-copernicus.py ORIGINALS_DIR OUT_GIS OUT_WEB
Original files are read-only; clip extent is the provisional UNIZAR thermal grid.
Requires GDAL Python, numpy, Pillow.
"""
import sys, pathlib, glob, os, json, csv, hashlib, xml.etree.ElementTree as ET
import numpy as np
from osgeo import gdal, ogr, osr
from PIL import Image
gdal.UseExceptions();ogr.UseExceptions();osr.UseExceptions()
src, gis, web = map(pathlib.Path,sys.argv[1:4])
gis.mkdir(parents=True,exist_ok=True);web.mkdir(parents=True,exist_ok=True)
XMIN,YMIN,XMAX,YMAX=668200,4605300,683500,4620600
N=1530; step=10; GT=(XMIN,10,0,YMAX,0,-10)
utm=osr.SpatialReference();utm.ImportFromEPSG(25830);utm.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
wgs=osr.SpatialReference();wgs.ImportFromEPSG(4326);wgs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
trans=osr.CoordinateTransformation(utm,wgs)
tcd=next(src.glob('*TCD_(Raw).tiff'));ua=next(src.glob('CLMS_UA*.fgb'))
def sha(p):
 h=hashlib.sha256()
 with open(p,'rb') as f:
  for b in iter(lambda:f.read(1024**2),b''): h.update(b)
 return h.hexdigest()
tcdhash=sha(tcd); uahash=sha(ua)
r=gdal.Open(str(tcd)); a=r.GetRasterBand(1).ReadAsArray(); mask=r.GetRasterBand(2).ReadAsArray()
assert r.GetSpatialRef().GetAuthorityCode(None)=='32630' and r.RasterCount==2
assert np.array_equal(a==255,mask==0) and set(np.unique(mask))=={0,1}
valid=mask==1; assert np.all((a[valid]>=0)&(a[valid]<=100)&(a[valid]==np.trunc(a[valid])))
single=gdal.GetDriverByName('MEM').Create('',r.RasterXSize,r.RasterYSize,1,gdal.GDT_Byte)
single.SetGeoTransform(r.GetGeoTransform());single.SetProjection(r.GetProjection());single.GetRasterBand(1).SetNoDataValue(255)
single.GetRasterBand(1).WriteArray(np.where(valid,a,255).astype('uint8'))
tif=gis/'TCD_2024_Zaragoza_10m_EPSG25830.tif'
out=gdal.Warp(str(tif),single,format='GTiff',dstSRS='EPSG:25830',outputBounds=(XMIN,YMIN,XMAX,YMAX),width=N,height=N,resampleAlg='near',srcNodata=255,dstNodata=255,outputType=gdal.GDT_Byte,creationOptions=['COMPRESS=DEFLATE','TILED=YES'])
out.SetMetadata({'SOURCE':'Copernicus Land Monitoring Service Tree Cover Density 2024 (raw Browser export)','SOURCE_DOI':'https://doi.org/10.2909/e677441e-fb94-431c-b4f9-304f10e4dfd8','SOURCE_FILE':tcd.name,'SOURCE_SHA256':tcdhash,'PROCESSING':'Masked band 2; 255 NoData; nearest neighbour to EPSG:25830; 10 m aligned to provisional UNIZAR grid','UNITS':'percent'})
out.GetRasterBand(1).SetUnitType('%');out.GetRasterBand(1).SetDescription('Densidad de cobertura arbórea (%)')
tree=out.GetRasterBand(1).ReadAsArray();assert out.GetGeoTransform()==GT;out=None
assert (tree<=100).all(), 'Missing or invalid TCD pixels in required area'
tree.tofile(web/'tcd-values.bin')
# Distinct zero / no data and five 20% bins (positive 1–20 etc.).
tree_colors=['#f1f0e9','#dce9b9','#a8d18c','#69a969','#337e4f','#144c36']
tc=np.array([[int(c[i:i+2],16) for i in [1,3,5]] for c in tree_colors],np.uint8)
classes=np.where(tree==0,0,np.minimum(5,(tree.astype(int)-1)//20+1))
rgba=np.zeros((N,N,4),np.uint8);rgba[:,:,:3]=tc[classes];rgba[:,:,3]=255
Image.fromarray(rgba).save(web/'tcd.png',optimize=True)

# Work from original vector; project to common CRS and clip. Preserve full attribute fields.
gpkg=gis/'Urban_Atlas_2021_Zaragoza_25830.gpkg'
if gpkg.exists():gpkg.unlink()
rawv=ogr.Open(str(ua));assert rawv.GetLayer().GetFeatureCount()==24913
assert rawv.GetLayer().GetSpatialRef().GetAuthorityCode(None)=='3035';rawv=None
gdal.VectorTranslate(str(gpkg),str(ua),format='GPKG',dstSRS='EPSG:25830',layerName='usos_suelo',geometryType='PROMOTE_TO_MULTI',makeValid=True,options=['-clipdst',str(XMIN),str(YMIN),str(XMAX),str(YMAX),'-lco','SPATIAL_INDEX=YES'])
v=ogr.Open(str(gpkg),1);layer=v.GetLayer(); assert layer.GetFeatureCount()==6943
layer.CreateField(ogr.FieldDefn('area_clip_m2',ogr.OFTReal))
layer.CreateField(ogr.FieldDefn('web_id',ogr.OFTInteger))
ns={'se':'http://www.opengis.net/se','ogc':'http://www.opengis.net/ogc'}
sld=ET.parse(next(src.glob('*.sld')))
styles={}
for item in sld.findall('.//se:Rule',ns):
 c=item.find('.//ogc:Literal',ns); name=item.find('se:Name',ns)
 fill=[x.text for x in item.findall('.//se:SvgParameter',ns) if x.attrib.get('name')=='fill']
 if c is not None and fill: styles[c.text]={'label_original':name.text.split(': ',1)[-1],'color':fill[0]}
es={'11100':'Tejido urbano continuo','11210':'Tejido urbano discontinuo denso','11220':'Tejido urbano discontinuo de densidad media','11230':'Tejido urbano discontinuo de baja densidad','11240':'Tejido urbano discontinuo de muy baja densidad','11300':'Estructuras aisladas','12100':'Áreas industriales, comerciales, públicas, militares y privadas','12210':'Vías rápidas y terrenos asociados','12220':'Otras vías y terrenos asociados','12230':'Ferrocarriles y terrenos asociados','12300':'Zonas portuarias','12400':'Aeropuertos','13100':'Extracción minera y vertederos','13300':'Obras en construcción','13400':'Terrenos sin uso actual','14110':'Zonas verdes urbanas · acceso público','14120':'Zonas verdes urbanas · acceso privado','14130':'Zonas verdes urbanas · acceso desconocido','14200':'Instalaciones deportivas y de ocio','21000':'Tierras de cultivo anual','22000':'Cultivos permanentes','23000':'Pastos','24000':'Cultivos complejos y mixtos','31000':'Bosques','32000':'Vegetación herbácea','33000':'Espacios abiertos con poca o ninguna vegetación','40000':'Humedales','50000':'Agua','91000':'Sin datos (nubes y sombras)','92000':'Sin datos (imagen ausente)'}
features=[None];areas={};sumarea=0
layer.StartTransaction()
for j,ft in enumerate(layer,1):
 geom=ft.GetGeometryRef();assert geom.IsValid()
 c=ft.GetField('code_2021');assert c in styles and c in es, c
 area=geom.GetArea(); ft.SetField('area_clip_m2',area);ft.SetField('web_id',j);layer.SetFeature(ft)
 sumarea+=area;areas[c]=areas.get(c,0)+area
 features.append({'code':c,'id':ft.GetField('identifier'),'area_m2':round(area,2),'class_original':ft.GetField('class_2021')})
layer.CommitTransaction()
v.FlushCache();layer.ResetReading()
id_ds=gdal.GetDriverByName('MEM').Create('',N,N,1,gdal.GDT_UInt16);id_ds.SetGeoTransform(GT);id_ds.SetProjection(utm.ExportToWkt());id_ds.GetRasterBand(1).Fill(0)
gdal.RasterizeLayer(id_ds,[1],layer,options=['ATTRIBUTE=web_id'])
ids=id_ds.GetRasterBand(1).ReadAsArray();assert (ids>0).all() and ids.max()<=6943
ids.astype('<u2').tofile(web/'ua-ids.bin')
assert abs(sumarea-234090000)<1000, sumarea
# Create RGBA layers at 10 m, with query ID map matching precisely the rendered pixel.
color_map=np.zeros((len(features),4),np.uint8);code_map=np.zeros(len(features),np.int32)
for j,f in enumerate(features[1:],1):
 color=styles[f['code']]['color'];color_map[j]=[int(color[i:i+2],16) for i in [1,3,5]]+[255];code_map[j]=int(f['code'])
base=color_map[ids]
Image.fromarray(base).save(web/'urban.png',optimize=True)
pixel_code=code_map[ids]
for c in [14110,14120,14130]:
 rr=base.copy();rr[:,:,3]=np.where(pixel_code==c,255,0);rr[rr[:,:,3]==0,:3]=0;Image.fromarray(rr).save(web/f'green-{c}.png',optimize=True)
v=None;id_ds=None

# Exact 100 m arithmetic means of the aligned 10 m cells; full provisional grid before thermal mask.
means=tree.astype('float32').reshape(153,10,153,10).mean(axis=(1,3));assert means.shape==(153,153)
mfile=gis/'TCD_2024_Zaragoza_100m_EPSG25830.tif'
m=gdal.GetDriverByName('GTiff').Create(str(mfile),153,153,1,gdal.GDT_Float32,options=['COMPRESS=DEFLATE','TILED=YES'])
m.SetProjection(utm.ExportToWkt());m.SetGeoTransform((XMIN,100,0,YMAX,0,-100));m.GetRasterBand(1).SetNoDataValue(-9999);m.GetRasterBand(1).SetUnitType('%');m.GetRasterBand(1).WriteArray(means);m.SetMetadata({'SOURCE_DOI':'https://doi.org/10.2909/e677441e-fb94-431c-b4f9-304f10e4dfd8','PROCESSING':'Arithmetic mean of 100 valid aligned 10m subpixels per 100m cell; no thermal mask'});m=None
def poly(x1,y1,x2,y2):
 ring=ogr.Geometry(ogr.wkbLinearRing)
 for x,y in [(x1,y1),(x2,y1),(x2,y2),(x1,y2),(x1,y1)]:ring.AddPoint_2D(x,y)
 p=ogr.Geometry(ogr.wkbPolygon);p.AddGeometry(ring);return p
grid=gis/'Ambito_y_malla_TCD_100m.gpkg';grid.unlink(missing_ok=True)
d=ogr.GetDriverByName('GPKG').CreateDataSource(str(grid));l=d.CreateLayer('ambito',utm,ogr.wkbPolygon)
f=ogr.Feature(l.GetLayerDefn()); f.SetGeometry(poly(XMIN,YMIN,XMAX,YMAX));l.CreateFeature(f);f=None
l=d.CreateLayer('malla_100m',utm,ogr.wkbPolygon)
fields=[('celda_id',ogr.OFTString),('fila',ogr.OFTInteger),('columna',ogr.OFTInteger),('x_utm_m',ogr.OFTReal),('y_utm_m',ogr.OFTReal),('lon',ogr.OFTReal),('lat',ogr.OFTReal),('tree',ogr.OFTReal),('n_validos',ogr.OFTInteger)]
for name,typ in fields:l.CreateField(ogr.FieldDefn(name,typ))
l.StartTransaction()
with open(gis/'malla_TCD_100m.csv','w',encoding='utf-8',newline='') as fp:
 writer=csv.writer(fp);writer.writerow([n for n,_ in fields])
 for i in range(153):
  for j in range(153):
   x=XMIN+j*100;y=YMAX-i*100;xc=x+50;yc=y-50;lon,lat,_=trans.TransformPoint(xc,yc)
   mean=round(float(means[i,j]),2);val=[f'F{i+1:03d}_C{j+1:03d}',i+1,j+1,xc,yc,round(lon,8),round(lat,8),mean,100]
   writer.writerow(val);f=ogr.Feature(l.GetLayerDefn())
   for (k,_),vv in zip(fields,val):f.SetField(k,vv)
   f.SetGeometry(poly(x,y-100,x+100,y));l.CreateFeature(f)
l.CommitTransaction();d=None;means.astype('<f4').tofile(web/'tcd-means.bin')
p=poly(XMIN,YMIN,XMAX,YMAX);p.Segmentize(100);p.AssignSpatialReference(utm);p.TransformTo(wgs)
(web/'ambito.geojson').write_text(json.dumps({'type':'FeatureCollection','features':[{'type':'Feature','properties':{'id':'ZARAGOZA_ICU_2026','epsg':25830,'area_km2':234.09},'geometry':json.loads(p.ExportToJson())}]},separators=(',',':')),encoding='utf-8')
legend=[{'code':c,'label':es[c],**styles[c],'area_m2':round(areas[c],2)} for c in sorted(areas)]
summary={'extent':[XMIN,YMIN,XMAX,YMAX],'epsg':25830,'pixels':N,'grid_rows':153,'grid_cols':153,'tcd':{'source_file':tcd.name,'source_sha256':tcdhash,'version':'01.00 (metadatos de colección; exportación RAW no identifica la revisión de tesela)','source_epsg':32630,'valid_pixels':int((tree<=100).sum()),'zero_pixels':int((tree==0).sum()),'nodata_pixels':int((tree==255).sum()),'min':int(tree.min()),'max':int(tree.max()),'mean':round(float(tree.mean()),4)},'urban':{'source_file':ua.name,'source_sha256':uahash,'version':'V01_R01','source_epsg':3035,'features_original':24913,'features_clipped':len(features)-1,'covered_render_pixels':int((ids>0).sum()),'polygon_area_sum_m2':round(sumarea,2)},'legend':legend,'tree_legend':[{'label':x,'color':y} for x,y in zip(['0 %','1–20 %','21–40 %','41–60 %','61–80 %','81–100 %'],tree_colors)],'features':features}
(web/'data.json').write_text(json.dumps(summary,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
(gis/'verificacion.json').write_text(json.dumps({k:v for k,v in summary.items() if k!='features'},indent=2,ensure_ascii=False),encoding='utf-8')
assert sha(tcd)==tcdhash and sha(ua)==uahash
print(json.dumps({k:v for k,v in summary.items() if k not in ('features','legend','tree_legend')},indent=2,ensure_ascii=False))
