// lyric-player: the music player of 41asus.pages.dev as one custom element. Vanilla, no dependencies.
// Word-synced lyrics (plain or enhanced lrc), the song's own video blurred behind the glass card, playlist,
// fullscreen lyrics, keyboard, saved position, media session. MIT. Icons: fonts/LICENSE-Icons.txt
(() => {
  const STORE = "lyric-player";
  const REPO = "https://github.com/41asus/lyric-player";
  const ANCHOR = 0.59;                    // share of the card height where the active line sits
  const DRIFT = 0.25;                     // seconds the video may be off before it jumps to the audio
  const QUIET_MS = 2500;                  // fullscreen: without a move the bar and the pointer go
  const HOLD_S = 1.4;                     // fullscreen: a line stays this long after its last word when a break follows
  const BREAK_S = 2.6;                    // fullscreen: only a break this long clears the screen

  // ------------------------------------------------------------------ lrc
  const LINE_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
  const WORD_TAG = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g;
  const OFFSET = /^\[offset:\s*([+-]?\d+)\s*\]$/i;

  const seconds = (tag) => Number(tag[1]) * 60 + Number(tag[2]) + (tag[3] ? Number(tag[3].padEnd(3, "0")) / 1000 : 0);

  /** The words of a line; a line without text is one note. */
  const splitWords = (text) => {
    const words = text.trim().split(/\s+/).filter(Boolean);
    return words.length ? words : ["♪"];
  };

  /** Parses .lrc text into lines; enhanced word tags (<mm:ss.xx>) become per-word times. */
  function parseLrc(text) {
    const lines = [];
    let offset = 0;                       // [offset:+500] shows the lyrics 500 ms earlier
    for (const raw of text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/)) {
      const line = raw.trim();
      const shift = OFFSET.exec(line);
      if (shift) { offset = Number(shift[1]) / 1000; continue; }
      const stamps = [...line.matchAll(LINE_TAG)].map(seconds);
      if (!stamps.length) continue;       // empty, or meta like [ar:name]
      const body = line.replace(LINE_TAG, "");
      const tags = [...body.matchAll(WORD_TAG)];
      const words = tags                  // a tag without a word after it (the end of a word) counts for nothing
        .filter((tag, i) => body.slice(tag.index + tag[0].length, tags[i + 1]?.index ?? body.length).trim())
        .map((tag) => Math.max(0, seconds(tag) - offset));
      const content = body.replace(WORD_TAG, "").trim();
      for (const time of stamps) lines.push({ time: Math.max(0, time - offset), text: content, words });
    }
    return lines.sort((a, b) => a.time - b.time);
  }

  const median = (values) => {
    if (!values.length) return 0;
    const sorted = values.slice().sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };

  /**
   * When every word of every line is sung: the times of the file, else the words spread over the line.
   * When a break follows, the line takes as long as words take elsewhere in the song.
   */
  function planWords(lines) {
    const count = (i) => splitWords(lines[i].text).length;
    const gap = (i) => (lines[i + 1] ? lines[i + 1].time - lines[i].time : 0);
    const paces = lines.flatMap((_, i) => (count(i) >= 4 && gap(i) > 0 && gap(i) < 12 ? [gap(i) / count(i)] : []));
    const pace = Math.min(0.8, Math.max(0.15, median(paces) || 0.4));      // seconds per word

    return lines.map((line, i) => {
      const words = splitWords(line.text);
      if (line.words.length === words.length) {
        const times = line.words.map((time) => Math.max(time, line.time));
        for (let k = 1; k < times.length; k++) times[k] = Math.max(times[k], times[k - 1] + 0.02);
        return words.map((text, k) => ({ text, time: times[k] }));
      }
      const takes = words.length * pace;
      const room = lines[i + 1] ? gap(i) : Infinity;
      const duration = room > takes * 1.8 + 0.6 ? takes : Math.max(0, room - Math.min(0.3, room * 0.1));
      return words.map((text, k) => ({ text, time: line.time + (k * duration) / words.length }));
    });
  }

  /** The last line at or before the time; -1 before the first one. */
  const activeLine = (lines, time) => lines.findLastIndex((line) => line.time <= time + 0.001);

  const formatTime = (value) => {
    const whole = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
  };

  const slug = (text) => String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };

  // ------------------------------------------------------------------ icons
  const ICONS = {
    "list": '<path d="M16 5H3"/><path d="M11 12H3"/><path d="M11 19H3"/><path d="M21 16V5"/><circle cx="18" cy="16" r="3"/>',
    "link": '<path d="m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13"/><path d="m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11"/><path d="m9 15 6-6"/>',
    "maximize": '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
    "x": '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    "play": '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
    "pause": '<rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/>',
    "prev": '<path d="M17.971 4.285A2 2 0 0 1 21 6v12a2 2 0 0 1-3.029 1.715l-9.997-5.998a2 2 0 0 1-.003-3.432z"/><path d="M3 20V4"/>',
    "next": '<path d="M21 4v16"/><path d="M6.029 4.285A2 2 0 0 0 3 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z"/>',
    "vol-off": '<path d="M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298z"/><path d="m16.5 14.5 5-5"/><path d="m16.5 9.5 5 5"/>',
    "vol-low": '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/>',
    "vol-high": '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>',
  };
  const GITHUB = "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12";
  const icon = (name, size, fill = false) =>
    `<svg class="icon-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  const volumeIcons = (size) => icon("vol-off", size) + icon("vol-low", size) + icon("vol-high", size);
  const EQ = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>';

  // ------------------------------------------------------------------ markup
  const template = document.createElement("template");
  template.innerHTML = `
    <div class="root">
      <div class="bg" aria-hidden="true">
        <img class="bg__poster" alt="" hidden>
        <video class="bg__video" muted playsinline loop preload="metadata" tabindex="-1"></video>
        <div class="bg__scrim"></div>
        <div class="bg__dim"></div>
      </div>

      <div class="frame">
        <div class="player" part="card" data-playing="false">
          <div class="player__row">
            <img class="player__cover" width="75" height="74" alt="" decoding="async">
            <div class="player__meta">
              <div class="player__titleline">
                <button class="player__title" type="button" data-act="list" aria-expanded="false"></button>
                ${EQ}
                <button class="player__link player__mute" type="button" data-act="mute" data-volume data-tooltip="mute (M)">${volumeIcons(14)}</button>
                <button class="player__link player__list" type="button" data-act="list" data-tooltip="all songs" aria-label="all songs" aria-expanded="false">${icon("list", 15)}</button>
                <button class="player__link" type="button" data-act="link" data-tooltip="copy song link" aria-label="copy song link">${icon("link", 14)}</button>
                <button class="player__link player__full" type="button" data-act="cinema" data-tooltip="fullscreen lyrics (L)" aria-label="fullscreen lyrics">${icon("maximize", 14)}</button>
              </div>
              <div class="player__artist"></div>
            </div>
            <div class="player__controls">
              <button class="player__skip" type="button" data-act="prev" aria-label="previous track">${icon("prev", 12, true)}</button>
              <button class="player__play" type="button" data-act="toggle" aria-label="play">${icon("play", 14, true)}${icon("pause", 14, true)}</button>
              <button class="player__skip" type="button" data-act="next" aria-label="next track">${icon("next", 12, true)}</button>
              <span class="player__time">0:00</span>
              <input class="player__seek" type="range" min="0" max="0" step="any" value="0" aria-label="seek">
              <span class="player__duration">0:00</span>
            </div>
          </div>

          <div class="player__lyrics">
            <div class="lyrics"></div>
            <div class="plain" hidden>
              <div class="plain__stack"><img class="plain__glow" alt="" decoding="async"><img class="plain__art" alt="" decoding="async"></div>
              <span class="plain__note">no lyrics for this one</span>
            </div>
            <ol class="playlist" aria-label="tracks" inert></ol>
          </div>

          <a class="player__repo" href="${REPO}" target="_blank" rel="noopener noreferrer">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${GITHUB}"/></svg>
            fully self-built music player with lyrics and music video sync — github
          </a>
        </div>
      </div>

      <div class="cinema" role="dialog" aria-modal="true" aria-label="fullscreen lyrics" tabindex="-1">
        <div class="cinema__stage"></div>
        <div class="cinema__bar">
          <p class="cinema__song"><b></b> <span></span></p>
          <div class="cinema__controls">
            <button type="button" data-act="prev" aria-label="previous track">${icon("prev", 14, true)}</button>
            <button type="button" data-act="toggle" aria-label="play">${icon("play", 16, true)}${icon("pause", 16, true)}</button>
            <button type="button" data-act="next" aria-label="next track">${icon("next", 14, true)}</button>
          </div>
          <button type="button" class="cinema__close" data-act="cinema" aria-label="close fullscreen lyrics"><kbd>esc</kbd>${icon("x", 18)}</button>
        </div>
        <i class="cinema__progress" aria-hidden="true"></i>
      </div>

      <div class="tooltip" role="tooltip"></div>
      <div class="toast" role="status"></div>
    </div>`;

  // ------------------------------------------------------------------ style: the values of the site, one to one
  const style = `
    :host {
      --text: #fff;
      --text-85: rgba(255, 255, 255, .85);
      --text-75: rgba(255, 255, 255, .75);
      --text-70: rgba(255, 255, 255, .7);
      --text-60: rgba(255, 255, 255, .6);
      --text-55: rgba(255, 255, 255, .55);
      --text-40: rgba(255, 255, 255, .4);
      --line-28: rgba(255, 255, 255, .28);
      --line-12: rgba(255, 255, 255, .12);
      --card-line: var(--lp-line, rgba(255, 255, 255, .07));
      --card-bg: var(--lp-bg, rgba(255, 255, 255, .02));
      --radius: var(--lp-radius, 28px);
      --pill-bg: rgba(12, 12, 14, .6);
      --font-ui: var(--lp-font, "Inter", system-ui, sans-serif);
      --font-big: var(--lp-font-big, "Plus Jakarta Sans", var(--font-ui));
      --ease-out: cubic-bezier(.22, 1, .36, 1);

      display: grid;
      width: 100%;
      max-width: 1024px;
      color: var(--text);
      color-scheme: dark;
      font: 400 14px/22px var(--font-ui);
      letter-spacing: normal;
      text-align: start;
      text-transform: none;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }
    :host([hidden]) { display: none; }
    *, *::before, *::after { box-sizing: border-box; }
    img, video, svg { display: block; max-width: 100%; }
    button, input { font: inherit; color: inherit; }
    button { padding: 0; background: none; border: 0; cursor: pointer; }
    [hidden] { display: none !important; }
    ::selection { background: rgba(255, 255, 255, .22); }
    :focus-visible { outline: 2px solid rgba(255, 255, 255, .6); outline-offset: 3px; border-radius: 8px; }

    .root { position: relative; display: grid; min-width: 0; isolation: isolate; }
    .frame { display: grid; min-width: 0; container-type: inline-size; }

    /* ---------------------------------------------------------------- the video behind the glass */
    .bg { position: absolute; inset: 0; z-index: -1; overflow: hidden; border-radius: var(--radius); background: #0a0a0a; }
    .bg__poster,
    .bg__video {
      position: absolute;
      inset: -24px;                                       /* the blur softens the edges; this keeps them out of sight */
      width: calc(100% + 48px);
      height: calc(100% + 48px);
      max-width: none;
      object-fit: cover;
      filter: blur(14px);
      transition: opacity 600ms linear, filter 600ms var(--ease-out), transform 600ms var(--ease-out);
    }
    .bg__video { opacity: 0; }
    .bg__video.is-ready { opacity: 1; }
    .bg__scrim {
      position: absolute;
      inset: 0;
      opacity: .55;
      background:
        radial-gradient(ellipse 48% 62% at 50% 50%, rgba(0, 0, 0, .62), rgba(0, 0, 0, .28) 62%, transparent 100%),
        radial-gradient(at 50% 35%, transparent 35%, rgba(0, 0, 0, .45) 100%);
    }
    .bg__dim { position: absolute; inset: 0; background: #060607; opacity: .5; transition: opacity 600ms linear; }
    .is-cinema :is(.bg__poster, .bg__video) { inset: 0; width: 100%; height: 100%; }

    /* ---------------------------------------------------------------- card */
    .player {
      position: relative;
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: var(--lp-height, 446px);
      overflow: hidden;
      border: 1px solid var(--card-line);
      border-radius: var(--radius);
      background: var(--card-bg);
    }
    .player__repo {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      width: fit-content;
      max-width: 100%;
      margin: 6px auto 4px;
      padding: 8px 16px;
      border: 1px solid var(--line-12);
      border-radius: 999px;
      font: 500 11px/15px var(--font-ui);
      color: var(--text-60);
      text-decoration: none;
      white-space: nowrap;
      transition: color 200ms linear, border-color 200ms linear;
    }
    .player__repo:hover { color: var(--text-85); border-color: var(--line-28); }
    :host([credit="off"]) .player__repo { display: none; }

    /* player row: cover on the left, title and artist above the controls */
    .player__row {
      display: grid;
      grid-template-columns: 75px minmax(0, 1fr);
      grid-template-rows: auto 1fr;
      column-gap: 11px;
      padding: 12px 20px 0 16px;
    }
    .player__cover {
      grid-column: 1;
      grid-row: 1 / 3;
      width: 75px;
      height: 74px;
      border-radius: 10px;
      object-fit: cover;
      background: rgba(255, 255, 255, .06);
    }
    .player__meta { grid-column: 2; grid-row: 1; min-width: 0; }
    .player__titleline {
      display: flex;
      align-items: center;
      gap: 10px;
      height: 19px;
      font: 600 16px/19px var(--font-ui);
      color: var(--text);
    }
    .player__title {
      min-width: 0;
      padding: 0;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      font: inherit;
      color: inherit;
      text-align: left;
    }
    .player__title:not(:disabled):hover { text-decoration: underline; text-underline-offset: 3px; }
    .player__title:disabled { cursor: default; }
    .player__artist {
      margin-top: 1px;
      font: 400 13px/17px var(--font-ui);
      color: var(--text-60);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* equalizer: three bars, moving while the song plays */
    .eq { display: flex; flex: none; align-items: flex-end; gap: 2px; height: 10px; }
    .eq i { width: 3px; height: 10px; border-radius: 1px; background: var(--text); transform: scaleY(.3); transform-origin: bottom; }
    .player[data-playing="true"] .eq i { animation: eq 900ms ease-in-out infinite; }
    .player[data-playing="true"] .eq i:nth-child(2) { animation-delay: -300ms; }
    .player[data-playing="true"] .eq i:nth-child(3) { animation-delay: -600ms; }
    @keyframes eq { 0%, 100% { transform: scaleY(.3); } 50% { transform: scaleY(1); } }

    /* the round buttons in the top right corner */
    .player__link {
      display: grid;
      place-items: center;
      flex: none;
      width: 28px;
      height: 28px;
      margin: -5px 0 0 -8px;
      border-radius: 50%;
      color: var(--text-55);
      transition: color 150ms linear, background-color 150ms linear;
    }
    .player__link:hover { color: var(--text); background: rgba(255, 255, 255, .08); }
    .player__link:last-child { margin-right: -6px; }
    .eq + .player__link { margin-left: auto; }
    @media (hover: none) {                                /* phones have volume keys; the title needs the room */
      .player__mute { display: none; }
      .player__mute + .player__link, .player__list[hidden] + .player__link { margin-left: auto; }
    }
    .player__list[aria-expanded="true"] { color: var(--text); background: rgba(255, 255, 255, .1); }
    [data-volume] :is(.icon-vol-off, .icon-vol-low, .icon-vol-high) { display: none; }
    [data-volume][data-level="off"] .icon-vol-off,
    [data-volume][data-level="low"] .icon-vol-low,
    [data-volume][data-level="high"] .icon-vol-high { display: block; }

    /* controls: bottom-aligned with the cover */
    .player__controls { grid-column: 2; grid-row: 2; align-self: end; display: flex; align-items: center; min-width: 0; }
    .player__skip { display: grid; place-items: center; width: 30px; height: 30px; color: rgba(255, 255, 255, .5); transition: color 150ms linear; }
    .player__skip:hover { color: var(--text); }
    .player__play {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      margin: 0 7px;
      border-radius: 50%;
      background: var(--text);
      color: #000;
      transition: transform 150ms var(--ease-out);
    }
    .player__play:hover { transform: scale(1.06); }
    .icon-pause { display: none; }
    .root.is-playing .icon-pause { display: block; }
    .root.is-playing [data-act="toggle"] .icon-play { display: none; }
    .player__play .icon-play { margin-left: 1px; }
    .player__time,
    .player__duration { flex: none; font: 400 13px/16px var(--font-ui); font-variant-numeric: tabular-nums; }
    .player__time { margin-left: 7px; color: var(--text-70); }
    .player__duration { margin-left: 12px; color: var(--text-85); }

    /* seek bar: a thin line, the thumb only appears when the pointer is on it. WebKit and Mozilla rules
       must stay apart: an unknown pseudo-element would drop the whole rule. */
    .player__seek {
      -webkit-appearance: none;
      appearance: none;
      flex: 1;
      min-width: 0;
      height: 20px;
      margin: 0 0 0 13px;
      padding: 0;
      background: transparent;
      cursor: pointer;
    }
    .player__seek::-webkit-slider-runnable-track {
      height: 4px;
      border-radius: 2px;
      background: linear-gradient(to right, var(--text) var(--p, 0%), rgba(255, 255, 255, .16) var(--p, 0%));
    }
    .player__seek::-moz-range-track {
      height: 4px;
      border-radius: 2px;
      background: linear-gradient(to right, var(--text) var(--p, 0%), rgba(255, 255, 255, .16) var(--p, 0%));
    }
    .player__seek::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: 10px;
      height: 10px;
      margin-top: -3px;
      border: 0;
      border-radius: 50%;
      background: var(--text);
      transform: scale(0);
      transition: transform 150ms var(--ease-out);
    }
    .player__seek::-moz-range-thumb {
      width: 10px;
      height: 10px;
      border: 0;
      border-radius: 50%;
      background: var(--text);
      transform: scale(0);
      transition: transform 150ms var(--ease-out);
    }
    .player__seek:is(:hover, :active, :focus-visible)::-webkit-slider-thumb { transform: scale(1); }
    .player__seek:is(:hover, :active, :focus-visible)::-moz-range-thumb { transform: scale(1); }

    /* ---------------------------------------------------------------- lyrics */
    .player__lyrics { position: relative; flex: 1; overflow: hidden; }
    .lyrics {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      will-change: transform;
    }
    .lyrics, .plain { transition: transform 350ms var(--ease-out), opacity 260ms linear; }
    .lyric {
      flex: none;
      height: 52px;
      max-width: 100%;
      padding: 0 24px;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      font: 700 30px/52px var(--font-ui);
      text-align: center;
      color: var(--text);
      opacity: 0;
      filter: blur(3px);
      transition: opacity 300ms linear, filter 300ms linear;
    }
    .lyric.is-active { opacity: 1; filter: none; }
    .lyric .w { transition: opacity 140ms linear; }
    .lyric.is-active .w { opacity: .5; }
    .lyric.is-active .w.is-sung { opacity: 1; }
    .lyric.is-near { opacity: .6; filter: blur(2px); }
    .lyric.is-far { opacity: .45; filter: blur(3px); }
    .lyric:hover { opacity: 1; }

    /* a song without lyrics: its cover, big, in a glow of its own colours */
    .plain { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; }
    .plain__stack { position: relative; width: 190px; height: 190px; animation: plain-in 600ms var(--ease-out) both; }
    .plain__stack img { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 22px; object-fit: cover; }
    .plain__glow { filter: blur(38px); opacity: .75; transform: scale(1.5); animation: plain-breathe 7s ease-in-out infinite; }
    .plain__art { box-shadow: 0 18px 44px rgba(0, 0, 0, .4); }
    .plain__note { font: 400 13px/17px var(--font-ui); color: var(--text-60); animation: plain-in 600ms 120ms var(--ease-out) both; }
    @keyframes plain-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
    @keyframes plain-breathe { 0%, 100% { opacity: .55; } 50% { opacity: .85; } }

    .player.no-cover .player__row { grid-template-columns: minmax(0, 1fr); }
    .player.no-cover :is(.player__meta, .player__controls) { grid-column: 1; }
    .player.no-cover :is(.player__cover, .plain__stack) { display: none; }

    /* ---------------------------------------------------------------- playlist: takes the place of the lyrics */
    .player.is-listing :is(.lyrics, .plain) { opacity: 0; pointer-events: none; }
    .playlist {
      position: absolute;
      inset: 0;
      display: grid;
      grid-template-rows: repeat(var(--rows), 46px);
      grid-auto-columns: minmax(0, 1fr);
      grid-auto-flow: column;
      align-content: safe center;
      gap: 2px 12px;
      margin: 0;
      padding: 12px 14px;
      overflow: hidden auto;
      overscroll-behavior: contain;
      scrollbar-width: none;
      list-style: none;
      mask-image: linear-gradient(to bottom, transparent, #000 12px calc(100% - 12px), transparent);
      opacity: 0;
      visibility: hidden;
      transition: opacity 200ms linear, visibility 200ms linear;
    }
    .playlist::-webkit-scrollbar { display: none; }
    .player.is-listing .playlist { opacity: 1; visibility: visible; transition: opacity 200ms linear; }
    .playlist li { min-width: 0; }
    .player.is-listing .playlist li { animation: playlist-in 420ms calc(60ms + var(--n) * 22ms) var(--ease-out) both; }
    @keyframes playlist-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
    .playlist__item {
      display: grid;
      grid-template-columns: 22px 38px minmax(0, 1fr) auto 34px;
      align-items: center;
      column-gap: 12px;
      width: 100%;
      height: 46px;
      padding: 0 12px 0 8px;
      border-radius: 12px;
      color: var(--text);
      text-align: left;
      transition: background-color 150ms linear;
    }
    .playlist__item:hover { background: rgba(255, 255, 255, .06); }
    .playlist__item[aria-current="true"] { background: rgba(255, 255, 255, .1); }
    .playlist__item:focus-visible { outline: 2px solid var(--line-28); outline-offset: -2px; }
    .playlist__num {
      display: grid;
      place-items: center;
      font: 500 12px/16px var(--font-ui);
      font-variant-numeric: tabular-nums;
      color: var(--text-40);
    }
    .playlist__num > * { grid-area: 1 / 1; }
    .playlist__num svg { color: var(--text); opacity: 0; }
    .playlist__num .eq { display: none; }
    .playlist__item:hover .playlist__num > span:first-child { opacity: 0; }
    .playlist__item:hover .playlist__num svg { opacity: 1; }
    .playlist__item[aria-current="true"] .playlist__num > :is(span:first-child, svg) { display: none; }
    .playlist__item[aria-current="true"] .eq { display: flex; }
    .playlist__item img { grid-column: 2; width: 38px; height: 38px; border-radius: 8px; object-fit: cover; }
    .playlist__text { grid-column: 3; display: flex; flex-direction: column; min-width: 0; }
    .playlist__title,
    .playlist__artist { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .playlist__title { font: 600 14px/18px var(--font-ui); }
    .playlist__artist { font: 400 12px/16px var(--font-ui); color: var(--text-60); }
    .playlist__time {
      grid-column: 5;
      font: 400 12px/16px var(--font-ui);
      font-variant-numeric: tabular-nums;
      color: var(--text-60);
      text-align: right;
      white-space: nowrap;
    }

    /* the phone layout, by the width of the player and not of the window */
    @container (max-width: 759.98px) {
      .player { min-height: 540px; }
      .player__repo { white-space: normal; text-align: center; border-radius: 18px; }
      .player__cover { grid-row: 1; }
      .player__controls, .player.no-cover .player__controls { grid-column: 1 / -1; grid-row: 2; margin-top: 14px; }
      .player__time { margin-left: 0; }
      .player__lyrics { flex: none; height: 400px; }
      .lyric { height: 40px; font-size: 22px; line-height: 40px; }
      .playlist { grid-template-rows: none; grid-auto-flow: row; grid-auto-rows: 52px; align-content: start; padding: 12px 8px; }
      .playlist__item { height: 52px; grid-template-columns: 22px 40px minmax(0, 1fr) auto 32px; column-gap: 10px; padding: 0 10px 0 6px; }
      .playlist__item img { width: 40px; height: 40px; }
    }

    /* ---------------------------------------------------------------- fullscreen lyrics */
    .root.is-cinema { position: fixed; inset: 0; z-index: 2147483647; background: #000; }
    .is-cinema .bg { border-radius: 0; }
    .is-cinema :is(.bg__poster, .bg__video) { filter: none; transform: scale(1.012); }
    .is-cinema .bg__dim { opacity: 0; }
    .is-cinema .frame { visibility: hidden; }
    .cinema { display: none; }
    .is-cinema .cinema {
      position: absolute;
      inset: 0;
      display: block;
      overflow: hidden;
      background: radial-gradient(ellipse 75% 60% at 50% 50%, rgba(0, 0, 0, .46), rgba(0, 0, 0, .2) 70%, rgba(0, 0, 0, .34));
      outline: none;
      animation: line-in 700ms linear 200ms both;
    }
    .cinema.is-quiet { cursor: none; }
    .cinema__stage { position: absolute; inset: 0; container-type: size; }
    .line {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 8cqh 6cqw;
      font-family: var(--font-big);
      font-weight: 800;
      font-size: min(var(--wide), var(--high));
      line-height: 1.06;
      letter-spacing: -.035em;
      text-align: center;
      text-shadow: 0 .05em .5em rgba(0, 0, 0, .5);
      animation: line-in 420ms var(--ease-out) both, line-push 9s linear both;
    }
    .line--s { --wide: 11cqw; --high: 30cqh; }
    .line--m { --wide: 8.2cqw; --high: 22cqh; }
    .line--l { --wide: 6.2cqw; --high: 16cqh; }
    .line p { max-width: 88cqw; margin: 0; text-wrap: balance; }
    .line small { margin-top: .9em; font: 500 clamp(14px, 1.5cqw, 24px)/1.4 var(--font-ui); letter-spacing: 0; color: var(--text-75); }
    .line span { display: inline-block; opacity: .16; translate: 0 .07em; transition: opacity 160ms linear, translate 420ms var(--ease-out); }
    .line span.is-sung { opacity: 1; translate: 0 0; }
    .line.is-out { opacity: 0; filter: blur(10px); translate: 0 -5cqh; animation: none; transition: opacity 320ms linear, filter 320ms linear, translate 320ms ease-in; }
    @keyframes line-in { from { opacity: 0; } to { opacity: 1; } }
    @keyframes line-push { from { scale: 1; } to { scale: 1.07; } }
    @container (max-aspect-ratio: 1/1) {
      .line--s { --wide: 19cqw; }
      .line--m { --wide: 14.5cqw; }
      .line--l { --wide: 11cqw; }
    }
    .cinema__bar {
      position: absolute;
      inset: auto 0 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 16px;
      padding: 40px 28px max(24px, env(safe-area-inset-bottom));
      background: linear-gradient(transparent, rgba(0, 0, 0, .5));
      transition: opacity 400ms linear;
    }
    .is-quiet .cinema__bar:not(:has(:focus-visible)) { opacity: 0; }
    .cinema__song { margin: 0; overflow: hidden; font: 400 13px/20px var(--font-ui); color: var(--text-70); text-overflow: ellipsis; white-space: nowrap; }
    .cinema__song b { margin-right: 6px; font-weight: 600; color: var(--text); }
    .cinema__controls { display: flex; align-items: center; gap: 8px; }
    .cinema__bar button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      min-width: 40px;
      height: 40px;
      border-radius: 999px;
      color: var(--text-85);
    }
    .cinema__bar button:hover { color: var(--text); background: rgba(255, 255, 255, .1); }
    .cinema__bar button:focus-visible { outline: 2px solid var(--text-70); outline-offset: 2px; }
    .cinema__bar .cinema__close { justify-self: end; padding: 0 11px; }
    .cinema__close kbd { font: 500 12px/16px var(--font-ui); color: var(--text-55); }
    @media (hover: none) { .cinema__close kbd { display: none; } }
    .cinema__progress { position: absolute; inset: auto 0 0; height: 2px; background: rgba(255, 255, 255, .7); transform: scaleX(var(--p, 0)); transform-origin: left; }

    /* ---------------------------------------------------------------- tooltip and toast */
    .tooltip, .toast {
      z-index: 30;
      border: 1.2px solid var(--line-12);
      background: var(--pill-bg);
      backdrop-filter: blur(16px) saturate(1.7);
      box-shadow: 0 8px 24px rgba(0, 0, 0, .3), inset 0 1px 0 rgba(255, 255, 255, .06);
      pointer-events: none;
      opacity: 0;
    }
    .tooltip { position: absolute; top: 0; left: 0; width: max-content; max-width: 200px; padding: 8px 12px; border-radius: 12px; transition: opacity 150ms linear; }
    .toast {
      position: fixed;
      left: 50%;
      bottom: 76px;
      padding: 10px 16px;
      border-radius: 999px;
      font: 500 13px/18px var(--font-ui);
      transform: translate(-50%, 8px);
      transition: opacity 200ms linear, transform 300ms var(--ease-out);
    }
    .tooltip.is-visible { opacity: 1; }
    .toast.is-visible { opacity: 1; transform: translate(-50%, 0); }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        transition-duration: .01ms !important;
        transition-delay: 0ms !important;
        animation-duration: .01ms !important;
        animation-delay: 0ms !important;
        animation-iteration-count: 1 !important;
      }
    }
  `;

  // ------------------------------------------------------------------ element
  let current = null;                     // the player on this page that hears the keyboard: the last one used

  class LyricPlayer extends HTMLElement {
    static get observedAttributes() { return ["tracks"]; }

    /** The tracks as an array; assigning one writes the attribute. */
    get tracks() {
      try {
        const list = JSON.parse(this.getAttribute("tracks") || "[]");
        return Array.isArray(list) ? list : [];
      } catch { return []; }
    }
    set tracks(list) { this.setAttribute("tracks", JSON.stringify(list)); }

    connectedCallback() {
      if (!this.ui) this.create();
      this.wirePage();
      current ??= this;
    }

    disconnectedCallback() {
      this.audio.pause();
      this.closeCinema();
      this.page.abort();
      if (current === this) current = null;
    }

    attributeChangedCallback(name, before, now) {
      if (this.ui && before !== now) this.setTracks();
    }

    create() {
      const shadow = this.attachShadow({ mode: "open" });
      shadow.append(template.content.cloneNode(true));
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(style);
      shadow.adoptedStyleSheets = [sheet];

      const $ = (selector) => shadow.querySelector(selector);
      this.ui = {
        root: $(".root"), card: $(".player"), cover: $(".player__cover"), title: $(".player__title"), artist: $(".player__artist"),
        list: $(".player__list"), full: $(".player__full"), time: $(".player__time"), duration: $(".player__duration"), seek: $(".player__seek"),
        area: $(".player__lyrics"), lyrics: $(".lyrics"), plain: $(".plain"), art: $(".plain__art"), glow: $(".plain__glow"), playlist: $(".playlist"),
        poster: $(".bg__poster"), video: $(".bg__video"),
        cinema: $(".cinema"), stage: $(".cinema__stage"), song: $(".cinema__song b"), by: $(".cinema__song span"), progress: $(".cinema__progress"),
        tooltip: $(".tooltip"), toast: $(".toast"),
      };
      this.audio = new Audio();
      this.audio.preload = "metadata";
      this.ui.video.muted = true;         // the attribute alone does not mute a cloned element

      this.index = 0;
      this.time = 0;
      this.pending = 0;                   // start position, applied once the metadata is there
      this.anchor = { time: 0, at: 0 };   // last timeupdate; the position is interpolated between
      this.lines = [];
      this.plan = [];                     // when every word of every line is sung
      this.rows = [];                     // the elements: { row, words }
      this.active = -2;
      this.sung = -1;
      this.offset = 0;
      this.pitch = 52;

      const saved = this.read();
      this.audio.volume = Math.min(1, Math.max(0, saved.volume ?? 1));
      this.audio.muted = Boolean(saved.muted);
      this.renderVolume();
      this.wire();
      this.setTracks(saved);
      new ResizeObserver(() => this.measure()).observe(this.ui.card);
    }

    // ---------------------------------------------------------------- storage
    get key() { return this.id ? `${STORE}:${this.id}` : STORE; }

    read() {
      try { return JSON.parse(localStorage.getItem(this.key)) ?? {}; } catch { return {}; }
    }

    save() {
      const { volume, muted } = this.audio;
      try { localStorage.setItem(this.key, JSON.stringify({ index: this.index, time: this.time, volume, muted })); } catch { /* full or blocked */ }
    }

    // ---------------------------------------------------------------- tracks
    trackId(track) { return String(track.id ?? slug(track.title)); }

    /** A song named in the address (?track=id) comes first, then the saved position. */
    setTracks(saved = {}) {
      this.audio.pause();
      this.list = this.tracks;
      const wanted = new URLSearchParams(location.search).get("track");
      const shared = wanted ? this.list.findIndex((track) => this.trackId(track) === wanted) : -1;
      this.renderPlaylist();
      if (shared >= 0) this.load(shared);
      else if (this.list[saved.index]) this.load(saved.index, saved.time);
      else this.load(0);
    }

    load(index, time = 0) {
      const track = this.list[index];
      if (!track) return;
      const { audio, ui } = this;
      this.index = index;
      this.pending = Number(time) || 0;
      audio.src = track.audio;
      this.setTime(this.pending);

      const cover = track.cover || "";
      ui.card.classList.toggle("no-cover", !cover);
      for (const img of [ui.cover, ui.art, ui.glow]) cover ? (img.src = cover) : img.removeAttribute("src");
      for (const node of [ui.title, ui.song]) node.textContent = track.title ?? "";
      for (const node of [ui.artist, ui.by]) node.textContent = track.artist ?? "";
      ui.duration.textContent = formatTime(track.duration);
      for (const item of ui.playlist.querySelectorAll(".playlist__item")) {
        if (Number(item.dataset.index) === index) item.setAttribute("aria-current", "true");
        else item.removeAttribute("aria-current");
      }
      this.loadVideo(track);
      void this.loadLyrics(track);
      if (current === this) this.announce();
    }

    /** `video` is one file or a ladder [{ src, type }]; the browser takes the first step it can play. */
    loadVideo(track) {
      const { video, poster } = this.ui;
      const steps = [track.video ?? []].flat().map((step) => (typeof step === "string" ? { src: step } : step)).filter((step) => step.src);
      const still = track.poster || (steps.length ? "" : track.cover) || "";      // a song without a video: its cover, blurred
      poster.hidden = !still;
      if (still) poster.src = still;
      video.classList.remove("is-ready");
      video.replaceChildren(...steps.map((step) => Object.assign(document.createElement("source"), { src: step.src, type: step.type ?? "" })));
      for (const source of video.children) if (!source.type) source.removeAttribute("type");
      video.load();
    }

    async loadLyrics(track) {
      this.build([]);
      let lines = [];
      if (track.lyrics) {
        try {
          const res = await fetch(track.lyrics);
          if (res.ok) lines = parseLrc(await res.text());
        } catch { /* no lyrics file: the cover takes their place */ }
      }
      if (this.list[this.index] !== track) return;        // another song was chosen in the meantime
      this.build(lines);
      this.ui.plain.hidden = lines.length > 0;
    }

    build(lines) {
      this.ui.plain.hidden = true;
      this.lines = lines;
      this.plan = planWords(lines);
      this.rows = lines.map((line, i) => {
        const row = el("button", "lyric");
        row.type = "button";
        const words = this.plan[i].map((word) => el("span", "w", word.text));
        words.forEach((word, k) => row.append(k ? " " : "", word));
        row.addEventListener("click", () => this.seekTo(line.time));
        return { row, words };
      });
      this.ui.lyrics.replaceChildren(...this.rows.map(({ row }) => row));
      this.shown = "";
      this.measure();
    }

    measure() {
      const { card, area } = this.ui;
      const [first, second] = this.rows;
      this.offset = card.clientHeight * ANCHOR - area.offsetTop;
      if (first) this.pitch = (second ? second.row.offsetTop - first.row.offsetTop : first.row.offsetHeight) || this.pitch;
      this.active = -2;
      this.render();
    }

    renderPlaylist() {
      const { ui, list } = this;
      const several = list.length > 1;
      ui.list.hidden = !several;
      ui.title.disabled = !several;
      ui.playlist.style.setProperty("--rows", Math.ceil(list.length / 2));
      ui.playlist.replaceChildren(...list.map((track, i) => {
        const li = el("li");
        li.style.setProperty("--n", i);
        const item = el("button", "playlist__item");
        item.type = "button";
        item.dataset.index = i;
        const num = el("span", "playlist__num");
        num.setAttribute("aria-hidden", "true");
        num.innerHTML = `<span>${i + 1}</span>${icon("play", 12, true)}${EQ}`;
        item.append(num);
        if (track.cover) item.append(Object.assign(el("img"), { alt: "", loading: "lazy", decoding: "async", src: track.cover }));
        const text = el("span", "playlist__text");
        text.append(el("span", "playlist__title", track.title ?? ""), el("span", "playlist__artist", track.artist ?? ""));
        item.append(text, el("span", "playlist__time", track.duration ? formatTime(track.duration) : ""));
        item.addEventListener("click", () => { void this.play(i, 0); this.showList(false); });
        li.append(item);
        return li;
      }));
      this.timed = false;
      this.showList(false);
    }

    /** Lengths that are not in the track data are read from the files, once the playlist is opened. */
    readDurations() {
      if (this.timed) return;
      this.timed = true;
      const cells = this.ui.playlist.querySelectorAll(".playlist__time");
      this.list.forEach((track, i) => {
        if (track.duration || !track.audio) return;
        const probe = new Audio();
        probe.preload = "metadata";
        probe.addEventListener("loadedmetadata", () => { cells[i].textContent = formatTime(probe.duration); probe.removeAttribute("src"); }, { once: true });
        probe.src = track.audio;
      });
    }

    showList(open, focus = false) {
      const { card, playlist, lyrics, plain, title, list } = this.ui;
      if (open === card.classList.contains("is-listing")) return;
      const inside = playlist.contains(this.shadowRoot.activeElement);
      card.classList.toggle("is-listing", open);
      playlist.inert = !open;
      lyrics.inert = open;
      plain.inert = open;
      for (const button of [title, list]) button.setAttribute("aria-expanded", String(open));
      if (open) {
        this.readDurations();
        const item = playlist.querySelector('[aria-current="true"]');
        if (item) playlist.scrollTop = item.offsetTop - (playlist.clientHeight - item.offsetHeight) / 2;
        if (focus) item?.focus({ preventScroll: true });
      } else if (inside) list.focus({ preventScroll: true });
    }

    // ---------------------------------------------------------------- playback
    async play(index = this.index, time = -1) {
      if (index !== this.index) this.load(index, time);
      else if (time >= 0) this.seekTo(time);
      this.activate();
      try { await this.audio.play(); } catch { /* refused by the browser: the button stays on "play" */ }
    }

    toggle() {
      if (this.audio.paused) void this.play();
      else this.audio.pause();
    }

    next() { if (this.list.length) void this.play((this.index + 1) % this.list.length, 0); }

    previous() {
      if (this.time > 3) this.seekTo(0);
      else if (this.list.length) void this.play((this.index - 1 + this.list.length) % this.list.length, 0);
    }

    seekTo(time) {
      const { audio } = this;
      const known = Number.isFinite(audio.duration) && audio.readyState > 0;
      const target = Math.max(0, Math.min(time, known ? audio.duration : Infinity));
      if (known) audio.currentTime = target;
      else this.pending = target;
      this.setTime(target);
      this.syncVideo();
    }

    setTime(time) {
      this.time = time;
      this.anchor = { time, at: performance.now() };
      this.render();
    }

    /** Keeps the muted video on the timeline of the audio; a video shorter than the song starts over. */
    syncVideo() {
      const { video } = this.ui;
      if (!(video.duration > 0)) return;
      const target = this.time % video.duration;
      if (Math.abs(video.currentTime - target) > DRIFT) video.currentTime = target;
    }

    setVolume(level, muted = false) {
      this.audio.volume = Math.max(0, Math.min(1, level));
      this.audio.muted = muted || level <= 0;
      this.renderVolume();
      this.save();
    }

    renderVolume() {
      const { audio } = this;
      const level = audio.muted ? 0 : audio.volume;
      for (const node of this.shadowRoot.querySelectorAll("[data-volume]")) node.dataset.level = level === 0 ? "off" : level < 0.5 ? "low" : "high";
      for (const button of this.shadowRoot.querySelectorAll('[data-act="mute"]')) button.setAttribute("aria-label", level === 0 ? "unmute" : "mute");
    }

    // ---------------------------------------------------------------- drawing
    tick() {
      this.frame = requestAnimationFrame(() => this.tick());
      if (this.audio.readyState < 3) this.anchor.at = performance.now();       // still loading: the lyrics wait for the sound
      this.time = Math.min(this.anchor.time + (performance.now() - this.anchor.at) / 1000, this.audio.duration || Infinity);
      this.render();
    }

    render() {
      const { ui, time: now, rows } = this;
      const duration = this.audio.duration || 0;
      const share = duration ? Math.min(1, now / duration) : 0;
      ui.time.textContent = formatTime(now);
      if (!this.dragging) ui.seek.value = String(now);
      ui.seek.style.setProperty("--p", `${share * 100}%`);

      const index = activeLine(this.lines, now);
      if (index !== this.active) {
        this.active = index;
        this.sung = -1;
        ui.lyrics.style.transform = `translateY(${(this.offset - (index + 0.5) * this.pitch).toFixed(1)}px)`;
        rows.forEach(({ row }, i) => {
          const distance = Math.abs(i - index);
          row.classList.toggle("is-active", distance === 0);
          row.classList.toggle("is-near", distance === 1);
          row.classList.toggle("is-far", distance === 2);
        });
      }
      if (index >= 0) {
        const count = this.plan[index].filter((word) => word.time <= now).length;
        if (count !== this.sung) {
          this.sung = count;
          rows[index].words.forEach((word, k) => word.classList.toggle("is-sung", k < count));
        }
      }
      if (this.isCinema) this.renderCinema(now, share);
    }

    // ---------------------------------------------------------------- fullscreen lyrics
    get isCinema() { return this.ui.root.classList.contains("is-cinema"); }

    openCinema() {
      if (this.isCinema) return;
      const { root, stage, cinema } = this.ui;
      this.before = this.style.height;
      this.style.height = `${this.offsetHeight}px`;        // the page underneath keeps its place
      this.showList(false);
      stage.replaceChildren();
      this.shown = "";
      root.classList.add("is-cinema");
      cinema.focus({ preventScroll: true });
      root.requestFullscreen?.().catch(() => {});           // refused, or an iPhone: it still fills the window
      if (this.audio.paused) void this.play();
      this.render();
      this.stir();
    }

    closeCinema() {
      if (!this.isCinema) return;
      this.ui.root.classList.remove("is-cinema");
      this.style.height = this.before;
      clearTimeout(this.quiet);
      if (document.fullscreenElement === this) void document.exitFullscreen().catch(() => {});
      this.ui.full.focus({ preventScroll: true });
    }

    /** What stands on the stage: "title", "break" or the number of a line. */
    scene(now) {
      const i = activeLine(this.lines, now);
      if (i < 0) return "title";
      if (!this.lines[i].text) return "break";
      const over = now - this.plan[i].at(-1).time;
      const next = this.lines[i + 1]?.time;
      if (next === undefined) return over > HOLD_S * 2 ? "title" : String(i);
      return over > HOLD_S && next - (now - over) > HOLD_S + BREAK_S ? "break" : String(i);
    }

    renderCinema(now, share) {
      const { stage, progress } = this.ui;
      const scene = this.scene(now);
      if (scene !== this.shown) {
        this.shown = scene;
        for (const old of stage.querySelectorAll(".line:not(.is-out)")) {
          old.classList.add("is-out");
          setTimeout(() => old.remove(), 340);
        }
        this.stageWords = [];
        if (scene !== "break") {
          const track = this.list[this.index] ?? {};
          const title = scene === "title";
          const texts = title ? splitWords(track.title ?? "") : this.plan[Number(scene)].map((word) => word.text);
          const length = texts.join(" ").length;
          const line = el("div", `line line--${length <= 16 ? "s" : length <= 38 ? "m" : "l"}`);
          const text = el("p");
          const words = texts.map((word) => el("span", title ? "is-sung" : "", word));
          words.forEach((word, k) => text.append(k ? " " : "", word));
          line.append(text);
          if (title) line.append(el("small", "", track.artist ?? ""));
          else this.stageWords = words;
          stage.append(line);
        }
      }
      this.stageWords.forEach((word, k) => word.classList.toggle("is-sung", this.plan[Number(scene)][k].time <= now));
      progress.style.setProperty("--p", String(share));
    }

    stir() {
      const { cinema } = this.ui;
      cinema.classList.remove("is-quiet");
      clearTimeout(this.quiet);
      this.quiet = setTimeout(() => cinema.classList.add("is-quiet"), QUIET_MS);
    }

    // ---------------------------------------------------------------- small helpers
    toast(message) {
      const { toast } = this.ui;
      toast.textContent = message;
      toast.classList.add("is-visible");
      clearTimeout(this.toasting);
      this.toasting = setTimeout(() => toast.classList.remove("is-visible"), 2200);
    }

    async copyLink() {
      const track = this.list[this.index];
      if (!track) return;
      const url = new URL(location.href);
      url.search = "";
      url.searchParams.set("track", this.trackId(track));
      url.hash = this.id;
      try {
        await navigator.clipboard.writeText(url.href);
        this.toast("song link copied");
      } catch { this.toast(url.href); }                    // no https or not allowed: the link itself is shown
    }

    tooltip(target) {
      const { root, tooltip } = this.ui;
      tooltip.classList.toggle("is-visible", Boolean(target));
      if (!target) return;
      tooltip.textContent = target.dataset.tooltip;
      const box = target.getBoundingClientRect();
      const base = root.getBoundingClientRect();
      const left = Math.max(8, Math.min(box.left + box.width / 2 - tooltip.offsetWidth / 2, innerWidth - tooltip.offsetWidth - 8));
      const above = box.top - tooltip.offsetHeight - 10;
      const top = above < 8 ? box.bottom + 10 : above;     // above the button, below it when there is no room
      tooltip.style.transform = `translate(${Math.round(left - base.left)}px, ${Math.round(top - base.top)}px)`;
    }

    // ---------------------------------------------------------------- events
    wire() {
      const { audio, ui } = this;
      const acts = {
        toggle: () => this.toggle(),
        prev: () => this.previous(),
        next: () => this.next(),
        link: () => void this.copyLink(),
        mute: () => this.setVolume(audio.volume || 1, !audio.muted),
        list: (event) => this.showList(!ui.card.classList.contains("is-listing"), event.detail === 0),     // 0: from the keyboard
        cinema: () => (this.isCinema ? this.closeCinema() : this.openCinema()),
      };
      ui.root.addEventListener("click", (event) => acts[event.target.closest("[data-act]")?.dataset.act]?.(event));
      ui.root.addEventListener("pointerdown", () => { current = this; });

      audio.addEventListener("loadedmetadata", () => {
        ui.seek.max = String(audio.duration || 0);
        ui.duration.textContent = formatTime(audio.duration);
        if (this.pending > audio.duration - 2) this.pending = 0;       // a start at the very end starts over
        this.seekTo(this.pending);
        this.pending = 0;
      });
      audio.addEventListener("play", () => {
        this.setTime(audio.currentTime);
        this.setPlaying(true);
        void ui.video.play().catch(() => {});                          // refused, or no video: the poster stays
        cancelAnimationFrame(this.frame);
        this.tick();
      });
      audio.addEventListener("pause", () => {
        cancelAnimationFrame(this.frame);
        ui.video.pause();
        this.setPlaying(false);
        this.setTime(this.pending || audio.currentTime);
        this.save();
      });
      audio.addEventListener("timeupdate", () => {
        if (audio.readyState === 0) return;
        this.anchor = { time: audio.currentTime, at: performance.now() };
        if (!audio.paused) this.save();
      });
      audio.addEventListener("ended", () => this.next());

      ui.video.addEventListener("loadeddata", () => ui.video.classList.add("is-ready"));
      ui.video.addEventListener("timeupdate", () => this.syncVideo());
      ui.video.addEventListener("loadedmetadata", () => {
        this.syncVideo();
        if (!audio.paused) void ui.video.play().catch(() => {});
      });

      ui.seek.addEventListener("pointerdown", () => { this.dragging = true; });
      ui.seek.addEventListener("input", () => this.seekTo(Number(ui.seek.value)));

      ui.playlist.addEventListener("keydown", (event) => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const items = [...ui.playlist.querySelectorAll(".playlist__item")];
        items[items.indexOf(this.shadowRoot.activeElement) + step]?.focus();
      });

      const tip = (event) => this.tooltip(event.target.closest("[data-tooltip]"));
      for (const type of ["pointerover", "focusin"]) ui.root.addEventListener(type, tip);
      for (const type of ["pointerleave", "focusout", "pointerdown"]) ui.root.addEventListener(type, () => this.tooltip(null));
      for (const type of ["pointermove", "pointerdown", "focusin"]) ui.cinema.addEventListener(type, () => this.stir(), { passive: true });
    }

    setPlaying(playing) {
      const { root, card } = this.ui;
      root.classList.toggle("is-playing", playing);
      card.dataset.playing = String(playing);
      for (const button of root.querySelectorAll('[data-act="toggle"]')) button.setAttribute("aria-label", playing ? "pause" : "play");
      if ("mediaSession" in navigator && current === this) navigator.mediaSession.playbackState = playing ? "playing" : "paused";
    }

    /** One player at a time: the others on the page pause, and this one has the keyboard and the lock screen. */
    activate() {
      for (const other of document.querySelectorAll(this.localName)) if (other !== this) other.audio?.pause();
      current = this;
      this.announce();
    }

    announce() {
      const track = this.list[this.index];
      if (!("mediaSession" in navigator) || !track) return;
      const session = navigator.mediaSession;
      session.metadata = new MediaMetadata({
        title: track.title ?? "",
        artist: track.artist ?? "",
        artwork: track.cover ? [{ src: new URL(track.cover, document.baseURI).href }] : [],
      });
      const handlers = {
        play: () => void this.play(),
        pause: () => this.audio.pause(),
        previoustrack: () => this.previous(),
        nexttrack: () => this.next(),
        seekto: (details) => { if (details.seekTime != null) this.seekTo(details.seekTime); },
      };
      for (const [action, handler] of Object.entries(handlers)) {
        try { session.setActionHandler(action, handler); } catch { /* the browser does not know this action */ }
      }
    }

    /** Listeners outside the element; they go when it leaves the page. */
    wirePage() {
      this.page = new AbortController();
      const { signal } = this.page;
      addEventListener("keydown", (event) => this.onKey(event), { signal });
      addEventListener("pointerup", () => { this.dragging = false; }, { signal });
      addEventListener("pagehide", () => this.save(), { signal });
      document.addEventListener("click", (event) => { if (!event.composedPath().includes(this.ui.card)) this.showList(false); }, { signal });
      document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement) this.closeCinema(); }, { signal });   // Esc in fullscreen only reaches the browser
    }

    onKey(event) {
      if (current !== this || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.composedPath()[0];
      const on = (selector) => target instanceof Element && Boolean(target.closest(selector));
      if (on("input:not([type='range']), textarea, select, [contenteditable]")) return;       // somebody is typing
      const key = event.key.toLowerCase();

      if (key === "escape") {
        if (this.isCinema) this.closeCinema();
        else this.showList(false);
        return;
      }
      if (on("input[type='range']") && target !== this.ui.seek) return;                        // another slider keeps its keys
      const steps = { arrowright: this.time + 5, arrowleft: this.time - 5 };
      if (target === this.ui.seek) Object.assign(steps, { pageup: this.time + 30, pagedown: this.time - 30, home: 0, end: this.audio.duration || 0 });
      if (key in steps) this.seekTo(steps[key]);
      else if (event.code === "Space" && !on("button, a, summary")) this.toggle();             // a button handles Space itself
      else if (key === "l" && !event.repeat) this.isCinema ? this.closeCinema() : this.openCinema();
      else if (key === "m" && !event.repeat) this.setVolume(this.audio.volume || 1, !this.audio.muted);
      else return;
      event.preventDefault();
    }
  }

  if (!customElements.get("lyric-player")) customElements.define("lyric-player", LyricPlayer);
})();
