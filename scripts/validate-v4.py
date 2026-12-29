"""Verificar integridad de las capas locales y derivados de visualización."""
import json,sys,math
from pathlib import Path
from osgeo import ogr
from PIL import Image
import numpy as np
root=Path(sys.argv[1] if len(sys.argv)>1 else 'docs')
social=root/'social'
j=json.loads((social/'meta.json').read_text())
assert len(j['layers'])==10
for k,g in j['groups'].items():
 a=np.fromfile(social/g['ids'],dtype='<u2').reshape((1530,1530))
 assert a.max()<len(g['records'])==g['count']+1
 assert g['records'][0] is None
 for l in [x for x in j['layers'] if x['group']==k]:
  colors=np.zeros((len(g['records']),4),dtype='uint8');colors[1:]=[174,181,183,120]
  n=0
  for i,r in enumerate(g['records'][1:],1):
   v=r[l['field']]
   if v is None:continue
   n+=1
   b=[q for q in l['legend'] if q['from']<=v and (v<q['to'] or q['last'] and v<=q['to'])]
   assert len(b)==1,(l['key'],v)
   colors[i]=[*bytes.fromhex(b[0]['color'][1:]),255]
  assert n==l['valid'] and g['count']-n==l['missing']
  assert sum(x['count'] for x in l['legend'])==n
  px=np.array(Image.open(social/l['file']).convert('RGBA'))
  assert px.shape==(1530,1530,4)
  assert np.array_equal(px,colors[a]),l['key']
 print(k,'IDs y colores coinciden',g['count'],'registros')
ds=ogr.Open(str(social/'socioeconomia_2024_REVISION.gpkg'))
for name,n in [('ine_secciones_PROVISIONAL',502),('manzanas_ISV_2024',2607)]:
 l=ds.GetLayerByName(name); assert l.GetFeatureCount()==n
 assert l.GetSpatialRef().GetAuthorityCode(None)=='25830'
 assert all(f.GetGeometryRef().IsValid() for f in l)
 geo=json.loads((social/(name+'.geojson')).read_text()); assert len(geo['features'])==n
 print(name,n,'geometrías válidas y CRS EPSG:25830')
c=root/'copernicus';m=json.loads((c/'data.json').read_text());assert m['pixels']==1530 and m['epsg']==25830
assert (c/'tcd-values.bin').stat().st_size==1530*1530
assert (c/'ua-ids.bin').stat().st_size==1530*1530*2
assert (c/'tcd-means.bin').stat().st_size==153*153*4
assert 'Olena Koval' in (root/'index.html').read_text() and (root/'.nojekyll').is_file()
print('VALIDACIÓN DE DATOS OK')
