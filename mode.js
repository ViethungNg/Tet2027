const modeKey = 'tet2027.mode.v1';
let manualMode = localStorage.getItem(modeKey) === 'manual';
let remoteNext = localStorage.getItem(modeKey+'.next') !== 'off';
let pairing = null;

const automaticHelp = el('timingHelp').textContent;
function showModeHints() {
  document.body.classList.toggle('manual-draw',manualMode);
  el('settingsMode').textContent=manualMode?'Phương án 2 · Điều khiển từ xa':'Phương án 1 · Tự động';
  el('turnHint').textContent = manualMode ? 'Quay, dừng hoặc tiếp tục' : 'Quay hoặc tiếp tục';
  el('timingHelp').textContent = manualMode
    ? 'Phương án 2 quay một người mỗi lượt và chờ lệnh Dừng. Người/lượt và Quay cùng lúc chỉ dùng cho Phương án 1. Giảm tốc và khoảng chờ vẫn tính theo giây.'
    : automaticHelp;
}
showModeHints();

function controlTurn() {
  if (document.querySelector('dialog[open]')) return;
  if (!activeTurn) return spin();
  if (!activeTurn.stop || activeTurn.cancelled) return;
  const finish = activeTurn.stop;
  activeTurn.stop = null;
  finish();
}

function remoteAction() {
  if (!manualMode || !snapshot || document.body.classList.contains('opening') ||
      document.querySelector('dialog[open]') || el('quitAlert').classList.contains('active')) return 'wait';
  if (activeTurn?.stop && !activeTurn.cancelled) return 'stop';
  if (busy) return drawState === DrawState.DECELERATING ? 'slowing' : 'wait';
  if (el('finalScreen').classList.contains('active')) {
    if (el('finalBtn').dataset.final === 'true') return 'done';
    return remoteNext ? 'next' : 'result';
  }
  if (currentBatchIndex >= KICH_BAN_QUAY.length) return 'done';
  return drawState === DrawState.IDLE && snapshot.employees.length ? 'spin' : 'wait';
}

function refreshPairPanel() {
  const p = pairing;
  const selected = el('modeForm').elements.scenario.value === 'manual';
  el('allowNext').disabled = !selected;
  el('makeLink').disabled = !selected || !manualMode;
  el('makeLink').textContent = p ? 'Tạo mã mới' : 'Tạo mã kết nối';
  el('endLink').hidden = !p;
  el('pairBanner').hidden = el('pairDetails').hidden = !p;
  el('linkStatus').textContent = !p ? (manualMode && selected ? 'Tạo mã để ghép nối một điện thoại.' : 'Lưu Phương án 2 rồi tạo mã để kết nối một điện thoại.') :
    !p.online ? 'Đang kết nối Supabase… Kiểm tra Internet nếu phải chờ lâu.' :
    !p.peer ? 'Chờ điện thoại kết nối…' : Date.now()-p.last < 6500 ?
      'Đã kết nối 1 thiết bị' : 'Mất tín hiệu. Có thể dùng lại mã này sau 10 giây mất kết nối.';
}
function loadMode() {
  el('modeForm').elements.scenario.value = manualMode ? 'manual' : 'auto';
  el('allowNext').checked = remoteNext;
  refreshPairPanel();
}
el('showMode').onclick = () => { if (!busy) settingsTab('modeForm'); };
el('modeForm').onchange = refreshPairPanel;
el('modeForm').onsubmit = async event => {
  event.preventDefault();
  if (busy) return;
  busy=true;
  const prefs={
    [modeKey]:el('modeForm').elements.scenario.value,
    [modeKey+'.next']:el('allowNext').checked?'on':'off'
  };
  try {
    await saveProgram(null,{prefs});
    if (!rehearsal) for (const [key,value] of Object.entries(prefs)) localStorage.setItem(key,value);
    manualMode=prefs[modeKey]==='manual';
    remoteNext=prefs[modeKey+'.next']==='on';
  } catch(error) { alert(error.message); return; }
  finally {busy=false;}
  showModeHints();

  if (!manualMode) disconnectRemote();
  refreshPairPanel();
  totals();
  notifySaved('phương án quay');
};

function disconnectRemote() {
  if (pairing) {
    pairing.link.send({kind:'end'});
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
el('endLink').onclick = disconnectRemote;
window.addEventListener('pagehide',disconnectRemote);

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
  else if (action === 'spin' || action === 'stop') controlTurn();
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

el('makeLink').onclick = () => {
  if (!manualMode || busy) return;
  disconnectRemote();
  const key = remoteKey();
  const url = new URL('remote.html',location.href);
  url.hash = key;
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname) || location.protocol==='file:';
  try {
    const p = {last:0,sent:0};
    p.link = openRemoteChannel(key,msg=>handleRemote(p,msg), online=>{p.online=online;});
    pairing = p;
    el('pairCode').textContent = key.match(/.{4}/g).join(' ').toUpperCase();
    el('pairFullKey').textContent = key.toUpperCase();
    el('pairURL').href = url.href;
    el('linkHint').textContent = local ?
      'Quét QR để điều khiển qua Vercel hoặc mở liên kết bên dưới trên máy này.' :
      'Quét mã bằng điện thoại. Giữ kín mã và đóng cài đặt để bắt đầu.';
    if (typeof qrcode === 'function') {
      const qr = qrcode(0,'M');
      // Điện thoại không thể truy cập địa chỉ loopback của máy trình chiếu.
      const remoteURL = local ? new URL('https://tet2027-beta.vercel.app/remote.html') : url;
      remoteURL.hash = key;
      qr.addData(remoteURL.href);
      qr.make();
      el('pairQR').innerHTML = qr.createSvgTag(4,16);
    }
    p.timer = setInterval(()=>{
      publishState(p);
      if (!el('modeForm').hidden && el('prizes').open) refreshPairPanel();
    },250);
    refreshPairPanel();
  } catch {
    disconnectRemote();
    el('linkStatus').textContent = 'Không thể tạo kết nối. Kiểm tra thư viện Supabase và mạng.';
  }
};
