const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../docs/savings-data.js');
test('two annual windows do not overlap and include only interest, keeping principal separate',()=>{
 const rows=[{title:'a',amount:'20000',kind:'定存',due:'2027-12-18',expected:'100'},{title:'b',amount:'5000',kind:'定存',plan:'2028-12-18',expected:'20'},{title:'c',amount:'5000',due:'2026-12-18',expected:'30'}];
 const s=S.summary(rows,'2026-12-18');assert.equal(s.principal,3000000);assert.equal(s.first.confirmed,10000);assert.equal(s.second.confirmed,2000);assert.equal(s.months.length,24);assert.equal(s.months.reduce((n,m)=>n+m.confirmed,0),12000);assert.equal(s.months[11].confirmed,10000);assert.equal(s.months[23].confirmed,2000);
});
test('original dates stay tentative, missing values stay unknown, explicit zero and losses remain valid',()=>{
 const s=S.summary([{original:'2027-02-01',expected:'12.34'},{due:'2027-03-01',expected:'0'},{due:'2027-04-01',expected:'-5'},{due:'2027-05-01',expected:''},{expected:'99'},{original:'2027-02-30',expected:'50'}],'2026-12-18');
 assert.equal(s.first.confirmed,-500);assert.equal(s.first.tentative,1234);assert.equal(s.missingForecast,3);assert.equal(s.unverifiedDates,1);assert.equal(s.principal,null);
 const u=S.summary([{original:'2027-01-01',expected:'10'}],'2026-12-18');assert.equal(u.first.confirmed,null);assert.equal(u.first.tentative,1000);
});
test('history does not count toward active principal or forecasts; actual returns need a valid payout date',()=>{
 const s=S.summary([{kind:'已到期',amount:'1000',actual:'2.6',original:'2027-01-01',expected:'5'},{amount:'2000',actual:'20',received:'2026-12-01',bought:'2025-12-01',due:'2027-01-01',expected:'30'}],'2026-12-18');
 assert.equal(s.history.length,1);assert.equal(s.active.length,1);assert.equal(s.principal,200000);assert.equal(s.first.confirmed,3000);assert.equal(s.paid,2000);assert.equal(s.undatedActual,1);assert.equal(s.active[0].returnPct,1);assert.equal(s.active[0].annualPct,1);
 // A coupon payment alone does not establish that the principal was redeemed.
 assert.equal(s.active[0].closed,false);
});
test('calendar month boundaries clamp leap dates and do not shift later months',()=>{
 assert.equal(S.monthAfter('2024-02-29',12),'2025-02-28');assert.equal(S.monthAfter('2026-01-31',1),'2026-02-28');assert.equal(S.monthAfter('2026-01-31',2),'2026-03-31');assert.equal(S.day('2027-02-29'),'');
 assert.throws(()=>S.summary([],'bad'),/日期/);
});
test('dashboard calculation preserves records and uses registration order without inventing future deposits',()=>{
 const rows=[{kind:'已到期',amount:'99'},{title:'first',original:'2028-01-01',expected:'8'},{title:'second',original:'2027-01-01',expected:'5'}],before=JSON.stringify(rows);
 const s=S.summary(rows,'2026-12-18');assert.equal(JSON.stringify(rows),before);assert.deepEqual(s.active.map(r=>r.period),[1,2]);assert.equal(s.active[0].p.title,'first');assert.equal(s.first.tentative,500);assert.equal(s.second.tentative,800);
});
test('cycle and expected annual yield prefer source inputs and preserve zero',()=>{
 const s=S.summary([{amount:'2000',expected:'117',bought:'2023-12-25',original:'2026-12-25',sourceCycleDays:'1096',sourceExpectedRate:'0.0195',actualRate:'0'},{amount:'1000',expected:'10',cycleDays:'365'}],'2026-12-18');
 assert.equal(s.active[0].date,'2026-12-25');assert.equal(s.active[0].cycleDays,1096);assert.equal(s.active[0].expectedAnnualPct,1.95);assert.equal(s.active[0].actualPct,0);assert.equal(s.active[1].expectedAnnualPct,1);
});
test('saving an actual return edits only the selected record and keeps negative returns, zero, dates and notes',()=>{
 const p={title:'a',actual:'',notes:'keep',received:'2026-01-01',due:'2027-01-01'},other={title:'b'};const data={financeDesk:{plans:[p,other],bills:[{note:'keep bill'}]},posts:[{id:'post'}]};
 const next=S.updateReturns(data,0,p,{actual:'-10',actualRate:'0'});
 assert.equal(next.financeDesk.plans[0].actual,'-10');assert.equal(next.financeDesk.plans[0].actualRate,'0');assert.equal(next.financeDesk.plans[0].notes,'keep');assert.equal(next.financeDesk.plans[0].received,p.received);assert.equal(next.financeDesk.plans[1],other);assert.equal(next.posts,data.posts);assert.equal(next.financeDesk.bills,data.financeDesk.bills);assert.equal(p.actual,'');
 assert.throws(()=>S.updateReturns(next,0,p,{actual:'2',actualRate:'1'}),/记录已变化/);
 assert.throws(()=>S.updateReturns(data,0,p,{actual:'invalid',actualRate:''}),/有效数字/);
});
test('scoped savings update rejects stale baselines, altered notes and removed periods while preserving all other cloud records',()=>{
 const p={title:'a',amount:'1000',notes:'keep'},data={financeDesk:{plans:[p],bills:[{note:'keep'}],months:{a:1}},assets:[{id:'new'}]};
 const patch={kind:'savings-update-1',beforePlans:[p],afterPlans:[{...p,plan:'2027-01-01',expected:'0',cycleDays:'365',expectedRate:'0'}]};const next=S.applyUpdate(data,patch);
 assert.equal(next.assets,data.assets);assert.equal(next.financeDesk.bills,data.financeDesk.bills);assert.equal(next.financeDesk.months,data.financeDesk.months);assert.equal(next.financeDesk.plans[0].expected,'0');
 assert.throws(()=>S.applyUpdate(next,patch),/基线不同/);
 assert.throws(()=>S.applyUpdate(data,{...patch,afterPlans:[{...patch.afterPlans[0],notes:'changed'}]}),/字段变化/);
 assert.throws(()=>S.applyUpdate(data,{...patch,afterPlans:[]}),/增删期次/);
});
test('actual income automatically accumulates each newly matured return, excluding principal, expected profit and future maturities',()=>{
 const plans=[{kind:'已到期',plan:'2026-11-26',amount:'2500',actual:'2.6',expected:'5.2'},{kind:'定存',plan:'2026-12-25',amount:'2000',actual:'117',expected:'117'},{kind:'定存',plan:'2027-01-24',amount:'5000',actual:'352.5'}];
 assert.equal(S.maturedIncome(plans,'2026-12-18').total,260);
 assert.equal(S.maturedIncome(plans,'2026-12-25').total,11960);
 assert.equal(S.maturedIncome(plans,'2027-01-24').total,47210);
 assert.equal(S.maturedIncome(plans,'2027-01-24','2026-11').total,260);
 assert.equal(S.maturedIncome(plans,'2027-01-24','2026-12').total,11700);
 assert.equal(S.maturedIncome(plans,'2027-01-24','2027-01').total,35250);
 assert.equal(S.maturedIncome(plans,'2026-12-18','2026-12').total,null);
});
test('matured income preserves zero, losses and unknowns with cent precision and no automatic principal credit',()=>{
 const p=[{due:'2026-12-01',actual:'0',amount:'100000'},{original:'2026-12-02',actual:'-1.1'},{plan:'2026-12-03',actual:'0.1'},{plan:'2026-12-04',actual:'0.2'},{plan:'2026-12-05',actual:''},{plan:'2026-12-06',expected:'9999'}];
 assert.deepEqual(S.maturedIncome(p,'2026-12-18'),{total:-80,count:4,undated:0});
 assert.equal(S.maturedIncome([p[0]],'2026-12-18').total,0);
});
test('explicitly matured undated returns enter cumulative income but never acquire a guessed month or mutate source records',()=>{
 const p=[{kind:'已到期',actual:'2.6'},{kind:'定存',actual:'100'}],before=JSON.stringify(p);
 assert.deepEqual(S.maturedIncome(p,'2026-12-18'),{total:260,count:1,undated:1});
 assert.equal(S.maturedIncome(p,'2026-12-18','2026-11').total,null);
 assert.equal(JSON.stringify(p),before);
});
test('actual yield follows the original annualized formula and the recorded 30-day cycle without a receipt date',()=>{
 const p={kind:'已到期',amount:'2500',actual:'2.6',bought:'2026-10-26',plan:'2026-11-26',cycleDays:'30'};
 assert.ok(Math.abs(S.calculateActualRate(p)-1.2653333333333)<1e-10);
 assert.equal(S.summary([p],'2026-12-18').records[0].actualPct.toFixed(2),'1.27');
 assert.equal(S.calculateActualRate({...p,actual:''}),null);assert.equal(S.calculateActualRate({...p,amount:'0'}),null);
 assert.equal(S.calculateActualRate({...p,actual:'0'}),0);assert.ok(S.calculateActualRate({...p,actual:'-2.6'})<0);
 assert.equal(S.calculateActualRate({amount:'1000',actual:'10'}),null);
});
test('auto yield recomputes on income changes, while manual zero and manual overrides are preserved',()=>{
 const p={title:'test',amount:'2500',cycleDays:'30',actual:'2.6'},data={financeDesk:{plans:[p],bills:[]}};
 const a=S.updateReturns(data,0,p,{actual:'5.2',actualRate:'2.53',rateMode:'auto'});assert.equal(a.financeDesk.plans[0].actualRateMode,'auto');assert.equal(S.summary(a.financeDesk.plans,'2026-12-18').records[0].actualPct.toFixed(2),'2.53');
 const b=S.updateReturns(a,0,a.financeDesk.plans[0],{actual:'10',actualRate:'0',rateMode:'manual'});assert.equal(S.summary(b.financeDesk.plans,'2026-12-18').records[0].actualPct,0);
 const c=S.updateReturns(b,0,b.financeDesk.plans[0],{actual:'10',actualRate:'',rateMode:'auto'});assert.equal(S.summary(c.financeDesk.plans,'2026-12-18').records[0].actualPct.toFixed(2),'4.87');
});
