// Bảng điều khiển dùng mã và kênh riêng, người giữ mã điện thoại không có quyền đặt lại chương trình.
// Chỉ gửi tiến độ, trạng thái nút và mã đang được chỉ định. Không gửi họ tên hay danh sách nhân viên.
const deskStore = 'tet2027.desk';
let desk = null;

function deskAction() {
  if (!snapshot) return 'loading';
  if (document.querySelector('dialog[open]')) return 'dialog';
  if (document.body.classList.contains('opening')) return busy ? 'wait' : 'start';
  if (document.body.classList.contains('finale')) return 'summary';
  // Popup giữa chừng của Phương án 1: lệnh này bỏ qua thời gian chờ công bố.
  if (activeTurn?.stop && !activeTurn.cancelled && el('finalScreen').classList.contains('active')) return 'skip';
  const action = remoteAction();
  if (action === 'result') return 'next';
  return action === 'wait' && activeTurn ? 'spinning' : action;
}
function deskAssignment() {
  if (!snapshot || rehearsal) return { award: null, slots: [] };
  const { assignment } = snapshot;
  return {
    award: assignment ? {
      ...assignment, prize: snapshot.prizes.find(p => p.id === assignment.prizeId)?.tenGiai || '',
      status: assignmentGiven(snapshot) ? 'given' : pendingAssignment(snapshot) ? 'waiting' : 'invalid'
    } : null,
    slots: snapshot.prizes.filter(p => p.kichHoat).map(p => {
      const won = wonCount(snapshot, p);
      let end = 0;
      return {
        id: p.id, name: p.tenGiai,
        sessions: sessionsOf(p).map((n, i) => ({ number: i + 1, left: Math.min(n, (end += n) - won) })).filter(s => s.left > 0)
      };
    }).filter(p => p.sessions.length)
  };
}
function deskState() {
  const action = deskAction();
  const summary = document.body.classList.contains('finale');
  const free = !!snapshot && !busy && !document.querySelector('dialog[open]');
  const idle = free && !document.body.classList.contains('opening');
  // Cửa sổ cài đặt đang mở có thể ghi đè lựa chọn vừa đổi từ xa.
  const settings = !!snapshot && !document.querySelector('dialog[open]');
  const popup = summary ? 0 : currentPopupWinners?.length || 0;
  const prizeId = currentPopupWinners?.[0]?.prize ?? KICH_BAN_QUAY[currentBatchIndex]?.prizeId;
  const prize = CONFIG_GIAI_THUONG[prizeId];
  const session = summary || (popup && !activeTurn) ? null : currentSession();
  return {
    action, summary, popup,
    session: session ? 'Phiên ' + (session.index + 1) + '/' + session.total + ' (' + session.left + ' giải)' : '',
    prize: prize?.name || '',
    won: allWinners.filter(w => w.prize === prizeId).length,
    total: prize?.count || 0,
    redraw: pendingRedrawPrize !== null,
    manual: manualMode, trial: rehearsal, hideSpin, remoteNext,
    prizes: KICH_BAN_QUAY.map(p => ({
      name: p.label, total: p.count, current: p.prizeId === prizeId,
      won: allWinners.filter(w => w.prize === p.prizeId).length
    })),
    phone: !pairing ? 'none' : pairing.peer && Date.now() - pairing.last < 6500 ? 'on' : 'waiting',
    paused: finalePaused,
    sound: TetSoundEngine.isEnabled(),
    awards: el('awardThumbOverlay').classList.contains('active'),
    page: summary && !el('finalePages').hidden ? el('pageInfo').textContent : '',
    ...deskAssignment(),
    can: {
      assign: free && !popup && !summary && !rehearsal && pendingRedrawPrize === null && !assignmentGiven(snapshot),
      main: ['start', 'spin', 'stop', 'skip', 'next'].includes(action),
      abort: !!activeTurn && !activeTurn.cancelled,
      redraw: idle && popup > 0 && drawPool(snapshot).length > 0,
      summary: idle && (summary || (!popup && allWinners.length > 0)),
      awards: idle,
      hideSpin: settings,
      remoteNext: settings,
      mode: free,
      confetti: idle,
      trial: free && !popup && !summary && !rehearsal,
      sound: true,
      page: summary,
      reset: free
    }
  };
}

const deskCommands = {
  main(d, msg, action) {
    if (action === 'start') startProgram();
    else if (action === 'next') handleFinalBtnClick();
    else controlTurn();
  },
  abort() { confirmAbort(); finishAbortPrompt(true); },
  redraw(d, { value }) {
    const winner = Number.isInteger(value) ? currentPopupWinners[value] : null;
    if (!winner) throw Error('Không tìm thấy người cần quay bù.');
    return redrawFromDesk(winner);
  },
  summary() { testShowSummary(); },
  awards(d, { value }) { value ? showAwardThumb() : hideAwardThumb(); },
  hideSpin(d, { value }) { setHideSpin(value === true); },
  sound(d, { value }) { TetSoundEngine.setEnabled(value === true); },
  page(d, { value }) { el({ prev: 'prevFinale', pause: 'pauseFinale' }[value] || 'nextFinale').click(); },
  remoteNext(d, { value }) { setModePref('.next', value === true ? 'on' : 'off'); },
  mode(d, { value }) { setModePref('', value === 'manual' ? 'manual' : 'auto'); },
  confetti() { launchGoldConfetti(); },
  trial() { el('demo').click(); },
  async assign(d, { value }) {
    busy = true;
    try {
      applyEvent(await requestEvent('assign', value ?? null));
      notifySaved('suất trao theo chỉ định');
    } finally { busy = false; }
  },
  reset(d) { return executeReset(message => deskError(d, message)); }
};
async function redrawFromDesk(winner) {
  busy = true;
  try {
    await cancelWinner(winner, winner.prize);
    closeResults();
  } finally { busy = false; }
}

function deskError(d, text) { d.link.send({ kind: 'error', text }); }
function publishDesk(d, force = false) {
  const state = deskState();
  if (state.action !== d.action) {
    d.action = state.action;
    d.token = remoteKey();
  }
  const text = JSON.stringify(state);
  // Không có bảng nào đang mở thì không cần gửi.
  if (Date.now() - d.last > 8000) return;
  if (!force && text === d.text && Date.now() - d.sent < 1800) return;
  d.text = text;
  d.sent = Date.now();
  d.link.send({ kind: 'state', token: d.token, ...state });
}
async function handleDesk(d, msg) {
  if (desk !== d) return;
  if (msg.kind === 'hello') {
    d.last = Date.now();
    return publishDesk(d, true);
  }
  if (msg.kind !== 'command' || !Object.hasOwn(deskCommands, msg.cmd)) return;
  const state = deskState();
  // Mỗi lệnh chỉ dùng một lần cho đúng trạng thái đang hiện. Hủy lượt phải luôn dùng được khi đang quay.
  const current = msg.token === d.token && state.action === d.action;
  if (!state.can[msg.cmd] || (!current && msg.cmd !== 'abort')) {
    deskError(d, 'Trạng thái máy chính vừa thay đổi. Hãy bấm lại nếu cần.');
    return publishDesk(d, true);
  }
  d.token = remoteKey();
  try { await deskCommands[msg.cmd](d, msg, state.action); }
  catch (error) { deskError(d, error.message); }
  publishDesk(d, true);
}

function refreshDeskPanel() {
  el('deskDetails').hidden = el('closeDesk').hidden = !desk;
  el('makeDesk').textContent = desk ? 'Tạo mã mới' : 'Tạo bảng điều khiển';
  el('deskStatus').textContent = !desk
    ? 'Mở trên trình duyệt hoặc máy khác để quay, dừng, quay bù, xem tổng kết và đặt lại chương trình.'
    : !desk.online ? 'Đang kết nối Supabase…'
      : Date.now() - desk.last < 6500 ? 'Bảng điều khiển đã kết nối' : 'Chờ mở bảng điều khiển…';
}
function openDesk(key) {
  const d = { key, last: 0, sent: 0, online: false };
  d.link = openRemoteChannel(key, msg => handleDesk(d, msg), online => { d.online = online; });
  desk = d;
  const { url, share } = pairLinks('dashboard.html', key);
  el('deskKey').textContent = key.match(/.{4}/g).join(' ').toUpperCase();
  el('deskURL').href = url.href;
  el('copyDesk').textContent = 'Sao chép liên kết';
  drawPairQR(el('deskQR'), share);
  d.timer = setInterval(() => {
    publishDesk(d);
    if (!el('linkForm').hidden && el('prizes').open) refreshDeskPanel();
  }, 250);
  refreshDeskPanel();
}
function closeDesk(notify = true) {
  if (!desk) return;
  if (notify) desk.link.send({ kind: 'end' });
  desk.link.close();
  clearInterval(desk.timer);
  desk = null;
  refreshDeskPanel();
}
el('makeDesk').onclick = () => {
  closeDesk();
  try { openDesk(remoteKey()); }
  catch {
    closeDesk();
    el('deskStatus').textContent = 'Không thể tạo kết nối. Kiểm tra mạng rồi thử lại.';
  }
};
el('closeDesk').onclick = () => closeDesk();
el('copyDesk').onclick = async () => {
  try {
    await navigator.clipboard.writeText(el('deskURL').href);
    el('copyDesk').textContent = 'Đã sao chép';
  } catch { prompt('Sao chép liên kết này:', el('deskURL').href); }
};

// Đặt lại chương trình sẽ tải lại trang. Giữ mã để bảng điều khiển tự nối lại.
// Chỉ ghi lúc rời trang để thẻ nhân đôi không dùng chung mã với thẻ đang mở.
window.addEventListener('pagehide', () => {
  if (!desk) return;
  sessionStorage.setItem(deskStore, desk.key);
  closeDesk(false);
});
function restoreDesk() {
  const key = sessionStorage.getItem(deskStore);
  sessionStorage.removeItem(deskStore);
  if (!desk && /^[a-f0-9]{24}$/.test(key || '')) {
    try { openDesk(key); } catch { closeDesk(false); }
  }
}
window.addEventListener('pageshow', restoreDesk);
refreshDeskPanel();
