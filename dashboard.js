const get = id => document.getElementById(id);
const buttons = Array.from(document.querySelectorAll('[data-cmd]'));
const linkStore = 'tet.dashboard';
let channel, timer, state = null, lastSeen = 0, pending = 0, messageTimer;

const mainLabels = {
  loading:'ĐANG TẢI', dialog:'CHỜ', wait:'CHỜ', start:'VÀO CHƯƠNG TRÌNH', spin:'QUAY', spinning:'ĐANG QUAY',
  stop:'DỪNG QUAY', slowing:'ĐANG DỪNG', skip:'QUAY NGƯỜI TIẾP THEO', next:'TIẾP TỤC', summary:'ĐANG XEM TỔNG KẾT', done:'ĐÃ QUAY XONG'
};
function say(text) {
  clearTimeout(messageTimer);
  get('message').textContent = text;
  messageTimer = setTimeout(()=>{ messageTimer = null; render(); },5000);
}
function render() {
  const live = !!state && Date.now()-lastSeen < 6000;
  get('link').textContent = live ? 'Đã kết nối' : 'Đang tìm máy chính…';
  get('link').className = live ? 'on' : '';
  for (const button of buttons) button.disabled = !live || !!pending || !state.can[button.dataset.cmd];
  if (!state) return;
  const {action} = state;
  get('prize').textContent = state.prize || (action === 'done' || state.summary ? 'Đã quay hết các giải' : '—');
  get('progress').textContent = [
    state.total && 'Đã quay '+state.won+' / '+state.total+' giải',
    state.manual ? 'Phương án 2 · Từng lượt' : 'Phương án 1 · Tự động',
    state.trial && 'QUAY THỬ'
  ].filter(Boolean).join(' • ');
  get('main').textContent = action === 'spin' && state.redraw ? 'QUAY BÙ' : mainLabels[action] || 'CHỜ';
  get('main').className = action === 'stop' ? 'stop' : '';
  if (!messageTimer) get('message').textContent = !live ? 'Mất tín hiệu từ máy chính. Đang tự kết nối lại…' :
    action === 'dialog' ? 'Máy chính đang mở một cửa sổ. Hãy đóng cửa sổ đó để tiếp tục.' : '';

  const who = get('who');
  who.hidden = state.popup < 2;
  if (who.length !== state.popup)
    who.replaceChildren(...Array.from({length:state.popup},(_,i)=>new Option('STT '+(i+1),i)));
  for (const button of buttons) {
    if (button.dataset.cmd === 'page') button.hidden = !state.page;
    if (button.hasAttribute('aria-pressed')) button.setAttribute('aria-pressed',state[button.dataset.cmd]);
  }
  document.querySelector('[data-cmd=sound]').textContent = state.sound ? 'Âm thanh: Bật' : 'Âm thanh: Tắt';
  document.querySelector('[data-cmd=hideSpin]').textContent = state.hideSpin ? 'Nút quay: Đang ẩn' : 'Ẩn nút quay';
  document.querySelector('[data-cmd=reset]').textContent = state.trial ? 'Thoát quay thử' : 'Đặt lại chương trình';
}
function settle() { clearTimeout(pending); pending = 0; }
function receive(msg) {
  if (msg.kind === 'end') return leave('Máy chính đã ngắt bảng điều khiển.');
  if (msg.kind === 'error') { settle(); say(String(msg.text)); return render(); }
  if (msg.kind !== 'state' || !msg.can) return;
  lastSeen = Date.now();
  if (state?.token !== msg.token) settle();
  state = msg;
  render();
}
function send(cmd, value, token) {
  if (!channel || !state || pending || Date.now()-lastSeen > 6000) return;
  channel.send({kind:'command',cmd,value,token});
  pending = setTimeout(()=>{ pending = 0; say('Máy chính chưa phản hồi. Kiểm tra màn hình chính trước khi bấm lại.'); render(); },6000);
  navigator.vibrate?.(50);
  render();
}
function ask(title, text, yes) {
  const dialog = get('ask');
  get('askTitle').textContent = title;
  get('askText').textContent = text;
  get('askYes').textContent = yes;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close',()=>resolve(dialog.returnValue === 'yes'),{once:true}));
}
const questions = {
  abort:() => ['Hủy lượt đang quay?','Kết quả của lượt này không được tính. Chương trình trở về trạng thái sẵn sàng của cùng giải.','Hủy lượt'],
  redraw:() => ['Quay bù?',(state.popup > 1 ? 'Kết quả của người ở STT '+(Number(get('who').value)+1)+' trên màn hình chính' : 'Kết quả của người đang hiện trên màn hình chính')+
    ' sẽ bị hủy. Sau đó bấm QUAY BÙ để chọn người thay thế.','Hủy kết quả'],
  reset:() => state.trial
    ? ['Thoát quay thử?','Máy chính sẽ tải lại chương trình đã lưu.','Thoát quay thử']
    : ['Đặt lại chương trình?','Xóa toàn bộ kết quả hiện tại và quay lại từ giải đầu tiên. Nhân viên, cơ cấu giải và cài đặt được giữ nguyên.','Đặt lại']
};
for (const button of buttons) button.onclick = async () => {
  if (!state) return;
  const {cmd} = button.dataset;
  const value = cmd === 'redraw' ? Number(get('who').value || 0) :
    ['awards','hideSpin','sound'].includes(cmd) ? !state[cmd] : button.dataset.value;
  // Lệnh gắn với trạng thái lúc bấm, kể cả khi hộp xác nhận mở lâu.
  const {token} = state;
  if (questions[cmd] && !await ask(...questions[cmd]())) return;
  send(cmd,value,token);
};

function leave(message = '') {
  clearInterval(timer);
  settle();
  channel?.close();
  channel = state = null;
  if (get('ask').open) get('ask').close('no');
  sessionStorage.removeItem(linkStore);
  get('desk').hidden = get('leave').hidden = true;
  get('join').hidden = false;
  get('joinError').textContent = message;
  get('link').textContent = 'Chưa kết nối';
  get('link').className = '';
}
function connect(raw) {
  const key = raw.replace(/\s/g,'').toLowerCase();
  if (!/^[a-f0-9]{24}$/.test(key)) return leave('Mã bảng điều khiển gồm 24 ký tự.');
  sessionStorage.setItem(linkStore,key);
  get('join').hidden = true;
  get('desk').hidden = get('leave').hidden = false;
  lastSeen = 0;
  const hello = () => channel?.send({kind:'hello'});
  try {
    channel = openRemoteChannel(key,receive,online=>{ if (online) hello(); });
    timer = setInterval(()=>{ hello(); render(); },2000);
    render();
  } catch { leave('Không thể kết nối. Vui lòng tải lại trang.'); }
}
get('join').onsubmit = e => { e.preventDefault(); connect(get('code').value); };
get('leave').onclick = () => leave();
const initial = location.hash.slice(1) || sessionStorage.getItem(linkStore);
if (location.hash) history.replaceState(null,'',location.pathname+location.search);
if (initial) connect(initial);
