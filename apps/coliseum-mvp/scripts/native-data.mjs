import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {decodeNativeSurface} from '../dist/native-surface.js';

export async function readNativeData(){
  const base=new URL('../dist/data/',import.meta.url);
  const metadata=JSON.parse(await readFile(new URL('native-surface.json',base))),assets={};
  for(const[key,asset]of Object.entries(metadata.assets)){
    const file=await readFile(new URL(asset.file,base));
    if(file.byteLength!==asset.bytes||createHash('sha256').update(file).digest('hex')!==asset.sha256)throw Error(`Native asset integrity failure: ${key}`);
    assets[key]=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);
  }
  return {...decodeNativeSurface(metadata,assets),validationPoints:new Float32Array(assets.validationPoints)};
}
