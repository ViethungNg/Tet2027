// Bản hiện hành luôn có trên máy. Mỗi lần xuất bản chỉ thêm một phiên bản mới.
const rootVersion = '00000000-0000-0000-0000-000000000000';
const prefsKeys = [displayKey, modeKey, modeKey+'.next', 'tet2027.reelLayout',
  'tet2027.statusLayout','spinBtnPos_v2','spinBtnDiameter'];
let cloudClient, syncing = false, pendingSync, conflict, generation = 0;
const cloudPrefs = () => Object.fromEntries(prefsKeys.map(k=>[k,localStorage.getItem(k)]));
const eventBody = ({employees,prizes,results}) => ({employees,prizes,results});
function cloudMessage(text, badge='') {
  el('cloudStatus').textContent = text;
  if (!rehearsal) {
    el('trialLabel').hidden = !badge;
    el('trialLabel').textContent = badge;
    el('sourceInfo').textContent = text;
  }
}
function checked({data,error}) {
  if (error) throw error;
  return data;
}
function localCurrent() {
  return JSON.parse(localStorage.getItem(storageName)||'null')?.revision === snapshot.revision;
}
function cloudChanged(data=snapshot, photo=false) {
  generation++;
  if (rehearsal || !data?.sync) return;
  if (data===snapshot && !localCurrent()) {
    cloudMessage('Tab khác đã lưu dữ liệu. Hãy tải lại trang.','TẢI LẠI TRANG');
    return;
  }
  data.revision = crypto.randomUUID();
  data.sync.dirty = true;
  if (photo) data.sync.photoId = stage.photo ? crypto.randomUUID() : null;
  localStorage.setItem(storageName,JSON.stringify(data));
  cloudMessage('Đã lưu trên máy, đang chờ đồng bộ.','CHỜ ĐỒNG BỘ');
  scheduleSync();
}
function scheduleSync() {
  clearTimeout(pendingSync);
  pendingSync = setTimeout(()=>syncCloud(),650);
}
async function approvedDevice(interactive) {
  cloudClient ??= supabase.createClient(tetEndpoint,tetPublicKey,{
    auth:{storageKey:'tet2027.auth.v1',detectSessionInUrl:false}
  });
  let session = checked(await cloudClient.auth.getSession()).session;
  if (!session && interactive) session = checked(await cloudClient.auth.signInAnonymously()).session;
  if (!session) throw Error('Hãy kết nối lại trình duyệt.');
  const id = session.user.id;
  el('cloudId').value = id;
  el('devicePanel').hidden = false;
  el('cloudConnect').textContent = 'Kiểm tra lại';
  const rows = checked(await cloudClient.from('ThietBi').select('userId,duyet').eq('userId',id).eq('duyet',true));
  if (!rows.length) {
    cloudMessage('Trình duyệt chưa được duyệt. Dữ liệu vẫn lưu trên máy.','LƯU TRÊN MÁY');
    return null;
  }
  el('devicePanel').hidden = true;
  return id;
}
async function latest() {
  const [version] = checked(await cloudClient.from('BanLuuTet').select('id,createdAt')
    .order('createdAt',{ascending:false}).limit(1));
  return version?.id || rootVersion;
}
async function fetchVersion(id) {
  if (id!==rootVersion) return checked(await cloudClient.from('BanLuuTet').select('id,event,settings').eq('id',id).single());
  const employees = [];
  for (let from=0;;from+=500) {
    const rows = checked(await cloudClient.from('Nhanvien').select('maNv,hoTen,boPhan')
      .order('maNv').range(from,from+499));
    employees.push(...rows);
    if (rows.length<500) break;
  }
  if (!employees.length) throw Error('Không đọc được danh sách gốc. Kiểm tra quyền truy cập.');
  return {id,event:{employees,prizes:defaultPrizes(),results:[]},settings:{}};
}
function asImage(file) {
  if (file.size>12*1024*1024-64) throw Error('Ảnh nền quá lớn để đồng bộ. Chọn ảnh dưới 12 MB.');
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(file);
  });
}
async function saveVersion(owner,base,body) {
  const revision = snapshot.revision;
  const id = revision || crypto.randomUUID();
  const photoId = stage.photo ? snapshot.sync?.photoId || crypto.randomUUID() : null;
  const settings = {prefs:cloudPrefs(),frame:stage.frame,photoId};
  const record = {id,parent:base,event:body,settings};
  if (photoId && snapshot.sync?.sentPhoto !== photoId) {
    const image = await asImage(stage.photo);
    const {error} = await cloudClient.from('AnhNenTet').insert({id:photoId,image});
    if (error && error.code!=='23505') throw error;
  }
  if (revision!==snapshot.revision || !localCurrent() || rehearsal) return scheduleSync();
  checked(await cloudClient.from('BanLuuTet').insert(record));
  if (!localCurrent() || rehearsal) return;
  const dirty = revision!==snapshot.revision;
  if (!dirty) {
    snapshot.revision = id;
    snapshot.sync = {owner,base:id,photoId,sentPhoto:photoId,dirty:false};
  } else {
    snapshot.sync.base = id;
    snapshot.sync.sentPhoto = photoId;
    scheduleSync();
  }
  localStorage.setItem(storageName,JSON.stringify(snapshot));
  if (!dirty) synced();
}
function synced() {
  conflict=null;
  el('cloudChoice').hidden=true;
  el('cloudCounts').textContent = counts(snapshot);
  cloudMessage('Đã đồng bộ với Supabase lúc '+new Date().toLocaleTimeString('vi-VN')+'.');
}
const counts = v=>v.employees.length+' nhân viên, '+v.prizes.length+' hạng giải, '+v.results.filter(x=>x.trangThai==='hop_le').length+' người trúng';
function offerChoice(version) {
  conflict=version.id;
  el('cloudCounts').textContent='Máy này có '+counts(snapshot)+'. Supabase có '+counts(version.event)+'.';
  el('cloudChoice').hidden=false;
  cloudMessage('Có hai bản dữ liệu. Chọn bản muốn sử dụng để tiếp tục đồng bộ.','KIỂM TRA ĐỒNG BỘ');
}
async function useVersion(owner,version,stamp,interactive) {
  const {id,event,settings} = version;
  const {prefs={},frame,photoId=null} = settings;
  let photo = null;
  if (photoId) {
    const {image} = checked(await cloudClient.from('AnhNenTet').select('image').eq('id',photoId).single());
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(image)) throw Error('Ảnh nền không hợp lệ.');
    photo = await (await fetch(image)).blob();
  }
  const next = {...event,revision:crypto.randomUUID(),sync:{owner,base:id,photoId,sentPhoto:photoId,dirty:false}};
  if (generation!==stamp || rehearsal || !localCurrent() || (!interactive && (busy || document.querySelector('dialog[open]') || currentPopupWinners))) return;
  busy=true;
  try {
    await stageStorage({event:snapshot,prefs:cloudPrefs(),stage},'beforeSync');
    await stageStorage({frame,photo});
    if (!localCurrent()) throw Error('Tab khác vừa lưu dữ liệu. Hãy tải lại trang.');
    localStorage.setItem(storageName,JSON.stringify(next));
    for (const key of prefsKeys) {
      if (prefs[key]==null) localStorage.removeItem(key);
      else localStorage.setItem(key,prefs[key]);
    }
    savedDisplay={...defaultDisplay,...JSON.parse(prefs[displayKey]||'{}')};
    applyDisplay(savedDisplay);
    manualMode=prefs[modeKey]==='manual';
    remoteNext=prefs[modeKey+'.next']!=='off';
    if (!manualMode && pairing) disconnectRemote();
    showModeHints();
    applyStage({frame,photo});
    applyEvent(next);
    pendingRedrawPrize=null;
    if (el('prizes').open) el('prizes').close();
    showReadyStage();
    window.dispatchEvent(new Event('cloudLayout'));
    synced();
    if (interactive) notifySaved('dữ liệu từ Supabase',false);
  } finally { busy=false; }
}
async function syncCloud(choice='') {
  const interactive=!!choice;
  if (syncing || !snapshot || (!interactive && (!snapshot.sync || conflict))) return;
  if (!interactive && document.querySelector('dialog[open]') && !snapshot.sync?.dirty) return;
  if (rehearsal) {
    if (interactive) el('cloudStatus').textContent='Hãy thoát chế độ thử trước khi đồng bộ.';
    return;
  }
  if (busy || activeTurn || ((interactive || !snapshot.sync?.dirty) &&
      (currentPopupWinners || document.body.classList.contains('finale')))) {
    if (interactive) el('cloudStatus').textContent='Hãy hoàn tất lượt quay trước khi đồng bộ.';
    return;
  }
  if (!localCurrent()) return cloudMessage('Tab khác đã thay đổi dữ liệu. Hãy tải lại trang.','TẢI LẠI TRANG');
  syncing=true;
  const stamp=generation;
  const buttons=el('cloudForm').querySelectorAll('button');
  buttons.forEach(b=>b.disabled=true);
  if (interactive) {
    busy=true;
    el('cloudStatus').textContent='Đang kiểm tra quyền và phiên bản…';
  }
  try {
    const owner=await approvedDevice(interactive);
    if (!owner) return;
    const head=await latest();
    if (stamp!==generation || !localCurrent() || rehearsal) return;
    const sync=snapshot.sync;
    if (sync?.owner===owner && sync.dirty && snapshot.revision===head) {
      Object.assign(sync,{dirty:false,base:head,sentPhoto:sync.photoId});
      localStorage.setItem(storageName,JSON.stringify(snapshot));
      return synced();
    }
    if (sync?.owner===owner && sync.base===head) {
      if (!sync.dirty) return synced();
      return await saveVersion(owner,head,eventBody(snapshot));
    }
    const version=await fetchVersion(head);
    if (stamp!==generation || !localCurrent() || rehearsal) return;
    const hasLocal = snapshot.revision || stage.photo || stage.frame || Object.values(cloudPrefs()).some(Boolean);
    const needsChoice = sync ? sync.owner!==owner || sync.dirty : hasLocal;
    if (needsChoice && (conflict!==head || !['download','upload'].includes(choice))) return offerChoice(version);
    if (needsChoice && choice==='upload') {
      if (!confirm('Đặt dữ liệu máy này làm phiên bản mới cho tất cả máy? Các bản cũ vẫn được giữ.')) return offerChoice(version);
      const local=eventBody(snapshot);
      if (!local.employees.length) local.employees=version.event.employees;
      const photoId=stage.photo ? crypto.randomUUID() : null;
      const next={...local,revision:crypto.randomUUID(),sync:{owner,base:head,dirty:true,photoId}};
      localStorage.setItem(storageName,JSON.stringify(next));
      applyEvent(next);
      showReadyStage();
      conflict=null;
      el('cloudChoice').hidden=true;
      return await saveVersion(owner,head,local);
    }
    if (needsChoice && !confirm('Dùng dữ liệu Supabase thay bản trên máy? Một bản dự phòng sẽ được giữ trong trình duyệt.')) return offerChoice(version);
    await useVersion(owner,version,stamp,interactive);
  } catch (error) {
    let message='Chưa đồng bộ được. Bản trên máy được giữ lại. Kiểm tra mạng và quyền Supabase.';
    if (error.code==='23505' || error.code==='42501') message='Phiên bản hoặc quyền đã thay đổi. Bấm Kiểm tra lại.';
    if (error.code==='anonymous_provider_disabled') message='Dự án chưa bật Anonymous Sign-ins. Chương trình vẫn chạy trên máy.';
    if (error.message?.startsWith('Ảnh nền')) message=error.message;
    cloudMessage(message,'CHƯA ĐỒNG BỘ');
  } finally {
    buttons.forEach(b=>b.disabled=false);
    if (interactive) busy=false;
    syncing=false;
  }
}
function startCloud() {
  el('showCloud').onclick=()=>{ if (!busy) settingsTab('cloudForm'); };
  el('cloudConnect').onclick=()=>syncCloud('check');
  el('cloudDownload').onclick=()=>syncCloud('download');
  el('cloudUpload').onclick=()=>syncCloud('upload');
  if (snapshot.sync) {
    cloudMessage('Đang kiểm tra bản lưu…','KIỂM TRA ĐỒNG BỘ');
    syncCloud();
  }
  window.addEventListener('online',scheduleSync);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) scheduleSync();});
  setInterval(()=>{if(!document.hidden) syncCloud();},30000);
}
