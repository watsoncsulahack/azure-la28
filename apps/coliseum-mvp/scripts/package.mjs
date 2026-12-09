import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
const spec=JSON.parse(await readFile(new URL('dist/data/venue.json',root)));
// The report command creates the evidence manifest after all checks.
// Do not replace it with only legacy reference dimensions during packaging.
const manifest=JSON.parse(await readFile(new URL('dist/data/manifest.json',root)));
if(manifest.revision!==spec.revision||!manifest.observationMetadata)throw Error('Run npm run report before packaging');
const result=spawnSync('python',['-c',`from pathlib import Path
import zipfile
root=Path(${JSON.stringify(fileURLToPath(root))})
with zipfile.ZipFile(root/'dist/coliseum-mvp-source.zip','w',zipfile.ZIP_DEFLATED) as z:
 for name in ['README.md','SOURCE.json','package.json','package-lock.json','scripts','dist']:
  p=root/name
  for f in ([p] if p.is_file() else sorted(p.rglob('*'))):
   if not f.is_file() or f.suffix in ['.zip','.pyc'] or '__pycache__' in f.parts: continue
   if f.suffix=='.glb' and ${JSON.stringify(spec.viewerVersion??spec.revision)} not in f.name: continue
   z.write(f,f.relative_to(root))
print('Source ZIP packaged')`],{stdio:'inherit'});
if(result.status!==0)process.exit(result.status??1);
