// Tổng kết dùng bản sao đã sắp xếp, giữ nguyên thứ tự lưu kết quả quay.
// Giải đặc biệt là 1. Quá sáu giải thì lặp lại bảng màu.
const prizeTone = prizeId => 'tone' + ((prizeId - 1) % 6 + 1);
let finaleTimer, finalePage = 0, finalePaused = false, finaleWinners = [];

function prizeShowcase(prize, tone) {
  const card = document.createElement('article');
  card.className = 'showcase ' + tone;
  card.innerHTML = `<h3>${escapeText(prize.name)}</h3>
    <div class="giftImage"><span aria-hidden="true">✦</span></div>
    <strong>${escapeText(prize.detail)}</strong>
    <small>${prize.count} phần thưởng</small>`;
  if (prize.img) {
    const img = new Image();
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => card.querySelector('.giftImage').replaceChildren(img);
    img.src = prize.img;
  }
  return card;
}

function renderFinalePage(page) {
  clearTimeout(finaleTimer);
  const grid = el('threeColumnGrid');
  const capacity = grid.clientWidth < 620 ? 6 : 12;
  const pages = Math.ceil(finaleWinners.length / capacity);
  finalePage = (page + pages) % pages;
  const start = finalePage * capacity;
  const slice = finaleWinners.slice(start, start + capacity);
  const columns = Math.min(slice.length, grid.clientWidth < 620 ? 2 :
    slice.length === 4 ? 2 : slice.length > 9 ? 4 : 3);
  grid.style.setProperty('--cols', columns);
  grid.style.setProperty('--lines', Math.ceil(slice.length / columns));
  grid.classList.toggle('fewCards', slice.length <= 3);
  grid.innerHTML = slice.map((w, i) => `
    <article class="honorCard ${prizeTone(w.prize)}" style="--delay:${i * 175}ms">
      <div class="honorFace">
<span class="honorPrize">${escapeText(CONFIG_GIAI_THUONG[w.prize].name)}</span>
        <strong>${escapeText(w.name)}</strong>
        <span class="honorCode">${escapeText(w.code)}</span>
      </div>
    </article>`).join('');
  // Giữ đủ họ tên khi cỡ chữ trình chiếu lớn.
  for (const face of grid.querySelectorAll('.honorFace')) {
    for (let n = 0; n < 10 && face.clientWidth && (face.scrollHeight > face.clientHeight || face.scrollWidth > face.clientWidth); n++) {
      for (const part of face.children) part.style.fontSize = parseFloat(getComputedStyle(part).fontSize) * .91 + 'px';
    }
  }
  el('pageInfo').textContent = (finalePage + 1) + ' / ' + pages;
  el('finalePages').hidden = pages === 1;
  el('pauseFinale').textContent = finalePaused ? 'Tự chuyển' : 'Tạm dừng';
  if (pages > 1 && !finalePaused) finaleTimer = setTimeout(() => renderFinalePage(finalePage + 1), 11000);
}
el('prevFinale').onclick = () => renderFinalePage(finalePage - 1);
el('nextFinale').onclick = () => renderFinalePage(finalePage + 1);
el('pauseFinale').onclick = () => {
  finalePaused = !finalePaused;
  el('pauseFinale').textContent = finalePaused ? 'Tự chuyển' : 'Tạm dừng';
  clearTimeout(finaleTimer);
  if (!finalePaused) finaleTimer = setTimeout(() => renderFinalePage(finalePage + 1), 11000);
};
let finaleResize;
window.addEventListener('resize', () => {
  clearTimeout(finaleResize);
  finaleResize = setTimeout(() => {
    if (document.body.classList.contains('finale')) renderFinalePage(finalePage);
  }, 180);
});

function showSummaryModal() {
  if (!allWinners.length) return;
  const wasOpen = document.body.classList.contains('finale');
  document.body.classList.add('finale');
  el('finalScreen').classList.add('active');
  el('finalBtn').dataset.final = 'true';
  el('finalTitleText').textContent = 'DANH SÁCH TRÚNG GIẢI';
  el('winnerTotal').textContent = allWinners.length + ' người trúng giải';
  finaleWinners = [...allWinners].sort((a, b) => a.prize - b.prize);
  const sides = [el('allPrizesList'), el('rightPrizes')];
  sides.forEach(side => side.replaceChildren());
  const awards = [...KICH_BAN_QUAY].reverse();
  const split = Math.ceil(awards.length / 2);
  for (const side of sides) side.style.setProperty('--gift-side', split === 1 ? '24vh' : split === 2 ? '17vh' : '10vh');
  awards.forEach(({ prizeId }, i) => {
    const side = sides[i < split ? 0 : 1];
    side.append(prizeShowcase(CONFIG_GIAI_THUONG[prizeId], prizeTone(prizeId)));
  });
  if (awards.length === 1) {
    const card = sides[0].firstElementChild;
    const details = document.createElement('article');
    details.className = 'showcase';
    details.append(card.querySelector('strong'), card.querySelector('small'));
    sides[1].append(details);
  }
  if (!wasOpen) {
    el('audioSpin').pause();
    el('audioWin').pause();
    const audio = el('audioFinal');
    audio.currentTime = 0;
    audio.play().catch(() => { });
    finalePaused = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finalePaused) launchCelebrationFireworks(3500);
  }
  renderFinalePage(wasOpen ? finalePage : 0);
}

function closeFinale() {
  clearTimeout(finaleTimer);
  document.body.classList.remove('finale');
  el('finalScreen').classList.remove('active');
  el('audioFinal').pause();
  stopCurrentFireworks();
  el('threeColumnGrid').replaceChildren();
  renderHistory();
  if (currentBatchIndex < KICH_BAN_QUAY.length) updateUIForNextBatch();
  else setDrawState(DrawState.IDLE, 'TỔNG KẾT');
}

