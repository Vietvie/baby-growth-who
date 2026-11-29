import { WHO } from './who-data.js';
import { configured, connected, connectGoogle, preloadIdentity, readSheet, writeProfile, addMeasurement, updateMeasurement, deleteMeasurement, replaceSheet } from './cloud-sheet.js?v=6';

const DEFAULT = { profile: { name: '', sex: '', birth: '', weeks: null, days: null }, measurements: [] };
const LEGACY_KEY = 'lon-len-cung-be-v1';
const $ = (id) => document.getElementById(id);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const dayNumber = (iso) => { const [y,m,d] = iso.split('-').map(Number); return Date.UTC(y,m-1,d)/86400000; };
const fromDayNumber = (n) => new Date(n*86400000).toISOString().slice(0,10);
const formatDate = (iso) => { const [y,m,d]=iso.split('-'); return `${d}/${m}/${y}`; };
const gestationOffset = (p) => 280 - (Number(p.weeks)*7 + Number(p.days));
const correctedDays = (date,p) => dayNumber(date)-dayNumber(p.birth)-gestationOffset(p);
const chronologicalDays = (date,p) => dayNumber(date)-dayNumber(p.birth);
const postmenstrualDays = (date,p) => Number(p.weeks)*7+Number(p.days)+chronologicalDays(date,p);
const weeksDaysLabel = (days) => `${Math.floor(days/7)} tuần ${days%7} ngày`;
function ageLabel(n) { if(n<0) return 'Chưa đến mốc 40 tuần'; if(n===0) return '0 ngày'; const w=Math.floor(n/7),d=n%7; return w ? `${w} tuần${d ? ` ${d} ngày` : ''}` : `${d} ngày`; }
let state=structuredClone(DEFAULT);
let metric='weight';
let months=6;
function setCloudStatus(message,ready=false){$('cloudStatus').textContent=message;$('cloudCard').classList.toggle('connected',ready);$('connectButton').textContent=ready?'Kết nối lại':'Kết nối Google';$('refreshButton').hidden=!ready;}
function legacyBackup(){try{return localStorage.getItem(LEGACY_KEY);}catch{return null;}}
async function refreshData(){const data=await readSheet();state={profile:data.profile,measurements:data.measurements};render();setCloudStatus('Đã kết nối · dữ liệu trong Google Sheet',true);$('migrateButton').hidden=!legacyBackup();}
function cloudError(error){setCloudStatus(error.message||'Không kết nối được Google Sheets.',connected());}
function lerp(a,b,t){return a+(b-a)*t}
function lmsAt(kind,days){
  if(days<0) return null;
  const reference=WHO[state.profile.sex];
  if(!reference) return null;
  const weekly=kind==='weight'?reference.weightWeeks:reference.lengthWeeks;
  const monthly=kind==='weight'?reference.weightMonths:reference.lengthMonths;
  const maxMonth=monthly.length-1;
  if(days>maxMonth*30.4375) return null;
  let table,position;
  if(days<=91){table=weekly;position=days/7;}else{table=monthly;position=days/30.4375;}
  const lo=Math.min(Math.floor(position),table.length-1),hi=Math.min(lo+1,table.length-1),t=position-lo;
  return [1,2,3].map(i=>lerp(table[lo][i],table[hi][i],t));
}
function normalQuantile(p){
  // Acklam approximation to the inverse standard normal CDF.
  const a=[-39.6968302866538,220.946098424521,-275.928510446969,138.357751867269,-30.6647980661472,2.50662827745924];
  const b=[-54.4760987982241,161.585836858041,-155.698979859887,66.8013118877197,-13.2806815528857];
  const c=[-0.00778489400243029,-0.322396458041136,-2.40075827716184,-2.54973253934373,4.37466414146497,2.93816398269878];
  const d=[0.00778469570904146,0.32246712907004,2.445134137143,3.75440866190742];
  let q,r;
  if(p<0.02425){q=Math.sqrt(-2*Math.log(p));return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1)}
  if(p>0.97575){q=Math.sqrt(-2*Math.log(1-p));return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1)}
  q=p-0.5;r=q*q;return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
}
function valueAt(kind,days,pct){const lms=lmsAt(kind,days);if(!lms)return null;const [L,M,S]=lms,z=normalQuantile(pct/100);return Math.abs(L)<1e-8?M*Math.exp(S*z):M*Math.pow(1+L*S*z,1/L);}
function erf(x){const sign=x<0?-1:1;x=Math.abs(x);const t=1/(1+.3275911*x);const y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x);return sign*y;}
function percentile(kind,days,value){const lms=lmsAt(kind,days);if(!lms||!Number.isFinite(value)||value<=0)return null;const [L,M,S]=lms;const z=Math.abs(L)<1e-8?Math.log(value/M)/S:(Math.pow(value/M,L)-1)/(L*S);return 100*(1+erf(z/Math.SQRT2))/2;}
function percentileLabel(p){if(p===null)return 'Chưa tính P';if(p<1)return 'Dưới P1';if(p>99)return 'Trên P99';return `P${Math.round(p)}`;}
function parseDecimal(s){return Number(String(s).trim().replace(',','.'));}
function validDate(s){return /^\d{4}-\d{2}-\d{2}$/.test(s) && fromDayNumber(dayNumber(s))===s;}
function escapeXml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));}
function latestFor(kind){return [...state.measurements].filter(m=>Number.isFinite(m[kind])).sort((a,b)=>b.date.localeCompare(a.date))[0];}

function renderHeader(){
  const p=state.profile;
  if(!validDate(p.birth)||!WHO[p.sex]){
    $('chronologicalAge').textContent='Chưa thiết lập';$('correctedAge').textContent='Chưa thiết lập';$('dueDate').textContent='—';
    $('postmenstrualAge').textContent='Tuổi thai hiện tại: —';
    $('heroSubtitle').textContent='Nhập thông tin của bé để bắt đầu theo dõi tuổi hiệu chỉnh.';
    document.querySelector('.info-card p').textContent='Tuổi hiệu chỉnh được tính từ tuổi thai lúc sinh đến mốc 40 tuần. Biểu đồ WHO bắt đầu từ tuổi hiệu chỉnh 0 ngày.';
    return;
  }
  const now=today(),chron=chronologicalDays(now,p),corr=correctedDays(now,p),due=fromDayNumber(dayNumber(p.birth)+gestationOffset(p));
  $('chronologicalAge').textContent=ageLabel(chron);
  $('correctedAge').textContent=ageLabel(corr);
  $('dueDate').textContent=formatDate(due);
  $('postmenstrualAge').textContent=`Tuổi thai hiện tại: ${weeksDaysLabel(postmenstrualDays(now,p))}`;
  $('fentonChartLink').href=p.sex==='boys'?'https://live-ucalgary.ucalgary.ca/sites/default/files/teams/418/2025_English_Boys.pdf':'https://live-ucalgary.ucalgary.ca/sites/default/files/teams/418/2025_English_Girls.pdf';
  $('heroSubtitle').textContent=p.name ? `Theo dõi từng cột mốc của ${p.name} theo tuổi hiệu chỉnh.` : 'Theo dõi từng cột mốc của bé theo tuổi hiệu chỉnh.';
  document.querySelector('.info-card p').textContent=`Bé sinh ở ${p.weeks} tuần ${p.days} ngày, sớm hơn mốc 40 tuần ${gestationOffset(p)} ngày. Biểu đồ WHO bắt đầu từ tuổi hiệu chỉnh 0 ngày. Trước mốc này, bạn vẫn có thể lưu số đo, nhưng web sẽ không tính bách phân vị WHO.`;
}
function renderChart(){
  $('weightTab').classList.toggle('active',metric==='weight');$('weightTab').setAttribute('aria-selected',metric==='weight');
  $('lengthTab').classList.toggle('active',metric==='length');$('lengthTab').setAttribute('aria-selected',metric==='length');
  const isWeight=metric==='weight',unit=isWeight?'kg':'cm',latest=latestFor(metric);
  if(!WHO[state.profile.sex]){
    $('latestValue').textContent='Chưa có số đo';$('latestValue').classList.add('empty');$('latestUnit').textContent='';$('percentileBadge').textContent='Thiết lập hồ sơ để bắt đầu';$('percentileBadge').classList.add('muted');
    $('growthChart').setAttribute('viewBox','0 0 390 230');
    $('growthChart').innerHTML='<rect x="12" y="14" width="366" height="200" rx="14" fill="#faf7f9"/><text x="195" y="105" text-anchor="middle" fill="#8f7f8c" font-size="15" font-weight="700">Chọn giới tính và ngày sinh của bé</text><text x="195" y="131" text-anchor="middle" fill="#a2939f" font-size="12">trong phần thiết lập để xem biểu đồ WHO.</text>';
    return;
  }
  $('latestLabel').textContent=latest?`SỐ ĐO GẦN NHẤT · ${formatDate(latest.date)}`:'SỐ ĐO GẦN NHẤT';
  $('latestValue').textContent=latest?String(latest[metric]).replace('.',','):'Chưa có số đo';
  $('latestValue').classList.toggle('empty',!latest);$('latestUnit').textContent=latest?unit:'';
  const p=latest?percentile(metric,correctedDays(latest.date,state.profile),latest[metric]):null;
  const badge=$('percentileBadge');
  badge.textContent=latest?(p===null?'Chưa tới mốc WHO':`${percentileLabel(p)} theo WHO`):'Thêm số đo để xem vị trí';badge.classList.toggle('muted',p===null);
  $('chartCaption').textContent=isWeight?'Cân nặng theo tuổi hiệu chỉnh trên chuẩn WHO; đây không phải bách phân vị Fenton. Hãy trao đổi với bác sĩ để đánh giá tốc độ tăng trưởng.':'Chiều dài nằm theo tuổi hiệu chỉnh trên chuẩn WHO, áp dụng đến 24 tháng; đây không phải bách phân vị Fenton.';
  const svg=$('growthChart'),mobile=window.innerWidth<=580,x0=mobile?40:52,x1=mobile?330:680,y0=26,y1=mobile?240:284,maxDays=months*30.4375;
  svg.setAttribute('viewBox',mobile?'0 0 390 300':'0 0 760 340');
  const curves=[3,15,50,85,97].map(q=>({q,points:Array.from({length:101},(_,i)=>{const d=maxDays*i/100;return [d,valueAt(metric,d,q)]})}));
  const values=curves.flatMap(c=>c.points.map(p=>p[1]).filter(Number.isFinite));
  const measured=state.measurements.map(m=>({m,d:correctedDays(m.date,state.profile),v:m[metric]})).filter(o=>o.d>=0&&o.d<=maxDays&&Number.isFinite(o.v));
  const min=Math.min(...values,...measured.map(o=>o.v)),max=Math.max(...values,...measured.map(o=>o.v)),pad=(max-min)*.09;
  const yMin=Math.max(0,min-pad),yMax=max+pad;
  const x=d=>x0+d/maxDays*(x1-x0),y=v=>y1-(v-yMin)/(yMax-yMin)*(y1-y0);
  const path=pts=>pts.map((p,i)=>`${i?'L':'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
  const grid=[];for(let i=0;i<=4;i++){const v=yMin+(yMax-yMin)*i/4;grid.push(`<line x1="${x0}" y1="${y(v)}" x2="${x1}" y2="${y(v)}" stroke="#eee9ed" stroke-width="1"/><text x="${x0-10}" y="${y(v)+4}" text-anchor="end" fill="#a197a1" font-size="12">${v.toFixed(isWeight?1:0)}</text>`);}
  const tickStep=months===6?1:months===12?2:4;for(let m=0;m<=months;m+=tickStep){const px=x(m*30.4375);grid.push(`<line x1="${px}" y1="${y1}" x2="${px}" y2="${y1+5}" stroke="#b8aeb8"/><text x="${px}" y="${y1+23}" text-anchor="middle" fill="#a197a1" font-size="12">${m}</text>`);}
  const upper=curves[4].points,lower=[...curves[0].points].reverse();
  const band=`<path d="${path(upper)} ${lower.map(p=>`L${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ')} Z" fill="#faf6fa"/>`;
  const curveSvg=curves.map(c=>`<path d="${path(c.points)}" fill="none" stroke="${c.q===50?'#806f8b':'#d5c8d7'}" stroke-width="${c.q===50?2.3:1.45}" ${c.q===15||c.q===85?'stroke-dasharray="5 5"':''}/><text x="${x1+7}" y="${y(c.points.at(-1)[1])+4}" fill="${c.q===50?'#806f8b':'#b4a6b8'}" font-size="11" font-weight="700">P${c.q}</text>`).join('');
  const sorted=[...measured].sort((a,b)=>a.d-b.d);
  const line=sorted.length>1?`<path d="${path(sorted.map(o=>[o.d,o.v]))}" fill="none" stroke="#e48787" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`:'';
  const dots=sorted.map(o=>`<circle data-id="${escapeXml(o.m.id)}" cx="${x(o.d)}" cy="${y(o.v)}" r="7" fill="#fff" stroke="#e48787" stroke-width="3"><title>${formatDate(o.m.date)}: ${o.v} ${unit}</title></circle>`).join('');
  const nowCorrected=correctedDays(today(),state.profile);
  const todayLine=nowCorrected>=0&&nowCorrected<=maxDays?`<line x1="${x(nowCorrected)}" y1="${y0}" x2="${x(nowCorrected)}" y2="${y1}" stroke="#d5c3cf" stroke-dasharray="3 5"/>`:'';
  svg.innerHTML=`<title>Biểu đồ ${isWeight?'cân nặng':'chiều dài'} của bé theo các đường bách phân vị WHO</title>${band}${grid.join('')}${todayLine}${curveSvg}${line}${dots}<text x="${(x0+x1)/2}" y="${mobile?286:333}" text-anchor="middle" fill="#918691" font-size="12">Tuổi hiệu chỉnh (tháng)</text><text x="${mobile?4:15}" y="18" fill="#918691" font-size="12">${unit}</text>`;
}
function renderHistory(){
  const container=$('historyList');container.replaceChildren();
  const rows=[...state.measurements].sort((a,b)=>b.date.localeCompare(a.date));
  if(!rows.length){container.innerHTML='<div class="empty-history"><div class="empty-icon" aria-hidden="true">♡</div><div><strong>Chưa có lần đo nào</strong><p>Bắt đầu với số đo gần đây nhất của bé nhé.</p></div></div>';return;}
  for(const m of rows){const btn=document.createElement('button');btn.type='button';btn.className='history-row';const left=document.createElement('div'),right=document.createElement('div');right.className='history-metrics';const date=document.createElement('div');date.className='history-date';date.textContent=formatDate(m.date);left.append(date);const age=document.createElement('div');age.className='history-note';age.textContent=`${ageLabel(correctedDays(m.date,state.profile))}${m.note?' · '+m.note:''}`;left.append(age);for(const [key,unit] of [['weight','kg'],['length','cm']])if(Number.isFinite(m[key])){const span=document.createElement('span');span.textContent=String(m[key]).replace('.',',');const small=document.createElement('small');small.textContent=unit;span.append(small);right.append(span);}btn.append(left,right);btn.addEventListener('click',()=>openMeasure(m.id));container.append(btn);}
}
function render(){renderHeader();renderChart();renderHistory();}
function openMeasure(id){
  if(!connected()){alert('Hãy kết nối Google Sheets trước khi thêm số đo.');return;}
  if(!validDate(state.profile.birth)||!WHO[state.profile.sex]){openSettings();return;}
  const m=state.measurements.find(v=>v.id===id);
  $('measureTitle').textContent=m?'Sửa số đo':'Thêm số đo';$('measurementId').value=m?.id||'';$('measurementDate').value=m?.date||today();$('measurementDate').min=state.profile.birth;$('measurementDate').max=today();$('measurementWeight').value=m?.weight??'';$('measurementLength').value=m?.length??'';$('measurementNote').value=m?.note||'';$('measureError').textContent='';$('deleteMeasurement').hidden=!m;$('measureDialog').showModal();
}
function openSettings(){
  if(!connected()){alert('Hãy kết nối Google Sheets trước khi sửa hồ sơ.');return;}
  const p=state.profile;$('babyName').value=p.name||'';$('babySex').value=p.sex||'';$('babyBirth').value=p.birth||'';$('babyBirth').max=today();$('gestationWeeks').value=p.weeks??'';$('gestationDays').value=p.days??'';$('settingsError').textContent='';$('settingsDialog').showModal();
}
async function measureSubmit(e){
  e.preventDefault();const date=$('measurementDate').value,weightRaw=$('measurementWeight').value.trim(),lengthRaw=$('measurementLength').value.trim(),weight=weightRaw?parseDecimal(weightRaw):null,length=lengthRaw?parseDecimal(lengthRaw):null;
  if(!validDate(date)||date<state.profile.birth||date>today()){ $('measureError').textContent='Ngày đo phải từ ngày sinh đến hôm nay.';return; }
  if(weight===null&&length===null){$('measureError').textContent='Vui lòng nhập cân nặng hoặc chiều dài.';return;}
  if(weight!==null&&(!Number.isFinite(weight)||weight<0.3||weight>30)){ $('measureError').textContent='Cân nặng cần nằm trong khoảng 0,3–30 kg.';return; }
  if(length!==null&&(!Number.isFinite(length)||length<25||length>130)){ $('measureError').textContent='Chiều dài cần nằm trong khoảng 25–130 cm.';return; }
  const id=$('measurementId').value||crypto.randomUUID(),entry={id,date,weight,length,note:$('measurementNote').value.trim().slice(0,200)};
  const submit=$('measureForm').querySelector('[type=submit]');submit.disabled=true;$('measureError').textContent='Đang lưu vào Google Sheet…';
  try{
    if($('measurementId').value){
      const current=await readSheet(),remote=current.measurements.find(m=>m.id===id),original=state.measurements.find(m=>m.id===id);
      if(!remote)throw new Error('Lần đo này đã bị xóa trên Sheet. Hãy tải lại.');
      if(JSON.stringify([remote.date,remote.weight,remote.length,remote.note])!==JSON.stringify([original?.date,original?.weight,original?.length,original?.note]))throw new Error('Số đo đã thay đổi trên Sheet. Hãy tải lại trước khi sửa.');
      await updateMeasurement({...entry,row:remote.row});
    }else{const current=await readSheet();if(current.rowCount>=900)throw new Error('Sheet đã có 900 dòng số đo; hãy liên hệ để mở rộng giới hạn.');await addMeasurement(entry);}
    await refreshData();$('measureDialog').close();
  }catch(error){$('measureError').textContent=error.message;cloudError(error);}finally{submit.disabled=false;}
}
async function settingsSubmit(e){
  e.preventDefault();const birth=$('babyBirth').value,sex=$('babySex').value,weeks=Number($('gestationWeeks').value),days=Number($('gestationDays').value);
  if(!validDate(birth)||birth>today()){ $('settingsError').textContent='Vui lòng nhập ngày sinh hợp lệ.';return; }
  if(!WHO[sex]){$('settingsError').textContent='Vui lòng chọn giới tính dùng cho biểu đồ.';return;}
  if(!Number.isInteger(weeks)||weeks<20||weeks>42||!Number.isInteger(days)||days<0||days>6||weeks*7+days>294){$('settingsError').textContent='Vui lòng kiểm tra tuổi thai lúc sinh.';return;}
  const profile={name:$('babyName').value.trim().slice(0,30),sex,birth,weeks,days};
  const submit=$('settingsForm').querySelector('[type=submit]');submit.disabled=true;$('settingsError').textContent='Đang lưu vào Google Sheet…';
  try{await writeProfile(profile);await refreshData();$('settingsDialog').close();}catch(error){$('settingsError').textContent=error.message;cloudError(error);}finally{submit.disabled=false;}
}
function exportData(){const data=JSON.stringify({version:1,exportedAt:new Date().toISOString(),profile:state.profile,measurements:state.measurements.map(({row,...m})=>m)},null,2),blob=new Blob([data],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`lon-len-cung-be-${today()}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function importData(file){
  if(!file)return false;
  try{
    if(!connected())throw new Error('Hãy kết nối Google Sheets trước.');
    const parsed=JSON.parse(await file.text()),p=parsed.profile;
    if(!p||!WHO[p.sex]||!validDate(p.birth)||p.birth>today()||!Number.isInteger(p.weeks)||p.weeks<20||p.weeks>42||!Number.isInteger(p.days)||p.days<0||p.days>6||p.weeks*7+p.days>294||!Array.isArray(parsed.measurements)||parsed.measurements.length>900||!parsed.measurements.every(m=>typeof m.id==='string'&&m.id.length<100&&validDate(m.date)&&m.date>=p.birth&&m.date<=today()&&[m.weight,m.length].every(v=>v===null||v===undefined||Number.isFinite(v))))throw new Error('Tệp sao lưu không hợp lệ.');
    if(!confirm('Nhập bản sao lưu sẽ thay thế hồ sơ và mọi số đo hiện có trong Google Sheet. Tiếp tục?'))return false;
    const profile={name:String(p.name||'').slice(0,30),sex:p.sex,birth:p.birth,weeks:p.weeks,days:p.days};
    const measurements=parsed.measurements.map(m=>({id:m.id,date:m.date,weight:m.weight??null,length:m.length??null,note:String(m.note||'').slice(0,200)}));
    const current=await readSheet();
    await replaceSheet(profile,measurements,current.rowCount);
    await refreshData();
    if($('settingsDialog').open)$('settingsDialog').close();
    alert('Đã nhập bản sao lưu vào Google Sheet.');
    return true;
  }catch(error){alert(error.message||'Không nhập được bản sao lưu.');return false;}
  finally{$('importFile').value='';}
}

$('addButton').addEventListener('click',()=>openMeasure());$('addTextButton').addEventListener('click',()=>openMeasure());$('settingsButton').addEventListener('click',openSettings);
$('weightTab').addEventListener('click',()=>{metric='weight';renderChart();});$('lengthTab').addEventListener('click',()=>{metric='length';renderChart();});
$('rangeSelect').addEventListener('change',e=>{months=Number(e.target.value);renderChart();});
$('measureForm').addEventListener('submit',measureSubmit);$('settingsForm').addEventListener('submit',settingsSubmit);
$('deleteMeasurement').addEventListener('click',async()=>{const id=$('measurementId').value;if(!id||!confirm('Xóa lần đo này khỏi Google Sheet?'))return;const button=$('deleteMeasurement');button.disabled=true;try{const current=await readSheet(),remote=current.measurements.find(m=>m.id===id),original=state.measurements.find(m=>m.id===id);if(!remote)throw new Error('Lần đo này đã bị xóa trên Sheet. Hãy tải lại.');if(JSON.stringify([remote.date,remote.weight,remote.length,remote.note])!==JSON.stringify([original?.date,original?.weight,original?.length,original?.note]))throw new Error('Số đo đã thay đổi trên Sheet. Hãy tải lại trước khi xóa.');await deleteMeasurement(remote,current.measureSheetId);await refreshData();$('measureDialog').close();}catch(error){$('measureError').textContent=error.message;cloudError(error);}finally{button.disabled=false;}});
for(const btn of document.querySelectorAll('[data-close]'))btn.addEventListener('click',()=>$(btn.dataset.close).close());
$('growthChart').addEventListener('click',e=>{const id=e.target?.dataset?.id;if(id)openMeasure(id);});
$('exportButton').addEventListener('click',exportData);$('importButton').addEventListener('click',()=>$('importFile').click());$('importFile').addEventListener('change',e=>importData(e.target.files?.[0]));
render();
setCloudStatus(configured()?'Chưa kết nối · cần mạng để xem và lưu số đo':'Đang chờ hoàn tất cấu hình Google OAuth');
preloadIdentity();
$('connectButton').addEventListener('click',async()=>{const button=$('connectButton');button.disabled=true;setCloudStatus('Đang kết nối Google…');try{await connectGoogle();await refreshData();}catch(error){cloudError(error);}finally{button.disabled=false;}});
$('refreshButton').addEventListener('click',async()=>{try{setCloudStatus('Đang tải dữ liệu…',true);await refreshData();}catch(error){cloudError(error);}});
$('migrateButton').addEventListener('click',async()=>{const backup=legacyBackup();if(!backup){$('migrateButton').hidden=true;return;}const done=await importData(new Blob([backup],{type:'application/json'}));if(done){try{localStorage.removeItem(LEGACY_KEY);}catch{}$('migrateButton').hidden=true;}});
window.addEventListener('resize',renderChart);
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./service-worker.js?v=6').catch(()=>{}));
