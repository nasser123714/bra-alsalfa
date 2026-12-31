const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

async function createAssets() {
  const assetsDir = path.join(__dirname, "assets");
  fs.mkdirSync(assetsDir, { recursive: true });

  const iconSvg = `
  <svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="bg" cx="50%" cy="38%" r="72%">
        <stop offset="0%" stop-color="#222733"/>
        <stop offset="55%" stop-color="#181C24"/>
        <stop offset="100%" stop-color="#181C24"/>
      </radialGradient>
      <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#F3C36B"/>
        <stop offset="45%" stop-color="#E5A94D"/>
        <stop offset="100%" stop-color="#C28A3A"/>
      </linearGradient>
      <linearGradient id="mask" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#171A33"/>
        <stop offset="100%" stop-color="#050711"/>
      </linearGradient>
      <filter id="glow"><feGaussianBlur stdDeviation="12" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <rect width="1024" height="1024" rx="220" fill="url(#bg)"/>
    <circle cx="512" cy="500" r="390" fill="none" stroke="#B78FFF" stroke-opacity=".22" stroke-width="10"/>
    <circle cx="512" cy="500" r="330" fill="none" stroke="#FFD56A" stroke-opacity=".12" stroke-width="4"/>
    <path d="M302 315 L365 188 L512 260 L659 188 L722 315 Z" fill="url(#gold)" stroke="#FFF1A1" stroke-width="10" filter="url(#glow)"/>
    <circle cx="365" cy="188" r="28" fill="#FFD56A"/><circle cx="512" cy="260" r="28" fill="#FFD56A"/><circle cx="659" cy="188" r="28" fill="#FFD56A"/>
    <path d="M292 348 Q512 260 732 348 L790 706 Q512 822 234 706 Z" fill="url(#mask)" stroke="#6E557E" stroke-width="18"/>
    <path d="M292 348 Q512 420 732 348" fill="none" stroke="#2F3765" stroke-width="34"/>
    <path d="M278 520 Q512 420 746 520 Q702 760 512 780 Q322 760 278 520Z" fill="#090B16" stroke="#D7BE67" stroke-width="10"/>
    <path d="M350 548 Q512 485 674 548 Q656 650 512 682 Q368 650 350 548Z" fill="#0D1020"/>
    <ellipse cx="420" cy="548" rx="74" ry="42" fill="#070817"/><ellipse cx="604" cy="548" rx="74" ry="42" fill="#070817"/>
    <circle cx="420" cy="548" r="18" fill="#FFD56A" filter="url(#glow)"/>
    <circle cx="604" cy="548" r="18" fill="#FFD56A" filter="url(#glow)"/>
    <circle cx="512" cy="785" r="145" fill="#0A0B18" stroke="#CDB15D" stroke-width="18"/>
    <circle cx="512" cy="785" r="92" fill="none" stroke="#8B5CF6" stroke-width="22"/>
    <line x1="578" y1="852" x2="680" y2="954" stroke="#CDB15D" stroke-width="24" stroke-linecap="round"/>
  </svg>`;

  const splashSvg = `
  <svg width="1284" height="2778" viewBox="0 0 1284 2778" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="sbg" cx="50%" cy="38%" r="80%">
        <stop offset="0%" stop-color="#222733"/>
        <stop offset="48%" stop-color="#181C24"/>
        <stop offset="100%" stop-color="#181C24"/>
      </radialGradient>
      <linearGradient id="sgold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#F3C36B"/><stop offset="48%" stop-color="#E5A94D"/><stop offset="100%" stop-color="#C28A3A"/>
      </linearGradient>
    </defs>
    <rect width="1284" height="2778" fill="url(#sbg)"/>
    <circle cx="642" cy="1180" r="460" fill="none" stroke="#B78FFF" stroke-opacity=".18" stroke-width="16"/>
    <circle cx="642" cy="1180" r="390" fill="#09081B" stroke="#D8BA62" stroke-width="24"/>
    <path d="M430 940 L500 760 L642 845 L784 760 L854 940 Z" fill="url(#sgold)" stroke="#FFF2A8" stroke-width="16"/>
    <circle cx="500" cy="760" r="34" fill="#FFD56A"/><circle cx="642" cy="845" r="34" fill="#FFD56A"/><circle cx="784" cy="760" r="34" fill="#FFD56A"/>
    <path d="M400 990 Q642 870 884 990 L950 1425 Q642 1570 334 1425 Z" fill="#090B17" stroke="#E0C46C" stroke-width="22"/>
    <ellipse cx="505" cy="1125" rx="100" ry="58" fill="#05060D"/><ellipse cx="779" cy="1125" rx="100" ry="58" fill="#05060D"/>
    <circle cx="505" cy="1125" r="24" fill="#FFD56A"/><circle cx="779" cy="1125" r="24" fill="#FFD56A"/>
    <circle cx="642" cy="1530" r="170" fill="#080916" stroke="#CDB15D" stroke-width="26"/>
    <circle cx="642" cy="1530" r="110" fill="none" stroke="#8B5CF6" stroke-width="30"/>
    <line x1="758" y1="1646" x2="920" y2="1808" stroke="#CDB15D" stroke-width="34" stroke-linecap="round"/>
    <text x="642" y="2060" text-anchor="middle" fill="#FFFFFF" font-family="Arial" font-size="132" font-weight="700">برا السالفة</text>
    <text x="642" y="2145" text-anchor="middle" fill="#D7C3FF" font-family="Arial" font-size="48">كلمة السرية... والاشتباه يبدأ</text>
  </svg>`;

  await sharp(Buffer.from(iconSvg)).png({ quality: 100 }).toFile(path.join(assetsDir, "icon.png"));
  await sharp(Buffer.from(splashSvg)).png({ quality: 100 }).toFile(path.join(assetsDir, "splash.png"));
  console.log("تم إنشاء icon.png و splash.png");
}

createAssets().catch((error) => {
  console.error(error);
  process.exit(1);
});
