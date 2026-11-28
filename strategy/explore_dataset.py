import openpyxl, collections, sys, datetime as dt
f=sys.argv[1]
wb=openpyxl.load_workbook(f,read_only=True)
def tab(name):
    rows=[r for r in wb[name].iter_rows(values_only=True) if any(c is not None for c in r)]
    h=rows[0]; return [dict(zip(h,r)) for r in rows[1:]]
def dedup(rows,key):
    seen={};dups=0;conf=0
    for r in rows:
        k=r[key]
        if k in seen:
            dups+=1
            if seen[k]!=r: conf+=1
        else: seen[k]=r
    return list(seen.values()),dups,conf
I,d,c=dedup(tab("Sponsor interactions"),"interaction_id"); print("interactions",len(I),"dups",d,"conflicting",c)
Q,d,c=dedup(tab("Brand qualification"),"history_id"); print("qual",len(Q),d,c)
OH,d,c=dedup(tab("Opportunity history"),"history_id"); print("opphist",len(OH),d,c)
O=tab("Partner opportunities"); B=tab("Brands"); camps=tab("Sponsor campaigns")
cut=dt.datetime(2025,4,20,23,59,59)
def latest(rows,key,cut):
    best={}
    for r in rows:
        if r["effective_at"]<=cut and (r[key] not in best or r["effective_at"]>best[r[key]]["effective_at"]): best[r[key]]=r
    return best
for c in [dt.datetime(2025,2,28,23,59,59),dt.datetime(2025,3,31,23,59,59),cut]:
    lq=latest(Q,"brand_id",c); lo=latest(OH,"opportunity_id",c)
    print(c.date(),"qual",collections.Counter(r["qualification_status"] for r in lq.values()),"opp",collections.Counter(r["stage"] for r in lo.values()),
      "confirmed INR",sum(r["confirmed_value_inr"] or 0 for r in lo.values()),"pipeline proposed open",sum(r["proposed_value_inr"] or 0 for r in lo.values() if r["stage"] not in("lost","withdrawn","partner_confirmed")))
lo=latest(OH,"opportunity_id",cut); lq=latest(Q,"brand_id",cut)
om={o["opportunity_id"]:o for o in O}
print("\nconfirmed opps:")
vals=[]
for k,r in lo.items():
    if r["stage"]=="partner_confirmed":
        vals.append(r["confirmed_value_inr"]); print(" ",r["brand_name"],om[k]["support_type"],om[k]["originating_campaign_name"],r["proposed_value_inr"],r["confirmed_value_inr"],r["effective_at"])
print("n",len(vals),"sum",sum(vals),"avg",sum(vals)/len(vals))
print("proposed values all",collections.Counter(r["proposed_value_inr"] for r in lo.values()))
# per campaign funnel
print("\nper campaign")
for cp in camps:
    cid=cp["sponsor_campaign_id"]
    ii=[r for r in I if r["sponsor_campaign_id"]==cid]
    att=len({r["attempt_id"] for r in ii})
    touched={r["brand_id"] for r in ii}
    replied={r["brand_id"] for r in ii if r["event_type"] in("replied","web_inbound","introduction_received")}
    pos={r["brand_id"] for r in ii if r["outcome"] in("positive","interest_submitted","introduced")}
    met={r["brand_id"] for r in ii if r["event_type"]=="meeting_held"}
    qual={b for b,r in lq.items() if r["qualification_status"]=="qualified" and r["sponsor_campaign_id"]==cid}
    opps=[o for o in O if o["sponsor_campaign_id"]==cid]
    conf=[o for o in opps if lo[o["opportunity_id"]]["stage"]=="partner_confirmed"]
    cv=sum(lo[o["opportunity_id"]]["confirmed_value_inr"] for o in conf)
    print(f"{cp['campaign_name']:28} {cp['channel']:12} attempts {att:3} brands {len(touched):3} resp {len(replied):3} pos {len(pos):3} met {len(met):3} qual {len(qual):3} opps {len(opps):3} conf {len(conf):2} INR {cv:,.0f}")
print("owners", collections.Counter((r["owner_name"]) for r in lo.values()))
print("industry of confirmed", collections.Counter(next(b["industry"] for b in B if b["brand_id"]==r["brand_id"]) for r in lo.values() if r["stage"]=="partner_confirmed"))
# timing: days from opp created to confirmed
d=[]
for k,r in lo.items():
    if r["stage"]=="partner_confirmed": d.append((r["effective_at"]-om[k]["created_at"]).days)
print("days to confirm",sorted(d))
# meetings->qualified
print("time range interactions",min(r["occurred_at"] for r in I),max(r["occurred_at"] for r in I))
print("weekly outreach", sorted(collections.Counter(r["occurred_at"].isocalendar()[1] for r in I if r["event_type"]=="outreach_sent").items()))
print("\n=== stage reached per channel campaign")
order=["prospecting","contacted","proposal_sent","negotiating","partner_confirmed"]
for cp in camps:
    cid=cp["sponsor_campaign_id"]
    opps=[o for o in O if o["sponsor_campaign_id"]==cid]
    reached=collections.Counter()
    for o in opps:
        hs=[h["stage"] for h in OH if h["opportunity_id"]==o["opportunity_id"]]
        mx=max([order.index(s) for s in hs if s in order]+[-1])
        for i in range(mx+1): reached[order[i]]+=1
    print(cp["campaign_name"], dict(reached), "final", collections.Counter(lo[o["opportunity_id"]]["stage"] for o in opps), "created", sorted(o["created_at"].strftime("%m-%d") for o in opps))
print("\nnon-confirmed latest stage + last effective + proposed value")
for k,r in sorted(lo.items()):
    if r["stage"]!="partner_confirmed": print(" ",om[k]["originating_campaign_name"][:20],r["stage"],r["effective_at"].date(),r["proposed_value_inr"],om[k]["created_at"].date())
# history count with partner_confirmed then changed?
for k in lo:
    hs=sorted([h for h in OH if h["opportunity_id"]==k],key=lambda h:h["effective_at"])
    st=[h["stage"] for h in hs]
    if "partner_confirmed" in st and st[-1]!="partner_confirmed": print("REVERT",k,st)
# replies by channel first response time
