from pathlib import Path
import json,sys
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
sys.path.insert(0,str(Path(__file__).parent))
import importlib.util
module_spec=importlib.util.spec_from_file_location('fit_builder',Path(__file__).with_name('build-hybrid.py'));builder=importlib.util.module_from_spec(module_spec);module_spec.loader.exec_module(builder)
root=Path(__file__).resolve().parents[3];data=root/'apps/coliseum-mvp/dist/data';out=root/'analysis/coliseum-model/mvp-0.4.0'
fit=json.loads((data/'hybrid-fit.json').read_text());points=np.fromfile(out/'spatialBowl.f32',dtype='<f4').reshape(-1,3)
a,t=builder.radial_coordinates(points[:,0],points[:,2],fit['referenceParameters'])
plt.rcParams.update({'font.size':10,'axes.spines.top':False,'axes.spines.right':False})
fig,axes=plt.subplots(1,3,figsize=(12,4),sharey=True,layout='constrained')
for ax,angle in zip(axes,[210,240,270]):
 profile=next(p for p in fit['profiles']if p['angleDegrees']==angle);selected=abs(a-angle)<=2
 ax.scatter(t[selected],points[selected,1],s=4,alpha=.3,color='#3d8568',label='Withheld native returns',rasterized=True)
 radial=np.linspace(0,1,300);ax.plot(radial,radial*35.2552,color='#737a84',ls='--',lw=2,label='Reference envelope')
 ax.plot(radial,np.polynomial.polynomial.polyval(radial,profile['coefficients']),color='#226c9f',lw=2,label='Hybrid fitted envelope')
 ax.set(title=f'Angular section {angle}°',xlabel='Position across reference bowl (0 = inner, 1 = outer)',xlim=(0,1),ylim=(-1,38));ax.grid(alpha=.2)
axes[0].set_ylabel('Height above candidate field reference (m)')
fig.suptitle('Withheld bowl sections: fitted vertical shape versus uniform reference\nSame-survey generalization in a provisional frame; bands, rows and walking slabs remain inferred.',fontsize=12)
handles,labels=axes[0].get_legend_handles_labels();fig.legend(handles,labels,loc='outside lower center',ncol=3,frameon=False)
fig.savefig(data/'hybrid-profiles.png',dpi=170);fig.savefig(out/'hybrid-profiles.pdf');print('Saved evidence-based section comparison figure')
