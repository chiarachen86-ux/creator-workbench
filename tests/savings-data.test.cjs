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
