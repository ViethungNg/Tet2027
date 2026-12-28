const modeKey = 'tet2027.mode.v1';
let manualMode = localStorage.getItem(modeKey) === 'manual';
let remoteNext = localStorage.getItem(modeKey+'.next') !== 'off';
// Bản lưu cũ chưa có lựa chọn này: giữ cách cũ là ẩn nút ở Phương án 2.
const spinHidden = saved => saved == null ? manualMode : saved === 'on';
let hideSpin = spinHidden(localStorage.getItem(modeKey+'.hideSpin'));
let pairing = null;
const secondsKey = modeKey+'.winnerSeconds';
const winnerMs = saved => saved >= 1 && saved <= 60 ? saved*1000 : 4000;
winnerPopupMs = winnerMs(localStorage.getItem(secondsKey));

const automaticHelp = el('timingHelp').textContent;
function showModeHints() {
  const reveal = !hideSpin && document.body.classList.contains('hide-spin');
  document.body.classList.toggle('hide-spin',hideSpin);
  // Cửa sổ có thể đã đổi cỡ khi nút đang ẩn, đưa nút về trong màn hình.
  if (reveal) window.dispatchEvent(new Event('resize'));
  el('settingsMode').textContent=manualMode?'Phương án 2 · Điều khiển từ xa':'Phương án 1 · Tự động';
  el('turnHint').textContent = manualMode ? 'Quay, dừng hoặc tiếp tục' : 'Quay hoặc tiếp tục';
  el('timingHelp').textContent = manualMode
    ? 'Phương án 2 quay một người mỗi lượt và chờ lệnh Dừng. Thời gian quay cùng lúc của từng giải chỉ áp dụng cho Phương án 1. Giảm tốc và khoảng chờ tính theo giây.'
    : automaticHelp;
}
showModeHints();
function setModePref(name, value) {
  if (name === '.hideSpin') hideSpin = value === 'on';
  else if (name === '.next') remoteNext = value === 'on';
  else {
    // Đổi phương án không được làm nút quay tự ẩn hoặc tự hiện.
    if (!rehearsal) localStorage.setItem(modeKey+'.hideSpin',hideSpin?'on':'off');
    manualMode = value === 'manual';
  }
  if (!rehearsal) {
    localStorage.setItem(modeKey+name,value);
    saveLayout();
  }
  showModeHints();
  if (!name) refreshReady();
}
const setHideSpin = hidden => setModePref('.hideSpin',hidden?'on':'off');

function controlTurn() {
  if (document.querySelector('dialog[open]')) return;
  if (!activeTurn) return spin();
  if (!activeTurn.stop || activeTurn.cancelled) return;
  const finish = activeTurn.stop;
  activeTurn.stop = null;
  finish();
}

function remoteAction() {
  if (!snapshot || document.body.classList.contains('opening') ||
      document.querySelector('dialog[open]') || el('quitAlert').classList.contains('active')) return 'wait';
  if (activeTurn?.stop && !activeTurn.cancelled) return 'stop';
  if (busy) return drawState === DrawState.DECELERATING ? 'slowing' : 'wait';
  if (el('finalScreen').classList.contains('active')) {
    // Mở bảng tổng kết giữa chương trình chưa phải là kết thúc.
    if (el('finalBtn').dataset.final === 'true') return currentBatchIndex >= KICH_BAN_QUAY.length ? 'done' : 'wait';
    return remoteNext ? 'next' : 'result';
  }
  if (currentBatchIndex >= KICH_BAN_QUAY.length) return 'done';
  if (drawState !== DrawState.IDLE || !snapshot.employees.length) return 'wait';
  return 'spin';
}

function refreshPairPanel() {
  const p = pairing;
  el('makeLink').disabled = busy;
  el('makeLink').textContent = p ? 'Tạo mã mới' : 'Tạo mã kết nối';
  el('endLink').hidden = !p;
  el('pairBanner').hidden = el('pairDetails').hidden = !p;
  el('linkStatus').textContent = !p ? 'Tạo mã để kết nối một điện thoại hoặc trình duyệt khác với cả hai phương án.' :
    !p.online ? 'Đang kết nối Supabase… Kiểm tra Internet nếu phải chờ lâu.' :
    !p.peer ? 'Chờ điện thoại kết nối…' : Date.now()-p.last < 6500 ?
      'Đã kết nối 1 thiết bị' : 'Mất tín hiệu. Có thể dùng lại mã này sau 10 giây mất kết nối.';
}
function loadMode() {
  el('modeForm').elements.scenario.value = manualMode ? 'manual' : 'auto';
  el('hideSpin').checked = hideSpin;
  el('winnerSeconds').value = winnerPopupMs/1000;
}
function loadLinks() {
  el('allowNext').checked = remoteNext;
  refreshDeskPanel();
  refreshPairPanel();
}
el('showMode').onclick = () => { if (!busy) settingsTab('modeForm'); };
el('showLink').onclick = () => { if (!busy) settingsTab('linkForm'); };
el('linkForm').onsubmit = event => event.preventDefault();
el('allowNext').onchange = event => setModePref('.next',event.target.checked?'on':'off');
el('modeForm').onsubmit = async event => {
  event.preventDefault();
  if (busy) return;
  busy=true;
  const prefs={
    [modeKey]:el('modeForm').elements.scenario.value,
    [secondsKey]:String(el('winnerSeconds').valueAsNumber),
    [modeKey+'.hideSpin']:el('hideSpin').checked?'on':'off'
  };
  try {
    await saveProgram(null,{prefs});
    if (!rehearsal) for (const [key,value] of Object.entries(prefs)) localStorage.setItem(key,value);
    manualMode=prefs[modeKey]==='manual';
    winnerPopupMs=winnerMs(prefs[secondsKey]);
    hideSpin=prefs[modeKey+'.hideSpin']==='on';
  } catch(error) { alert(error.message); return; }
  finally {busy=false;}
  showModeHints();
  refreshReady();
  totals();
  notifySaved('cách quay');
};

function disconnectRemote(notify = true) {
  if (pairing) {
    if (notify) pairing.link.send({kind:'end'});
    pairing.link.close();
    clearInterval(pairing.timer);
    pairing = null;
  }
  el('pairQR').replaceChildren();
  el('pairCode').textContent = el('pairFullKey').textContent = '';
  el('copyPairKey').textContent = 'Sao chép mã';
  el('pairURL').removeAttribute('href');
  refreshPairPanel();
}
el('endLink').onclick = () => disconnectRemote();
// Giữ mã khi tải lại trang để điện thoại tự nối lại, kể cả sau khi đặt lại chương trình.
const pairStore = 'tet2027.phone';
window.addEventListener('pagehide',()=>{
  if (!pairing) return;
  sessionStorage.setItem(pairStore,JSON.stringify({key:pairing.key,peer:pairing.peer}));
  disconnectRemote(false);
});
window.addEventListener('pageshow',()=>{
  const saved = JSON.parse(sessionStorage.getItem(pairStore) || 'null');
  sessionStorage.removeItem(pairStore);
  if (saved && !pairing) openPairing(saved.key,saved.peer);
});

function publishState(p, force = false) {
  const action = remoteAction();
  if (action !== p.action) {
    p.action = action;
    p.token = remoteKey();
    force = true;
  }
  if (p.peer && (force || Date.now()-p.sent >= 1800)) {
    p.sent = Date.now();
    p.link.send({kind:'state',peer:p.peer,action,token:p.token});
  }
  if (action==='done' && document.body.classList.contains('finale')) disconnectRemote();
}

function handleRemote(p, msg) {
  if (pairing !== p || !/^[a-f0-9]{24}$/.test(msg.peer)) return;
  if (msg.kind==='hello') {
    if (!p.peer || (msg.peer !== p.peer && Date.now()-p.last >= 10000)) {
      p.peer = msg.peer;
      p.token = remoteKey();
    }
    if (msg.peer !== p.peer) return p.link.send({kind:'taken',peer:msg.peer});
    p.last = Date.now();
    publishState(p,true);
    return;
  }
  if (msg.kind!=='command' || p.peer!==msg.peer || !p.online || Date.now()-p.last>6500) return;
  const action = remoteAction();
  if (msg.token !== p.token || msg.action !== action || p.action !== action) return;
  // Một lệnh chỉ hợp lệ cho đúng lần hiển thị nút này.
  p.token = remoteKey();
  if (action === 'next') handleFinalBtnClick();
  else if (['spin','stop'].includes(action)) controlTurn();
  publishState(p,true);
}

el('copyPairKey').onclick = async () => {
  const code = el('pairFullKey');
  try {
    await navigator.clipboard.writeText(code.textContent);
    el('copyPairKey').textContent = 'Đã sao chép';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(code);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    el('copyPairKey').textContent = 'Nhấn Ctrl + C';
  }
};

function pairLinks(page, key) {
  const url = new URL(page,location.href);
  url.hash = key;
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname) || location.protocol==='file:';
  // Thiết bị khác không thể truy cập địa chỉ loopback của máy trình chiếu.
  const share = local ? new URL('https://tet2027-beta.vercel.app/'+page) : url;
  share.hash = key;
  return {url,share,local};
}
function drawPairQR(target, link) {
  if (typeof qrcode !== 'function') return;
  const qr = qrcode(0,'M');
  qr.addData(link.href);
  qr.make();
  target.innerHTML = qr.createSvgTag(4,16);
}

el('makeLink').onclick = () => {
  if (busy) return;
  disconnectRemote();
  openPairing(remoteKey());
};
function openPairing(key, peer) {
  const {url,share,local} = pairLinks('remote.html',key);
  try {
    const p = {key,peer,last:peer?Date.now():0,sent:0};
    p.link = openRemoteChannel(key,msg=>handleRemote(p,msg), online=>{p.online=online;});
    pairing = p;
    el('pairCode').textContent = key.match(/.{4}/g).join(' ').toUpperCase();
    el('pairFullKey').textContent = key.toUpperCase();
    el('pairURL').href = url.href;
    el('linkHint').textContent = local ?
      'Quét QR để điều khiển qua Vercel hoặc mở liên kết bên dưới trên máy này.' :
      'Quét mã bằng điện thoại. Giữ kín mã và đóng cài đặt để bắt đầu.';
    drawPairQR(el('pairQR'),share);
    p.timer = setInterval(()=>{
      publishState(p);
      if (!el('linkForm').hidden && el('prizes').open) refreshPairPanel();
    },250);
    refreshPairPanel();
  } catch {
    disconnectRemote();
    el('linkStatus').textContent = 'Không thể tạo kết nối. Kiểm tra thư viện Supabase và mạng.';
  }
}
