const get = id => document.getElementById(id);
const buttons = Array.from(document.querySelectorAll('[data-cmd]'));
const linkStore = 'tet.dashboard';
const switches = buttons.filter(button => button.classList.contains('switch'));
for (const button of switches) {
  const label = document.createElement('span');
  label.append(button.textContent,document.createElement('small'));
  const track = document.createElement('span');
  track.className = 'track';
  button.replaceChildren(label,track);
}
let channel, timer, state = null, lastSeen = 0, started = 0, pending = 0, messageTimer, notice = get('message');

const mainLabels = {
  loading:'ĐANG TẢI', dialog:'CHỜ', wait:'CHỜ', start:'VÀO CHƯƠNG TRÌNH', spin:'QUAY', spinning:'ĐANG QUAY',
  stop:'DỪNG QUAY', slowing:'ĐANG DỪNG', skip:'QUAY NGƯỜI TIẾP THEO', next:'TIẾP TỤC', summary:'ĐANG XEM TỔNG KẾT', done:'ĐÃ QUAY XONG'
};
function say(text) {
  clearTimeout(messageTimer);
  get('message').textContent = get('assignMessage').textContent = '';
  notice.textContent = text;
  messageTimer = setTimeout(()=>{ messageTimer = null; render(); },5000);
}
function renderSessions() {
  const slot = state?.slots?.find(prize => prize.id === get('assignPrize').value), old = get('assignSession').value;
  get('assignSession').replaceChildren(...(slot?.sessions || []).map(s => new Option('Phiên '+s.number+' · còn '+s.left+' suất',s.number)));
  if (slot?.sessions.some(s => String(s.number) === old)) get('assignSession').value = old;
}
function renderAssignment(live) {
  const {award, slots = []} = state;
  get('award').textContent = !award ? (state.trial ? 'Không áp dụng khi quay thử.' : 'Chưa chỉ định ai.') :
    award.code+' · '+award.prize+' · Phiên '+award.session+
    ({given:' · Đã trao',invalid:' · Không còn áp dụng được, hãy chọn lại'}[award.status] || ' · Đang giữ suất');
  const signature = JSON.stringify([award,slots]);
  if (get('assign').dataset.list !== signature) {
    get('assign').dataset.list = signature;
    const old = get('assignPrize').value;
    get('assignPrize').replaceChildren(new Option('Chọn giải',''),...slots.map(prize => new Option(prize.name,prize.id)));
    get('assignPrize').value = slots.some(prize => prize.id === old) ? old : '';
    renderSessions();
  }
  const off = !live || !state.can.assign || !!pending;
  for (const id of ['assignCode','assignPrize','assignSession']) get(id).disabled = off;
  get('assignClear').hidden = !award || award.status === 'given';
}
get('assignPrize').onchange = renderSessions;
function render() {
  const live = !!state && Date.now()-lastSeen < 6000;
  get('link').textContent = live ? 'Đã kết nối' : 'Đang tìm…';
  get('link').className = live ? 'on' : '';
  for (const button of buttons) {
    const off = !live || !state.can[button.dataset.cmd];
    button.classList.toggle('off',off);
    // Khóa ngắn khi chờ máy chính nhận lệnh, không làm mờ cả bảng.
    button.disabled = off || !!pending;
  }
  if (!state) {
    if (channel && !messageTimer) get('message').textContent = Date.now()-started > 12000
      ? 'Chưa thấy máy chính. Bấm Kết nối lại để quét QR mới.' : 'Đang tìm máy chính…';
    return;
  }
  renderAssignment(live);
  const {action} = state;
  get('prize').textContent = state.prize || (action === 'done' || state.summary ? 'Đã quay hết các giải' : '—');
  get('progress').textContent = [
    state.total && 'Đã quay '+state.won+' / '+state.total+' giải',
    state.session,
    state.trial && 'QUAY THỬ'
  ].filter(Boolean).join(' • ');
  get('main').textContent = action === 'spin' && state.redraw ? 'QUAY BÙ' : mainLabels[action] || 'CHỜ';
  get('main').className = action === 'stop' ? 'stop' : '';
  if (!messageTimer) get('assignMessage').textContent = '';
  if (!messageTimer || notice !== get('message')) get('message').textContent = !live ? 'Mất tín hiệu từ máy chính. Đang tự kết nối lại…' :
    action === 'dialog' ? 'Máy chính đang mở một cửa sổ. Hãy đóng cửa sổ đó để tiếp tục.' : '';

  const who = get('who');
  who.hidden = state.popup < 2;
  if (who.length !== state.popup)
    who.replaceChildren(...Array.from({length:state.popup},(_,i)=>new Option('STT '+(i+1),i)));
  for (const button of switches) {
    const on = !!state[button.dataset.cmd];
    button.setAttribute('aria-checked',on);
    button.querySelector('small').textContent = on ? button.dataset.on : button.dataset.off;
  }
  for (const button of document.querySelectorAll('.modes button'))
    button.setAttribute('aria-pressed',(button.dataset.value === 'manual') === state.manual);
  get('pages').hidden = !state.page;
  get('pause').textContent = (state.paused ? 'Tự chuyển' : 'Tạm dừng')+' · '+state.page;
  get('phone').textContent = 'Điện thoại quay: '+({on:'đã kết nối',waiting:'chờ kết nối'}[state.phone] || 'chưa tạo mã');
  const list = JSON.stringify(state.prizes || []);
  if (get('prizes').dataset.list !== list) {
    get('prizes').dataset.list = list;
    get('prizes').replaceChildren(...(state.prizes || []).map(prize => {
      const item = document.createElement('li'), row = document.createElement('div'), bar = document.createElement('progress');
      const name = document.createElement('span'), count = document.createElement('span');
      name.textContent = prize.name;
      count.textContent = prize.won+' / '+prize.total;
      row.append(name,count);
      item.className = prize.current ? 'current' : '';
      bar.max = prize.total;
      bar.value = prize.won;
      bar.setAttribute('aria-label',prize.name);
      item.append(row,bar);
      return item;
    }));
  }
  document.querySelector('[data-cmd=reset]').textContent = state.trial ? 'Thoát quay thử' : 'Đặt lại chương trình';
}
function settle() {
  clearTimeout(pending);
  pending = 0;
  for (const button of buttons) button.removeAttribute('aria-busy');
}
function receive(msg) {
  if (msg.kind === 'end') return leave('Máy chính đã ngắt bảng điều khiển.');
  if (msg.kind === 'error') { settle(); say(String(msg.text)); return render(); }
  if (msg.kind !== 'state' || !msg.can) return;
  lastSeen = Date.now();
  if (state?.token !== msg.token) settle();
  state = msg;
  render();
}
function send(cmd, value, token, button) {
  if (!channel || !state || pending || Date.now()-lastSeen > 6000) return;
  notice = get(cmd === 'assign' ? 'assignMessage' : 'message');
  channel.send({kind:'command',cmd,value,token});
  pending = setTimeout(()=>{ settle(); say('Máy chính chưa phản hồi. Kiểm tra màn hình chính trước khi bấm lại.'); render(); },6000);
  button.setAttribute('aria-busy','true');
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
  trial:() => ['Bắt đầu quay thử?','Dùng 260 nhân viên mẫu. Kết quả không lưu và chương trình thật được giữ nguyên.','Quay thử'],
  reset:() => state.trial
    ? ['Thoát quay thử?','Máy chính sẽ tải lại chương trình đã lưu.','Thoát quay thử']
    : ['Đặt lại chương trình?','Xóa toàn bộ kết quả hiện tại và quay lại từ giải đầu tiên. Nhân viên, cơ cấu giải và cài đặt được giữ nguyên.','Đặt lại']
};
for (const button of buttons) button.onclick = async () => {
  if (!state || pending) return;
  const {cmd} = button.dataset;
  const award = {code:get('assignCode').value.trim(),prizeId:get('assignPrize').value,session:Number(get('assignSession').value)};
  if (cmd === 'assign' && button.dataset.value === 'save' && !(award.code && award.prizeId && award.session)) {
    notice = get('assignMessage');
    return say('Hãy nhập mã nhân viên, chọn giải và phiên.');
  }
  const value = cmd === 'assign' ? (button.dataset.value === 'save' ? award : null) : cmd === 'redraw' ? Number(get('who').value || 0) :
    button.classList.contains('switch') ? !state[cmd] : button.dataset.value;
  // Lệnh gắn với trạng thái lúc bấm, kể cả khi hộp xác nhận mở lâu.
  const {token} = state;
  if (questions[cmd] && !await ask(...questions[cmd]())) return;
  send(cmd,value,token,button);
};

function leave(message = '') {
  clearInterval(timer);
  settle();
  channel?.close();
  channel = state = null;
  if (get('ask').open) get('ask').close('no');
  sessionStorage.removeItem(linkStore);
  get('desk').hidden = get('leave').hidden = get('rescan').hidden = true;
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
  get('desk').hidden = get('leave').hidden = get('rescan').hidden = false;
  get('code').value = key.match(/.{4}/g).join(' ').toUpperCase();
  get('prize').textContent = '—';
  get('progress').textContent = '';
  get('main').textContent = 'CHỜ';
  get('main').className = '';
  started = Date.now();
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
