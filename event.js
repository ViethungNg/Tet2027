const el = id => document.getElementById(id);
const escapeText = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let snapshot, busy = false;
const CONFIG_GIAI_THUONG = {}, KICH_BAN_QUAY = [];
const imageOK = path => !path || /^(https:\/\/|img\/)[^<>"'\\]+$/i.test(path);

let toastTimer;
function hideSaveToast() {
  clearTimeout(toastTimer);
  el('saveToast').hidden = true;
}
function notifySaved(subject, temporary = rehearsal) {
  const toast = el('saveToast');
  const dialog = el('prizes');
  // A modal dialog sits above the entire page, including fixed elements.
  (dialog.open ? dialog : document.body).append(toast);
  toast.hidden = false;
  toast.textContent = temporary
    ? 'Đã cập nhật ' + subject + ' cho lượt quay thử. Không lưu khi tải lại.'
    : 'Đã lưu ' + subject + ' thành công.';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideSaveToast, temporary ? 4500 : 3000);
}
el('prizes').addEventListener('input', hideSaveToast);
el('prizes').addEventListener('submit', hideSaveToast, true);
el('prizes').addEventListener('close', () => {
  const toast = el('saveToast');
  if (toast.parentElement === el('prizes')) document.body.append(toast);
});

let winnerPopupMs = 4000;
const lastPopupMs = 3000;
// Phiên quay của Phương án 1. Chưa chia, hoặc chia lệch số giải, thì quay hết trong một lần bấm.
function sessionsOf(prize) {
  const list = Array.isArray(prize.phien) ? prize.phien : [];
  return list.length > 1 && list.every(n => Number.isInteger(n) && n > 0) &&
    list.reduce((s, n) => s + n, 0) === prize.soLuong ? list : [prize.soLuong];
}
// Suy ra phiên từ số người đã trúng, nên tải lại trang vẫn vào đúng phiên đang dở.
function sessionAt(prize, results) {
  const won = results.filter(w => w.giaiThuongId === prize.id && w.trangThai === 'hop_le').length;
  const sizes = sessionsOf(prize);
  let end = 0;
  const index = sizes.findIndex(n => (end += n) > won);
  return { index, total: sizes.length, left: index < 0 ? 0 : end - won };
}
function currentSession() {
  const prize = snapshot?.prizes.find(p => p.id === KICH_BAN_QUAY[currentBatchIndex]?.dbId);
  if (!prize || manualMode || pendingRedrawPrize !== null) return null;
  const session = sessionAt(prize, snapshot.results);
  return session.total > 1 && session.index >= 0 ? session : null;
}
const sessionText = session => session ? 'PHIÊN ' + (session.index + 1) + '/' + session.total : '';

function requestEvent(op, payload = {}) { return saveProgram(localEvent(op, payload)); }
function applyEvent(data) {
  snapshot = data;
  const active = data.prizes.filter(p => p.kichHoat);
  KICH_BAN_QUAY.length = 0;
  active.forEach((p, i) => {
    const prizeId = active.length - i;
    CONFIG_GIAI_THUONG[prizeId] = {
      name: p.tenGiai, count: p.soLuong, img: imageOK(p.hinhAnh) ? p.hinhAnh : '',
      detail: p.tenQua || ''
    };
    KICH_BAN_QUAY.push({ prizeId, label: p.tenGiai, count: p.soLuong, dbId: p.id, fastSeconds: p.fastSeconds, slowSeconds: p.slowSeconds, gapSeconds: p.gapSeconds, reelImpact: !!p.reelImpact, reelReverse: !!p.reelReverse });
  });
  const names = new Map(data.employees.map(e => [e.maNv, e.hoTen]));
  allWinners = data.results.filter(r => r.trangThai === 'hop_le').map(r => ({
    drawId: r.id, code: r.maNv, name: names.get(r.maNv) || '',
    prize: KICH_BAN_QUAY.find(p => p.dbId === r.giaiThuongId).prizeId, assigned: !!r.chiDinh
  }));
  currentBatchIndex = KICH_BAN_QUAY.findIndex(p => allWinners.filter(w => w.prize === p.prizeId).length < p.count);
  if (currentBatchIndex < 0) currentBatchIndex = KICH_BAN_QUAY.length;
  renderHistory();
}

function addRow(item) {
  const row = el('prizeRow').content.firstElementChild.cloneNode(true);
  row.dataset.id = item.id;
  row.addEventListener('invalid', event => {
    row.open = true;
    const inner = event.target.closest('.advanced');
    if (inner) inner.open = true;
  }, true);
  item = { ...item, ...rulesFor(item) };
  const nameField = row.querySelector('[name=tenGiai]');
  let previousDefault = defaultPriority(item.tenGiai);
  nameField.addEventListener('input', () => {
    const next = defaultPriority(nameField.value);
    if (next !== previousDefault) {
      for (const field of ['priority', 'balance']) row.querySelector('[name=' + field + ']').checked = next;
      previousDefault = next;
    }
  });
  row.querySelectorAll('input[name]').forEach(input => {
    if (input.type === 'checkbox') input.checked = !!item[input.name];
    else input.value = item[input.name] ?? '';
  });
  setupSessions(row, sessionsOf(item));
  const gift = row.querySelector('[name=tenQua]');
  gift.oninput = () => { gift.title = gift.value; };
  gift.oninput();
  const path = row.querySelector('[name=hinhAnh]');
  const preview = row.querySelector('.prizePhoto img');
  const note = row.querySelector('.prizePhoto span');
  function refreshPhoto() {
    const url = path.value.trim();
    preview.hidden = true;
    preview.removeAttribute('src');
    note.textContent = '';
    if (!url) return;
    if (!imageOK(url)) {
      note.textContent = 'Đường dẫn cần bắt đầu bằng img/ hoặc https://';
      return;
    }
    preview.onload = () => { preview.hidden = false; note.textContent = ''; };
    preview.onerror = () => { preview.hidden = true; note.textContent = 'Không tải được ảnh. Kiểm tra tên file hoặc quyền xem liên kết.'; };
    preview.src = url;
  }
  path.addEventListener('change', refreshPhoto);
  refreshPhoto();
  const remove = row.querySelector('.removePrize');
  row.querySelector('.entryOrder').onclick = event => {
    event.preventDefault();
    const button = event.target.closest('button');
    if (!button || button.disabled || busy || snapshot.results.length) return;
    const up = button.classList.contains('moveUp');
    if (up) row.previousElementSibling?.before(row);
    else row.nextElementSibling?.after(row);
    totals();
    const next = button.disabled ? row.querySelector(up ? '.moveDown' : '.moveUp') : button;
    next.focus({ preventScroll: true });
    row.querySelector('summary').scrollIntoView({ block: 'nearest' });
  };
  remove.onclick = () => { row.remove(); totals(); };
  el('rows').append(row);
  totals();
}

const sessionSizes = row => Array.from(row.querySelectorAll('.sessionSize'), input => Number(input.value) || 0);
const sumOf = list => list.reduce((s, n) => s + n, 0);
function setupSessions(row, initial) {
  const list = row.querySelector('.sessionList');
  const wanted = () => Number(row.querySelector('[name=soLuong]').value) || 0;
  function draw(sizes) {
    list.replaceChildren(...sizes.map((size, i) => {
      const item = document.createElement('div');
      item.className = 'sessionItem';
      item.innerHTML = '<label>Phiên ' + (i + 1) + '<input class="sessionSize" type="number" min="1" required></label>' +
        '<button type="button" class="dropSession" title="Bỏ phiên ' + (i + 1) + '" aria-label="Bỏ phiên ' + (i + 1) + '">×</button>';
      item.querySelector('input').value = size;
      return item;
    }));
  }
  const even = (total, parts) => Array.from({ length: parts }, (_, i) => Math.floor(total / parts) + (i < total % parts ? 1 : 0));
  row.querySelector('.sessionBox').onclick = event => {
    const button = event.target.closest('button');
    if (!button || busy) return;
    let sizes = sessionSizes(row);
    if (button.classList.contains('addSession')) {
      // Phiên mới tự nhận phần còn thiếu để không phải tính nhẩm.
      sizes = sizes.length ? [...sizes, Math.max(1, wanted() - sumOf(sizes))] : even(wanted(), 2);
    } else if (button.classList.contains('splitSession')) {
      sizes = even(wanted(), sizes.length);
    } else {
      sizes.splice(Array.from(list.children).indexOf(button.parentElement), 1);
      if (sizes.length < 2) sizes = [];
    }
    draw(sizes);
    totals();
  };
  draw(initial.length > 1 ? initial : []);
}
function showSessions(row) {
  const total = Number(row.querySelector('[name=soLuong]').value) || 0;
  const sizes = sessionSizes(row), sum = sumOf(sizes), gap = total - sum;
  const status = row.querySelector('.sessionSum');
  status.textContent = !sizes.length ? 'Quay hết ' + total + ' giải trong một lần bấm' :
    'Đã chia ' + sum + '/' + total + (gap > 0 ? ' · còn thiếu ' + gap : gap < 0 ? ' · đang thừa ' + (-gap) : ' ✓');
  status.classList.toggle('wrong', !!sizes.length && gap !== 0);
  row.querySelector('.addSession').disabled = total < 2 || sizes.length >= total;
  row.querySelector('.splitSession').hidden = sizes.length < 2;
  row.querySelector('.splitSession').disabled = sizes.length > total;
  row.querySelector('.sessionNote').hidden = !manualMode;
}
function sessionProblem() {
  for (const row of el('rows').children) {
    const sizes = sessionSizes(row), total = Number(row.querySelector('[name=soLuong]').value);
    if (!sizes.length || sumOf(sizes) === total) continue;
    row.open = true;
    row.querySelector('.sessionBox').scrollIntoView({ block: 'center' });
    return row.querySelector('[name=tenGiai]').value.trim() + ': các phiên cộng lại được ' + sumOf(sizes) + ', cần đúng ' + total + ' giải.';
  }
  return '';
}

function collectPrizes() {
  return Array.from(el('rows').children, (row, i) => {
    const prize = { id: row.dataset.id, thuTu: i + 1 };
    for (const input of row.querySelectorAll('input[name]')) {
      prize[input.name] = input.type === 'checkbox' ? input.checked :
        input.type === 'number' ? (input.value ? Number(input.value) : null) : input.value.trim();
    }
    prize.phien = sessionSizes(row);
    // Giữ trường cũ trong dữ liệu để tương thích với bản đã triển khai.
    prize.soNguoiMoiLuot = Math.min(prize.soNguoiMoiLuot || 1, prize.soLuong);
    return prize;
  });
}
function prizeTiming(prize, prizeId) {
  const config = getPrizeSpinConfig(prizeId);
  return {
    reelReverse: !!prize.reelReverse, reelImpact: !!prize.reelImpact, finalHold: prize.reelImpact ? 500 : 0,
    baseSpinTime: (prize.fastSeconds ?? config.baseSpinTime / 1000) * 1000,
    slowDownTime: (prize.slowSeconds ?? config.slowDownTime / 1000) * 1000,
    stopDelay: (prize.gapSeconds ?? config.stopDelay / 1000) * 1000
  };
}

const manualStopDelayMs = 3000;
function totals() {
  const eligible = eligibleEmployees(snapshot);
  const counts = groupCounts(drawPool(snapshot));
  showBreakdown(el('prizeBreakdown'), snapshot.employees);
  el('eligibleCount').textContent = eligible.length + ' / ' + snapshot.employees.length + ' người còn đủ điều kiện';
  for (const row of el('rows').children) showOdds(row, counts);
  let rank = 0;
  const count = REEL_SYSTEM_CONFIG.reelCount;
  for (const row of Array.from(el('rows').children).reverse()) {
    const enabled = row.querySelector('[name=kichHoat]').checked;
    const field = name => row.querySelector('[name=' + name + ']');
    const name = field('tenGiai').value.trim() || 'Giải mới';
    const gift = field('tenQua').value.trim() || 'Chưa nhập phần quà';
    row.querySelector('.entryName').textContent = name;
    row.querySelector('.entryGift').textContent = gift;
    row.querySelector('summary').title = name + ' · ' + gift;
    const up = row.querySelector('.moveUp'), down = row.querySelector('.moveDown');
    up.disabled = !!snapshot.results.length || !row.previousElementSibling;
    down.disabled = !!snapshot.results.length || !row.nextElementSibling;
    up.setAttribute('aria-label', 'Đưa ' + name + ' lên trước');
    down.setAttribute('aria-label', 'Đưa ' + name + ' xuống sau');
    row.querySelector('.entryCount').textContent = (field('soLuong').value || '—') + ' giải' +
      (!manualMode && sessionSizes(row).length ? ' · ' + sessionSizes(row).length + ' phiên' : '');
    showSessions(row);
    row.querySelector('.entryStatus').textContent = enabled ? 'Đang bật' : 'Đã tắt';
    row.classList.toggle('inactive', !enabled);
    const defaults = getPrizeSpinConfig(enabled ? ++rank : 0);
    const values = {};
    for (const [name, key] of [['fastSeconds', 'baseSpinTime'], ['slowSeconds', 'slowDownTime'], ['gapSeconds', 'stopDelay']]) {
      const input = row.querySelector('[name=' + name + ']');
      input.placeholder = defaults[key] / 1000;
      values[name] = input.value ? input.valueAsNumber : null;
    }
    values.reelImpact = row.querySelector("[name=reelImpact]").checked;
    const t = prizeTiming(values, rank);
    const braking = t.finalHold + count * t.slowDownTime + (count - 1) * t.stopDelay;
    const people = Math.max(1, Number(field('soLuong').value) || 1);
    // Phương án 1: mỗi phiên một lần bấm, đếm ngược 3 giây rồi quay lần lượt, popup công bố từng người.
    const secondsFor = n => (3000 + n * (t.baseSpinTime + braking) + (n > 1 ? (n - 1) * winnerPopupMs + lastPopupMs : 0)) / 1000;
    const say = s => s < 90 ? s.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' giây' :
      Math.floor(Math.round(s) / 60) + ' phút ' + (Math.round(s) % 60 ? Math.round(s) % 60 + ' giây' : '');
    const sizes = sessionSizes(row);
    row.querySelector('.turnTime').textContent = !enabled ? 'Đang tắt' :
      manualMode ? 'Sau khi bấm Dừng ≈ ' + say((braking + manualStopDelayMs) / 1000) :
        (sizes.length ? sizes : [people]).map((n, i) =>
          (sizes.length ? 'Phiên ' + (i + 1) : 'Một lần bấm') + ' · ' + n + ' người ≈ ' + say(secondsFor(n)).trim()).join('\n');
  }
  const list = collectPrizes().filter(p => p.kichHoat);
  el('totals').textContent = list.reduce((s, p) => s + p.soLuong, 0) + ' giải • ' +
    (manualMode ? list.reduce((s, p) => s + p.soLuong, 0) : list.reduce((s, p) => s + sessionsOf(p).length, 0)) + ' lượt • ' + snapshot.employees.length + ' nhân viên';
}
el('rows').oninput = totals;
el('addPrize').onclick = () => {
  addRow({ id: crypto.randomUUID(), kichHoat: true, soLuong: 1, soNguoiMoiLuot: 1 });
  const row = el('rows').lastElementChild;
  row.open = true;
  row.querySelector('input').focus();
};
el('settingsBtn').onclick = () => openSettings();
async function openSettings(staff = false) {
  if (busy || !snapshot) return;
  busy = true;
  try {
    const locked = !!snapshot.results.length;
    el('sourceInfo').textContent = rehearsal ? 'Đang quay thử. Kết quả không lưu.' : '';
    el('importList').disabled = locked || rehearsal;
    el('demo').hidden = rehearsal;
    el('exitDemo').hidden = !rehearsal;
    await stageReady;
    el('addPrize').disabled = locked;
    el('savePrefs').textContent = locked ? 'Lưu thay đổi' : 'Lưu cơ cấu';
    el('saveError').textContent = locked ? 'Đã có kết quả nên thứ tự quay được khóa. Bạn vẫn có thể chỉnh phiên quay, cách chọn, thời gian và hiệu ứng.' : '';
    el('rows').replaceChildren();
    snapshot.prizes.filter(p => p.thuTu !== 2147483647).forEach(addRow);
    el('rows').querySelectorAll('input:not(.prizeTime,[name=reelImpact],[name=reelReverse],[name=priority],[name=balance],.sessionSize), .removePrize').forEach(control => control.disabled = locked);
    staffDirty = false;
    el('dbSearchInput').value = ''; el('divisionFilter').value = '';
    initStageForm();
    if (staff) settingsTab('staffForm');
    hideSaveToast();
    el('prizes').showModal();
  } catch (err) { alert(err.message); }
  finally { busy = false; }
};
el('closePrefs').onclick = () => { if (!busy && allowDiscardStaff()) el('prizes').close(); };
el('prizes').oncancel = e => { if (busy || !allowDiscardStaff()) e.preventDefault(); };
el('editPrizes').onsubmit = async e => {
  e.preventDefault();
  if (busy) return;
  const problem = sessionProblem();
  if (problem) return el('saveError').textContent = problem;
  if (snapshot.results.length) {
    busy = el('savePrefs').disabled = true;
    try {
      const edits = new Map(collectPrizes().map(p => [p.id, p]));
      const updated = snapshot.prizes.map(p => {
        const times = edits.get(p.id);
        return times ? { ...p, fastSeconds: times.fastSeconds, slowSeconds: times.slowSeconds, gapSeconds: times.gapSeconds, reelImpact: times.reelImpact, reelReverse: times.reelReverse, priority: times.priority, balance: times.balance, phien: times.phien } : p;
      });

      applyEvent(await requestEvent('save', updated));
      refreshReady();
      el('prizes').close();
      notifySaved('cấu hình giải thưởng');
    } catch (err) { el('saveError').textContent = err.message; }
    finally { busy = el('savePrefs').disabled = false; }
    return;
  }
  const list = collectPrizes();
  const enabled = list.filter(p => p.kichHoat);
  const message = el('saveError');
  if (!enabled.length) return message.textContent = 'Cần bật ít nhất một giải.';
  if (list.some(p => !p.tenGiai || !imageOK(p.hinhAnh)))
    return message.textContent = 'Kiểm tra tên giải và đường dẫn ảnh.';
  if (snapshot.employees.length && enabled.reduce((s, p) => s + p.soLuong, 0) > snapshot.employees.length)
    return message.textContent = 'Tổng giải vượt số nhân viên.';
  busy = el('savePrefs').disabled = el('fields').disabled = true;
  try {

    applyEvent(await requestEvent('save', list));
    showReadyStage();
    el('prizes').close();
    notifySaved('cơ cấu giải thưởng');
  } catch (err) { message.textContent = err.message; }
  finally { busy = el('savePrefs').disabled = el('fields').disabled = false; }
};

function showReadyStage() {
  if (document.body.classList.contains('opening')) return;
  if (snapshot.employees.length) {
    updateUIForNextBatch();
  } else {
    setupIntroUI();
    el('winnerInfo').textContent = 'Chọn ⚙ → Danh sách nhân viên để nhập Excel hoặc thêm người';
  }
}

// Cập nhật số phiên trên màn hình chờ, trừ khi popup kết quả hoặc lượt quay bù đang chờ.
function refreshReady() {
  if (snapshot && !currentPopupWinners && pendingRedrawPrize === null && !el('finalScreen').classList.contains('active')) showReadyStage();
}

async function startProgram() {
  await stageReady;
  if (busy || !snapshot || !document.body.classList.contains('opening') || document.querySelector('dialog[open]')) return;
  document.body.classList.remove('opening');
  showReadyStage();
};

// Lượt quay chỉ ghi kết quả sau khi ô cuối cùng dừng.
let activeTurn = null;
function waitForTurn(ms) {
  const turn = activeTurn;
  return new Promise(resolve => {
    let remaining = ms, start, timer;
    const finish = () => {
      clearTimeout(timer);
      turn.wait = null;
      resolve();
    };
    function resume() {
      start = performance.now();
      timer = setTimeout(finish, remaining);
    }
    turn.wait = {
      resume, finish,
      pause() {
        clearTimeout(timer);
        remaining = Math.max(0, remaining - (performance.now() - start));
      }
    };
    resume();
  });
}
function confirmAbort() {
  const turn = activeTurn;
  const dialog = el('abortTurn');
  if (!turn || dialog.open) return;
  turn.wait?.pause();
  reelController.pauseTurn();
  el('audioSpin').pause();
  el('countdown').classList.add('paused');
  dialog.returnValue = '';
  dialog.showModal();
}
el('abortTurn').querySelector('form').onsubmit = e => {
  e.preventDefault();
  finishAbortPrompt(e.submitter?.value === 'abort');
};
el('abortTurn').oncancel = e => {
  e.preventDefault();
  finishAbortPrompt(false);
};
function finishAbortPrompt(abort) {
  el('abortTurn').close();
  el('countdown').classList.remove('paused');
  const turn = activeTurn;
  if (!turn) return;
  if (abort) {
    turn.cancelled = true;
    turn.wait?.finish();
    turn.stop?.();
    reelController.cancelTurn();
  } else {
    if (reelController.mode !== 'idle') el('audioSpin').play().catch(() => { });
    reelController.resumeTurn();
    turn.wait?.resume();
  }
};

// Dòng trạng thái dưới vòng quay, cùng kiểu chữ với dòng SẴN SÀNG.
function showStatus(text) {
  const line = document.createElement('div');
  line.className = 'winner-name ready-status';
  line.style.cssText = 'font-size:2.1rem;opacity:.9';
  line.textContent = text;
  el('winnerInfo').replaceChildren(line);
}
// Phương án 1: sau mỗi người dừng, hiện popup chúc mừng, đưa tên vào cột Danh sách trúng giải rồi quay tiếp.
// Kết quả chỉ được lưu lên Supabase khi quay xong cả phiên (hủy lượt bằng R thì không tính ai).
async function announceWinner(result, names, batch, index, total, redraw, last) {
  const winner = { drawId: result.id, code: result.maNv, name: names.get(result.maNv) || '', prize: batch.prizeId, assigned: !!result.chiDinh };
  allWinners.push(winner);
  el('audioSpin').pause();
  showStatus(winner.name);
  TetSoundEngine.playWinFanfare();
  el('audioWin').currentTime = 0;
  el('audioWin').play().catch(() => { });
  launchGoldConfetti(2500);
  setDrawState(DrawState.RESULT, 'ĐÃ QUAY');
  showBatchPopup([winner], (redraw ? 'QUAY BÙ • ' : winner.assigned ? 'TRAO THEO CHỈ ĐỊNH • ' : batch.inSession ? 'TRÚNG ' : 'CHÚC MỪNG TRÚNG ') + batch.label + (total > 1 ? ' • ' + (index + 1) + '/' + total : ''));
  // Popup giữa chừng chỉ để công bố: ẩn nút Tiếp tục, nhấn Enter/Space để quay người tiếp theo sớm hơn.
  el('finalBtnGroup').style.display = 'none';
  for (const button of el('finalTableBody').querySelectorAll('button')) button.hidden = true;
  activeTurn.stop = () => activeTurn?.wait?.finish();
  await waitForTurn(last ? lastPopupMs : winnerPopupMs);
  if (activeTurn) activeTurn.stop = null;
  // Người cuối: giữ popup để bảng cả phiên thay thẳng vào, không lộ màn hình quay trong lúc lưu.
  if (!last) hideWinnerPopup();
}
function hideWinnerPopup() {
  el('finalScreen').classList.remove('active');
  el('finalBtnGroup').style.display = 'flex';
  el('audioWin').pause();
  stopCurrentFireworks();
  currentPopupWinners = null;
  renderHistory();
}

// Khi lượt vừa quay hoàn tất một phiên thì công bố cả phiên để trao giải, nếu chưa thì chỉ người vừa quay.
function winnersToShow(data, prizeId, chosenIds) {
  const won = data.results.filter(r => r.giaiThuongId === prizeId && r.trangThai === 'hop_le');
  let end = 0;
  const size = sessionsOf(data.prizes.find(p => p.id === prizeId)).find(n => (end += n) === won.length);
  return size ? new Set(won.slice(-size).map(r => r.id)) : chosenIds;
}

async function completeTurn(data, chosenIds, title, status) {
  await saveProgram(data);
  applyEvent(data);
  const winners = allWinners.filter(w => chosenIds.has(w.drawId));
  pendingRedrawPrize = null;
  showStatus(winners.length === 1 ? winners[0].name : winners.length + ' NHÂN VIÊN TRÚNG GIẢI');
  TetSoundEngine.playWinFanfare();
  el('audioWin').currentTime = 0;
  el('audioWin').play().catch(() => { });
  launchGoldConfetti(4200);
  setDrawState(DrawState.RESULT, status);
  showBatchPopup(winners, title);
}

async function spin() {
  if (document.body.classList.contains('opening')) return;
  if (busy || !snapshot || drawState !== DrawState.IDLE || document.querySelector('dialog[open]')) return;
  if (!snapshot.employees.length) {
    await openSettings(true);
    return;
  }
  const current = KICH_BAN_QUAY[currentBatchIndex];
  if (!current) return showSummaryModal('final');
  const session = sessionText(currentSession());
  const batch = { ...current, inSession: !!session, label: current.label + (session && ' • ' + session) };
  const redraw = pendingRedrawPrize !== null;
  busy = true;
  const audio = el('audioSpin');
  const overlay = el('countdown');
  try {
    await stageReady;
    updateUIForNextBatch();
    activeTurn = { cancelled: false, manual: manualMode };
    setDrawState(DrawState.SPINNING, 'CHUẨN BỊ');
    overlay.hidden = false;
    for (const n of [3, 2, 1]) {
      const digit = document.createElement('b');
      digit.textContent = n;
      overlay.replaceChildren(digit);
      TetSoundEngine.playTick(1 + (3 - n) * 0.15);
      await waitForTurn(1000);
      if (activeTurn.cancelled) return;
    }
    overlay.hidden = true;
    setDrawState(DrawState.SPINNING, 'ĐANG QUAY');
    // Chọn trước khi nhận lệnh dừng. Thời điểm bấm không ảnh hưởng kết quả.
    const data = localEvent('draw', { id: batch.dbId, redraw, manual: activeTurn.manual });
    const chosenIds = new Set(data.chosen);
    const selected = data.results.filter(result => chosenIds.has(result.id));
    const shownIds = winnersToShow(data, batch.dbId, chosenIds);
    const names = new Map(snapshot.employees.map(employee => [employee.maNv, employee.hoTen]));
    const timing = prizeTiming(batch, batch.prizeId);
    const spinMs = activeTurn.manual ? 3000 : timing.baseSpinTime;

    for (const [index, result] of selected.entries()) {
      setDrawState(DrawState.SPINNING, 'ĐANG QUAY');
      showStatus([
        redraw ? 'ĐANG QUAY BÙ' : 'ĐANG QUAY',
        batch.label,
        selected.length > 1 && 'NGƯỜI ' + (index + 1) + '/' + selected.length
      ].filter(Boolean).join(' • '));
      audio.play().catch(() => { });
      reelController.startSpinning(snapshot.employees, Math.min(1800, spinMs * 0.7));
      await waitForTurn(spinMs);
      if (activeTurn.cancelled) return;
      if (activeTurn.manual) {
        updateSpinButtonUI(DrawState.IDLE, 'DỪNG<br>QUAY');
        await new Promise(resolve => { activeTurn.stop = resolve; });
        if (activeTurn.cancelled) return;
        await waitForTurn(manualStopDelayMs);
      }
      if (activeTurn.cancelled) return;

      setDrawState(DrawState.DECELERATING, 'ĐANG DỪNG');
      await reelController.stopToCode(result.maNv, timing);
      if (activeTurn.cancelled) return;
      if (timing.finalHold) await waitForTurn(timing.finalHold);
      if (activeTurn.cancelled) return;
      // Chúc mừng riêng từng người, sau người cuối chuyển thẳng sang bảng của cả phiên.
      if (shownIds.size > 1) {
        await announceWinner(result, names, batch, index, selected.length, redraw, index === selected.length - 1);
        if (activeTurn.cancelled) return;
      }
    }
    activeTurn = null;
    await completeTurn(data, shownIds, (shownIds.size > 1 ? 'CHÚC MỪNG TRÚNG ' : redraw ? 'QUAY BÙ • ' :
      selected[0].chiDinh ? 'TRAO THEO CHỈ ĐỊNH • ' : 'CHÚC MỪNG TRÚNG ') + batch.label, 'ĐÃ QUAY');
  } catch (err) {
    reelController?.stopAnimation();
    overlay.hidden = true;
    audio.pause();
    if (rehearsal) { hideWinnerPopup(); alert(err.message); updateUIForNextBatch(); return; }
    alert(err.message + '\nTải lại để kiểm tra kết quả trên Supabase trước khi quay tiếp.');
    location.reload();
  } finally {
    overlay.hidden = true;
    audio.pause();
    const cancelled = activeTurn?.cancelled;
    activeTurn = null;
    busy = false;
    if (cancelled) {
      audio.currentTime = 0;
      // Bỏ những người đã công bố tạm trong lượt bị hủy.
      if (el('finalScreen').classList.contains('active')) hideWinnerPopup();
      applyEvent(snapshot);
      updateUIForNextBatch();
      if (redraw) updateSpinButtonUI(DrawState.IDLE, 'QUAY BÙ');
    }
  }
}

async function cancelWinner(winner, prizeId) {
  applyEvent(await requestEvent('cancel', { id: winner.drawId }));
  pendingRedrawPrize = prizeId;
}
const redrawDialog = el('redrawDialog');
el('keepWinner').onclick = () => redrawDialog.close();
redrawDialog.oncancel = event => { if (busy) event.preventDefault(); };
function prepareRedraw(code, prizeId) {
  if (busy || !snapshot || document.querySelector('dialog[open]')) return;
  const winner = allWinners.find(w => w.code === code && w.prize === prizeId);
  if (!winner) return;
  const available = drawPool(snapshot).length > 0;
  el('redrawPrize').textContent = CONFIG_GIAI_THUONG[prizeId].name;
  el('redrawName').textContent = winner.name;
  el('redrawCode').textContent = 'Mã NV · ' + code;
  el('redrawMessage').textContent = available
    ? 'Kết quả của người này sẽ bị hủy. Sau khi xác nhận, nhấn Quay để chọn một người thay thế.'
    : 'Không còn nhân viên đủ điều kiện để quay bù. Kết quả hiện tại được giữ nguyên.';
  el('redrawError').textContent = '';
  const confirmButton = el('confirmRedraw');
  confirmButton.hidden = !available;
  confirmButton.onclick = async () => {
    if (busy || !available || !redrawDialog.open) return;
    busy = confirmButton.disabled = el('keepWinner').disabled = true;
    try {
      await cancelWinner(winner, prizeId);
      redrawDialog.close();
      closeResults();
    } catch (err) {
      el('redrawError').textContent = err.message;
    } finally {
      busy = confirmButton.disabled = el('keepWinner').disabled = false;
    }
  };
  redrawDialog.showModal();
}

function closeResults() {
  el('finalScreen').classList.remove('active');
  el('audioWin').pause();
  stopCurrentFireworks();
  currentPopupWinners = null;
  updateUIForNextBatch();
}
function handleFinalBtnClick() { if (!busy) closeResults(); }
async function executeReset(report = alert) {
  if (busy || !snapshot) return;
  busy = true;
  // Áp dụng ngay để lần lưu bố cục đang chờ không ghi lại kết quả cũ.
  try {
    const data = localEvent('reset');
    applyEvent(await saveProgram(data));
    location.reload();
  }
  catch (err) { report(err.message); }
  finally { closeConfirmModal(); busy = false; }
}

let staffDirty = false;
const staffKeys = ['maNv', 'hoTen', 'boPhan'];
const staffTitles = ['Mã NV', 'Họ tên', 'Bộ phận'];
function setStaffDirty(dirty) {
  staffDirty = dirty;
  const locked = !!snapshot.results.length;
  el('undoStaff').disabled = el('saveStaff').disabled = !dirty;
  el('chooseList').disabled = locked || rehearsal || dirty;
  el('exportList').disabled = dirty;
  el('newStaff').disabled = locked;
}
function allowDiscardStaff() {
  return !staffDirty || confirm('Bỏ các thay đổi nhân viên chưa lưu?');
}
function staffRow(person, linked) {
  const tr = document.createElement('tr');
  staffKeys.forEach((key, i) => {
    const input = document.createElement('input');
    input.value = person[key] ?? '';
    input.defaultValue = input.value;
    input.setAttribute('aria-label', staffTitles[i]);
    if (!i && linked.has(person.maNv)) {
      input.readOnly = true;
      input.title = 'Mã đã có kết quả quay';
    }
    tr.insertCell().append(input);
  });
  const tag = document.createElement('span');
  tr.insertCell().append(tag);
  function updateTag() {
    tr.dataset.group = division(tr.cells[2].firstChild.value);
    tag.className = 'groupTag ' + tr.dataset.group;
    tag.textContent = divisionLabels[tr.dataset.group];
  }
  updateTag();
  tr.cells[2].firstChild.addEventListener('input', updateTag);
  const actions = tr.insertCell();
  if (!snapshot.results.length) {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'removePerson';
    remove.title = 'Xóa dòng này';
    remove.textContent = '×';
    remove.onclick = () => {
      if (busy) return;
      tr.remove();
      setStaffDirty(true);
      filterStaff();
      el('staffMessage').textContent = 'Đã bỏ một dòng. Bấm Lưu thay đổi để áp dụng hoặc Hủy sửa để khôi phục.';
    };
    actions.append(remove);
  }
  return tr;
}
function staffDraft() {
  return Array.from(el('dbTableBody').rows, row => Array.from(row.querySelectorAll('input'), i => i.value.trim()));
}
function previewStaff() {
  const people = staffDraft().filter(([code, name]) => code && name).map(([maNv, hoTen, boPhan]) => ({ maNv, hoTen, boPhan }));
  showBreakdown(el('staffBreakdown'), people);
}
function filterStaff() {
  const query = el('dbSearchInput').value.trim().toLowerCase();
  const rows = el('dbTableBody').rows;
  const group = el('divisionFilter').value;
  let visible = 0;
  for (const row of rows) {
    row.hidden = (!!group && group !== row.dataset.group) ||
      (!!query && !Array.from(row.querySelectorAll('input')).some(i => i.value.toLowerCase().includes(query)));
    if (!row.hidden) visible++;
  }
  previewStaff();
  el('dbTotalCount').textContent = visible + ' / ' + rows.length + ' nhân viên';
  el('noStaff').hidden = visible > 0;
  el('noStaff').textContent = rows.length ? 'Không tìm thấy nhân viên.' : 'Thêm nhân viên hoặc nhập Excel với ba cột Mã NV, Họ tên, Bộ phận.';
}
function brokenVietnamese(person) {
  return /[?�]/.test(person.hoTen) || /[?�]/.test(person.boPhan || '');
}
function renderDatabaseTable() {
  const linked = new Set(snapshot.results.map(r => r.maNv));
  el('dbTableBody').replaceChildren(...snapshot.employees.map(p => staffRow(p, linked)));
  el('staffHint').textContent = 'Bấm vào ô để sửa. Nhấn Enter để lưu.' +
    (snapshot.results.length ? ' Mã đã có kết quả được khóa. Không thể thêm hoặc nhập danh sách khi đang quay.' : '');
  const damaged = snapshot.employees.filter(brokenVietnamese).length;
  el('staffMessage').textContent = damaged
    ? damaged + ' dòng có ký tự ? hoặc �. Hãy kiểm tra bản Excel gốc trước khi quay.' : '';
  setStaffDirty(false);
  filterStaff();
}
el('dbSearchInput').oninput = filterStaff;
el('divisionFilter').onchange = filterStaff;
el('dbTableBody').oninput = e => {
  previewStaff();
  e.target.closest('tr').classList.add('modified');
  el('staffMessage').textContent = 'Có thay đổi chưa lưu.';
  setStaffDirty(true);
};
el('undoStaff').onclick = renderDatabaseTable;
el('newStaff').onclick = () => {
  if (busy || snapshot.results.length) return;
  const row = staffRow({}, new Set());
  row.classList.add('modified');
  el('dbTableBody').append(row);
  el('dbSearchInput').value = ''; el('divisionFilter').value = '';
  setStaffDirty(true);
  filterStaff();
  row.querySelector('input').focus();
};
el('chooseList').onclick = () => el('importList').click();
el('importList').onchange = e => { tryExcel(e.target.files[0]); e.target.value = ''; };
el('exportList').onclick = downloadExcelTemplate;
el('staffForm').onsubmit = async e => {
  e.preventDefault();
  if (busy || !staffDirty) return;
  const employees = [];
  const seen = new Set();
  for (const row of el('dbTableBody').rows) {
    const [maNv, hoTen, boPhan] = Array.from(row.querySelectorAll('input'), i => i.value.trim());
    const code = maNv.padStart(6, '0');
    const error = !/^[A-Za-z0-9_-]{1,6}$/.test(maNv) ? 'Mã NV cần 1–6 ký tự chữ, số, dấu gạch ngang hoặc gạch dưới.' :
      seen.has(code) ? 'Mã hiển thị ' + code + ' bị trùng.' : !hoTen ? 'Hãy nhập họ tên nhân viên.' : '';
    if (error) {
      el('dbSearchInput').value = ''; el('divisionFilter').value = '';
      filterStaff();
      row.cells[error.startsWith('Hãy') ? 1 : 0].firstChild.focus();
      el('staffMessage').textContent = error;
      return;
    }
    seen.add(code);
    employees.push({ maNv, hoTen, boPhan });
  }
  if (!employees.length) { el('staffMessage').textContent = 'Cần ít nhất một nhân viên.'; return; }
  busy = true;
  try {
    applyEvent(await requestEvent('import', employees));
    renderDatabaseTable();
    totals();
    if (currentPopupWinners?.length) {
      currentPopupWinners = currentPopupWinners.map(w => allWinners.find(win => win.drawId === w.drawId) || w);
      for (const [i, w] of currentPopupWinners.entries()) {
        const cell = el('finalTableBody').rows[i]?.cells[3];
        if (cell) cell.textContent = w.name;
      }
      if (currentPopupWinners.length === 1) showStatus(currentPopupWinners[0].name);
    } else if (el('finalScreen').classList.contains('active')) {
      showSummaryModal('final');
    } else if (!snapshot.results.length) showReadyStage();
    notifySaved('danh sách nhân viên');
  } catch (err) { el('staffMessage').textContent = err.message; }
  finally { busy = false; }
};
const employeeTitle = 'DANH SÁCH NHÂN VIÊN THAM GIA QUAY THƯỞNG – TẾT 2027';
function downloadExcelTemplate() {
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    [employeeTitle],
    ['Mã NV', 'Họ tên', 'Bộ phận'],
    ...snapshot.employees.map(e => [String(e.maNv), e.hoTen, e.boPhan ?? ''])
  ]);
  sheet['!merges'] = [XLSX.utils.decode_range('A1:C1')];
  sheet['!cols'] = [{ wch: 16 }, { wch: 34 }, { wch: 37 }];
  sheet['!rows'] = [{ hpt: 26 }, { hpt: 20 }];
  XLSX.utils.book_append_sheet(book, sheet, 'Nhanvien');
  XLSX.writeFile(book, 'Nhanvien.xlsx');
}
window.addEventListener('load', async () => {
  initReelEngine();
  TetSoundEngine.syncHtmlAudio();
  TetSoundEngine.updateToggleUI();
  busy = true;
  try {
    await stageReady;
    await loadProgram();
  } catch (error) {
    alert('Không thể tải chương trình. ' + error.message + ' Hãy kiểm tra mạng rồi tải lại trang.');
  } finally { busy = false; }
});
// Dữ liệu chạy thử chỉ tồn tại trong tab hiện tại.
let rehearsal = false;
function readEmployees(sheet) {
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '', blankrows: false });
  const normalize = text => String(text).normalize('NFC').trim().toLowerCase().replace(/\s+/g, '');
  const codes = ['mãnv', 'mãnhânviên', 'manv', 'mãquaythưởng'];
  const names = ['họtên', 'hoten', 'tênđạilý/kháchhàng'];
  const header = rows.findIndex(row => {
    const cells = row.map(normalize);
    return cells.some(v => codes.includes(v)) && cells.some(v => names.includes(v));
  });
  if (header < 0) throw Error('Không tìm thấy dòng tiêu đề Mã NV, Họ tên, Bộ phận.');
  const keys = rows[header].map(normalize);
  const code = keys.findIndex(v => codes.includes(v));
  const name = keys.findIndex(v => names.includes(v));
  let department = keys.findIndex(v => v === 'bộphận' || v === 'bophan');
  // Một số file cũ có dữ liệu bộ phận ngay sau họ tên nhưng thiếu nhãn cột.
  if (department < 0 && !keys[name + 1]) department = name + 1;
  return rows.slice(header + 1).map(row => ({
    maNv: String(row[code] ?? '').trim(),
    hoTen: String(row[name] ?? '').normalize('NFC').trim(),
    boPhan: String(row[department] ?? '').normalize('NFC').trim()
  }));
}

function tryExcel(file) {
  if (!file || busy || rehearsal || staffDirty || snapshot.results.length) return;
  el('staffForm').inert = true;
  busy = true;
  file.arrayBuffer().then(buffer => {
    let book;
    if (/\.csv$/i.test(file.name)) {
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
      catch { throw Error('CSV không đúng UTF-8. Hãy lưu lại từ Excel dưới dạng .xlsx hoặc CSV UTF-8.'); }
      book = XLSX.read(text, { type: 'string', raw: true });
    } else {
      book = XLSX.read(buffer, { type: 'array' });
    }
    const sheet = book.Sheets[book.SheetNames[0]];
    const employees = readEmployees(sheet);
    const damaged = employees.filter(brokenVietnamese);
    if (damaged.length) throw Error('Chưa nhập file. ' + damaged.length + ' dòng có ký tự ? hoặc �, bắt đầu từ mã ' + damaged[0].maNv + '. Hãy kiểm tra file gốc.');
    if (!employees.length || employees.some(e => !e.hoTen || !/^[A-Za-z0-9_-]{1,6}$/.test(e.maNv)) ||
      new Set(employees.map(e => e.maNv.padStart(6, '0'))).size !== employees.length)
      throw Error('Kiểm tra Mã NV (1–6 ký tự, không trùng mã hiển thị) và Họ tên.');
    if (snapshot.employees.length && !confirm('Thay danh sách hiện tại bằng danh sách mới?')) return;
    return requestEvent('import', employees).then(data => {
      applyEvent(data);
      notifySaved('danh sách ' + employees.length + ' nhân viên');
      el('dbSearchInput').value = ''; el('divisionFilter').value = '';
      renderDatabaseTable();
      totals();
      showReadyStage();
    });
  }).catch(err => el('staffMessage').textContent = err.message).finally(() => { el('staffForm').inert = false; busy = false; });
}

function defaultPrizes() {
  const prizes = [
    ['GIẢI BA', 'Lẩu nướng đa năng 2in1 - 7826', 6, 'img/giai3.png'],
    ['GIẢI NHÌ', 'Nồi chiên không dầu Kungfu', 3, 'img/giai2.png'],
    ['GIẢI NHẤT', 'Máy hàn nhiệt', 2, 'img/giai1.png'],
    ['GIẢI ĐẶC BIỆT', 'Máy lọc nước Toshiba H2396', 1, 'img/giaidacbiet.png']
  ].map(([tenGiai, tenQua, soLuong, hinhAnh], i) => ({
    tenGiai, tenQua, soLuong, hinhAnh, thuTu: i + 1, id: crypto.randomUUID(), soNguoiMoiLuot: 1, kichHoat: true
  }));
  return prizes;
}
function startTrial(employees) {
  const prizes = snapshot.prizes;
  rehearsal = true;
  applyEvent({ prizes, employees, results: [] });
  el('prizes').close();
  el('trialLabel').textContent = 'QUAY THỬ • KHÔNG LƯU';
  el('trialLabel').hidden = false;
  showReadyStage();
}
el('exitDemo').onclick = () => location.reload();
function checkAssignment(data, value) {
  if (assignmentGiven(data)) throw Error('Suất chỉ định đã được trao.');
  if (!value) return null;
  const same = code => String(code ?? '').trim().toUpperCase().padStart(6, '0');
  const employee = data.employees.find(e => same(e.maNv) === same(value.code));
  if (!employee) throw Error('Không tìm thấy mã nhân viên này.');
  if (data.results.some(r => r.maNv === employee.maNv)) throw Error('Nhân viên này đã có kết quả quay.');
  const prize = data.prizes.find(p => p.id === value.prizeId && p.kichHoat);
  if (!prize) throw Error('Giải này không còn được bật.');
  const sizes = sessionsOf(prize);
  if (!Number.isInteger(value.session) || value.session < 1 || value.session > sizes.length ||
    sumOf(sizes.slice(0, value.session)) <= wonCount(data, prize)) throw Error('Phiên này đã quay xong hoặc không còn.');
  return { code: employee.maNv, prizeId: prize.id, session: value.session };
}
function localEvent(op, payload) {
  const data = structuredClone(snapshot);
  if (op === 'reset') { data.results = []; data.chosen = []; }
  if (op === 'import') data.employees = payload;
  if (op === 'save') data.prizes = payload;
  if (op === 'cancel') data.results.find(w => w.id === payload.id).trangThai = 'da_huy';
  if (op === 'assign') data.assignment = checkAssignment(data, payload);
  if (op === 'draw') {
    const prize = data.prizes.find(p => p.id === payload.id);
    const won = data.results.filter(w => w.giaiThuongId === prize.id && w.trangThai === 'hop_le').length;
    if (prize.soLuong - won < 1) throw Error('Giải này đã quay đủ số lượng.');
    const count = payload.redraw || payload.manual ? 1 : sessionAt(prize, data.results).left;
    const pool = drawPool(data);
    data.chosen = [];
    for (let i = 0; i < count; i++) {
      const award = payload.redraw ? null : dueAssignment(data, prize);
      if (!award && !pool.length) throw Error('Không đủ nhân viên để quay.');
      const maNv = award ? award.code : pool.splice(winnerIndex(pool, data, prize), 1)[0].maNv;
      const id = crypto.randomUUID();
      data.chosen.push(id);
      data.results.push({ id, maNv, giaiThuongId: prize.id, trangThai: 'hop_le', ...(award && { chiDinh: true }) });
    }
  }
  return data;
}

el('demo').onclick = () => {
  if (!busy) startTrial(Array.from({ length: 260 }, (_, i) => ({
    maNv: 'NV' + String(i + 1).padStart(4, '0'), hoTen: 'Nhân viên mẫu ' + (i + 1), boPhan: (i % 2 ? 'Phòng mẫu ' : 'Xưởng mẫu ') + (i % 5 + 1)
  })));
};





// Keep image files separate from the draw history in localStorage.
const stageDatabase = new Promise((resolve, reject) => {
  const open = indexedDB.open('tet2027.stage', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('settings');
  open.onsuccess = () => resolve(open.result);
  open.onerror = () => reject(open.error);
});
async function stageStorage(value, key = 'stage') {
  const db = await stageDatabase;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', value ? 'readwrite' : 'readonly');
    const store = tx.objectStore('settings');
    const request = value ? store.put(value, key) : store.get(key);
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

let stage = { photo: null };
let backgroundURL, previewURL, draftPhoto;
function applyStage(settings) {
  stage = settings;
  frameStyle(document.body, stage.frame);
  if (backgroundURL) URL.revokeObjectURL(backgroundURL);
  backgroundURL = stage.photo ? URL.createObjectURL(stage.photo) : '';
  document.body.style.backgroundImage = backgroundURL ? 'url("' + backgroundURL + '")' : '';
}
const stageReady = stageStorage().then(saved => {
  if (saved) applyStage(saved);
}).catch(() => {
  el('stageError').textContent = 'Trình duyệt không mở được bộ nhớ cài đặt.';
});

// Coordinates are fractions of the space left after scaling the image.
const viewport = el('stagePreview');
const source = el('photoSource');
let frame, moving;
function frameStyle(target, view) {
  const ratio = innerWidth / innerHeight;
  const imageRatio = view?.ratio || ratio;
  const scale = (view?.zoom || 100) / 100;
  const base = view?.fit ? Math.min(1, imageRatio / ratio) : Math.max(1, imageRatio / ratio);
  const width = base * scale;
  const height = width * ratio / imageRatio;
  target.style.backgroundSize = view?.ratio ? width * 100 + '% ' + height * 100 + '%' : 'cover';
  target.style.backgroundPosition = view ? view.x * 100 + '% ' + view.y * 100 + '%' : 'center';
  return { width, height };
}
function paintFrame() {
  viewport.style.aspectRatio = innerWidth + ' / ' + innerHeight;
  frameStyle(viewport, frame);
  el('photoZoom').value = frame.zoom;
  el('zoomValue').textContent = frame.zoom + '%';
  el('fitPhoto').setAttribute('aria-pressed', frame.fit);
  el('fillPhoto').setAttribute('aria-pressed', !frame.fit);
}
function resetFrame(fit) {
  frame = { ...frame, fit, x: 0.5, y: 0.5, zoom: 100 };
  paintFrame();
}
el('fitPhoto').onclick = () => resetFrame(true);
el('fillPhoto').onclick = () => resetFrame(false);
el('centerPhoto').onclick = () => { frame.x = frame.y = 0.5; paintFrame(); };
el('photoZoom').oninput = e => { frame.zoom = e.target.valueAsNumber; paintFrame(); };
source.onload = () => {
  frame.ratio = draftPhoto ? source.naturalWidth / source.naturalHeight : 16 / 9;
  paintFrame();
};
window.addEventListener('resize', () => {
  frameStyle(document.body, stage.frame);
  if (frame) paintFrame();
});
viewport.onpointerdown = e => {
  if (e.button !== 0 || moving || busy) return;
  const size = frameStyle(viewport, frame);
  const rect = viewport.getBoundingClientRect();
  moving = {
    id: e.pointerId, left: e.clientX, top: e.clientY, x: frame.x, y: frame.y,
    dx: rect.width * (1 - size.width), dy: rect.height * (1 - size.height)
  };
  viewport.setPointerCapture(e.pointerId);
};
function shiftPosition(start, delta, space) {
  return Math.abs(space) < 0.5 ? start : Math.max(0, Math.min(1, start + delta / space));
}
viewport.onpointermove = e => {
  if (moving?.id !== e.pointerId) return;
  frame.x = shiftPosition(moving.x, e.clientX - moving.left, moving.dx);
  frame.y = shiftPosition(moving.y, e.clientY - moving.top, moving.dy);
  paintFrame();
};
viewport.onlostpointercapture = () => { moving = null; };
viewport.addEventListener('wheel', e => {
  if (busy || moving) return;
  e.preventDefault();
  frame.zoom = Math.max(100, Math.min(300, frame.zoom - Math.sign(e.deltaY) * 5));
  paintFrame();
}, { passive: false });

function previewStage(photo, savedFrame) {
  if (previewURL) URL.revokeObjectURL(previewURL);
  draftPhoto = photo;
  previewURL = photo ? URL.createObjectURL(photo) : '';
  frame = { zoom: 100, fit: false, x: 0.5, y: 0.5, ...savedFrame };
  source.src = previewURL || 'background/red_theme_bg.svg';
  viewport.style.backgroundImage = 'url("' + source.src + '")';
  paintFrame();
}
function settingsTab(active) {
  if (active !== 'staffForm' && staffDirty) {
    if (!allowDiscardStaff()) return;
    staffDirty = false;
  }
  const tabs = { editPrizes: 'showPrizes', modeForm: 'showMode', staffForm: 'showStaff', linkForm: 'showLink', stageForm: 'showLook', displayForm: 'showLook', resetForm: 'showReset' };
  for (const [panel, button] of Object.entries(tabs)) {
    el(panel).hidden = panel !== active;
    el(button).setAttribute('aria-pressed', button === tabs[active]);
  }
  for (const button of document.querySelectorAll('.subTabs button')) button.setAttribute('aria-pressed', button.dataset.tab === active);
  el('tabTitle').textContent = el(tabs[active]).textContent;
  el('tabHelp').textContent = {
    editPrizes: 'Giải, phần quà và số phiên quay', modeForm: 'Phương án quay và thời gian hiện người trúng',
    staffForm: 'Danh sách tham gia quay thưởng', linkForm: 'Điện thoại và bảng điều khiển từ xa',
    stageForm: 'Ảnh nền, bố cục và cỡ chữ', displayForm: 'Ảnh nền, bố cục và cỡ chữ',
    resetForm: 'Xóa kết quả để quay lại từ đầu'
  }[active];
  if (active === 'modeForm') loadMode();
  if (active === 'linkForm') loadLinks();
  if (active === 'editPrizes') totals();
  if (active === 'resetForm') {
    el('resetInfo').textContent = rehearsal
      ? 'Bạn đang quay thử. Đặt lại sẽ thoát chế độ thử và tải lại dữ liệu đã lưu.'
      : 'Thao tác này đặt lại kết quả chung trên Supabase để bắt đầu lại từ giải đầu tiên. Hãy tải danh sách PDF trước nếu cần lưu kết quả.';
    el('resetQuestion').textContent = rehearsal
      ? 'Thoát lượt quay thử và trở về chương trình đã lưu?'
      : 'Đặt lại kết quả hiện tại và bắt đầu lại? Các bản lưu trước trên Supabase vẫn được giữ.';
  }
  if (active === 'staffForm' && !staffDirty) renderDatabaseTable();
  if (active === 'displayForm') loadDisplay(savedDisplay);
  else applyDisplay(savedDisplay);
}
el('showStaff').onclick = () => { if (!busy) settingsTab('staffForm'); };
function initStageForm() {
  settingsTab('editPrizes');
  el('stageFile').value = '';
  previewStage(stage.photo, stage.frame);
}
el('showLook').onclick = () => { if (!busy) settingsTab('stageForm'); };
for (const button of document.querySelectorAll('.subTabs button')) button.onclick = () => { if (!busy) settingsTab(button.dataset.tab); };
el('showPrizes').onclick = () => settingsTab('editPrizes');

el('prizes').addEventListener('close', () => {
  if (previewURL) URL.revokeObjectURL(previewURL);
  previewURL = draftPhoto = null;
  el('stageError').textContent = '';
});
el('resetPhoto').onclick = () => {
  el('stageFile').value = '';
  el('stageError').textContent = '';
  previewStage(null);
};
el('stageFile').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  busy = el('stageFields').disabled = true;
  try {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw Error();
    const image = await createImageBitmap(file);
    image.close();
    previewStage(file);
    el('stageError').textContent = '';
  } catch {
    e.target.value = '';
    el('stageError').textContent = 'Không đọc được ảnh. Hãy chọn file JPG, PNG hoặc WebP hợp lệ.';
  } finally { busy = el('stageFields').disabled = false; }
};
el('stageForm').onsubmit = async e => {
  e.preventDefault();
  if (busy) return;
  const next = { frame: { ...frame }, photo: draftPhoto };
  busy = el('stageFields').disabled = true;
  try {
    await source.decode();
    next.frame.ratio = draftPhoto ? source.naturalWidth / source.naturalHeight : 16 / 9;
    await saveProgram(null, { stage: next });

    applyStage(next);

    el('prizes').close();
    notifySaved('ảnh nền');
  } catch (error) {
    el('stageError').textContent = error.message;
  } finally { busy = el('stageFields').disabled = false; }
};











function configureStageLayout(block, key, headingHeight = 0) {
  const panel = block.closest('.stage-area');
  const reelBoard = block.classList.contains('slots-wrapper');
  const baseScale = () => reelBoard ? block.parentElement.clientWidth / block.offsetWidth : 1;
  let layout = { x: 0, y: 0, scale: 1 };
  try { Object.assign(layout, JSON.parse(localStorage.getItem(key))); } catch { }
  let gesture;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  function position() {
    const bounds = panel.getBoundingClientRect();
    if (!bounds.width || !block.offsetWidth) return;
    block.style.transform = 'none';
    const box = block.getBoundingClientRect();
    const base = baseScale();
    if (!base) return;
    const ceiling = Math.min(2.5, (bounds.width - 20) / (box.width * base), (bounds.height - 20) / ((box.height + headingHeight) * base));
    const zoom = clamp(layout.scale, Math.min(0.45, ceiling), ceiling);
    const scale = zoom * base;
    const width = box.width * scale;
    const height = box.height * scale;
    const left = clamp(box.left + (box.width - width) / 2 + layout.x * bounds.width,
      bounds.left + 10, bounds.right - width - 10);
    const top = clamp(box.top + (box.height - height) / 2 + layout.y * bounds.height,
      bounds.top + 10 + headingHeight * scale, bounds.bottom - height - 10);
    const x = left - box.left + (width - box.width) / 2;
    const y = top - box.top + (height - box.height) / 2;
    layout = { x: x / bounds.width, y: y / bounds.height, scale: zoom };
    block.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
  }
  window.addEventListener('cloudLayout', () => {
    layout = { x: 0, y: 0, scale: 1, ...JSON.parse(localStorage.getItem(key) || '{}') };
    position();
  });
  function save() { if (!rehearsal) { localStorage.setItem(key, JSON.stringify(layout)); saveLayout(); } }
  block.addEventListener('pointerdown', e => {
    if (gesture || e.button !== 0 || !(e.ctrlKey || e.shiftKey)) return;
    e.preventDefault();
    gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, resize: e.shiftKey, initial: layout };
    block.setPointerCapture(e.pointerId);
    block.classList.add(e.shiftKey ? 'sizingReels' : 'movingReels');
  });
  block.addEventListener('pointermove', e => {
    if (gesture?.id !== e.pointerId) return;
    const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
    const start = gesture.initial;
    layout = gesture.resize
      ? { ...start, scale: start.scale + (dx - dy) / (block.offsetWidth * baseScale()) }
      : { ...start, x: start.x + dx / panel.offsetWidth, y: start.y + dy / panel.offsetHeight };
    position();
  });
  block.addEventListener('lostpointercapture', () => {
    gesture = null;
    block.classList.remove('sizingReels', 'movingReels');
    save();
  });
  block.addEventListener('wheel', e => {
    if (!e.shiftKey || gesture) return;
    e.preventDefault();
    layout.scale -= Math.sign(e.deltaY || e.deltaX) * 0.05;
    position();
    save();
  }, { passive: false });
  block.addEventListener('dblclick', e => {
    if (!e.ctrlKey) return;
    layout = { x: 0, y: 0, scale: 1 };
    position();
    save();
  });
  const observer = new ResizeObserver(position);
  observer.observe(panel);
  observer.observe(block);
  if (reelBoard) observer.observe(block.parentElement);
  position();
}

configureStageLayout(document.querySelector('.slots-wrapper'), 'tet2027.reelLayout', 28);
configureStageLayout(el('winnerInfo'), 'tet2027.statusLayout');
configureStageLayout(el('shortcutHintBar'), 'tet2027.shortcutLayout');



// Kích thước hai cột được lưu riêng với cơ cấu và kết quả quay.
const displayKey = 'tet2027.screenSizes';
const displayOptions = [
  ['left', 'Chiều rộng cột trái', 50, 150],
  ['title', 'Tên giải', 60, 180],
  ['gift', 'Tên phần quà', 60, 180],
  ['photo', 'Chiều rộng ảnh trong cột', 25, 100, 90],
  ['right', 'Chiều rộng cột phải', 50, 150],
  ['header', 'Tiêu đề danh sách', 60, 180],
  ['code', 'Mã nhân viên', 60, 180],
  ['person', 'Họ tên người trúng', 60, 180]
];
const defaultDisplay = {};
for (const [key, label, min, max, initial = 100] of displayOptions) {
  defaultDisplay[key] = initial;
  const field = document.createElement('label');
  field.innerHTML = label + '<output></output><input type="range" name="' + key + '" min="' + min + '" max="' + max + '" step="5">';
  el(key === 'left' || ['title', 'gift', 'photo'].includes(key) ? 'leftSizes' : 'rightSizes').append(field);
}
let savedDisplay = { ...defaultDisplay };
try {
  const stored = JSON.parse(localStorage.getItem(displayKey));
  for (const [key, , min, max] of displayOptions)
    if (Number.isFinite(stored?.[key]) && stored[key] >= min && stored[key] <= max) savedDisplay[key] = stored[key];
} catch { }
function applyDisplay(values) {
  const style = document.documentElement.style;
  const sum = LED_CONFIG.LEFT_WIDTH + LED_CONFIG.MAIN_WIDTH + LED_CONFIG.RIGHT_WIDTH;
  const left = LED_CONFIG.LEFT_WIDTH * values.left / sum;
  const right = LED_CONFIG.RIGHT_WIDTH * values.right / sum;
  style.setProperty('--led-left-percent', left + '%');
  style.setProperty('--led-right-percent', right + '%');
  style.setProperty('--led-main-percent', (100 - left - right) + '%');
  for (const [key] of displayOptions) style.setProperty('--size-' + key, values[key] / 100);
  el('displayRatio').textContent = [left, 100 - left - right, right].map(n => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + '%').join(' / ');
  el('displayBar').style.gridTemplateColumns = left + 'fr ' + (100 - left - right) + 'fr ' + right + 'fr';
}
function displayValues() {
  const values = {};
  for (const [key] of displayOptions) {
    const input = el('displayForm').elements.namedItem(key);
    values[key] = input.valueAsNumber;
    input.previousElementSibling.textContent = input.value + '%';
  }
  return values;
}
function loadDisplay(values) {
  for (const [key] of displayOptions) el('displayForm').elements.namedItem(key).value = values[key];
  applyDisplay(displayValues());
  el('displayError').textContent = '';
}
applyDisplay(savedDisplay);
el('showReset').onclick = () => { if (!busy) settingsTab('resetForm'); };

el('displayForm').oninput = () => applyDisplay(displayValues());
el('defaultDisplay').onclick = () => loadDisplay(defaultDisplay);
el('displayForm').onsubmit = async e => {
  e.preventDefault();
  if (busy) return;
  busy = true;
  const values = displayValues();
  try {
    await saveProgram(null, { prefs: { [displayKey]: JSON.stringify(values) } });
    if (!rehearsal) localStorage.setItem(displayKey, JSON.stringify(values));
    savedDisplay = values;
    applyDisplay(values);
    el('prizes').close();
    notifySaved('kích thước hiển thị');
  } catch (error) { el('displayError').textContent = error.message; }
  finally { busy = false; }
};
el('prizes').addEventListener('close', () => applyDisplay(savedDisplay));


// Cánh đào xuất phát từ hai cành, thưa và nhạt hơn ở giữa sân khấu.
(function scatterPetals() {
  const layer = document.querySelector('.petalDrift');
  for (let i = 0; i < 34; i++) {
    const petal = document.createElement('i');
    const right = i % 2;
    const distance = 3 + (i * 13.17) % 29;
    const inward = distance > 23;
    const fall = 9 + i * 3.73 % 8;
    const wind = inward ? 9 + i % 11 : i % 13 - 4;
    const style = petal.style;
    style.setProperty('--origin', (right ? 100 - distance : distance) + '%');
    style.setProperty('--wind', (right ? -wind : wind) + 'vw');
    style.setProperty('--fall', fall + 's');
    style.setProperty('--turn', (3.8 + i * 1.37 % 4) + 's');
    style.setProperty('--offset', -(i * .618 % 1) * fall + 's');
    style.setProperty('--size', .62 + (i * .27 % .65));
    style.setProperty('--light', inward ? .36 : .55 + i % 4 * .09);
    layer.append(petal);
  }
})();





