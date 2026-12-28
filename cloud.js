// Supabase là nguồn dữ liệu duy nhất. Không ghi dữ liệu chương trình vào localStorage.
const rootVersion = '00000000-0000-0000-0000-000000000000';
const prefsKeys = [displayKey,modeKey,modeKey+'.next',modeKey+'.hideSpin',secondsKey,'tet2027.reelLayout','tet2027.statusLayout','tet2027.shortcutLayout','spinBtnPos_v2','spinBtnDiameter'];
const eventBody = ({employees,prizes,results,assignment})=>({employees,prizes,results,assignment});
let cloudClient, currentId, programSettings={}, writing=Promise.resolve(), layoutTimer;
function checked({data,error}) {
  if (error?.code==='23505') throw Error('Đã có thay đổi trên máy khác. Tải lại trang trước khi lưu tiếp.');
  if (error) throw Error('Supabase: '+error.message);
  return data;
}
async function connectVisitor() {
  cloudClient=supabase.createClient(tetEndpoint,tetPublicKey,{
    auth:{storageKey:'tet2027.auth.v1',detectSessionInUrl:false}
  });
  const {session}=checked(await cloudClient.auth.getSession());
  if (!session) checked(await cloudClient.auth.signInAnonymously());
}
async function selectProgram() {
  const [row]=checked(await cloudClient.from('BanLuuTet').select('id,event,settings')
    .order('createdAt',{ascending:false}).limit(1));
  if (row) return row;
  const id=rootVersion;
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
  if (file.size>12*1024*1024-64) throw Error('Ảnh nền quá lớn. Chọn ảnh dưới 12 MB.');
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function loadProgram() {
  await connectVisitor();
  const version=await selectProgram();
  const {id,event,settings} = version;
  const {prefs={},frame,photoId=null} = settings;
  const prizeIds = new Set(event.prizes.filter(p=>p.kichHoat).map(p=>p.id));
  if (!prizeIds.size || event.results.some(r=>r.trangThai==='hop_le' && !prizeIds.has(r.giaiThuongId))
      || event.employees.some(e=>typeof e.maNv!=='string' || typeof e.hoTen!=='string')
      || event.prizes.some(p=>typeof p.tenGiai!=='string' || !Number.isInteger(p.soLuong) || p.soLuong<1))
    throw Error('Dữ liệu chương trình không hợp lệ.');
  for (const k of [displayKey,'tet2027.reelLayout','tet2027.statusLayout','tet2027.shortcutLayout','spinBtnPos_v2']) {
    if (prefs[k]!=null) JSON.parse(prefs[k]);
  }
  let photo = null;
  if (photoId) {
    const {image} = checked(await cloudClient.from('AnhNenTet').select('image').eq('id',photoId).single());
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(image)) throw Error('Ảnh nền không hợp lệ.');
    photo = await (await fetch(image)).blob();
  }
  currentId=id;
  programSettings=settings;
  if (id!==rootVersion) {
    for (const key of prefsKeys) {
      if (prefs[key]==null) localStorage.removeItem(key);
      else localStorage.setItem(key,prefs[key]);
    }
    savedDisplay={...defaultDisplay,...JSON.parse(prefs[displayKey]||'{}')};
    applyDisplay(savedDisplay);
    manualMode=prefs[modeKey]==='manual';
    remoteNext=prefs[modeKey+'.next']!=='off';
    hideSpin=spinHidden(prefs[modeKey+'.hideSpin']);
    winnerPopupMs=winnerMs(prefs[secondsKey]);
    showModeHints();
    applyStage({frame,photo});
    window.dispatchEvent(new Event('cloudLayout'));
  }
  applyEvent(eventBody(event));
  showReadyStage();
}

function saveProgram(data, options={}) {
  if (rehearsal) return Promise.resolve(data);
  const save=writing.then(async()=>{
    if (!currentId) throw Error('Chưa tải được dữ liệu Supabase.');
    const prefs=Object.fromEntries(prefsKeys.map(k=>[k,localStorage.getItem(k)]));
    const settings={...programSettings,prefs:{...prefs,...options.prefs}};
    const background=options.stage || (currentId===rootVersion ? stage : null);
    if (background) {
      settings.frame=background.frame;
      settings.photoId=null;
      if (background.photo) {
        const image=await asImage(background.photo);
        settings.photoId=crypto.randomUUID();
        checked(await cloudClient.from('AnhNenTet').insert({id:settings.photoId,image}));
      }
    }
    const id=crypto.randomUUID();
    const event=eventBody(data || snapshot);
    checked(await cloudClient.from('BanLuuTet').insert({id,parent:currentId,event,settings}));
    currentId=id;
    programSettings=settings;
    return data;
  });
  writing=save.catch(()=>{});
  return save;
}
function saveLayout() {
  if (rehearsal || !currentId) return;
  clearTimeout(layoutTimer);
  layoutTimer=setTimeout(()=>saveProgram().catch(error=>alert(error.message)),500);
}
