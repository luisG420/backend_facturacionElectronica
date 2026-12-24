from pathlib import Path
import json, re, zipfile, hashlib
from pypdf import PdfReader
from openpyxl import load_workbook
root=Path.cwd(); sources=root.parent/'guiasFacturacionElexctronica'; out=root/'docs'/'sources'; out.mkdir(parents=True,exist_ok=True)
manifest=[]
for f in sources.iterdir():
 if f.suffix.lower() not in ('.pdf','.xlsx','.zip','.docx'): continue
 item={'file':f.name,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()}
 if f.suffix.lower()=='.pdf':
  reader=PdfReader(f); item['pages']=len(reader.pages)
  (out/(f.stem+'.txt')).write_text('\n'.join(f'\n--- PAGE {i+1} ---\n{p.extract_text()}' for i,p in enumerate(reader.pages)),encoding='utf-8')
 elif f.suffix.lower()=='.xlsx':
  wb=load_workbook(f,read_only=True,data_only=True); item['sheets']={s.title:s.max_row for s in wb}
  (out/(f.stem+'.json')).write_text(json.dumps({s.title:list(s.values) for s in wb},ensure_ascii=False,default=str),encoding='utf-8')
 elif f.suffix.lower()=='.zip':
  with zipfile.ZipFile(f) as z:
   item['entries']=z.namelist(); target=root/'resources'/('xsd' if 'XSD' in f.name else 'xsl'); target.mkdir(parents=True,exist_ok=True)
   for entry in z.infolist():
    if not (target/entry.filename).resolve().is_relative_to(target.resolve()): raise ValueError('Unsafe ZIP')
    z.extract(entry,target)
 else:
  from docx import Document
  d=Document(f); (out/(f.stem+'.txt')).write_text('\n'.join([p.text for p in d.paragraphs]+[' | '.join(c.text for c in r.cells) for t in d.tables for r in t.rows]),encoding='utf-8')
 manifest.append(item)
(out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps([{k:v for k,v in i.items() if k!='entries'} for i in manifest],ensure_ascii=False,indent=2))
sql=(root.parent/'BaseDatos_FacturacionThanix'/'facturacion_saas_thanix_sunat_2026_normalizada.sql').read_text(encoding='utf-8')
(root/'resources'/'schema-original.sql').write_text(sql,encoding='utf-8')
for name in ['empresas','empresa_usuarios','suscripciones','consumos_suscripcion','clientes','productos_servicios','series_comprobantes','configuraciones_sunat','certificados_digitales','documentos_fiscales','comprobantes','detalles_comprobante','detalle_tributos','notas_comprobante','resumenes_diarios','resumen_detalles','comunicaciones_baja','baja_detalles','archivos_documento','envios_sunat','cdr_sunat','trabajos_sunat','reglas_validacion_sunat','auditorias']:
 m=re.search(r'CREATE TABLE '+name+r' \(.*?\) ENGINE=InnoDB;',sql,re.S)
 print(m.group(0) if m else name)
