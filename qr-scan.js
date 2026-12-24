// Quét QR để kết nối lại, dùng chung cho remote.html và dashboard.html.
// Chỉ lấy mã 24 ký tự trong QR, không mở địa chỉ lạ.
(function () {
  const style = document.createElement('style');
  style.textContent = `
.scanBtn{display:inline-flex;align-items:center;justify-content:center;gap:8px}
.scanBtn svg{width:20px;height:20px;flex:none}
#scanner{width:min(94vw,420px);max-height:94vh;overflow:auto;border:0;border-radius:22px;padding:18px;background:#fff8e8;color:#4c0a12;text-align:center;font:16px/1.45 system-ui}
#scanner::backdrop{background:#1b0106d9}
#scanner h2{margin:0 0 12px;font-size:20px;color:#8c1022}
#scanView{position:relative;aspect-ratio:1;border-radius:16px;overflow:hidden;background:#25030a}
#scanView video{width:100%;height:100%;object-fit:cover;display:block}
#scanView::after{content:"";position:absolute;inset:16%;border:3px solid #ffdf95;border-radius:16px;box-shadow:0 0 0 200px #0005}
#scanInfo{min-height:1.5em;margin:10px 0}
#scanner form{display:flex;gap:8px;margin:0 0 10px}
#scanner input[type=text]{flex:1;min-width:0;width:auto;margin:0;padding:10px 12px;text-align:left;font:600 16px system-ui;border:1px solid #d9b98a;border-radius:12px;background:#fff;color:#4c0a12}
#scanner button,#scanner .photo{display:block;min-height:46px;padding:10px 14px;border:1px solid #d9b98a;border-radius:12px;background:#f1dfc0;color:#4c0a12;font:600 16px system-ui;cursor:pointer}
#scanner .row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#scanner .photo:focus-within{outline:3px solid #8c1022}
#scanner .photo input{position:absolute;opacity:0;width:1px;height:1px}`;
  document.head.append(style);
  const dialog = document.createElement('dialog');
  dialog.id = 'scanner';
  dialog.setAttribute('aria-labelledby','scanTitle');
  dialog.innerHTML = `<h2 id="scanTitle">Quét QR để kết nối lại</h2>
<div id="scanView"><video muted playsinline></video></div>
<p id="scanInfo" role="status"></p>
<form><input type="text" aria-label="Mã kết nối" placeholder="Hoặc nhập mã, dán liên kết" autocomplete="off" spellcheck="false"><button>Kết nối</button></form>
<div class="row"><label class="photo">Chọn ảnh QR<input type="file" accept="image/*"></label><button type="button" id="scanClose" autofocus>Đóng</button></div>`;
  document.body.append(dialog);
  const video = dialog.querySelector('video'), info = dialog.querySelector('#scanInfo');
  const text = dialog.querySelector('input[type=text]'), photo = dialog.querySelector('input[type=file]');
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d',{willReadFrequently:true});
  let stream, timer, library;

  function loadLibrary() {
    return library ??= new Promise((resolve,reject)=>{
      const script = document.createElement('script');
      script.src = 'tet-jsqr.js';
      script.onload = resolve;
      script.onerror = () => { library = null; reject(Error('Không tải được bộ đọc QR. Hãy nhập mã bên dưới.')); };
      document.head.append(script);
    });
  }
  function parse(raw) {
    const link = /\/(remote|dashboard)(?:\.html)?(?:\?[^#]*)?#([a-f0-9]{24})$/i.exec(raw.trim());
    if (link) return {page:link[1].toLowerCase()+'.html',key:link[2].toLowerCase()};
    const key = raw.replace(/\s/g,'').toLowerCase();
    return /^[a-f0-9]{24}$/.test(key) ? {page:document.body.dataset.page,key} : null;
  }
  function use(raw) {
    const target = parse(raw);
    if (!target) return false;
    navigator.vibrate?.(80);
    dialog.close();
    leave('');
    // QR điện thoại và QR bảng điều khiển là hai trang khác nhau.
    if (target.page === document.body.dataset.page) connect(target.key);
    else location.href = target.page+'#'+target.key;
    return true;
  }
  function decode(image, width, height, limit) {
    const scale = Math.min(1,limit/Math.max(width,height));
    canvas.width = Math.round(width*scale);
    canvas.height = Math.round(height*scale);
    pen.drawImage(image,0,0,canvas.width,canvas.height);
    return jsQR(pen.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)?.data;
  }
  function look() {
    if (!stream) return;
    if (video.videoWidth) {
      const found = decode(video,video.videoWidth,video.videoHeight,720);
      if (found && use(found)) return;
      if (found) info.textContent = 'QR này không phải mã kết nối quay thưởng.';
    }
    timer = setTimeout(look,150);
  }
  function stop() {
    clearTimeout(timer);
    stream?.getTracks().forEach(track=>track.stop());
    stream = video.srcObject = null;
  }
  async function open() {
    if (dialog.open) return;
    text.value = photo.value = '';
    info.textContent = 'Đang mở camera…';
    dialog.showModal();
    try {
      await loadLibrary();
      if (!navigator.mediaDevices?.getUserMedia) throw Error('Trình duyệt này không cho mở camera. Hãy chọn ảnh QR hoặc nhập mã.');
      const camera = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1280},height:{ideal:720}}});
      if (!dialog.open || stream) return camera.getTracks().forEach(track=>track.stop());
      stream = video.srcObject = camera;
      await video.play();
      info.textContent = 'Đưa QR trên máy chính vào khung.';
      look();
    } catch(error) {
      if (!dialog.open) return;
      stop();
      info.textContent = error.name === 'NotAllowedError' ? 'Camera đang bị chặn. Hãy cho phép camera, chọn ảnh QR hoặc nhập mã.' :
        error.name === 'NotFoundError' ? 'Không tìm thấy camera. Hãy chọn ảnh QR hoặc nhập mã.' :
        error.constructor === Error ? error.message : 'Không mở được camera. Hãy chọn ảnh QR hoặc nhập mã.';
    }
  }
  dialog.addEventListener('close',stop);
  dialog.querySelector('#scanClose').onclick = () => dialog.close();
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    if (!use(text.value)) info.textContent = 'Mã kết nối gồm 24 ký tự.';
  };
  photo.onchange = async () => {
    const [file] = photo.files;
    if (!file) return;
    try {
      await loadLibrary();
      const image = await createImageBitmap(file);
      const found = decode(image,image.width,image.height,1200);
      if (!found || !use(found)) info.textContent = 'Không thấy mã kết nối trong ảnh này.';
    } catch { info.textContent = 'Không đọc được ảnh này.'; }
    photo.value = '';
  };
  for (const button of document.querySelectorAll('.scanBtn')) {
    button.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM21 14v3M18 21h3v-1M14 21v-1"/></svg>');
    button.onclick = open;
  }
})();
