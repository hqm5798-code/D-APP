'use strict';
const $=id=>document.getElementById(id);
let soundEnabled=true;try{soundEnabled=localStorage.getItem('d-sound')!=='off'}catch{};let notificationsEnabled=false;try{notificationsEnabled=localStorage.getItem('d-notify')==='on'}catch{};let audio=null, noticeTimer=null;const notified=new Set();
let watch=null, poll=null, local=null, remote=null, active=false, demo=false, last=null, epoch=0;
const status=s=>{$('status').textContent=s;if(paired||demo)$('liveAlert').textContent=s;};
function unlockAudio(){if(!soundEnabled)return;try{const C=window.AudioContext||window.webkitAudioContext;if(C){if(!audio)audio=new C();audio.resume().catch(()=>{});}}catch{}}
function ting(m=20){if(!soundEnabled)return;const volume=({1000:.025,500:.035,200:.06,50:.10,20:.16,1:.24})[m]||.16;if(!audio||audio.state!=='running')return;[0,.19].forEach((offset,i)=>{const t=audio.currentTime+offset,o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=i?1318.5:1046.5;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+.28);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.3);});}
function capabilities(){const state=typeof Notification==='undefined'?'không hỗ trợ trong trình duyệt này':({granted:'đã cấp quyền',denied:'bị từ chối',default:'chưa cấp quyền'}[Notification.permission]||'chưa cấp quyền');$('capabilities').textContent='Thông báo hệ thống: '+state+' · Âm thanh: '+(audio?.state==='running'?'sẵn sàng':'chạm bật');}
function refreshNotify(){const granted=typeof Notification!=='undefined'&&Notification.permission==='granted';const on=granted&&notificationsEnabled;$('notifyEnable').setAttribute('aria-pressed',String(on));$('notifyEnable').classList.toggle('on',on);$('notifyLabel').textContent=on?'Bật':'Tắt';$('notifyState').textContent=on?'Thông báo hệ thống đang bật.':(typeof Notification!=='undefined'&&Notification.permission==='denied'?'Quyền bị từ chối. Kiểm tra Cài đặt iPhone → Thông báo → D.':'Tắt thông báo hệ thống. Trên iPhone cần cài D lên màn hình chính trước.');}async function toggleNotify(){if(notificationsEnabled&&typeof Notification!=='undefined'&&Notification.permission==='granted'){notificationsEnabled=false;}else{try{if(typeof Notification!=='undefined'&&Notification.permission==='default')await Notification.requestPermission();}catch{}notificationsEnabled=typeof Notification!=='undefined'&&Notification.permission==='granted';}try{localStorage.setItem('d-notify',notificationsEnabled?'on':'off')}catch{}refreshNotify();capabilities();}function refreshSound(){$('soundEnable').setAttribute('aria-pressed',String(soundEnabled));$('soundEnable').classList.toggle('on',soundEnabled);$('soundLabel').textContent=soundEnabled?'Bật':'Tắt';}async function toggleSound(){soundEnabled=!soundEnabled;try{localStorage.setItem('d-sound',soundEnabled?'on':'off')}catch{}refreshSound();if(soundEnabled){unlockAudio();if(audio)try{await audio.resume()}catch{}}else if(audio)try{await audio.suspend()}catch{}capabilities();}
async function systemNotice(message){if(!notificationsEnabled)return false;if(typeof Notification==='undefined'||Notification.permission!=='granted'||!navigator.serviceWorker)return false;try{const r=await navigator.serviceWorker.getRegistration();if(!r?.active)return false;await r.showNotification('♥ '+message,{tag:'d-distance',silent:true});return true;}catch{return false;}}
function announce(m){ting(m);const message=m+' m';$('noticeText').textContent=message;$('notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{$('notice').hidden=true},4500);systemNotice(message);}
function showMeasure(on){if(!installed()){ $('webOnlyScreen').hidden=false;$('pairScreen').hidden=true;$('measureScreen').hidden=true;return; }$('webOnlyScreen').hidden=true;$('pairScreen').hidden=on;$('measureScreen').hidden=!on;if(!on)$('liveAlert').textContent='';}
const badge=s=>$('badge').textContent=s;
const bars=Array.from(document.querySelectorAll('.wave rect'));function lightBars(d){const levels=d>1000?0:d>500?1:d>200?2:d>50?3:d>20?4:d>1?5:6;const n=Math.round(bars.length*levels/6);bars.forEach((bar,i)=>bar.style.opacity=i<n?'1':'.18');}
const clearDisplay=()=>{lightBars(Infinity);$('distance').textContent='— m';$('accuracy').textContent='Chưa có dữ liệu GPS mới';$('fill').style.width='0%';$('heart').style.opacity='.75';$('heart').style.filter='none';$('heart').classList.remove('beat');last=null};
function render(d,error=0,force=false,cached=false){$('distance').textContent=(d<1?d.toLocaleString('vi-VN',{maximumFractionDigits:1}):Math.round(d).toLocaleString('vi-VN'))+' m';$('accuracy').textContent=demo?'Mô phỏng · không dùng GPS':'Sai số ước tính ± '+Math.ceil(error)+' m';$('fill').style.width='0%';lightBars(d);$('heart').classList.toggle('beat',d<1);$('heart').style.opacity=d<1?'1':'.8';if(cached){$('heart').classList.remove('beat');return;}if(d>1100)notified.clear();const crossed=[1000,500,200,50,20,1].filter(m=>d<=m&&!notified.has(m)&&(last===null||last>m));if(force&&d<1){announce(1);notified.add(1);}else if(force&&[1000,500,200,50,20,1].includes(d)){announce(d);notified.add(d);}else if(crossed.length){crossed.forEach(m=>notified.add(m));announce(Math.min(...crossed));}last=d}
const animals=[['Chuột nhỏ','🐭'],['Trâu nhỏ','🐃'],['Hổ nhỏ','🐯'],['Mèo nhỏ','🐱'],['Rồng nhỏ','🐲'],['Rắn nhỏ','🐍'],['Ngựa nhỏ','🐴'],['Dê nhỏ','🐐'],['Khỉ nhỏ','🐵'],['Gà nhỏ','🐥'],['Cún nhỏ','🐶'],['Heo nhỏ','🐷']];
let animalIndex=-1;try{const saved=localStorage.getItem('d-animal');if(saved!==null)animalIndex=Number(saved)}catch{}if(!Number.isInteger(animalIndex)||animalIndex<0||animalIndex>=animals.length){animalIndex=crypto.getRandomValues(new Uint32Array(1))[0]%animals.length;try{localStorage.setItem('d-animal',String(animalIndex))}catch{}}
const animal=animals[animalIndex];const validName=()=>animal[1]+' '+animal[0];
$('deviceName').textContent=animal[0];$('deviceIcon').textContent=animal[1];
const randomToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');
let sdkPromise=null;
function loadSDK(){if(window.firebase?.auth&&window.firebase?.database)return Promise.resolve();if(sdkPromise)return sdkPromise;const urls=['https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js','https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js','https://www.gstatic.com/firebasejs/10.14.1/firebase-database-compat.js'];sdkPromise=(async()=>{for(const url of urls)await new Promise((resolve,reject)=>{const tag=document.createElement('script');const timeout=setTimeout(()=>{tag.remove();reject(Error('Tải Firebase quá lâu. Kiểm tra Internet rồi thử lại.'));},12000);tag.src=url;tag.onload=()=>{clearTimeout(timeout);resolve()};tag.onerror=()=>{clearTimeout(timeout);reject(Error('Không tải được Firebase.'))};document.head.append(tag);});})().catch(e=>{sdkPromise=null;throw e});return sdkPromise;}
async function backend(){if(db&&uid)return;await loadSDK();const cfg=window.D_FIREBASE_CONFIG;if(!cfg?.apiKey||!cfg?.databaseURL||!cfg?.projectId)throw Error('Chưa cấu hình Firebase.');if(!window.firebase)throw Error('Không tải được Firebase SDK.');if(!firebase.apps.length)firebase.initializeApp(cfg);const auth=firebase.auth();await new Promise((resolve,reject)=>{const unsub=auth.onAuthStateChanged(()=>{unsub();resolve();},reject);});const user=auth.currentUser||(await auth.signInAnonymously()).user;uid=user.uid;db=firebase.database();}
let loadTimer=null,loadSince=0;
function loading(on,message=''){clearInterval(loadTimer);$('loadingBox').hidden=!on;$('create').disabled=on;$('pair').disabled=on;if(on){loadSince=Date.now();$('loadingText').textContent=message;$('loadingSeconds').textContent='0 giây';loadTimer=setInterval(()=>{$('loadingSeconds').textContent=Math.floor((Date.now()-loadSince)/1000)+' giây'},1000);}}
function step(message){$('loadingText').textContent=message;status(message);}
function bounded(p,ms,message){let t;return Promise.race([p,new Promise((_,reject)=>{t=setTimeout(()=>reject(Error(message)),ms)})]).finally(()=>clearTimeout(t));}
function explain(e){const code=e.code||e.message||'Lỗi không xác định';if(/permission.denied/i.test(code))return 'Firebase từ chối quyền hoặc lời mời đã hết hạn/đã dùng. Kiểm tra Rules hoặc tạo mã mới.';if(/operation-not-allowed/i.test(code))return 'Firebase chưa bật Anonymous Authentication.';if(/network/i.test(code))return 'Không kết nối được Internet hoặc Firebase.';return String(code);}
const codeAlphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
function encodeCode(id){let out='';for(let i=0;i<id.length;i+=6){const n=parseInt(id.slice(i,i+6),16);out+=codeAlphabet[n>>>18]+codeAlphabet[(n>>>12)&63]+codeAlphabet[(n>>>6)&63]+codeAlphabet[n&63];}return out;}
function parseInvite(value){const v=value.trim();if(!/^[A-Za-z0-9_-]{32}$/.test(v))return null;let out='';for(let i=0;i<v.length;i+=4){let n=0;for(let k=0;k<4;k++)n=(n<<6)|codeAlphabet.indexOf(v[i+k]);out+=n.toString(16).padStart(6,'0');}return out;}
$('copyCode').onclick=async()=>{if(!inviteText)return;try{await navigator.clipboard.writeText(inviteText);status('Đã sao chép mã. Gửi riêng cho máy kia.');}catch{$('invitePayload').select();status('Sao chép mã đang chọn.');}};
$('shareLink').onclick=async()=>{if(!inviteText)return;if(navigator.share){try{await navigator.share({title:'Lời mời D App',text:inviteText});}catch(e){if(e.name!=='AbortError')$('copyCode').click();}}else $('copyCode').click();};
$('pasteQR').onclick=async()=>{try{$('invitePayload').value=await navigator.clipboard.readText();}catch{$('invitePayload').focus();status('Chạm giữ ô lời mời rồi chọn Dán.');}};
$('range').oninput=()=>{if(demo)render(Number($('range').value))};$('exitDemo').onclick=exitDemo;
$('soundEnable').onclick=toggleSound;refreshSound();$('notifyEnable').onclick=toggleNotify;refreshNotify();window.addEventListener('focus',refreshNotify);
document.querySelectorAll('[data-distance]').forEach(b=>b.onclick=()=>{if(!demo)return;unlockAudio();render(Number(b.dataset.distance),0,true);$('range').value=Number(b.dataset.distance);});
$('testSound').onclick=()=>{unlockAudio();if(audio)audio.resume().then(()=>{if(demo&&soundEnabled)ting(20)}).catch(()=>{});capabilities();};
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});

function installed(){return ['standalone','fullscreen','minimal-ui'].some(mode=>window.matchMedia('(display-mode: '+mode+')').matches)||navigator.standalone===true||window.D_APP_MANUAL===true;}

let db, uid, room, roomId, paired, inviteText = '';
let online = false, joining = false, revoking = false, attempt = 0, serverOffset = 0;
let pairCleanup, presenceCleanup, gpsCleanup, lease, cached, pageLeaving = false;
let ownPresence, peerPresence, presenceWrite = false, gpsWrite = false;
const timestamp = () => firebase.database.ServerValue.TIMESTAMP;
const now = () => Date.now() + serverOffset;
const visible = () => installed() && !document.hidden && !pageLeaving;
const readSaved = key => {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
};
const save = (key, value) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};
let lastSavedDistance, lastSavedAccuracy;
const pairKey = 'd-pair-v18';
const sharingKey = 'd-gps-enabled';
let sharingEnabled = false;
let requestingGPS = false;
const gpsButtons = [$('gpsToggleSetup'), $('gpsToggleMeasure')];
const live = () => db.ref('live18/' + roomId);
const recent = (sample, limit) => sample && Number.isFinite(sample.time) &&
  now() - sample.time < limit && sample.time <= now() + 1000;
const isPresent = p => recent(p, 20000);

function observe(r, callback, error) {
  r.on('value', callback, error);
  return () => r.off('value', callback);
}

function updateDisplay() {
  if (!paired || demo) return;
  $('selfOnline').textContent = 'Bạn: ' + (online && visible() && isPresent(ownPresence) && !revoking ? 'Online' : 'Offline');
  $('peerOnline').textContent = paired.name + ': ' + (online && isPresent(peerPresence) && !revoking ? 'Online' : 'Offline');
  $('gpsState').textContent = active ? 'GPS máy này: ' + (recent(local, 22000) ? 'OK' : 'đang chờ') +
    ' · GPS máy kia: ' + (recent(remote, 22000) ? 'OK' : 'đang chờ') : 'GPS đang tạm dừng';
  if (active && recent(local, 22000) && recent(remote, 22000) &&
      remote.lease === peerPresence?.lease) {
    const rad = x => x * Math.PI / 180;
    const a = Math.sin(rad(remote.lat - local.lat) / 2) ** 2 +
      Math.cos(rad(local.lat)) * Math.cos(rad(remote.lat)) * Math.sin(rad(remote.lon - local.lon) / 2) ** 2;
    const distance = 12742000 * Math.asin(Math.sqrt(Math.min(1, a)));
    const accuracy = local.acc + remote.acc;
    render(distance, accuracy);
    cached = {distance, accuracy};
    if (lastSavedDistance !== distance || lastSavedAccuracy !== accuracy) {
      save(pairKey, {id: roomId, uid, ...paired, cached});
      lastSavedDistance = distance;
      lastSavedAccuracy = accuracy;
    }
    status('');
  } else if (cached) {
    render(cached.distance, cached.accuracy, false, true);
    $('accuracy').textContent = 'Khoảng cách gần nhất · sai số ước tính ± ' + Math.ceil(cached.accuracy) + ' m';
  } else clearDisplay();
}

function stopGPS(clean = true) {
  gpsCleanup?.();
  gpsCleanup = null;
  active = false;
  epoch++;
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  if (poll !== null) clearInterval(poll);
  watch = poll = null;
  local = remote = null;
  gpsWrite = false;
  $('notice').hidden = true;
  clearTimeout(noticeTimer);
  if (clean && roomId && lease && online) live().child(uid + '/gps').remove().catch(() => {});
}

function leaveForeground() {
  stopGPS(false);
  const previous = lease;
  lease = ownPresence = null;
  presenceWrite = false;
  if (previous && online && roomId) live().child(uid).remove().catch(() => {});
}

function changePeer(s) {
  peerPresence = s.val();
  reconcile();
}

function startGPS() {
  if (!navigator.geolocation) {
    status('Thiết bị không hỗ trợ GPS.');
    return;
  }
  active = true;
  const generation = ++epoch;
  status('Đang chờ GPS. Hãy cho phép truy cập vị trí khi điện thoại hỏi.');
  gpsCleanup = observe(live().child(paired.peer + '/gps'), s => {
    if (generation !== epoch) return;
    remote = s.val();
    updateDisplay();
  }, () => {
    if (generation === epoch) stopGPS();
  });
  const options = {enableHighAccuracy:true, maximumAge:0, timeout:12000};
  const success = p => {
    if (generation !== epoch || !visible() || !online || !isPresent(peerPresence) ||
        !isPresent(ownPresence) || Date.now() - p.timestamp > 20000 || gpsWrite) return;
    const point = {lat:p.coords.latitude, lon:p.coords.longitude, acc:p.coords.accuracy,
      time:now(), lease};
    local = point;
    gpsWrite = true;
    live().child(uid + '/gps').set({...point, time:timestamp()}).catch(() => {
      if (generation === epoch) status('Không đồng bộ được GPS. Đang thử lại…');
    }).finally(() => { if (generation === epoch) gpsWrite = false; });
    updateDisplay();
  };
  const error = e => {
    if (generation !== epoch) return;
    if (e.code === 1) {
      sharingEnabled = false;
      stopGPS();
      refreshSharing('Quyền vị trí đang bị chặn. Kiểm tra cài đặt rồi thử lại.');
    } else status('Đang chờ tín hiệu GPS…');
  };
  watch = navigator.geolocation.watchPosition(success, error, options);
  poll = setInterval(() => navigator.geolocation.getCurrentPosition(success, error, options), 8000);
}

function reconcile() {
  if (!paired || demo) return;
  if (!visible() || !online || revoking) {
    if (lease || active) leaveForeground();
    status(revoking ? 'Đang hủy ghép đôi…' : !online ? 'Mất kết nối Firebase. Đang chờ kết nối lại…' : '');
    updateDisplay();
    return;
  }
  if (!sharingEnabled) {
    if (active) stopGPS();
    status('Bật Cho phép chia sẻ vị trí để dùng GPS.');
    updateDisplay();
    return;
  }
  if (isPresent(ownPresence) && isPresent(peerPresence)) {
    if (!active) startGPS();
  } else {
    if (active) stopGPS();
    status('Đã ghép đôi. Đang chờ cả hai máy online…');
  }
  updateDisplay();
}

async function heartbeat() {
  if (!paired || revoking || !visible() || !online || presenceWrite) return;
  const endpoint = live().child(uid);
  const token = lease || randomToken();
  const first = !lease;
  lease = token;
  presenceWrite = true;
  try {
    if (first) await endpoint.onDisconnect().remove();
    if (lease !== token || !visible() || !online || revoking) return;
    await endpoint.child('presence').set({lease:token,time:timestamp()});
    if (lease === token) ownPresence = {lease:token,time:now()};
  } catch (e) {
    if (lease === token) {
      leaveForeground();
      status('Không cập nhật được trạng thái online: ' + explain(e));
    }
  } finally {
    if (lease === token) presenceWrite = false;
  }
  reconcile();
}

let initPromise;
let revocationPending = false;
let inviteTimer;
function connect() {
  if (initPromise) return initPromise;
  initPromise = backend().then(() => {
    observe(db.ref('.info/serverTimeOffset'), s => { serverOffset = s.val() || 0; });
    observe(db.ref('.info/connected'), s => {
      online = s.val() === true;
      reconcile();
      if (online) heartbeat();
    });
    const saved = readSaved(pairKey);
    if (saved?.uid === uid && /^[a-f0-9]{48}$/.test(saved.id)) {
      if (saved.peer && saved.name) {
        paired = {peer:saved.peer, name:saved.name};
        cached = saved.cached;
        revoking = saved.revoking === true;
        $('presence').hidden = false;
        $('breakPair').disabled = revoking;
        showMeasure(true);
        reconcile();
      }
      attachPair(saved.id);
    }
  }).catch(e => { initPromise = null; throw e; });
  return initPromise;
}

function clearPair(message) {
  clearTimeout(inviteTimer);
  leaveForeground();
  pairCleanup?.();
  presenceCleanup?.();
  pairCleanup = presenceCleanup = null;
  room = roomId = paired = cached = peerPresence = null;
  lastSavedDistance = lastSavedAccuracy = undefined;
  inviteText = '';
  revoking = false;
  save(pairKey, null);
  $('invitePayload').value = '';
  $('pasteQR').hidden = false;
  $('pair').hidden = false;
  $('qrCard').hidden = true;
  $('stop').hidden = true;
  $('presence').hidden = true;
  $('breakPair').disabled = false;
  $('lastPeer').textContent = '';
  $('setup').hidden = false;
  loading(false);
  notified.clear();
  clearDisplay();
  showMeasure(false);
  badge('Chưa ghép');
  status(message);
}

function attachPair(id) {
  pairCleanup?.();
  roomId = id;
  const current = db.ref('pairs18/' + id);
  room = current;
  pairCleanup = observe(current, s => {
    if (room !== current) return;
    const data = s.val();
    clearTimeout(inviteTimer);
    if (data?.revoked && revocationPending) return;
    if (!data || data.revoked || data.cancelled) {
      clearPair(data?.revoked ? 'Đã hủy ghép đôi. GPS đã dừng.' : 'Lời mời không còn hiệu lực.');
      return;
    }
    if (!data.guest) {
      const remaining = data.created + 600000 - now();
      if (remaining <= 0) { clearPair('Mã đã hết hạn. Hãy tạo mã mới.'); return; }
      inviteTimer = setTimeout(() => { if (room === current && !paired) clearPair('Mã đã hết hạn. Hãy tạo mã mới.'); }, remaining);
      inviteText = encodeCode(id);
      $('pasteQR').hidden = true;
      $('pair').hidden = true;
      $('invitePayload').value = inviteText;
      $('qrName').textContent = validName();
      $('qrCard').hidden = false;
      $('stop').hidden = false;
      badge('Chờ máy kia');
      status('Đã tạo mã. Đang chờ máy kia tham gia…');
      return;
    }
    const other = data.host === uid ? data.guest : {uid:data.host,name:data.hostName};
    paired = {peer:other.uid, name:other.name};
    save(pairKey, {id, uid, ...paired, cached, revoking});
    $('presence').hidden = false;
    $('qrCard').hidden = true;
    $('stop').hidden = true;
    $('liveAlert').textContent = '';
    loading(false);
    showMeasure(true);
    if (revoking) {
      requestRevocation();
      return;
    }
    presenceCleanup?.();
    presenceCleanup = observe(live().child(paired.peer + '/presence'), changePeer);
    reconcile();
    heartbeat();
  }, e => {
    if (room !== current) return;
    if (paired) {
      leaveForeground();
      status('Không kiểm tra được ghép đôi: ' + explain(e));
    } else clearPair('Không mở được lời mời: ' + explain(e));
  });
}

async function pairAction(create) {
  if (!installed() || joining || room) return;
  if (readSaved(pairKey)?.uid === uid) { status('Đang chờ Firebase hoàn tất yêu cầu trước.'); return; }
  const value = $('invitePayload').value.trim();
  if (!create && value === '5798') { openDemo(); return; }
  const id = create ? randomToken() : parseInvite(value);
  if (!id) { status('Hãy dán đủ 32 ký tự mã kết nối.'); return; }
  joining = true;
  unlockAudio();
  const request = ++attempt;
  loading(true, 'Đang xác thực Firebase…');
  let write;
  try {
    await bounded(connect(), 45000, 'Hết thời gian xác thực Firebase.');
    if (request !== attempt || room || !visible()) return;
    if (!online) {
      const connected = db.ref('.info/connected');
      let unsubscribe;
      try {
        await bounded(new Promise(resolve => {
          unsubscribe = observe(connected, s => { if (s.val()) resolve(); });
        }), 10000, 'Firebase chưa kết nối. Hãy kiểm tra mạng.');
      } finally { unsubscribe?.(); }
    }
    if (request !== attempt || room || !visible()) return;
    const current = db.ref('pairs18/' + id);
    step(create ? 'Đang tạo lời mời…' : 'Đang ghép đôi…');
    if (create) {
      $('pasteQR').hidden = true;
      $('pair').hidden = true;
    }
    write = create
      ? current.set({host:uid,hostName:validName(),created:timestamp()})
      : current.child('guest').set({uid,name:validName()});
    save(pairKey, {id, uid});
    write.then(() => {
      if (!room) attachPair(id);
    }, () => {
      if (!room && readSaved(pairKey)?.id === id) {
        save(pairKey, null);
        $('pasteQR').hidden = false;
        $('pair').hidden = false;
      }
    });
    await bounded(write, 12000, 'Firebase phản hồi chậm. Đang chờ đồng bộ, vui lòng mở lại app khi có mạng.');
  } catch (e) {
    if (request === attempt) {
      status('Kết nối: ' + explain(e));
      badge('Kết nối thất bại');
    }
  } finally {
    if (request === attempt) { joining = false; loading(false); }
  }
}

function requestRevocation() {
  if (!revoking || !online || !room || revocationPending) return;
  const current = room;
  revocationPending = true;
  db.ref().update({['pairs18/' + roomId + '/revoked']:true, ['live18/' + roomId]:null}).then(() => {
    if (room === current) clearPair('Đã hủy ghép đôi. GPS đã dừng.');
  }).catch(e => {
    if (room === current) status('Chưa hủy được ghép đôi: ' + explain(e));
  }).finally(() => { revocationPending = false; });
}

function refreshSharing(message = sharingEnabled
  ? 'Chia sẻ vị trí khi cả hai thiết bị đã ghép cùng mở D.'
  : 'Vị trí đang tắt.') {
  for (const button of gpsButtons) {
    button.disabled = requestingGPS;
    button.setAttribute('aria-pressed', String(sharingEnabled));
    button.classList.toggle('on', sharingEnabled);
    button.querySelector('.gps-label').textContent = sharingEnabled ? 'Bật' : 'Tắt';
  }
  $('gpsFeedbackSetup').textContent = message;
  $('gpsFeedbackMeasure').textContent = message;
}

async function restoreSharing() {
  if (!readSaved(sharingKey) || sharingEnabled || requestingGPS) return;
  try {
    const permission = await navigator.permissions?.query({name:'geolocation'});
    if (!readSaved(sharingKey) || requestingGPS || sharingEnabled) return;
    sharingEnabled = permission?.state === 'granted';
  } catch {
    // Older browsers may not expose the stored permission state.
  }
  if (requestingGPS || !readSaved(sharingKey)) return;
  refreshSharing(sharingEnabled ? undefined : 'Bật công tắc để kiểm tra quyền vị trí trên thiết bị.');
  reconcile();
}

function toggleSharing() {
  if (!visible() || demo || requestingGPS) return;
  if (sharingEnabled) {
    sharingEnabled = false;
    save(sharingKey, false);
    stopGPS();
    refreshSharing();
    reconcile();
    return;
  }
  if (!navigator.geolocation) {
    refreshSharing('Thiết bị không hỗ trợ GPS.');
    return;
  }
  requestingGPS = true;
  refreshSharing('Đang kiểm tra quyền vị trí…');
  navigator.geolocation.getCurrentPosition(() => {
    requestingGPS = false;
    sharingEnabled = true;
    save(sharingKey, true);
    refreshSharing();
    reconcile();
  }, error => {
    requestingGPS = false;
    refreshSharing(error.code === 1
      ? 'Quyền vị trí đang bị chặn. Hãy kiểm tra quyền vị trí trong cài đặt.'
      : 'Chưa lấy được vị trí. Hãy bật dịch vụ định vị và thử lại.');
  }, {maximumAge:0, timeout:12000});
}

for (const button of gpsButtons) button.onclick = toggleSharing;
refreshSharing();
$('create').onclick = () => pairAction(true);
$('pair').onclick = () => pairAction(false);
$('cancelLoading').onclick = () => {
  if (readSaved(pairKey) && !room) {
    status('Yêu cầu đã gửi Firebase. Đang chờ kết quả.');
    return;
  }
  attempt++;
  joining = false;
  loading(false);
  status('Đã hủy kết nối.');
};
$('stop').onclick = () => {
  if (!room || paired) return;
  room.child('cancelled').set(true).catch(e => status('Chưa hủy được mã: ' + explain(e)));
};
$('breakPair').onclick = () => {
  if (demo) { exitDemo(); return; }
  if (!paired || revoking || !confirm('Hủy ghép đôi và thu hồi quyền chia sẻ GPS trên cả hai máy?')) return;
  revoking = true;
  cached = null;
  save(pairKey, {id:roomId, uid, ...paired, revoking:true});
  $('breakPair').disabled = true;
  reconcile();
  requestRevocation();
};
function exitDemo() {
  demo = false;
  $('demoBox').hidden = true;
  $('notice').hidden = true;
  clearTimeout(noticeTimer);
  notified.clear();
  clearDisplay();
  showMeasure(Boolean(paired));
}
function openDemo() {
  demo = true;
  unlockAudio();
  notified.clear();
  last = null;
  showMeasure(true);
  $('demoBox').hidden = false;
  $('presence').hidden = true;
  $('range').value = 1200;
  render(1200);
  capabilities();
}
function syncEntryMode() {
  showMeasure(Boolean(paired || demo));
  if (!visible()) { leaveForeground(); return; }
  connect().catch(e => status('Không kết nối được Firebase: ' + explain(e)));
  restoreSharing();
  reconcile();
  heartbeat();
}
$('openAppFallback').onclick = () => { window.D_APP_MANUAL = true; syncEntryMode(); };
document.addEventListener('visibilitychange', syncEntryMode);
window.addEventListener('pagehide', () => { pageLeaving = true; leaveForeground(); });
window.addEventListener('pageshow', () => { pageLeaving = false; syncEntryMode(); });
window.addEventListener('focus', syncEntryMode);
window.addEventListener('appinstalled', syncEntryMode);
window.addEventListener('online', syncEntryMode);
document.addEventListener('pointerdown', unlockAudio, {passive:true});
setInterval(reconcile, 1000);
setInterval(() => { heartbeat(); requestRevocation(); }, 5000);
syncEntryMode();
lightBars(Infinity);
