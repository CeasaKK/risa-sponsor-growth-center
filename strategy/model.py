import json
# Historical per-channel funnel from CampusFest 2025 source data (computed in explore.py)
hist = {
 "warm_intro":   dict(prospects=8,  meetings=8,  proposals=9, signed=8, value=785000),
 "creator_ref":  dict(prospects=19, meetings=15, proposals=9, signed=9, value=785000),
 "inbound_form": dict(prospects=17, meetings=13, proposals=7, signed=7, value=670000),
 "cold_email":   dict(prospects=91, meetings=7,  proposals=7, signed=0, value=0),
 "linkedin":     dict(prospects=37, meetings=10, proposals=8, signed=0, value=0),  # 1 confirmed then withdrawn
 "revival":      dict(prospects=20, meetings=7,  proposals=6, signed=0, value=0),
}
CASH_SHARE_HIST = 2000000/2240000   # in-kind 2.4L of 22.4L confirmed
ideas = [
 # name, prospects, meet%, prop%, sign%, avg deal, cash share, person-weeks, confidence
 ("1 Warm intro engine (alumni + past sponsors)",  dict(base=(32,.85,.80,.70,95000), stretch=(45,.90,.85,.80,110000)), .85, 6, .8),
 ("2 Creator & community referral bounty",         dict(base=(45,.70,.55,.75,88000), stretch=(65,.75,.60,.85,100000)), .85, 5, .7),
 ("3 Category-exclusive anchor packages",          dict(base=(16,.50,.50,.30,800000), stretch=(24,.55,.55,.40,1000000)), 1.0, 6, .4),
 ("4 Inbound partner page + ecosystem events",     dict(base=(40,.70,.50,.75,95000), stretch=(60,.75,.55,.85,105000)), .90, 4, .6),
 ("5 Signal-based outbound test (replaces blasts)",dict(base=(80,.12,.50,.15,90000), stretch=(120,.15,.55,.25,95000)), .90, 3, .3),
]
COLLECT = dict(base=.85, stretch=.92)  # share of signed cash received before fest (assumption; lever = advance terms)
out={}
for sc in ("base","stretch"):
    rows=[];T=dict(prospects=0,meetings=0,proposals=0,signed=0,signed_value=0,cash_signed=0,collected=0)
    for name,s,cash,pw,conf in ideas:
        p,m,pr,sg,deal=s[sc]
        meet=p*m; prop=meet*pr; sig=prop*sg; val=sig*deal; cs=val*cash; col=cs*COLLECT[sc]
        rows.append(dict(name=name,prospects=p,meetings=round(meet,1),proposals=round(prop,1),signed=round(sig,1),deal=deal,signed_value=round(val),cash_signed=round(cs),collected=round(col),pw=pw,conf=conf,rice=round(col*conf/pw)))
        for k,v in zip(["prospects","meetings","proposals","signed","signed_value","cash_signed","collected"],[p,meet,prop,sig,val,cs,col]): T[k]+=v
    out[sc]=dict(rows=rows,total={k:round(v,1) for k,v in T.items()})
for sc in out:
    print("\n==",sc)
    for r in out[sc]["rows"]: print(f"{r['name'][:46]:46} P{r['prospects']:4} M{r['meetings']:6} Pr{r['proposals']:6} S{r['signed']:5}  signed ₹{r['signed_value']/1e5:6.1f}L cash ₹{r['cash_signed']/1e5:6.1f}L coll ₹{r['collected']/1e5:6.1f}L  score {r['rice']:,}")
    t=out[sc]["total"]; print("TOTAL",{k:(round(v/1e5,1) if 'value' in k or k in('cash_signed','collected') else v) for k,v in t.items()})
# historical baseline
print("\nhist confirmed 22.4L, cash 20.0L; base multiple", round(out['base']['total']['collected']/2000000,2), "stretch", round(out['stretch']['total']['collected']/2000000,2))
print("meetings per closer-week (3 closers, 11 wks): base",round(out['base']['total']['meetings']/33,1),"stretch",round(out['stretch']['total']['meetings']/33,1), "hist", round(60/33,1))
json.dump(dict(hist=hist,ideas=ideas,collect=COLLECT,out=out),open("model_output.json","w"),indent=1)
