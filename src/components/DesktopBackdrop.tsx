import { Folder, Mail, Search, StickyNote } from 'lucide-react';

/**
 * Browser-only stage behind the app so the glass bar can be judged over a real
 * desktop setting. The Electron window is transparent and shows the user's own
 * desktop instead.
 */
export function DesktopBackdrop() {
  return (
    <div className="desktop" aria-hidden="true">
      <svg className="desktop__wallpaper" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="db-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#050C14" />
            <stop offset="0.38" stopColor="#0D2231" />
            <stop offset="0.62" stopColor="#2D4653" />
            <stop offset="0.76" stopColor="#6E766F" />
            <stop offset="1" stopColor="#17242C" />
          </linearGradient>
          <radialGradient id="db-sun" cx="0.73" cy="0.34" r="0.52">
            <stop offset="0" stopColor="#FFE0BC" stopOpacity="0.92" />
            <stop offset="0.22" stopColor="#FFC596" stopOpacity="0.5" />
            <stop offset="0.55" stopColor="#D78C72" stopOpacity="0.16" />
            <stop offset="1" stopColor="#D78C72" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="db-ridge-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3B5560" />
            <stop offset="1" stopColor="#172B36" />
          </linearGradient>
          <linearGradient id="db-ridge-mid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1C3542" />
            <stop offset="1" stopColor="#0B1821" />
          </linearGradient>
          <linearGradient id="db-ridge-near" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0C1922" />
            <stop offset="1" stopColor="#04090E" />
          </linearGradient>
          <linearGradient id="db-lake" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#18313D" stopOpacity="0.55" />
            <stop offset="0.5" stopColor="#0A1821" stopOpacity="0.9" />
            <stop offset="1" stopColor="#03070C" />
          </linearGradient>
          <radialGradient id="db-sun-band" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#FFE3C4" stopOpacity="0.42" />
            <stop offset="0.5" stopColor="#FFD8B4" stopOpacity="0.14" />
            <stop offset="1" stopColor="#FFD8B4" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="db-reflect" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#FFD5A6" stopOpacity="0.32" />
            <stop offset="0.45" stopColor="#FFD5A6" stopOpacity="0.13" />
            <stop offset="1" stopColor="#FFD5A6" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="db-mist" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#DCE9E6" stopOpacity="0" />
            <stop offset="0.5" stopColor="#DCE9E6" stopOpacity="0.13" />
            <stop offset="1" stopColor="#DCE9E6" stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect width="1600" height="1000" fill="url(#db-sky)" />
        <rect width="1600" height="1000" fill="url(#db-sun)" />
        <circle cx="1136" cy="352" r="64" fill="#FFF0D6" opacity="0.9" />
        <ellipse cx="1100" cy="360" rx="560" ry="92" fill="url(#db-sun-band)" />

        <path
          d="M0 612 L124 528 L236 574 L372 488 L498 560 L642 500 L778 566 L918 512 L1056 590 L1198 536 L1340 598 L1472 548 L1600 582 V1000 H0 Z"
          fill="url(#db-ridge-far)"
          opacity="0.9"
        />
        <path
          d="M0 704 C 150 646, 250 674, 390 606 C 500 552, 594 652, 716 630 C 852 606, 936 676, 1068 624 C 1204 570, 1338 662, 1468 618 C 1532 596, 1572 622, 1600 636 V1000 H0 Z"
          fill="url(#db-ridge-mid)"
        />
        <rect x="0" y="584" width="1600" height="170" fill="url(#db-mist)" />
        <path
          d="M0 760 C 190 704, 360 742, 540 710 C 750 674, 940 742, 1140 708 C 1320 678, 1460 724, 1600 700 V1000 H0 Z"
          fill="url(#db-lake)"
        />
        <ellipse cx="1136" cy="820" rx="112" ry="230" fill="url(#db-reflect)" />
        <g stroke="#FFE3C5" strokeLinecap="round" opacity="0.17">
          <path d="M1020 802 H1250" strokeWidth="2.2" />
          <path d="M1070 828 H1210" strokeWidth="1.8" />
          <path d="M1096 856 H1188" strokeWidth="1.6" />
          <path d="M1118 882 H1168" strokeWidth="1.4" />
        </g>
        <path
          d="M0 1000 V840 C 120 806, 240 852, 328 1000 Z M1600 1000 V824 C 1494 790, 1360 846, 1272 1000 Z"
          fill="url(#db-ridge-near)"
        />
        <g fill="none" stroke="#FFF3DF" strokeLinecap="round">
          <path d="M160 302 C 430 252, 720 318, 986 272 S 1430 236, 1640 288" strokeOpacity="0.17" strokeWidth="1.8" />
          <path d="M262 350 C 480 314, 740 368, 1010 326 S 1400 298, 1640 340" strokeOpacity="0.1" strokeWidth="1.4" />
          <path d="M-40 430 C 190 396, 370 438, 540 416" strokeOpacity="0.07" strokeWidth="1.2" />
        </g>
      </svg>

      <div className="desktop__grain" />

      <div className="desktop__icons">
        <div className="desk-icon">
          <span className="desk-icon__glyph desk-icon__glyph--pc">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span>This PC</span>
        </div>
        <div className="desk-icon">
          <span className="desk-icon__glyph desk-icon__glyph--folder">
            <i />
          </span>
          <span>Projects</span>
        </div>
        <div className="desk-icon">
          <span className="desk-icon__glyph desk-icon__glyph--doc">
            <i />
            <i />
            <i />
          </span>
          <span>Q3 brief</span>
        </div>
      </div>

      <div className="desktop__taskbar">
        <div className="desktop__dock">
          <span className="dock-icon dock-icon--start">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="dock-icon">
            <Search size={17} strokeWidth={1.8} />
          </span>
          <span className="dock-icon">
            <Folder size={18} strokeWidth={1.8} />
          </span>
          <span className="dock-icon dock-icon--active">
            <Mail size={18} strokeWidth={1.8} />
          </span>
          <span className="dock-icon">
            <StickyNote size={18} strokeWidth={1.8} />
          </span>
        </div>
        <div className="desktop__tray">
          <strong>09:42</strong>
          <span>Sun, 20 Dec</span>
        </div>
      </div>
    </div>
  );
}
