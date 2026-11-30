#!/usr/bin/env python3
"""Reproduce reference copies or fetch full originals. Curator script: CC0 1.0."""
import argparse,hashlib,json,urllib.request,time
from pathlib import Path

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--originals',action='store_true',help='Fetch full originals into originals/ rather than the included reference renditions.');args=parser.parse_args()
 root=Path(__file__).resolve().parents[1];catalog=json.loads((root/'catalog.json').read_text())
 for r in catalog['images']:
  original=args.originals;url=r['original_url'] if original else r['download_url'];dest=root/('originals/'+Path(r['image_file']).name if original else r['image_file']);dest.parent.mkdir(exist_ok=True)
  algorithm='sha1' if original else 'sha256';expected=r['original_sha1'] if original else r['sha256']
  if dest.exists() and hashlib.new(algorithm,dest.read_bytes()).hexdigest()==expected:
   print(r['id'],'verified existing');continue
  for attempt in range(3):
   try:
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'ColiseumReferenceDataset/1.0 (licensed architectural reference images)'}),timeout=90) as response:data=response.read()
    break
   except Exception:
    if attempt==2:raise
    time.sleep(2*(attempt+1))
  if hashlib.new(algorithm,data).hexdigest()!=expected:raise RuntimeError(r['id']+': remote bytes changed. Inspect saved evidence and current license before updating; existing file not overwritten.')
  dest.write_bytes(data);print(r['id'],'downloaded and verified',len(data),'bytes');time.sleep(.4)
if __name__=='__main__':main()
