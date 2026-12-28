// Phân loại từ bộ phận, không ghi thêm trường vào hồ sơ nhân viên.
function departmentKey(value) {
  return String(value || '').trim().toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/\s+/g,' ');
}
function division(value) {
  const key = departmentKey(value);
  if (/^(xuong|to|bo phan)\b/.test(key)) return 'factory';
  if (/^(phong|ban)\b/.test(key)) return 'office';
  return 'other';
}
const divisionLabels = {factory:'Sản xuất',office:'Văn phòng',other:'Chưa phân loại'};
function defaultPriority(name) {
  return /^giai (ba|nhi|0?[23]|thu (ba|hai))(?:$|\s*[-–:])/.test(departmentKey(name));
}
function rulesFor(prize) {
  const enabled=defaultPriority(prize.tenGiai);
  return {priority:prize.priority ?? enabled, balance:prize.balance ?? enabled};
}
function eligibleEmployees(data) {
  const excluded=new Set(data.results.map(r=>r.maNv));
  return data.employees.filter(e=>!excluded.has(e.maNv));
}
// Suất trao theo chỉ định: tối đa một nhân viên, luôn được ghi rõ trên màn hình và trong kết quả.
const wonCount=(data,prize)=>data.results.filter(r=>r.giaiThuongId===prize.id && r.trangThai==='hop_le').length;
const assignmentGiven=data=>data.results.some(r=>r.chiDinh && r.trangThai==='hop_le');
function pendingAssignment(data) {
  const award=data.assignment;
  const prize=award && data.prizes.find(p=>p.id===award.prizeId && p.kichHoat);
  return prize && wonCount(data,prize)<prize.soLuong && !assignmentGiven(data) &&
    data.employees.some(e=>e.maNv===award.code) && !data.results.some(r=>r.maNv===award.code) ? award : null;
}
// Người đang giữ suất không tham gia quay ngẫu nhiên.
function drawPool(data) {
  const award=pendingAssignment(data);
  return eligibleEmployees(data).filter(e=>e.maNv!==award?.code);
}
// Suất chỉ định là suất cuối của phiên đã chọn, hoặc suất cuối của giải nếu phiên đã bị bỏ.
function dueAssignment(data,prize) {
  const award=pendingAssignment(data);
  if (award?.prizeId!==prize.id) return null;
  const position=wonCount(data,prize)+1;
  let end=0;
  const index=sessionsOf(prize).findIndex(n=>(end+=n)>=position);
  return position===prize.soLuong || (end===position && index+1>=award.session) ? award : null;
}
const awardNote='Trao theo chỉ định';
function groupCounts(people) {
  const result={factory:0,office:0,other:0};
  for (const e of people) result[division(e.boPhan)]++;
  return result;
}
function factoryOdds(counts,priority) {
  // 6:5 tương đương trọng số 1,2:1. Nhân viên chưa phân loại hưởng trọng số chuẩn.
  const weight=counts.factory*(priority?6:5);
  return {weight,total:weight+5*(counts.office+counts.other)};
}
function winnerIndex(pool,data,prize) {
  const rules=rulesFor(prize);
  if (!rules.priority && !rules.balance) return pickUniformRandomIndex(pool.length);
  const {weight,total}=factoryOdds(groupCounts(pool),rules.priority);
  const factory=pickUniformRandomIndex(total)<weight;
  const candidates=[];
  pool.forEach((e,i)=>{if ((division(e.boPhan)==='factory')===factory) candidates.push(i);});
  if (!factory || !rules.balance) return candidates[pickUniformRandomIndex(candidates.length)];

  // Cân đối bên trong khối sản xuất, giữ nguyên xác suất của khối.
  const groups=new Map(), membership=new Map();
  for (const person of data.employees) {
    if (division(person.boPhan)!=='factory') continue;
    const key=departmentKey(person.boPhan);
    if (!groups.has(key)) groups.set(key,{size:0,wins:0});
    const group=groups.get(key);
    group.size++;
    membership.set(person.maNv,group);
  }
  const shared=new Set(data.prizes.filter(p=>rulesFor(p).balance).map(p=>p.id));
  for (const result of data.results) {
    const group=membership.get(result.maNv);
    if (group && result.trangThai==='hop_le' && shared.has(result.giaiThuongId)) group.wins++;
  }
  const mean=membership.size/groups.size;
  const weights=candidates.map(i=>{
    const g=membership.get(pool[i].maNv);
    return Math.max(1,Math.round(1000/(1+mean*g.wins/g.size)));
  });
  let ticket=pickUniformRandomIndex(weights.reduce((s,n)=>s+n,0));
  for (let i=0;i<candidates.length;i++) {
    ticket-=weights[i];
    if (ticket<0) return candidates[i];
  }
}
const percent=(num,total)=>total?(num/total).toLocaleString('vi-VN',{style:'percent',maximumFractionDigits:2}):'—';
function showBreakdown(target,people) {
  const counts=groupCounts(people);
  target.innerHTML=['factory','office','other'].map(key=>
    '<span class="'+key+'">'+divisionLabels[key]+' <b>'+counts[key]+'</b> · '+percent(counts[key],people.length)+'</span>').join('');
}
function showOdds(row,counts) {
  const priority=row.querySelector('[name=priority]').checked;
  const balance=row.querySelector('[name=balance]').checked;
  const {weight,total}=factoryOdds(counts,priority);
  row.querySelector('.odds').textContent=!total?'Không còn người đủ điều kiện':
    !priority&&!balance?'':
    'Lượt tới · Sản xuất '+percent(weight,total)+' · '+(counts.other?'Còn lại':'Văn phòng')+' '+percent(total-weight,total);
}
