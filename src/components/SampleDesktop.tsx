/**
 * An illustrative desktop used for the browser preview and as the "before access"
 * taste during onboarding. In the desktop app, a real capture replaces it when
 * screen access is granted.
 */
export function SampleDesktop() {
  return (
    <svg
      className="sample-desktop"
      viewBox="0 0 800 500"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Illustrative desktop with a mail thread and a notes window"
    >
      <defs>
        <linearGradient id="sd-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0A1824" />
          <stop offset="0.52" stopColor="#22414F" />
          <stop offset="0.78" stopColor="#6E7D78" />
          <stop offset="1" stopColor="#1B2A32" />
        </linearGradient>
        <radialGradient id="sd-sun-glow" cx="0.78" cy="0.28" r="0.55">
          <stop offset="0" stopColor="#FFD8B0" stopOpacity="0.72" />
          <stop offset="0.35" stopColor="#F2A57D" stopOpacity="0.26" />
          <stop offset="1" stopColor="#F2A57D" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sd-ridge-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#24404F" />
          <stop offset="1" stopColor="#0E1D27" />
        </linearGradient>
        <linearGradient id="sd-ridge-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#112632" />
          <stop offset="1" stopColor="#071019" />
        </linearGradient>
        <linearGradient id="sd-lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#132A36" stopOpacity="0.75" />
          <stop offset="1" stopColor="#050B11" />
        </linearGradient>
        <linearGradient id="sd-window" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#141D29" />
          <stop offset="1" stopColor="#0C131C" />
        </linearGradient>
        <linearGradient id="sd-pane" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#101925" />
          <stop offset="1" stopColor="#0D151F" />
        </linearGradient>
        <filter id="sd-shadow" x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="12" stdDeviation="12" floodColor="#020509" floodOpacity="0.55" />
        </filter>
        <filter id="sd-soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="16" />
        </filter>
      </defs>

      {/* Wallpaper */}
      <rect width="800" height="500" fill="url(#sd-sky)" />
      <rect width="800" height="500" fill="url(#sd-sun-glow)" />
      <circle cx="624" cy="142" r="31" fill="#FFE4C0" opacity="0.92" />
      <ellipse cx="624" cy="152" rx="190" ry="26" fill="#FFD5B0" opacity="0.22" filter="url(#sd-soft)" />

      <path
        d="M0 286 L86 242 L148 264 L226 212 L300 255 L370 223 L446 268 L522 228 L604 272 L686 236 L760 274 L800 256 V500 H0 Z"
        fill="url(#sd-ridge-far)"
      />
      <path
        d="M0 334 L92 292 L180 320 L266 270 L352 318 L438 282 L524 326 L612 288 L700 328 L800 292 V500 H0 Z"
        fill="url(#sd-ridge-mid)"
      />
      <rect x="0" y="302" width="800" height="34" fill="#DDEBE9" opacity="0.07" filter="url(#sd-soft)" />
      <path d="M0 360 C 150 322, 340 336, 520 346 S 730 350, 800 342 V500 H0 Z" fill="url(#sd-lake)" />
      <ellipse cx="623" cy="390" rx="34" ry="58" fill="#FFD2A3" opacity="0.18" filter="url(#sd-soft)" />
      <path d="M560 378 H690 M590 398 H668 M610 418 H660" stroke="#FFE2C2" strokeOpacity="0.16" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M0 500 V414 C 58 400, 120 420, 164 500 Z M800 500 V408 C 744 398, 690 424, 654 500 Z"
        fill="#04090F"
        opacity="0.9"
      />
      <path
        d="M120 118 C 250 88, 380 128, 520 96 S 720 74, 800 100"
        fill="none"
        stroke="#FFF4E2"
        strokeOpacity="0.14"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M180 150 C 300 126, 420 158, 550 130 S 720 114, 800 136"
        fill="none"
        stroke="#FFF4E2"
        strokeOpacity="0.09"
        strokeWidth="1.2"
        strokeLinecap="round"
      />

      {/* Desktop icons */}
      <g opacity="0.94">
        <rect x="16" y="62" width="26" height="19" rx="4" fill="#79E3D2" opacity="0.9" />
        <path d="M20 62 H31 L36 67 H20 Z" fill="#B9FFF1" opacity="0.8" />
        <text x="29" y="93" textAnchor="middle" fontSize="6.5" fill="#E9EEF2" opacity="0.86">
          Projects
        </text>

        <rect x="16" y="118" width="26" height="21" rx="4" fill="#182532" stroke="#A9B7C4" strokeOpacity="0.4" />
        <path d="M23 124 H33 M23 128 H35 M23 132 H30" stroke="#DCE5EC" strokeWidth="1.3" strokeLinecap="round" opacity="0.8" />
        <text x="29" y="151" textAnchor="middle" fontSize="6.5" fill="#E9EEF2" opacity="0.86">
          Q3 brief
        </text>

        <rect x="16" y="174" width="26" height="20" rx="4" fill="#F4B78C" opacity="0.92" />
        <circle cx="29" cy="184" r="4.5" fill="#3C2720" opacity="0.5" />
        <text x="29" y="206" textAnchor="middle" fontSize="6.5" fill="#E9EEF2" opacity="0.86">
          Brand
        </text>
      </g>

      {/* Mail window */}
      <g filter="url(#sd-shadow)">
        <rect x="50" y="50" width="440" height="310" rx="14" fill="url(#sd-window)" stroke="#FFFFFF" strokeOpacity="0.14" />
      </g>
      <path d="M50 64 C50 56.3 56.3 50 64 50 H476 C483.7 50 490 56.3 490 64 V80 H50 Z" fill="#16202C" />
      <line x1="50" y1="80" x2="490" y2="80" stroke="#FFFFFF" strokeOpacity="0.08" />
      <circle cx="67" cy="65" r="3.2" fill="#FF8B7A" />
      <circle cx="78" cy="65" r="3.2" fill="#FFD36E" />
      <circle cx="89" cy="65" r="3.2" fill="#9FE8A2" />
      <rect x="238" y="59" width="64" height="12" rx="6" fill="#FFFFFF" fillOpacity="0.06" />
      <text x="270" y="68" textAnchor="middle" fontSize="7.5" fontWeight="600" fill="#B9C4D0">
        Mail
      </text>

      {/* Mail sidebar */}
      <rect x="50" y="80" width="112" height="280" fill="#0C131C" />
      <line x1="162" y1="80" x2="162" y2="360" stroke="#FFFFFF" strokeOpacity="0.06" />
      <rect x="62" y="93" width="88" height="19" rx="6" fill="#FFFFFF" fillOpacity="0.06" stroke="#FFFFFF" strokeOpacity="0.07" />
      <circle cx="74" cy="102.5" r="3.2" stroke="#8A98A8" strokeWidth="1.2" />
      <line x1="76.4" y1="105" x2="79" y2="107.6" stroke="#8A98A8" strokeWidth="1.2" strokeLinecap="round" />
      <text x="84" y="105.5" fontSize="7.5" fill="#8C99A9">
        Search
      </text>
      <rect x="58" y="124" width="96" height="24" rx="7" fill="#1B2C3A" />
      <rect x="58" y="124" width="2.5" height="24" rx="1.2" fill="#C7FF6B" />
      <circle cx="70" cy="136" r="2.4" fill="#C7FF6B" />
      <text x="78" y="139" fontSize="8.5" fontWeight="600" fill="#F0F3F6">
        Inbox
      </text>
      <text x="143" y="139" fontSize="7" fontWeight="600" fill="#C7FF6B">
        3
      </text>
      <g fill="#8E9BAA" fontSize="8.3">
        <circle cx="70" cy="165" r="2" fill="#6F7E8E" />
        <text x="78" y="168">Starred</text>
        <circle cx="70" cy="191" r="2" fill="#6F7E8E" />
        <text x="78" y="194">Sent</text>
        <circle cx="70" cy="217" r="2" fill="#6F7E8E" />
        <text x="78" y="220">Drafts</text>
        <circle cx="70" cy="243" r="2" fill="#6F7E8E" />
        <text x="78" y="246">Archive</text>
      </g>
      <line x1="62" y1="268" x2="150" y2="268" stroke="#FFFFFF" strokeOpacity="0.07" />
      <text x="64" y="286" fontSize="6.5" fontWeight="600" letterSpacing="1.1" fill="#667585">
        LABELS
      </text>
      <circle cx="70" cy="305" r="3" fill="#72EFD6" opacity="0.85" />
      <text x="79" y="308" fontSize="7.8" fill="#9BA8B6">
        Launch
      </text>
      <circle cx="70" cy="327" r="3" fill="#B6A1FF" opacity="0.85" />
      <text x="79" y="330" fontSize="7.8" fill="#9BA8B6">
        Design
      </text>

      {/* Mail reading pane */}
      <rect x="162" y="80" width="328" height="280" fill="url(#sd-pane)" />
      <text x="180" y="112" fontSize="14.5" fontWeight="600" fill="#F4F1EA" letterSpacing="-0.2">
        Q3 launch — final countdown
      </text>
      <circle cx="191" cy="134" r="10.5" fill="#26505C" />
      <text x="191" y="137" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#D4FFF2">
        MC
      </text>
      <text x="208" y="132" fontSize="9.3" fontWeight="600" fill="#E8EDF2">
        Maya Chen
      </text>
      <text x="208" y="143" fontSize="7.4" fill="#7E8C9C">
        to Product team · 9:42
      </text>
      <circle cx="466" cy="133" r="11" fill="#FFFFFF" fillOpacity="0.05" stroke="#FFFFFF" strokeOpacity="0.08" />
      <path d="M463 133 L465.4 135.4 L470 130.4" fill="none" stroke="#C7FF6B" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />

      <g fill="#BCC7D3" fontSize="8.8">
        <text x="180" y="170">Hi Teck,</text>
        <text x="180" y="187">Quick update — we are on track for launch.</text>
        <text x="180" y="205">• Final assets are in the shared folder.</text>
        <text x="180" y="221">• Press preview is booked for Monday.</text>
      </g>

      {/* Launch date card */}
      <rect x="180" y="244" width="228" height="54" rx="9" fill="#C7FF6B" fillOpacity="0.075" stroke="#C7FF6B" strokeOpacity="0.34" />
      <text x="194" y="261" fontSize="6.6" fontWeight="700" letterSpacing="1.1" fill="#C7FF6B">
        PROPOSED LAUNCH DATE
      </text>
      <text x="194" y="282" fontSize="14" fontWeight="600" fill="#F6F3EC" letterSpacing="-0.15">
        Thursday · 14 January
      </text>
      <rect x="372" y="257" width="24" height="24" rx="7" fill="#C7FF6B" fillOpacity="0.12" />
      <path d="M378 264 H390 V276 H378 Z M378 267.5 H390 M381.5 262.5 V265 M386.5 262.5 V265" fill="none" stroke="#C7FF6B" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      <text x="180" y="322" fontSize="8.8" fill="#BCC7D3">
        Can you confirm by end of day?
      </text>
      <text x="180" y="340" fontSize="8.8" fill="#7E8C9C">
        Thanks,
      </text>
      <text x="208" y="340" fontSize="8.8" fill="#7E8C9C">
        Maya
      </text>

      {/* Notes window */}
      <g filter="url(#sd-shadow)">
        <rect x="524" y="188" width="236" height="214" rx="14" fill="url(#sd-window)" stroke="#FFFFFF" strokeOpacity="0.14" />
      </g>
      <path d="M524 202 C524 194.3 530.3 188 538 188 H746 C753.7 188 760 194.3 760 202 V218 H524 Z" fill="#18222F" />
      <line x1="524" y1="218" x2="760" y2="218" stroke="#FFFFFF" strokeOpacity="0.08" />
      <circle cx="541" cy="203" r="3.2" fill="#FF8B7A" />
      <circle cx="552" cy="203" r="3.2" fill="#FFD36E" />
      <circle cx="563" cy="203" r="3.2" fill="#9FE8A2" />
      <text x="642" y="206" textAnchor="middle" fontSize="7.5" fontWeight="600" fill="#B9C4D0">
        Notes
      </text>

      <text x="540" y="242" fontSize="13" fontWeight="600" fill="#F4F1EA" letterSpacing="-0.15">
        Reply draft
      </text>
      <rect x="684" y="229" width="60" height="16" rx="8" fill="#72EFD6" fillOpacity="0.12" stroke="#72EFD6" strokeOpacity="0.25" />
      <text x="714" y="240" textAnchor="middle" fontSize="6.8" fontWeight="700" letterSpacing="0.7" fill="#8DEBFA">
        READY
      </text>
      <g fill="#C7D1DD" fontSize="9.1">
        <text x="540" y="268">Hi Maya —</text>
        <text x="540" y="286">The plan looks solid. I&apos;ll confirm</text>
        <text x="540" y="302">the launch date right after the</text>
        <text x="540" y="318">press preview.</text>
        <text x="540" y="340">— Teck</text>
      </g>
      <rect x="573.5" y="331" width="1.3" height="11" rx="0.6" fill="#C7FF6B" />
      <line x1="540" y1="362" x2="744" y2="362" stroke="#FFFFFF" strokeOpacity="0.06" />
      <circle cx="546" cy="378" r="4.5" fill="#C7FF6B" fillOpacity="0.16" />
      <path d="M544 378 L545.6 379.6 L548.2 376.8" fill="none" stroke="#C7FF6B" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
      <text x="556" y="381" fontSize="7.3" fill="#8E9BAA">
        Drafted by Gale · not sent
      </text>

      {/* Taskbar */}
      <rect x="0" y="454" width="800" height="46" fill="#070C12" fillOpacity="0.8" />
      <line x1="0" y1="454" x2="800" y2="454" stroke="#FFFFFF" strokeOpacity="0.08" />
      <g>
        <rect x="330" y="466" width="22" height="22" rx="7" fill="#C7FF6B" fillOpacity="0.16" />
        <rect x="336" y="472" width="4" height="4" rx="1" fill="#C7FF6B" />
        <rect x="342" y="472" width="4" height="4" rx="1" fill="#C7FF6B" />
        <rect x="336" y="478" width="4" height="4" rx="1" fill="#C7FF6B" />
        <rect x="342" y="478" width="4" height="4" rx="1" fill="#C7FF6B" />

        <rect x="360" y="466" width="22" height="22" rx="7" fill="#FFFFFF" fillOpacity="0.07" />
        <circle cx="369.5" cy="475.5" r="3.3" stroke="#C7D2DE" strokeWidth="1.3" />
        <line x1="372" y1="478" x2="374.5" y2="480.5" stroke="#C7D2DE" strokeWidth="1.3" strokeLinecap="round" />

        <rect x="390" y="466" width="22" height="22" rx="7" fill="#FFFFFF" fillOpacity="0.07" />
        <path d="M396 474 H401 L403 476 H406 V482 H396 Z" fill="#72EFD6" fillOpacity="0.85" />

        <rect x="420" y="466" width="22" height="22" rx="7" fill="#FFFFFF" fillOpacity="0.12" />
        <rect x="425" y="471.5" width="12" height="10" rx="2.5" fill="none" stroke="#B6A1FF" strokeWidth="1.4" />
        <path d="M426 473 L431 476.5 L436 473" fill="none" stroke="#B6A1FF" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="431" cy="489" r="1.5" fill="#72EFD6" />

        <rect x="450" y="466" width="22" height="22" rx="7" fill="#FFFFFF" fillOpacity="0.07" />
        <rect x="456" y="471.5" width="10" height="11" rx="2" fill="#FFD36E" fillOpacity="0.8" />
        <path d="M458.5 475 H463.5 M458.5 478 H462" stroke="#463416" strokeWidth="1.1" strokeLinecap="round" />
      </g>
      <text x="766" y="476" textAnchor="end" fontSize="8.6" fontWeight="600" fill="#E9EEF3">
        09:42
      </text>
      <text x="766" y="487" textAnchor="end" fontSize="6.2" fill="#8D9AAA">
        Sun, 20 Dec
      </text>
    </svg>
  );
}
