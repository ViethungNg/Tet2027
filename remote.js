const get = id=>document.getElementById(id);
const join = get('join'), actionBtn = get('action'), nextBtn = get('next');
const peer = sessionStorage.getItem('tet.peer') || remoteKey();
sessionStorage.setItem('tet.peer',peer);
let channel, timer, state, lastSeen, started;
function buzz(pattern) { navigator.vibrate?.(pattern); }
function lock(message) {
  state = null;
  nextBtn.hidden = true;
  actionBtn.disabled = true;
  actionBtn.textContent = 'CHỜ';
  actionBtn.className = '';
  get('status').textContent = message;
}
function leave(message) {
  clearInterval(timer);
  channel?.close();
  channel = null;
  join.hidden = false;
  get('controls').hidden = true;
  lock(message);
  sessionStorage.removeItem('tet.link');
}
function receive(msg) {
  if (msg.kind === 'end') {
    get('code').value = '';
    return leave('Phiên điều khiển đã kết thúc.');
  }
  if (msg.peer !== peer) return;
  if (msg.kind === 'taken') return leave('Một thiết bị khác đang điều khiển.');
  if (msg.kind !== 'state') return;
  lastSeen = Date.now();
  if (state?.token === msg.token) return;
  const {action} = msg;
  const result = action==='next' || action==='result';
  if (result && state?.action !== action) buzz([100,80,150]);
  state = msg;
  actionBtn.disabled = !['spin','stop'].includes(action);
  actionBtn.textContent = ({spin:'QUAY',stop:'DỪNG QUAY',slowing:'ĐANG DỪNG',done:'KẾT THÚC'})[action] || (result ? 'ĐÃ QUAY' : 'CHỜ');
  actionBtn.className = action==='stop' ? 'stop' : '';
  nextBtn.hidden = action!=='next';
  nextBtn.disabled = false;
  get('status').textContent = action==='wait' || action==='result' ? 'Đã kết nối · Chờ máy chính' : '● Đã kết nối';
}
function connect(raw) {
  const key = raw.replace(/\s/g,'').toLowerCase();
  if (!/^[a-f0-9]{24}$/.test(key)) return lock('Mã kết nối gồm 24 ký tự.');
  get('code').value = get('linkedCode').textContent = key.match(/.{4}/g).join(' ').toUpperCase();
  join.hidden = true;
  get('controls').hidden = false;
  lock('Đang tìm máy chính…');
  lastSeen = 0;
  started = Date.now();
  sessionStorage.setItem('tet.link',key);
  const hello = () => channel?.send({kind:'hello',peer});
  try {
    channel = openRemoteChannel(key,receive,online=>{
      if (online) hello();
      else lock('Đang kết nối lại…');
    });
    timer = setInterval(()=>{
      if (Date.now()-(lastSeen || started)>20000) return leave('Không thấy máy chính. Kiểm tra mạng và mã kết nối.');
      if (lastSeen && Date.now()-lastSeen>6000) lock('Đang kết nối lại…');
      hello();
    },2000);
  } catch { leave('Không thể kết nối. Vui lòng tải lại trang.'); }
}
function send() {
  if (!state || Date.now()-lastSeen>6000) return;
  channel.send({kind:'command',peer,action:state.action,token:state.token});
  actionBtn.disabled = nextBtn.disabled = true;
  buzz(65);
  state = null;
}
actionBtn.onclick = nextBtn.onclick = send;
join.onsubmit = e=>{e.preventDefault();connect(get('code').value);};
const initial = location.hash.slice(1) || sessionStorage.getItem('tet.link');
if (location.hash) history.replaceState(null,'',location.pathname+location.search);
if (initial) connect(initial);
