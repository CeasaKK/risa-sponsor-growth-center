import json, sys
APP=sys.argv[4] if len(sys.argv)>4 else "link in README"
M=json.load(open(sys.argv[1]))
B=M['out']['base']; S=M['out']['stretch']
L=lambda v: f"₹{v/1e5:.2f}L"
L1=lambda v: f"₹{v/1e5:.1f}L"
short=["Warm intro engine","Creator referral bounty","Anchor packages","Inbound page + events","Signal-based outbound"]
assump=[(85,80,70,"95k"),(70,55,75,"88k"),(50,50,30,"8L"),(70,50,75,"95k"),(12,50,15,"90k")]
model_rows="".join(f"""<tr><td>{short[i]}</td><td class=r>{b['prospects']}</td><td class=r>{b['meetings']}</td><td class=r>{b['proposals']}</td><td class=r>{b['signed']}</td>
<td class=r>{assump[i][0]}% · {assump[i][1]}% · {assump[i][2]}%</td><td class=r>₹{assump[i][3]}</td><td class="r b">{L(b['collected'])}</td><td class="r s">{L(S['rows'][i]['collected'])}</td></tr>""" for i,b in enumerate(B['rows']))
TB=B['total']; TS=S['total']
CSS=open(sys.argv[2]).read()
html=f"""<!doctype html><html><head><meta charset=utf-8>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..800&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body>

<section class=slide>
 <header><div><div class=kick>Slide 1 of 3, Challenge B: sponsorship growth</div>
 <h1>How high can we aim? <span class=hl>₹35L</span> cash collected before the fest is the base case; <span class=hl2>₹90L</span> is the stretch</h1></div>
 <div class=who>Aryan Malhotra<br><span>IIT Kharagpur, RISA Labs Growth APM</span></div></header>
 <div class=cols3>
  <div>
   <h3>Why Bengaluru</h3>
   <ul>
    <li><b>Sponsor density:</b> Bengaluru took 33% of India's startup funding in FY26, about $3.9B of $11.7B (Tracxn). Funded brands have marketing budgets aimed at 18 to 24 year olds.</li>
    <li><b>Consumer brands:</b> 342 funded D2C deals worth $3.4B since 2015, within 1 deal of Mumbai (Inc42 D2C report 2026).</li>
    <li><b>Audience brands want:</b> Bengaluru Urban has the most colleges of any district in India, 880 (AISHE 2018-19), so the pitch "reach Bengaluru Gen Z" is credible.</li>
   </ul>
   <h3>Who we sell to, and why they buy</h3>
   <ul>
    <li><b>Select:</b> consumer, F&amp;B, personal care, mobility, edtech and fintech brands that sell to students, with a Bengaluru presence or launch, reachable through a warm path.</li>
    <li><b>Motivation:</b> trial and sampling with Gen Z, content for social, campus hiring brand, category exclusivity.</li>
    <li><b>Reject:</b> brands with no student product, or reachable only by cold outreach.</li>
   </ul>
  </div>
  <div>
   <h3>Evidence: last edition's funnel by channel</h3>
   <p class=src>CampusFest 2025 sponsor dataset (RISA), deduplicated, snapshot 20 Apr 2025</p>
   <table><tr><th>Channel</th><th class=r>Brands touched</th><th class=r>Met</th><th class=r>Proposals</th><th class=r>Confirmed</th><th class=r>Value</th></tr>
    <tr><td>Warm introductions</td><td class=r>8</td><td class=r>8</td><td class=r>9</td><td class=r>8</td><td class=r>₹7.85L</td></tr>
    <tr><td>Creator referrals</td><td class=r>19</td><td class=r>15</td><td class=r>9</td><td class=r>9</td><td class=r>₹7.85L</td></tr>
    <tr><td>Inbound partner form</td><td class=r>17</td><td class=r>13</td><td class=r>7</td><td class=r>7</td><td class=r>₹6.70L</td></tr>
    <tr class=dim><td>Cold email</td><td class=r>91</td><td class=r>7</td><td class=r>7</td><td class=r>0</td><td class=r>₹0</td></tr>
    <tr class=dim><td>LinkedIn</td><td class=r>37</td><td class=r>10</td><td class=r>8</td><td class=r>0*</td><td class=r>₹0</td></tr>
    <tr class=dim><td>Dormant revival</td><td class=r>20</td><td class=r>7</td><td class=r>6</td><td class=r>0</td><td class=r>₹0</td></tr>
    <tr class=tot><td>Total</td><td class=r>180</td><td class=r>60</td><td class=r>46</td><td class=r>24</td><td class=r>₹22.4L</td></tr></table>
   <p class=note>All 24 confirmed partners came from warm channels, which were only 44 of 180 brands touched. Cold channels produced 24 meetings and 33 deals, but none closed; 26 were still open with no stage change for 14+ days. * One LinkedIn deal was confirmed, then withdrawn. ₹2.4L of the ₹22.4L was in-kind, and no cash receipts exist in the data.</p>
   <div class=callout><b>Our number:</b> ₹20L cash confirmed last time, with 3 closers averaging 1.8 meetings a week each. We keep the conversion rates the data proved, haircut them for scale, and move volume into warm channels.</div>
  </div>
  <div>
   <h3>Model: prospects → meetings → proposals → signed → collected</h3>
   <table class=tight><tr><th>Bet (base case)</th><th class=r>Prospects</th><th class=r>Meet</th><th class=r>Prop</th><th class=r>Signed</th><th class=r>Conversion rates</th><th class=r>Avg deal</th><th class=r>Base</th><th class=r>Stretch</th></tr>
   {model_rows}
   <tr class=tot><td>Total</td><td class=r>{TB['prospects']}</td><td class=r>{TB['meetings']}</td><td class=r>{TB['proposals']}</td><td class=r>{TB['signed']}</td><td></td><td></td><td class="r b">{L(TB['collected'])}</td><td class="r s">{L(TS['collected'])}</td></tr></table>
   <p class=note>Signed = prospects × meet% × proposal% × sign%, as expected values. Cash collected = signed value × cash share (85% warm/creator, 90% inbound and outbound, 100% anchors) × collection before fest (85% base, 92% stretch).</p>
   <div class=two>
    <div><h4>Base ₹{TB['collected']/1e5:.1f}L, 1.75× last edition</h4><p>Warm rates haircut from 89 to 100% sign rates to 70 to 75%. One anchor at ₹8L expected (1.2 deals × 30%). 104 meetings over 11 weeks = 3.2 per closer per week, with 3 closers.</p></div>
    <div><h4>Stretch ₹{TS['collected']/1e5:.1f}L, 4.5×</h4><p>45 warm intros and 65 referrals, 2.9 anchors at ₹10L, 92% collected. Needs 165 meetings: a 4th closer from week 3, because 3 closers would need 5 meetings a week each.</p></div>
   </div>
   <p class=assump><b>Assumptions, not data:</b> volumes, haircuts, anchor size (largest 2025 deal was ₹2L), cash share, collection rate. <b>Data:</b> channel conversion, deal sizes, about 10 days from deal to confirmation.</p>
  </div>
 </div>
 <footer>Sources: Tracxn India Tech Annual Funding Report 2026 (via Deccan Herald); Inc42 Datalabs D2C 3.0 Report 2026; AISHE 2018-19 (via Deccan Herald); RISA sponsorship dataset (fictional CampusFest 2025). Full calculations in the README.<span>Live product: {APP}</span></footer>
</section>

<section class=slide>
 <header><div><div class=kick>Slide 2 of 3</div><h1>Where we place our bets: go all in on warm paths, make one big anchor bet, and stop cold blasts</h1></div>
 <div class=who>Score = expected cash × confidence ÷ person-weeks<br><span>Budget ₹3.45L for an expected ₹35L to ₹90L</span></div></header>
 <table class=bets>
  <tr><th>Rank</th><th>Bet and why it should work</th><th class=r>Base / stretch cash</th><th>Budget, people, timeline</th><th>Test and KPIs</th><th class=r>Score</th></tr>
  <tr><td class=rk>1<div class=tag double>Double down</div></td><td><b>Warm intro engine.</b> Ask each of the 24 past partners and alumni founders for 1 to 2 named intros, using a one-line template and a thank-you gift. Warm intros closed 8 of 9 deals last edition because they arrive with trust.</td><td class=r>{L(B['rows'][0]['collected'])}<br><span>{L(S['rows'][0]['collected'])}</span></td><td>₹40k (gifts, alumni mixer). Riya plus 1 associate, 6 person-weeks. Asks out in weeks 1 and 2, closes in weeks 3 to 9.</td><td>Pilot with 10 past sponsors in week 1. KPIs: intros per week, intro to meeting within 7 days, proposal rate.</td><td class=r>{B['rows'][0]['rice']//1000}k</td></tr>
  <tr><td class=rk>2<div class=tag double>Double down</div></td><td><b>Creator and community referral bounty.</b> Pay Bengaluru creators, campus ambassadors and community leads 5% of signed cash (capped at ₹10k). Referrals were 9 of 9 on closed deals last edition, and the bounty scales a free channel.</td><td class=r>{L(B['rows'][1]['collected'])}<br><span>{L(S['rows'][1]['collected'])}</span></td><td>₹1.5L, paid only on signature. Nisha, 5 person-weeks. Recruit 20 referrers in weeks 1 and 2.</td><td>Start with 10 referrers. KPIs: referred brands per week, referral to meeting, cost per signed rupee.</td><td class=r>{B['rows'][1]['rice']//1000}k</td></tr>
  <tr><td class=rk>3</td><td><b>Inbound partner page and ecosystem events.</b> A partner page with audience data and past logos, plus booths at 3 Bengaluru D2C and startup meetups. The inbound form converted 7 of 17 brands, the best rate after warm channels.</td><td class=r>{L(B['rows'][3]['collected'])}<br><span>{L(S['rows'][3]['collected'])}</span></td><td>₹80k (events, page). Meera, 4 person-weeks. Page live in week 1, events in weeks 2 to 6.</td><td>One event first. KPIs: forms per event, meeting within 48 hours, qualification rate.</td><td class=r>{B['rows'][3]['rice']//1000}k</td></tr>
  <tr><td class=rk>4<div class=tag bet>Big bet</div></td><td><b>Category-exclusive anchor packages.</b> One title slot and three "powered by" slots at ₹8 to 12L, pitched to the top 16 funded Bengaluru consumer brands through founder and VC intros. There were no anchors last edition, so this is where the stretch comes from.</td><td class=r>{L(B['rows'][2]['collected'])}<br><span>{L(S['rows'][2]['collected'])}</span></td><td>₹60k (deck, founder dinners). Riya, 6 person-weeks. Pitches in weeks 2 to 6, sign by T minus 6 weeks.</td><td>KPIs: founder meetings booked, proposals at ₹8L or more, verbal yes by week 6. Fallback: split into ₹3 to 5L category packages.</td><td class=r>{B['rows'][2]['rice']//1000}k</td></tr>
  <tr><td class=rk>5<div class=tag small>Small test</div></td><td><b>Signal-based outbound.</b> Replace blasts with 80 brands that have a fresh trigger (funding, launch, Bengaluru expansion), and turn any reply into a warm path within 48 hours.</td><td class=r>{L(B['rows'][4]['collected'])}<br><span>{L(S['rows'][4]['collected'])}</span></td><td>₹15k (tools). Kabir, capped at 10% of time, 3 person-weeks.</td><td>KPIs: meeting rate after 40 brands, which must beat cold email's 7.7%.</td><td class=r>{B['rows'][4]['rice']//1000}k</td></tr>
 </table>
 <div class=cols2b>
  <div class=avoid><h3>What we avoid, and why</h3><ul>
   <li><b>Bulk cold email:</b> 91 brands touched, 7 meetings, 0 confirmed. It used 61% of outreach attempts last edition.</li>
   <li><b>Dormant revival and LinkedIn mass DMs:</b> 57 brands and 0 lasting wins. The one LinkedIn confirmation was withdrawn.</li>
   <li><b>Counting in-kind barter as revenue:</b> it adds no cash. Accept it only when it replaces a real cost line.</li>
   <li><b>Paid ads aimed at sponsors:</b> B2B deal sizes this small cannot carry acquisition cost, and we have no spend data to prove otherwise.</li></ul></div>
  <div><h3>Constraints, dependencies and overlap</h3><ul>
   <li><b>Capacity is the binding constraint:</b> warm bets 1 to 3 need about 87 base meetings. Protect closer time by cutting cold work first.</li>
   <li><b>Shared network:</b> bets 1 and 4 draw on the same founder network. Ask past partners for anchor intros first, then use bet 1 for the long tail, so we do not count the same brand twice.</li>
   <li><b>Cross-cutting rule:</b> 50% advance on signing and an invoice within 3 days. The target is cash collected, and a confirmation is not money received.</li>
   <li><b>Biggest risk:</b> warm conversion falls as volume grows. Bet 3 hedges it, and Slide 3's thresholds catch it by week 3.</li></ul></div>
 </div>
 <footer>Score units: rupees of expected cash per person-week, risk-adjusted. Confidence: 0.8 warm intros, 0.7 referrals, 0.6 inbound, 0.4 anchors, 0.3 outbound. Budgets are seeded as plan campaigns in the Growth Center.<span>Live product: {APP}</span></footer>
</section>

<section class=slide>
 <header><div><div class=kick>Slide 3 of 3</div><h1>How we will know what is working: weekly leading indicators, fixed thresholds, and a command center that turns a red number into a task</h1></div>
 <div class=who>Reviewed weekly; rules are coded into the Growth Center<br><span>Minimum evidence before judging: 15 brands or 5 wins</span></div></header>
 <table class=bets>
  <tr><th>Bet</th><th>Critical variable and biggest risk</th><th>Early signal (weeks 1 to 3)</th><th>Scale</th><th>Change</th><th>Stop</th></tr>
  <tr><td><b>Warm intros</b></td><td>Intros per past partner. Risk: goodwill runs out after the first ask.</td><td>3 or more intros a week by week 2. Intro to meeting at 80% or more within 7 days.</td><td>Intro to proposal at 60% or more: ask every new partner too.</td><td>Under 2 intros a week by week 3: founder-to-founder asks and an alumni mixer.</td><td>Under 1 a week by week 5: move the owner to inbound.</td></tr>
  <tr><td><b>Referral bounty</b></td><td>Referral quality. Risk: referrers send brands that do not fit, just for the fee.</td><td>4 or more referred brands a week. Referral to meeting at 60% or more.</td><td>Touch to confirm at 25% or more: raise the cap and add referrers.</td><td>Meeting rate under 40%: tighten the brand brief and pay only after a meeting.</td><td>Meeting rate under 30% after 20 referrals.</td></tr>
  <tr><td><b>Inbound + events</b></td><td>Forms per event. Risk: event crowds are not decision makers.</td><td>8 or more forms per event. Meeting within 48 hours. Qualification at 50% or more.</td><td>Win rate at 60% or more: book 2 more events.</td><td>Under 4 forms per event: switch to sponsor-only roundtables.</td><td>2 events in a row under 3 forms: move the budget to bet 1.</td></tr>
  <tr><td><b>Anchors</b></td><td>A founder meeting with budget authority. Risk: a long cycle that runs past the fest.</td><td>5 founder meetings by week 4. 1 proposal at ₹8L or more by week 5.</td><td>A verbal yes by week 6: offer the 2nd and 3rd slots to competitors in other categories.</td><td>No yes by week 6: split into ₹3 to 5L packages.</td><td>Stop anchor pitches at T minus 5 weeks, because collection would slip past the fest.</td></tr>
  <tr><td><b>Signal outbound</b></td><td>Meeting rate. Risk: it repeats 2025's 7.7%.</td><td>Reply rate on the first 20 brands.</td><td>Meeting rate at 15% or more: double the list.</td><td>10 to 15%: change the trigger list.</td><td>Under 10% after 40 brands, or 0 wins after 30 brands.</td></tr>
  <tr class=cash><td><b>Cash (all bets)</b></td><td>Days from signing to cash. Risk: brands pay after the fest.</td><td>Invoice within 3 days. 50% advance within 14 days of signing.</td><td>Collection at 90% or more by T minus 7 days.</td><td>Under 70% of signed value collected by T minus 14 days: the founder calls the brand and escalates.</td><td>No signing after T minus 3 weeks without an advance.</td></tr>
 </table>
 <div class=cols2b>
  <div><h3>How the dashboard decides</h3><ul>
   <li><b>Rule chips on every campaign:</b> STOP at 30 or more brands with a meeting rate under 15% and 0 wins. SCALE at 25% or more touch to confirm, or a 60% or higher win rate with 3 or more wins. CHANGE when meetings happen but deals stall.</li>
   <li><b>Stale-deal radar:</b> any open deal with no stage change for 14 days. Last edition, cold-sourced deals stalled at negotiation and never closed.</li>
   <li><b>Time travel:</b> every edit is a dated version, so we can replay what we knew on any day and learn from it without hindsight.</li>
   <li><b>Targets against actuals</b> each week, plus a weighted pipeline that counts stale deals as zero.</li></ul></div>
  <div><h3>How the AI analyst helps (shown in the demo)</h3><ul>
   <li>Answers only from live data through 12 tools, and uses a calculator tool for every derived number.</li>
   <li>Finds the bottleneck ("cold channels: 0 of 33 deals closed") and cites the snapshot date and evidence.</li>
   <li>Says plainly when the data cannot answer: spend and ROI, cash receipts, reasons deals were lost, causal uplift.</li>
   <li>Turns a recommendation into a proposed task or campaign change. Nothing is saved until a person presses Confirm, and analytics update immediately after.</li></ul></div>
 </div>
 <footer>Thresholds for the existing campaigns run live in the Growth Center; the plan campaigns start as "not started" and pick up the same rules as soon as activity is logged.<span>Live product: {APP}</span></footer>
</section>
</body></html>"""
open(sys.argv[3],"w").write(html)
