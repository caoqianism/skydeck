const DEMO = station.mode === 'demo';
const { latitude: HOME_LAT, longitude: HOME_LON, elevation: HOME_ALT_M } = station;
const cardsKey = DEMO ? 'skydeck.demo.cards' : 'skydeck.' + station.mode + '.cards';
function safePhoto(url) {
  return !DEMO && typeof url === 'string' && /^\/radar\/api\/imgproxy\?[^"<>']+$/.test(url) ? url : '';
}
function readCards() {
  try {
    const cards = JSON.parse(localStorage.getItem(cardsKey) || '{}', safeField);
    for (const card of Object.values(cards)) card.photo = safePhoto(card.photo);
    return cards;
  } catch {
    return {};
  }
}
function safeField(key, value) {
  if (typeof value !== 'string') return value;
  if (key === 'url' || key === 'photo') return safePhoto(value);
  return value.replace(/[<>"'&]/g, '');
}
async function request(path, options) {
  if (path === '/radar/world_land.json' && !CUSTOM)
    return { ok: true, json: async () => ({ rings: landRings }) };
  if (DEMO) return { ok: true, json: async () => demoData(path) };
  if (RECEIVER) {
    if (path.startsWith('/radar/api/live?')) path = '/radar/api/live';
    else return { ok: true, json: async () => receiverExtra(path) };
  }
  const response = await fetch(path, { signal: AbortSignal.timeout?.(15000), ...options });
  if (!response.ok) throw Error('Feed unavailable');
  return { ok: true, json: async () => JSON.parse(await response.text(), safeField) };
}

if (!CUSTOM) {
  document.getElementById('atc-txt').hidden = true;
  document
    .querySelectorAll('#config [onclick^="toggleChannel"]')
    .forEach((button) => (button.disabled = true));
}

const YIW_LAT = 29.3447,
  YIW_LON = 120.0322;
const OVERHEAD_KM = 5.0;

// Weather-adaptive visual range: Clear=16km, Cloudy/Overcast=10km, Fog/Rain=8km
const WIN_AZ_MIN = station.bearing - station.width / 2,
  WIN_AZ_MAX = station.bearing + station.width / 2,
  WIN_EL_MIN = 12,
  WIN_EL_MAX = 46;
function getWinMaxKm() {
  const c = state.wx ? state.wx.code : 2;
  if (c === 0) return 16.0;
  if (c <= 3) return 10.0;
  return 8.0;
}
const DIRS_CN = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];

const state = {
  rangeKm: 45,
  ac: [],
  trails: {},
  wx: null,
  selectedId: null,
  manualLockUntil: 0,
  lastFetchTs: 0,
  adminCounties: [],
  rainOn: false,
  rainMeta: null,
  rainTiles: {},
  ttsOn: false,
  ambOn: false,
  speaking: false,
  spokenIds: {},
  force3D: false,
  photoKey: '',
  photoReady: false,
  photoCache: {},
  splitFlapOn: false,
  lastSfSnap: {},
  stations: [],
  liveChannel: null,
  livePlaying: false,
  histOn: false,
  histTrails: [],
  histSummary: null,
  nightAmber: false,
  wakeLock: null,
  worldOpen: false,
  worldData: null,
  worldRings: [],
  detailAc: null,
  airframeCache: {},
  cardFilter: 'ALL',
  cardMode: 'GROUP',
  cardDrillType: null,
  cardPage: 1,
  idleOn: false,
  lastActTs: performance.now(),
  lastListSig: '',

  batPct: null,
  batChg: false,
  ridOn: true,
  ridStatus: 'WAIT',
  ridBle5: false,
  ridPackets: 0,
  drones: [],
  droneLogCount: 0,
  lastDroneReportTs: {},
  spokenDrones: {},
  mutedAlertKeys: {},
  dismissedStormKeys: {},
  lastBeepTs: 0,
  activeAlertKey: '',
  stormMode: null,
  stormSig: '',
  echoTimes: {},
  yokeRidOnline: false,
  stormSparks: Array.from({ length: 120 }, () => [Math.random(), Math.random(), Math.random()]),
  cards: readCards(),
};

const canvas = document.getElementById('radar');
const ctx = canvas.getContext('2d');
const c3d = document.getElementById('ac-3d');
const ctx3 = c3d.getContext('2d');
const vuC = document.getElementById('vu');
const vuCtx = vuC.getContext('2d');
const towerAudio = document.getElementById('tower-audio');
const vhhhAudio = document.getElementById('vhhh-audio');
vhhhAudio.volume = 0.85;
let CW = 600,
  CH = 500,
  W3 = 400,
  H3 = 215;

const cities = {
  YIW: 'Yiwu',
  HGH: 'Hangzhou',
  PVG: 'Shanghai',
  SHA: 'Shanghai',
  NGB: 'Ningbo',
  WNZ: 'Wenzhou',
  HSN: 'Zhoushan',
  HYN: 'Taizhou',
  JUZ: 'Quzhou',
  PEK: 'Beijing',
  PKX: 'Beijing',
  CAN: 'Guangzhou',
  SZX: 'Shenzhen',
  ZUH: 'Zhuhai',
  SWA: 'Jieyang',
  CTU: 'Chengdu',
  TFU: 'Chengdu',
  CKG: 'Chongqing',
  XIY: "Xi'an",
  WUH: 'Wuhan',
  CSX: 'Changsha',
  NKG: 'Nanjing',
  WUX: 'Wuxi',
  CZX: 'Changzhou',
  NTG: 'Nantong',
  YTY: 'Yangzhou',
  HFE: 'Hefei',
  FOC: 'Fuzhou',
  XMN: 'Xiamen',
  JJN: 'Quanzhou',
  TAO: 'Qingdao',
  TNA: 'Jinan',
  YNT: 'Yantai',
  DLC: 'Dalian',
  SHE: 'Shenyang',
  HRB: 'Harbin',
  CGQ: 'Changchun',
  TSN: 'Tianjin',
  SJW: 'Shijiazhuang',
  TYN: 'Taiyuan',
  CGO: 'Zhengzhou',
  HET: 'Hohhot',
  INC: 'Yinchuan',
  LHW: 'Lanzhou',
  XNN: 'Xining',
  URC: 'Urumqi',
  KMG: 'Kunming',
  LJG: 'Lijiang',
  KWE: 'Guiyang',
  NNG: 'Nanning',
  KWL: 'Guilin',
  HAK: 'Haikou',
  SYX: 'Sanya',
  KHN: 'Nanchang',
  HKG: 'Hong Kong',
  MFM: 'Macau',
  TPE: 'Taipei',
  TSA: 'Taipei',
  KHH: 'Kaohsiung',
  ICN: 'Seoul',
  GMP: 'Seoul',
  PUS: 'Busan',
  CJU: 'Jeju',
  NRT: 'Tokyo',
  HND: 'Tokyo',
  KIX: 'Osaka',
  NGO: 'Nagoya',
  FUK: 'Fukuoka',
  CTS: 'Sapporo',
  OKA: 'Okinawa',
  SIN: 'Singapore',
  BKK: 'Bangkok',
  DMK: 'Bangkok',
  HKT: 'Phuket',
  CNX: 'Chiang Mai',
  KUL: 'Kuala Lumpur',
  PEN: 'Penang',
  BKI: 'Kota Kinabalu',
  JHB: 'Johor Bahru',
  MNL: 'Manila',
  CEB: 'Cebu',
  SGN: 'Ho Chi Minh',
  HAN: 'Hanoi',
  DAD: 'Da Nang',
  PNH: 'Phnom Penh',
  REP: 'Siem Reap',
  CGK: 'Jakarta',
  DPS: 'Bali',
  VTE: 'Vientiane',
  RGN: 'Yangon',
  DXB: 'Dubai',
  DOH: 'Doha',
  AUH: 'Abu Dhabi',
  IST: 'Istanbul',
  LHR: 'London',
  CDG: 'Paris',
  FRA: 'Frankfurt',
  AMS: 'Amsterdam',
  MAD: 'Madrid',
  FCO: 'Rome',
  MXP: 'Milan',
  SVO: 'Moscow',
  SYD: 'Sydney',
  MEL: 'Melbourne',
  AKL: 'Auckland',
  LAX: 'Los Angeles',
  SFO: 'San Francisco',
  JFK: 'New York',
  ORD: 'Chicago',
  SEA: 'Seattle',
  YVR: 'Vancouver',
  YYZ: 'Toronto',
  ACX: 'Xingyi',
  HUZ: 'Huizhou',
  KOW: 'Ganzhou',
  HIA: 'Huai’an',
  LUM: 'Mangshi',
  PQC: 'Phu Quoc',
  SHS: 'Jingzhou',
  LYG: 'Lianyungang',
  LXA: 'Lhasa',
  BAV: 'Baotou',
  WEH: 'Weihai',
  JGS: 'Jinggangshan',
  ZHA: 'Zhanjiang',
  YBP: 'Yibin',
  XUZ: 'Xuzhou',
  WMT: 'Maotai',
  XFN: 'Xiangyang',
  LYA: 'Luoyang',
  DYG: 'Zhangjiajie',
  WHA: 'Wuhu',
  MDG: 'Mudanjiang',
  JHG: 'Xishuangbanna',
  DLU: 'Dali',
  BHY: 'Beihai',
  YCU: 'Yuncheng',
  YIH: 'Yichang',
};
const airlines = {
  CCA: 'Air China',
  CES: 'China Eastern',
  CSN: 'China Southern',
  CHH: 'Hainan Airlines',
  CSC: 'Sichuan Airlines',
  CXA: 'XiamenAir',
  CSZ: 'Shenzhen Airlines',
  CSH: 'Shanghai Airlines',
  CQH: 'Spring Airlines',
  DKH: 'Juneyao Air',
  CDC: 'Loong Air',
  CBJ: 'Beijing Capital Airlines',
  CDG: 'Shandong Airlines',
  CUA: 'China United Airlines',
  UEA: 'Chengdu Airlines',
  SFH: 'SF Airlines',
  CSS: 'SF Airlines',
  YZR: 'Suparna Airlines',
  CPA: 'Cathay Pacific',
  HKE: 'HK Express',
  AXM: 'AirAsia',
  SIA: 'Singapore Airlines',
  KAL: 'Korean Air',
  ANA: 'All Nippon Airways',
  JAL: 'Japan Airlines',
  EPA: 'Donghai Airlines',
  RLH: 'Ruili Airlines',
  OKA: 'Okay Airways',
  JJA: 'Jeju Air',
  CJX: 'Jiangxi Air',
  KNA: 'Kunming Airlines',
  TBA: 'Tibet Airlines',
  GCR: 'Tianjin Airlines',
  LKE: 'Lucky Air',
  JOY: 'Joy Air',
  CQN: 'Chongqing Airlines',
  QDA: 'Qingdao Airlines',
  GBA: 'Greater Bay Airlines',
  JYH: '9 Air',
  CYZ: 'China Postal',
  CKK: 'China Cargo',
  CLX: 'Cargolux',
  FDX: 'FedEx',
  UPS: 'UPS',
  AAR: 'Asiana Airlines',
  TWB: 'T’way Air',
  THA: 'Thai Airways',
  UAE: 'Emirates',
  QTR: 'Qatar Airways',
  AMU: 'Air Macau',
  CRK: 'Hong Kong Airlines',
  EVA: 'EVA Air',
  CAL: 'China Airlines',
  APJ: 'Peach',
  VJC: 'VietJet Air',
  HVN: 'Vietnam Airlines',
  MAS: 'Malaysia Airlines',
  TGW: 'Scoot',
  XAX: 'AirAsia X',
  AIQ: 'Thai AirAsia',
  JJP: 'Jetstar Japan',
};
const translations = {
  义乌: 'Yiwu',
  杭州: 'Hangzhou',
  浦东: 'Shanghai',
  虹桥: 'Shanghai',
  宁波: 'Ningbo',
  温州: 'Wenzhou',
  舟山: 'Zhoushan',
  台州: 'Taizhou',
  衢州: 'Quzhou',
  首都: 'Beijing',
  大兴: 'Beijing',
  广州: 'Guangzhou',
  深圳: 'Shenzhen',
  珠海: 'Zhuhai',
  揭阳: 'Jieyang',
  双流: 'Chengdu',
  天府: 'Chengdu',
  重庆: 'Chongqing',
  西安: "Xi'an",
  武汉: 'Wuhan',
  长沙: 'Changsha',
  南京: 'Nanjing',
  无锡: 'Wuxi',
  常州: 'Changzhou',
  南通: 'Nantong',
  扬州: 'Yangzhou',
  合肥: 'Hefei',
  福州: 'Fuzhou',
  厦门: 'Xiamen',
  泉州: 'Quanzhou',
  青岛: 'Qingdao',
  济南: 'Jinan',
  烟台: 'Yantai',
  大连: 'Dalian',
  沈阳: 'Shenyang',
  哈尔滨: 'Harbin',
  长春: 'Changchun',
  天津: 'Tianjin',
  石家庄: 'Shijiazhuang',
  太原: 'Taiyuan',
  郑州: 'Zhengzhou',
  呼和浩特: 'Hohhot',
  银川: 'Yinchuan',
  兰州: 'Lanzhou',
  西宁: 'Xining',
  乌鲁木齐: 'Urumqi',
  昆明: 'Kunming',
  丽江: 'Lijiang',
  贵阳: 'Guiyang',
  南宁: 'Nanning',
  桂林: 'Guilin',
  海口: 'Haikou',
  三亚: 'Sanya',
  南昌: 'Nanchang',
  香港: 'Hong Kong',
  澳门: 'Macau',
  台北: 'Taipei',
  松山: 'Taipei',
  高雄: 'Kaohsiung',
  仁川: 'Seoul',
  金浦: 'Seoul',
  釜山: 'Busan',
  济州: 'Jeju',
  成田: 'Tokyo',
  羽田: 'Tokyo',
  关西: 'Osaka',
  名古屋: 'Nagoya',
  福冈: 'Fukuoka',
  札幌: 'Sapporo',
  冲绳: 'Okinawa',
  新加坡: 'Singapore',
  曼谷: 'Bangkok',
  廊曼: 'Bangkok',
  普吉: 'Phuket',
  清迈: 'Chiang Mai',
  吉隆坡: 'Kuala Lumpur',
  槟城: 'Penang',
  亚庇: 'Kota Kinabalu',
  新山: 'Johor Bahru',
  马尼拉: 'Manila',
  宿务: 'Cebu',
  胡志明: 'Ho Chi Minh',
  河内: 'Hanoi',
  岘港: 'Da Nang',
  金边: 'Phnom Penh',
  暹粒: 'Siem Reap',
  雅加达: 'Jakarta',
  巴厘岛: 'Bali',
  万象: 'Vientiane',
  仰光: 'Yangon',
  迪拜: 'Dubai',
  多哈: 'Doha',
  阿布扎比: 'Abu Dhabi',
  伊斯坦布尔: 'Istanbul',
  伦敦: 'London',
  巴黎: 'Paris',
  法兰克福: 'Frankfurt',
  阿姆斯特丹: 'Amsterdam',
  马德里: 'Madrid',
  罗马: 'Rome',
  米兰: 'Milan',
  莫斯科: 'Moscow',
  悉尼: 'Sydney',
  墨尔本: 'Melbourne',
  奥克兰: 'Auckland',
  洛杉矶: 'Los Angeles',
  旧金山: 'San Francisco',
  纽约: 'New York',
  芝加哥: 'Chicago',
  西雅图: 'Seattle',
  温哥华: 'Vancouver',
  多伦多: 'Toronto',
  中国国航: 'Air China',
  东方航空: 'China Eastern',
  南方航空: 'China Southern',
  海南航空: 'Hainan Airlines',
  四川航空: 'Sichuan Airlines',
  厦门航空: 'XiamenAir',
  深圳航空: 'Shenzhen Airlines',
  上海航空: 'Shanghai Airlines',
  春秋航空: 'Spring Airlines',
  吉祥航空: 'Juneyao Air',
  长龙航空: 'Loong Air',
  首都航空: 'BJV',
  山东航空: 'Shandong Airlines',
  中国联航: 'China United Airlines',
  成都航空: 'Chengdu Airlines',
  天津航空: 'Tianjin Airlines',
  华夏航空: 'HXA',
  祥鹏航空: 'Lucky Air',
  国泰航空: 'Cathay Pacific',
  香港快运: 'HK Express',
  香港航空: 'Hong Kong Airlines',
  澳门航空: 'Air Macau',
  长荣航空: 'EVA Air',
  中华航空: 'China Airlines',
  大韩航空: 'Korean Air',
  韩亚航空: 'Asiana Airlines',
  全日空: 'All Nippon Airways',
  日本航空: 'Japan Airlines',
  新加坡航空: 'Singapore Airlines',
  泰国航空: 'Thai Airways',
  阿联酋航空: 'Emirates',
  卡塔尔航空: 'Qatar Airways',
  顺丰航空: 'SF Airlines',
  金鹏航空: 'Suparna Airlines',
  邮政航空: 'China Postal',
  亚洲航空: 'AirAsia',
  亚航长途: 'AirAsia X',
  泰国亚航: 'Thai AirAsia',
  宿务太平洋: 'CEB',
  越捷航空: 'VietJet Air',
  越南航空: 'Vietnam Airlines',
  马来西亚航空: 'Malaysia Airlines',
  酷航: 'Scoot',
  捷星日本: 'Jetstar Japan',
  乐桃航空: 'Peach',
  德威航空: 'T’way Air',
  真航空: 'JNA',
  重庆航空: 'Chongqing Airlines',
  大湾区航空: 'Greater Bay Airlines',
  昆明航空: 'Kunming Airlines',
  西藏航空: 'Tibet Airlines',
  多彩贵州: 'CGZ',
  中国: 'China',
  中国大陆: 'China',
  美国: 'USA',
  日本: 'Japan',
  韩国: 'South Korea',
  印度: 'India',
  泰国: 'Thailand',
  中国香港: 'Hong Kong',
  中国台湾: 'Taiwan',
  英国: 'UK',
  俄罗斯: 'Russia',
  德国: 'Germany',
  澳大利亚: 'Australia',
};
const $ = (id) => document.getElementById(id);
const put = (id, value) => {
  if ($(id).textContent !== String(value)) $(id).textContent = value;
};
const pointNames = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const clean = (s) => String(s ?? '').replace(/[<>"'&]/g, '');
const en = (s) =>
  clean(s)
    .replace(/[\u3400-\u9fff]+/g, (m) => translations[m] || '')
    .trim();
const dayStamp = new Intl.DateTimeFormat('en-CA', {
  timeZone: station.zone,
  month: 'short',
  day: 'numeric',
});
const yiwu = new Intl.DateTimeFormat('en-GB', {
  timeZone: station.zone,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function englishFlight(a) {
  for (const k in a) if (typeof a[k] === 'string') a[k] = clean(a[k]);
  a.cnRoute = a.rt;
  a.cnAirline = a.al;
  a.al = airlines[a.icao] || en(a.al) || a.icao;
  a.rt = a.org || a.dst ? (a.org || '---') + ' → ' + (a.dst || '---') : '';
  a.org_cn = DEMO && a.org === station.code ? clean(station.name) : cities[a.org] || a.org || '';
  a.dst_cn = DEMO && a.dst === station.code ? clean(station.name) : cities[a.dst] || a.dst || '';
  a.typ_full = en(a.typ_full);
  a.country = en(a.country);
  return a;
}
Object.assign(airlines, {
  FZA: 'Fuzhou Airlines',
  HKE: 'HK Express',
  GXA: 'GX Airlines',
  CDC: 'Loong Air',
  DKH: 'Juneyao Air',
  CQH: 'Spring Airlines',
});
Object.assign(cities, {
  TEN: 'Tongren',
  KWE: 'Guiyang',
  DLU: 'Dali',
  KHG: 'Kashgar',
  DIG: 'Shangri-La',
  DQA: 'Daqing',
  HYN: 'Taizhou',
  ENH: 'Enshi',
  WUS: 'Wuyishan',
  XNN: 'Xining',
  YNT: 'Yantai',
});
const icons = {
  plane:
    '<path fill="currentColor" d="M0 7h5l4 4h9L8 0h5l15 11h11q11 3 0 6H28L13 28H8l10-11H9l-4 4H0l4-7z"/>',
  log: '<path d="M5 4h16v17H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm-1 14h16M8 7h9M8 11h9"/>',
  sat: '<g transform="rotate(-45 12 12)" fill="currentColor"><path d="M9 7h6v10H9zM1 6h5v12H1zm17 0h5v12h-5zM9 19q3 5 6 0"/><path d="M5 12h14M12 19v4"/></g>',
  speaker:
    '<path fill="currentColor" d="M2 9h4l5-5v16l-5-5H2Z"/><path d="M15 7Q20 12 15 17M18 4Q26 12 18 20"/>',
  board: '<rect x="1" y="4" width="22" height="16" rx="2"/><path d="M2 10h20M2 15h20M8 5v15m8-15v15"/>',
  cards: '<path d="M8 3h8v5H8zM6 5H3v16h18V5h-4M7 12h10M7 16h10"/>',
  routes: '<circle cx="4" cy="19" r="3"/><circle cx="20" cy="5" r="3"/><path d="M6 17C10 4 13 20 18 7"/>',
  report: '<path d="M3 3v18h19M8 16v-4m5 4V6m5 10V9" stroke-width="2.8"/>',
  trails:
    '<path d="M1 19l9-5" stroke-dasharray="1 3"/><path fill="currentColor" d="M10 10l5 1-3-7 2 1 4 5 5-1-4 4-1 7-2 1v-7l-5 1z"/>',
  wx: '<path d="M3 5l2 2m3-5v3m5-1-2 2M2 11h3M6 14a4 4 0 1 1 7-4"/><path fill="currentColor" d="M8 19a3 3 0 0 1 0-6q4-9 10 0 7 3 2 6Z"/>',
};
for (const node of document.querySelectorAll('[data-i]')) {
  const k = node.dataset.i;
  node.innerHTML =
    '<svg viewBox="0 0 ' +
    (k === 'plane' ? '46 28' : '24 24') +
    '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round">' +
    icons[k] +
    '</svg>';
}
let autoDim = true,
  artMode = 'art',
  prevArt = '',
  mute = false,
  readyCards = false;
function prefs() {
  $('demo-note').hidden = CUSTOM;
  if (RECEIVER)
    put(
      'demo-note',
      'ADS-B · Receiver positions only. Photos, weather, orbital passes, RID and radio require a full live server.',
    );
  $('config').showModal();
}
function dimSwitch() {
  autoDim = !autoDim;
  $('dim').classList.toggle('on-g', autoDim);
}
$('dim').classList.add('on-g');
function volume() {
  return mute ? 0 : Number($('gain').value) / 100;
}
function tune() {
  const vol = volume();
  towerAudio.volume = vol;
  vhhhAudio.volume = vol * (state.speaking ? 0.2 : 1);
  $('soundKey').classList.toggle('off', !vol);
  $('gain').style.setProperty('--vol', vol * 100 + '%');
  $('voice').classList.toggle('on-g', state.ttsOn);
  $('hk').classList.toggle('on-g', state.liveChannel === 'vhhh');
  put(
    'tune',
    { krcu: 'KRCU 90.9', kezs: 'K103 102.9', kzim: 'KZIM 960', vhhh: 'VHHH ATC' }[state.liveChannel] || CUSTOM
      ? '118.45 MHz'
      : 'LOCAL VOICE',
  );
}
function silence() {
  mute = !mute;
  if (!mute && !+$('gain').value) $('gain').value = 65;
  tune();
}
$('gain').oninput = () => {
  mute = false;
  tune();
};
document.querySelectorAll('dialog').forEach(
  (d) =>
    (d.onclick = (e) => {
      if (e.target === d) d.close();
    }),
);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  if (state.idleOn) return;
  if (state.stormMode) ackCurrentAlert();
  else if (document.querySelector('.modal-bg.show')) {
    closeWorld();
    closeReport();
    closeDroneLog();
    closeDetail();
    closeCards();
  } else if (state.splitFlapOn) toggleSplitFlap();
});
function orbit() {
  $('passes').innerHTML =
    state.stations
      .map(
        (s) =>
          '<p>' +
          s.id +
          '　 /　' +
          (s.id === 'CSS' ? 'TIANGONG' : 'INTERNATIONAL SPACE STATION') +
          '</p>' +
          Math.round(s.cur.dist) +
          ' km　 ·　 ' +
          Math.round(s.cur.elev) +
          '° elevation<p>' +
          (s.next_pass
            ? 'Next peak　' +
              fmtPassTime(s.next_pass.peak_ts) +
              '　' +
              Math.round(s.next_pass.max_elev) +
              '°' +
              (s.next_pass.visible ? '　 /　 Visible' : '')
            : 'No pass forecast') +
          '</p>',
      )
      .join('<hr>') || (RECEIVER ? 'Orbital passes need a station feed.' : 'Awaiting orbital data');
  $('orbits').showModal();
}
function syncRid() {
  if (RECEIVER) {
    put('rid-pill', 'RID · N/A');
    return;
  }
  const on = state.ridOn;
  put(
    'rid-pill',
    !on
      ? 'RID · OFF'
      : state.drones.length
        ? 'RID · ' + state.drones.length + ' DETECTED'
        : 'RID · ' +
          ([
            window.PadDroneRID && state.ridStatus !== 'BT_OFF' ? 'PAD' : '',
            state.yokeRidOnline ? 'YOKE' : '',
          ]
            .filter(Boolean)
            .join(' + ') || 'STANDBY'),
  );
}
function mode(m) {
  artMode = m;
  state.force3D = m === '3d';
  applyPhotoDisplay();
}
function cycleArt() {
  mode({ art: 'photo', photo: '3d', '3d': 'art' }[artMode]);
}
function applyPhotoDisplay() {
  const show = artMode === 'photo' && state.photoReady;
  $('ac-photo').style.display = show ? 'block' : 'none';
  c3d.style.display = state.force3D ? 'block' : 'none';
  $('poster').hidden = show || state.force3D;
  put(
    'p-credit',
    show
      ? state.credit || ''
      : artMode === 'photo'
        ? 'NO PHOTO  /  ILLUSTRATION'
        : artMode === '3d'
          ? '3D MODEL'
          : '',
  );
  [...$('views').children].forEach((b) =>
    b.classList.toggle('chosen', b.textContent.toLowerCase() === artMode),
  );
}
function paintJet(a) {
  const name = clean(a?.al || a?.icao || stationTitle).toUpperCase(),
    key = name + a?.reg;
  if (prevArt === key) return;
  prevArt = key;
  const target = $('poster');
  target.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 2086 754" preserveAspectRatio="none"><path id="titlePath" fill="none" d="M475 247 Q620 276 979 371"/><text font-family="Jet" font-weight="850" letter-spacing="2" fill="#083842" font-size="' +
    Math.min(39, 775 / name.length) +
    '"><textPath href="#titlePath">' +
    name.slice(0, 25) +
    '</textPath></text></svg>';
}
function clock() {
  const d = new Date();
  put('clock-big', yiwu.format(d));
  put(
    'feed',
    DEMO
      ? 'DEMO'
      : !state.failed && !state.lastFetchTs && performance.now() < 22000
        ? 'SYNC'
        : state.lastFetchTs && performance.now() - state.lastFetchTs < 90000
          ? 'LIVE'
          : 'OFFLINE',
  );
  put('date-txt', dayStamp.format(d) + '　 /　 UTC ' + d.toISOString().slice(11, 16));
  if (RECEIVER) put('wx-bar', station.code + ' · ADS-B');
  $('feed').classList.toggle('connected', $('feed').textContent === 'LIVE');
  if (state.wx) {
    const w = state.wx;
    put(
      'wx-bar',
      Math.round(w.temp) +
        '°C　' +
        pointNames[Math.round(w.wdir / 45) & 7] +
        ' ' +
        Math.round(w.wind / 1.852) +
        ' KT',
    );
  }
}
function metric(k, v, u) {
  const str = v + '<small>' + u + '</small>';
  if ($(k).innerHTML !== str) $(k).innerHTML = str;
}
function fill(a, list, edges, over) {
  put(
    'counts',
    list.length + ' in range　 /　 ' + edges + ' outside　 ·　 ' + state.droneLogCount + ' RID records',
  );
  put(
    'call',
    a?.cs ||
      (state.failed
        ? 'OFFLINE'
        : !state.lastFetchTs
          ? performance.now() > 22000
            ? 'RETRYING'
            : 'CONNECTING'
          : performance.now() - state.lastFetchTs > 90000
            ? 'OFFLINE'
            : 'SCANNING'),
  );
  put('model', a?.typ || '');
  put('reg', a?.reg || '');
  put('from', a?.org || '---');
  put('to', a?.dst || '---');
  put('org', a?.org_cn || 'ORIGIN');
  put('dst', a?.dst_cn || 'DESTINATION');
  put('status', !a ? 'STANDBY' : over ? 'OVERHEAD' : detectPhase(a));
  $('phase').classList.toggle('down', a?.vs < 0);
  metric('alt', a ? a.alt : '—', ' m');
  metric('spd', a?.spd ?? '—', ' km/h');
  metric('dist', a ? a.dist.toFixed(1) : '—', ' km');
  metric('elev', a ? a.elev : '—', '°');
  $('fill').style.width = (a?.route_km ? Math.min(100, Math.max(0, a.pct || 0)) : 0) + '%';
  $('journey').title = a?.route_km ? a.flown_km + ' km flown · ETA ' + fmtEta(a.eta_ts) : 'No route estimate';
  if (a) {
    loadPhotoFor(a);
  } else {
    state.photoReady = false;
    state.photoKey = '';
    applyPhotoDisplay();
  }
  paintJet(a);
  const f = $('flist'),
    rows = (list.length ? list : getLiveAc()).slice(0, 40);
  const sig = rows.map((b) => [b.id, b.rt, b.cs].join('/')).join(',');
  if (sig !== state.lastListSig || !f.children.length) {
    state.lastListSig = sig;
    const old = f.scrollTop;
    f.replaceChildren();
    for (const b of rows) {
      const e = document.createElement('button');
      e.className = 'plane-row';
      e.innerHTML = '<span>' + renderLogoHtml(b.icao, false) + '</span><b></b><span></span><span></span>';
      e.dataset.flight = b.id;
      e.children[1].textContent = b.cs;
      e.children[2].textContent = b.rt || b.typ || '—';
      e.onclick = () => {
        const b = getLiveAc().find((x) => x.id === e.dataset.flight);
        if (!b) return;
        if (b.dist > state.rangeKm) {
          const r = [2, 5, 25, 45, 90].find((r) => r >= b.dist) || 90;
          document.querySelector('[data-r="' + r + '"]').click();
        }
        lockAc(b.id);
      };
      f.append(e);
    }
    if (!rows.length) f.innerHTML = '<div style="padding:4%;text-align:center">AWAITING TRAFFIC</div>';
    f.scrollTop = old;
  }
  rows.forEach((b, i) => {
    f.children[i].lastElementChild.textContent = b.dist.toFixed(1) + ' km';
    f.children[i].classList.toggle('on', b.id === a?.id);
  });
}
function setLabelDir(a) {
  const f = windowFraction(a.brg);
  return (
    (f < 0.33 ? 'LEFT' : f > 0.67 ? 'RIGHT' : 'CENTER') +
    ' · ' +
    (a.elev < 23 ? 'LOWER WINDOW' : a.elev > 35 ? 'UPPER WINDOW' : 'MID WINDOW')
  );
}
function smoothMapClicks() {
  canvas.onclick = (e) => {
    const r = canvas.getBoundingClientRect();
    let best,
      d = 30;
    for (const p of blips) {
      const n = Math.hypot(e.clientX - r.left - p.x, e.clientY - r.top - p.y);
      if (n < d) {
        best = p;
        d = n;
      }
    }
    if (best) {
      if (best.edge) {
        const n = [2, 5, 25, 45, 90].find((n) => n >= best.a.dist) || 90;
        document.querySelector('[data-r="' + n + '"]').click();
      }
      lockAc(best.a.id);
      openFlightDetail(best.a);
    }
  };
}
// Keep keyboard focus inside each overlay and restore the invoking control.
const layerStack = new Map();
const layers = [...document.querySelectorAll('.modal-bg, .storm-ov, .idle-ss')];
const focusLayers = () => {
  for (const layer of layers) {
    const visible = layer.classList.contains('show');
    if (visible && !layerStack.has(layer)) layerStack.set(layer, document.activeElement);
    if (!visible && layerStack.has(layer)) {
      const previous = layerStack.get(layer);
      layerStack.delete(layer);
      if (!layerStack.size) {
        $('deck').inert = false;
        previous?.focus({ preventScroll: true });
      }
    }
  }
  const top = [...layerStack.keys()].pop();
  $('deck').inert = !!top;
  for (const layer of layers) layer.inert = layer !== top;
  if (top && !top.contains(document.activeElement)) {
    top.tabIndex = -1;
    const label = top.querySelector('.sf-title,.cs-plate');
    if (label) top.setAttribute('aria-label', label.textContent);
    (top.querySelector('button.on-a,.storm-dismiss') || top).focus({ preventScroll: true });
  }
};
const layerObserver = new MutationObserver(focusLayers);
for (const layer of layers) layerObserver.observe(layer, { attributes: true, attributeFilter: ['class'] });
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Tab' || !layerStack.size) return;
  const top = [...layerStack.keys()].pop();
  const controls = [...top.querySelectorAll('button:not(:disabled), [tabindex="0"]')];
  if (!controls.length) {
    event.preventDefault();
    return;
  }
  const first = controls[0],
    last = controls.at(-1);
  if (
    (event.shiftKey && document.activeElement === first) ||
    (!event.shiftKey && document.activeElement === last)
  ) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
});
