#!/usr/bin/env python3
"""Fit reference-model profiles to native first returns, with spatial holdouts.

All measurements remain in the existing reversible native frame. Only vertical
geometry is fitted; horizontal registration is explicitly not re-estimated.
"""
import hashlib,json,sys,importlib.metadata as im
from pathlib import Path
import numpy as np
import laspy
from scipy.stats import binned_statistic

ROOT=Path(__file__).resolve().parents[3]
DATA=ROOT/'apps/coliseum-mvp/dist/data'
REPORT=ROOT/'analysis/coliseum-model/mvp-0.4.0'
WORK=ROOT/'work/hybrid'

def sha(path):
 with path.open('rb')as f:return hashlib.file_digest(f,'sha256').hexdigest()

def robust_fit(a,y,delta,weights=None):
 w=np.ones(len(y)) if weights is None else weights.copy()
 initial=w.copy()
 for _ in range(20):
  coef=np.linalg.lstsq(a*np.sqrt(w[:,None]),y*np.sqrt(w),rcond=None)[0]
  residual=a@coef-y
  new=initial*np.minimum(1,delta/np.maximum(abs(residual),1e-10))
  if np.max(abs(new-w))<1e-7:break
  w=new
 return coef

def radial_coordinates(x,z,p):
 inner=np.array([p['innerBowlLength']/2,p['innerBowlWidth']/2])
 outer=np.array([p['bowlLength']/2-3.8,p['bowlWidth']/2-3.8])
 lo=np.full(len(x),-.45);hi=np.full(len(x),1.5)
 for _ in range(26):
  t=(lo+hi)/2;rx=inner[0]+(outer[0]-inner[0])*t;rz=inner[1]+(outer[1]-inner[1])*t
  outside=(x/rx)**2+(z/rz)**2>1
  lo=np.where(outside,t,lo);hi=np.where(outside,hi,t)
 t=(lo+hi)/2
 angle=np.mod(np.arctan2(z/(inner[1]+(outer[1]-inner[1])*t),x/(inner[0]+(outer[0]-inner[0])*t)),2*np.pi)
 return np.degrees(angle),t

def build():
 WORK.mkdir(exist_ok=True,parents=True);REPORT.mkdir(exist_ok=True,parents=True)
 config=json.loads((DATA/'hybrid-config.json').read_text());spec=json.loads((DATA/'venue.json').read_text());p=spec['parameters']
 native=json.loads((DATA/'native-surface.json').read_text());frame=native['frame']
 sources=native['sources'];signature=[]
 for source in sources:
  path=ROOT/source['file'];digest=sha(path)
  if digest!=source['sha256']:raise ValueError('Raw LAZ integrity failure: '+str(path))
  signature.append(digest)
 frame_signature=hashlib.sha256(json.dumps(frame['threejs_to_utm_matrix_row_major'],sort_keys=True).encode()).hexdigest()
 cache=WORK/'raw-first-returns.npz';receipt=WORK/'raw-first-returns.json'
 cached=json.loads(receipt.read_text()) if receipt.exists() else {}
 if cache.exists() and cached.get('sourceHashes')==signature and cached.get('frameSHA256')==frame_signature and cached.get('cacheSHA256')==sha(cache):
  record=json.loads(receipt.read_text());points=np.load(cache)['points'];decoded=record['decodedRecords']
  print('Reusing locally decoded points with verified original LAZ hashes',flush=True)
 else:
  chunks=[];decoded=0;all_usable=0
  c,s=np.cos(frame['grid_rotation_radians']),np.sin(frame['grid_rotation_radians']);e0,n0=frame['origin_epsg6340_m'];h0=frame['field_reference_z_m']
  for source in sources:
   with laspy.open(ROOT/source['file'])as reader:
    for q in reader.chunk_iterator(1_000_000):
     ids=np.arange(len(q),dtype=np.int64)+decoded;decoded+=len(q)
     good=(q.withheld==0)&np.isin(q.classification,[1,2]);all_usable+=int(good.sum())
     good &= q.return_number==1
     e,n=np.asarray(q.x)[good]-e0,np.asarray(q.y)[good]-n0
     x,z=c*e+s*n,s*e-c*n
     mask=(x>=-270.5)&(x<270.5)&(z>=-230.5)&(z<230.5)
     chunks.append(np.column_stack([x[mask],np.asarray(q.z)[good][mask]-h0,z[mask],np.asarray(q.classification)[good][mask],(ids[good][mask]%5==0)]))
   print('Fully decoded '+Path(source['file']).name,flush=True)
  points=np.concatenate(chunks);del chunks
  np.savez_compressed(cache,points=points)
  record={'sourceHashes':signature,'decodedRecords':decoded,'usableAllReturnRecords':all_usable,'firstReturnsInWindow':len(points),'interpretation':'All return records inspected; first returns selected for visible-envelope fit. Source flags/classes retained in original LAZ.'}
  record['frameSHA256']=frame_signature;record['cacheSHA256']=sha(cache)
  receipt.write_text(json.dumps(record,indent=2)+'\n')
 x,y,z,classification,held=points.T;held=held.astype(bool)
 degrees,t=radial_coordinates(x,z,p)
 lo,hi=config['pilotDegrees'];pilot=(degrees>=lo)&(degrees<=hi)
 angular_distance=np.min(abs(degrees[:,None]-np.array(config['spatialHoldoutCentersDegrees'])),axis=1)
 block=pilot&(angular_distance<=config['spatialHoldoutHalfWidthDegrees'])
 buffered=pilot&(angular_distance<=config['spatialHoldoutHalfWidthDegrees']+config['spatialTrainingBufferDegrees'])
 fx0,fz0,fx1,fz1=config['fieldFitBoxXZ'];field=(x>=fx0)&(x<=fx1)&(z>=fz0)&(z<=fz1)
 sx0,sx1=config['fieldSpatialHoldoutX'];field_block=field&(x>=sx0)&(x<=sx1)
 field_buffer=field&(x>=sx0-config['fieldTrainingBufferM'])&(x<=sx1+config['fieldTrainingBufferM'])
 excluded=np.zeros(len(points),bool)
 for ex in config['trainingExclusions']:
  a,b,c,d=ex['boundsXZ'];excluded|=(x>=a)&(x<=c)&(z>=b)&(z<=d)
 # Any spatially withheld record is excluded from ALL fitting and benchmark meshing.
 training=~held&~buffered&~field_buffer
 split_audit={'trainingReturns':int(training.sum()),'recordHoldoutTrainingOverlap':int((training&held).sum()),'spatialHoldoutTrainingOverlap':int((training&(block|field_block)).sum())}
 assert split_audit['recordHoldoutTrainingOverlap']==0 and split_audit['spatialHoldoutTrainingOverlap']==0
 seed=field&training&(y>=config['fieldSeedHeightRangeM'][0])&(y<=config['fieldSeedHeightRangeM'][1])
 field_plane=robust_fit(np.column_stack([x[seed],z[seed],np.ones(seed.sum())]),y[seed],.03)
 raw_plane_residual=np.column_stack([x[seed],z[seed],np.ones(seed.sum())])@field_plane-y[seed]
 profiles=[]
 for a in np.arange(lo,hi+.001,config['profileStationStepDegrees']):
  selected=training&~excluded&pilot&(abs(degrees-a)<=config['profileHalfWindowDegrees'])&(t>=0)&(t<=1)
  b=np.minimum(config['radialBinCount']-1,(t[selected]*config['radialBinCount']).astype(int))
  med=binned_statistic(b,y[selected],statistic='median',bins=np.arange(config['radialBinCount']+1)-.5).statistic
  counts=np.bincount(b,minlength=config['radialBinCount']);ok=(counts>=config['minimumBinReturns'])&np.isfinite(med)
  centres=(np.arange(config['radialBinCount'])+.5)/config['radialBinCount']
  if ok.sum()<12:raise ValueError(f'Insufficient profile support at {a} degrees')
  design=np.vander(centres[ok],N=config['polynomialDegree']+1,increasing=True)
  coef=robust_fit(design,med[ok],config['huberDeltaM'],np.sqrt(np.minimum(counts[ok],100)))
  nodes=np.linspace(0,1,201);values=np.polynomial.polynomial.polyval(nodes,coef)
  if np.min(np.diff(values))<-.02:raise ValueError(f'Non-monotonic fitted envelope at {a}; inspect training data')
  profiles.append({'angleDegrees':float(a),'coefficients':coef.tolist(),'supportedBins':int(ok.sum()),'trainingReturns':int(selected.sum()),'medianBinResidualM':float(np.median(abs(design@coef-med[ok]))),'tSupport':[float(centres[ok].min()),float(centres[ok].max())]})
 # Incomplete radial profiles cannot justify an unconstrained outer extrapolation.
 # Borrow neighbouring trained profiles, with explicit inference provenance.
 for i,profile in enumerate(profiles):
  if profile['supportedBins']>=config['radialBinCount']*config['minimumProfileBinFraction']:continue
  left=next((j for j in range(i-1,-1,-1) if profiles[j]['supportedBins']>=config['radialBinCount']*config['minimumProfileBinFraction']),None)
  right=next((j for j in range(i+1,len(profiles)) if profiles[j]['supportedBins']>=config['radialBinCount']*config['minimumProfileBinFraction']),None)
  if left is None or right is None:raise ValueError('Unsupported edge profile; reduce pilot extent rather than extrapolating')
  fraction=(i-left)/(right-left);profile['independentCoefficientsBeforeFallback']=profile['coefficients']
  profile['coefficients']=((1-fraction)*np.array(profiles[left]['coefficients'])+fraction*np.array(profiles[right]['coefficients'])).tolist()
  profile['inferredFromAnglesDegrees']=[profiles[left]['angleDegrees'],profiles[right]['angleDegrees']]
 # Identical training-only native surface for fair diagnostics. No filled holes.
 g=config['benchmarkGrid'];nx,nz=g['nx'],g['nz'];n=nx*nz
 ix=np.floor(x-g['minX']+.5).astype(int);iz=np.floor(z-g['minZ']+.5).astype(int);cells=iz*nx+ix
 count=np.bincount(cells[training],minlength=n)
 med=binned_statistic(cells[training],y[training],statistic='median',bins=np.arange(n+1)-.5).statistic
 valid=(count>=3)&np.isfinite(med);height=np.full(n,g['noData'],dtype='<i2');height[valid]=np.rint(med[valid]*100).astype('<i2')
 flags=valid.astype('u1')*3
 height.tofile(REPORT/'benchmark-heights.i16');flags.tofile(REPORT/'benchmark-flags.u8')
 # Validation points are NEVER used to fit the profiles or field plane. Spatial
 # and record-holdout groups are separate; excluded fixture points are retained.
 groups={
  'spatialBowl':block&(t>=.03)&(t<=.97)&~excluded,
  'recordBowl':held&pilot&~buffered&(t>=.03)&(t<=.97)&~excluded,
  'recordBowlCore':held&pilot&~buffered&(degrees>=lo+config['boundaryBlendDegrees'])&(degrees<=hi-config['boundaryBlendDegrees'])&(t>=.03)&(t<=.97)&~excluded,
  'recordBowlBlend':held&pilot&~buffered&((degrees<lo+config['boundaryBlendDegrees'])|(degrees>hi-config['boundaryBlendDegrees']))&(t>=.03)&(t<=.97)&~excluded,
  'spatialField':field_block,
  'excludedFixtureReturns':pilot&(t>=0)&(t<=1)&excluded&held}
 validation={}
 for label,mask in groups.items():
  ids=np.flatnonzero(mask);stride=max(1,int(np.ceil(len(ids)/config['maximumValidationSamplesPerGroup'])));chosen=ids[::stride]
  path=REPORT/(label+'.f32');points[chosen,:3].astype('<f4').tofile(path)
  validation[label]={'file':path.name,'availableReturns':int(mask.sum()),'sampleCount':len(chosen),'stride':stride,'sha256':sha(path)}
 fit={'schemaVersion':1,'revision':'0.4.0','generator':'scripts/build-hybrid.py','config':config,'configSHA256':sha(DATA/'hybrid-config.json'),
  'sourceHashes':signature,'sources':sources,'sourceFrame':frame,'sourceInspection':{k:v for k,v in record.items() if k not in ['frameSHA256','cacheSHA256']},'splitAudit':split_audit,
  'coordinateRegistration':{'horizontal':'Existing candidate frame held fixed; no accepted horizontal control or new ICP pose.','vertical':'Field plane fitted only to non-withheld central-field first returns. Original native NAVD88 datum is unchanged.','status':'PROVISIONAL','scale':1,'independentControls':0},
  'referenceParameters':p,'fieldPlane':{'coefficientsAX_BZ_C':field_plane.tolist(),'trainingReturns':int(seed.sum()),'trainingMedianAbsoluteM':float(np.median(abs(raw_plane_residual))),'definition':'Visible field plane; fixtures are not assumed to be permanent ground.'},
  'profiles':profiles,'representation':'Cubic vertical envelopes applied to existing parametric bowl. Reference XY and 80 schematic bands retained; no surveyed row inventory.',
  'validation':{'groups':validation,'benchmarkGrid':g,'nativeBaseline':'Regenerated from identical training records, excluding all spatial holdouts and buffers; unsupported areas abstain.','pointSplit':'Every fifth native record withheld; five complete angular wedges and a field strip additionally withheld. All fit stages exclude spatial holdouts/buffers.','benchmarkAssets':{name:sha(REPORT/name) for name in ['benchmark-heights.i16','benchmark-flags.u8']}},
  'evidenceClasses':{'field':'SCAN_FIT_VISIBLE_PLANE','pilotBowl':'SCAN_FIT_VISIBLE_ENVELOPE','contextGround':'OBSERVED_NATIVE_SURFACE','retainedArchitecture':'REFERENCE_ESTIMATE_OR_DOCUMENTARY_CONTROL'},
  'limitations':['No accepted absolute physical accuracy; SR-3D-10 remains NOT_VALIDATED.','Fits describe visible seat/fixture envelopes; they are not verified floor slabs, row positions, stairs or accessible routes.','Horizontal extent and boundary definitions are unchanged and unresolved.','Angular boundary blending and retained architectural details are engineering inferences.','This split measures same-survey generalization, not independent survey accuracy.'],
  'tools':{'python':sys.version.split()[0],**{name:im.version(name) for name in ['numpy','scipy','laspy','lazrs']}}}
 (DATA/'hybrid-fit.json').write_text(json.dumps(fit,indent=2)+'\n')
 (REPORT/'fit-summary.json').write_text(json.dumps({k:fit[k] for k in ['coordinateRegistration','sourceInspection','fieldPlane','profiles','validation','limitations','tools','splitAudit']},indent=2)+'\n')
 print(json.dumps({'profiles':len(profiles),'fieldPlane':field_plane.tolist(),'validationSamples':{k:v['sampleCount'] for k,v in validation.items()},'sourceRecords':decoded},indent=2))

if __name__=='__main__':build()
