import sys,json,math
exp=[('T20',(0,103)),('5',(-43.26,133.15)),('D16',(-134.3,-97.57)),('Bull',(2,-2)),('1',(18.54,57.06)),('T19',(-31.83,-97.96))]
k=0; ok=0; errs=[]
for l in sys.stdin:
  if '"det","dart"' not in l: continue
  a=json.loads(l[4:]); x,y=map(float,a[4].split(','))
  e=exp[k] if k<6 else ('?',(0,0)); d=math.dist((x,y),e[1]); errs.append(d)
  ok+=a[3]==e[0]; print('  %-4s got %-4s err %.1fmm'%(e[0],a[3],d), '' if a[3]==e[0] else 'XX'); k+=1
print('  => %d/%d correct, mean err %.1fmm'%(ok,k,sum(errs)/max(1,len(errs))))
