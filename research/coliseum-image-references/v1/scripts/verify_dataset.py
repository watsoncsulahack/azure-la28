#!/usr/bin/env python3
"""Verify catalog, provenance, component map and file hashes offline. Script: CC0 1.0."""
import json,csv,hashlib
from pathlib import Path

def main():
 root=Path(__file__).resolve().parents[1];c=json.loads((root/'catalog.json').read_text());images=c['images'];ids={r['id'] for r in images};assert len(ids)==c['image_count']==32
 with (root/'catalog.csv').open(encoding='utf-8-sig',newline='') as f:assert len(list(csv.DictReader(f)))==len(images)
 hashes=set()
 for r in images:
  assert r['commercial_use_under_photo_license'] and r['adaptations_under_photo_license']
  assert r['license_family'] in ['CC0','CC BY','CC BY-SA']
  assert r['creator'] and r['license_url'] and r['source_permalink'] and r['attribution']
  for k,h in [('image_file','sha256'),('preview_file','preview_sha256')]:
   f=root/r[k];assert f.is_file(),f;assert hashlib.sha256(f.read_bytes()).hexdigest()==r[h],f
  assert r['sha256'] not in hashes;hashes.add(r['sha256'])
  e=json.loads((root/r['source_evidence_file']).read_text());assert e['commons_api_page']['revisions'][0]['revid']==r['source_page_revision']
  assert e['commons_api_page']['imageinfo'][0]['extmetadata']['LicenseShortName']['value']==r['license']
  assert r['included_width']<=3840 and r['included_height']>0
 for action in json.loads((root/'model-integration-map.json').read_text())['actions']:assert set(action['reference_ids'])<=ids
 manifest=json.loads((root/'checksums.json').read_text())
 for name,value in manifest['files'].items():assert hashlib.sha256((root/name).read_bytes()).hexdigest()==value['sha256'],name
 print('Verified 32 unique images, 32 source revision records, catalog parity, component links and '+str(len(manifest['files']))+' file hashes.')
if __name__=='__main__':main()
