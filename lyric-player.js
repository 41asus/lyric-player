// lyric-player: a fully self-built music player with synced lyrics and music video.
// One custom element, vanilla, no dependencies — extracted from the player of a personal site.
// Word-synced lyrics (plain or enhanced lrc), the song's own video behind everything, playlist,
// keyboard, saved position, media session. MIT.
(() => {
  const RAMP = 0.9;                       // how much of the line may lie in the future while scrolling
  const STORE = "lyric-player";

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const splitWords = (line) => line.text.split(/(\s+)/).filter((part) => part.length > 0);
  const parseTime = (tag) => {
    const m = /^\[(\d+):(\d+)(?:[.:](\d{1,3}))?\]/.exec(tag);
    if (!m) return null;
    const frac = m[3] ? Number(`0.${m[3]}`) : 0;
    return Number(m[1]) * 60 + Number(m[2]) + frac;
  };

  /** Parses .lrc text into lines; enhanced word tags (<mm:ss.xx>) become per-word times. */
  function parseLrc(text) {
    const lines = [];
    for (const raw of String(text ?? "").split(/\r?\n/)) {
      const tags = [...raw.matchAll(/\[(\d+:\d+(?:[.:]\d{1,3})?)\]/g)];
      if (!tags.length) continue;
      let body = raw.slice(tags[tags.length - 1].index + tags[tags.length - 1][0].length);
      const words = [];
      const wordTags = [...body.matchAll(/<(\d+):(\d+)(?:[.:](\d{1,3}))?>/g)];
      let plain = body;
      if (wordTags.length) {
        plain = body.replace(/<\d+:\d+(?:[.:]\d{1,3})?>/g, "");
        let at = 0;
        for (const piece of plain.split(/(\s+)/)) {
          if (piece.trim().length && wordTags[at]) {
            const t = wordTags[at];
            words.push(Number(t[1]) * 60 + Number(t[2]) + (t[3] ? Number(`0.${t[3]}`) : 0));
            at += 1;
          } else words.push(null);
        }
      }
      for (const tag of tags) {
        const time = parseTime(`[${tag[1]}]`);
        if (time == null) continue;
        lines.push({ time, text: plain.trim(), words: wordTags.length ? words : null });
      }
    }
    lines.sort((a, b) => a.time - b.time);
    for (let i = 0; i < lines.length; i += 1) lines[i].end = lines[i + 1]?.time ?? lines[i].time + 5;
    return lines;
  }

  /** Word times: real ones, or spread over the line's time. */
  function planWords(line) {
    const parts = splitWords(line);
    const words = parts.map((part, i) => ({ part, time: line.words?.[i] ?? null }));
    if (words.some((w) => w.time == null)) {
      const singable = words.filter((w) => w.part.trim().length);
      const span = Math.max(0.5, line.end - line.time - 0.2);
      let index = 0;
      for (const word of words) {
        if (!word.part.trim().length) continue;
        word.time = line.time + (span * index) / Math.max(1, singable.length - 1 || 1);
        index += 1;
      }
    }
    return words;
  }

  const template = document.createElement("template");
  template.innerHTML = `
    <div class="lp" part="card">
      <video class="lp__video" muted playsinline loop preload="metadata"></video>
      <div class="lp__dim"></div>
      <div class="lp__inner">
        <div class="lp__head">
          <img class="lp__cover" alt="" hidden>
          <div class="lp__meta">
            <div class="lp__titleline">
              <span class="lp__title"></span>
              <button class="lp__list" type="button" aria-label="playlist" hidden>≡</button>
            </div>
            <span class="lp__artist"></span>
          </div>
        </div>
        <ol class="lp__lyrics" aria-label="lyrics"></ol>
        <div class="lp__none" hidden>no lyrics for this one</div>
        <div class="lp__controls">
          <button class="lp__skip" data-skip="-1" aria-label="previous">⏮</button>
          <button class="lp__play" aria-label="play">▶</button>
          <button class="lp__skip" data-skip="1" aria-label="next">⏭</button>
          <span class="lp__time"></span>
          <input class="lp__seek" type="range" min="0" max="0" step="0.1" value="0" aria-label="position">
          <span class="lp__duration"></span>
          <button class="lp__mute" aria-label="mute">🔊</button>
        </div>
      </div>
      <ol class="lp__playlist" aria-label="tracks" hidden></ol>
    </div>`;

  const style = `
    :host { display: block; color: inherit; font-family: var(--lp-font, system-ui, sans-serif); }
    .lp { position: relative; display: flex; flex-direction: column; overflow: hidden;
      border: 1px solid var(--lp-line, rgba(128,128,128,.25)); border-radius: var(--lp-radius, 20px);
      background: var(--lp-bg, rgba(20,20,24,.4)); min-height: 380px; }
    .lp__video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: .55; }
    .lp__dim { position: absolute; inset: 0; background: linear-gradient(rgba(0,0,0,.25), rgba(0,0,0,.55)); }
    .lp__inner { position: relative; z-index: 1; display: flex; flex-direction: column; flex: 1; padding: 18px 20px; gap: 12px; }
    .lp__head { display: flex; gap: 14px; align-items: center; }
    .lp__cover { width: 64px; height: 64px; border-radius: 12px; object-fit: cover; }
    .lp__titleline { display: flex; align-items: center; gap: 10px; }
    .lp__title { font-size: 18px; font-weight: 600; }
    .lp__artist { font-size: 13px; opacity: .65; }
    button { all: unset; cursor: pointer; opacity: .7; font-size: 15px; }
    button:hover { opacity: 1; }
    .lp__lyrics { flex: 1; overflow-y: auto; scrollbar-width: none; margin: 0; padding: 0 4px; list-style: none;
      font-size: 15px; line-height: 1.55; mask-image: linear-gradient(transparent, black 12%, black 82%, transparent); }
    .lp__lyrics li { padding: 3px 0; opacity: .38; transition: opacity .25s; text-align: left; }
    .lp__lyrics li.is-active { opacity: 1; }
    .lp__lyrics li.is-near { opacity: .66; }
    .lp__lyrics .w { transition: opacity .2s; }
    .lp__lyrics .w.is-sung { opacity: 1; }
    .lp__lyrics .w:not(.is-sung) { opacity: .5; }
    .lp__none { flex: 1; display: grid; place-items: center; opacity: .4; font-size: 13px; }
    .lp__controls { display: flex; align-items: center; gap: 10px; font-size: 12px; }
    .lp__seek { all: unset; flex: 1; height: 4px; border-radius: 2px; background: rgba(128,128,128,.35); position: relative; }
    .lp__seek::before { content: ""; position: absolute; inset: 0; width: var(--p, 0%); border-radius: 2px; background: currentColor; }
    .lp__playlist { position: absolute; inset: 0; z-index: 2; margin: 0; padding: 16px; list-style: none; overflow-y: auto;
      background: var(--lp-bg, rgba(20,20,24,.92)); }
    .lp__playlist li button { all: unset; display: flex; width: 100%; gap: 10px; padding: 8px; border-radius: 8px; cursor: pointer; }
    .lp__playlist li button:hover, .lp__playlist li button[aria-current] { background: rgba(128,128,128,.15); }
    .lp__playlist img { width: 32px; height: 32px; border-radius: 6px; object-fit: cover; }
  `;

  class LyricPlayer extends HTMLElement {
    static get observedAttributes() { return ["tracks"]; }

    connectedCallback() {
      if (this.shadow) return;
      this.shadow = this.attachShadow({ mode: "open" });
      this.shadow.append(template.content.cloneNode(true));
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(style);
      this.shadow.adoptedStyleSheets = [sheet];

      const $ = (sel) => this.shadow.querySelector(sel);
      this.ui = {
        video: $(".lp__video"), title: $(".lp__title"), artist: $(".lp__artist"), cover: $(".lp__cover"),
        lyrics: $(".lp__lyrics"), none: $(".lp__none"), play: $(".lp__play"), seek: $(".lp__seek"),
        time: $(".lp__time"), duration: $(".lp__duration"), mute: $(".lp__mute"),
        playlist: $(".lp__playlist"), listBtn: $(".lp__list"),
      };
      this.audio = new Audio();
      this.audio.preload = "metadata";
      this.index = 0;
      this.lines = [];
      this.built = null;
      this.wire();
      this.load();
    }

    attributeChangedCallback() { if (this.shadow) this.load(); }

    get tracks() {
      try { return JSON.parse(this.getAttribute("tracks") || "[]"); } catch { return []; }
    }

    wire() {
      const { audio, ui } = this;
      ui.play.addEventListener("click", () => (audio.paused ? audio.play() : audio.pause()));
      for (const button of this.shadow.querySelectorAll("[data-skip]")) {
        button.addEventListener("click", () => this.skip(Number(button.dataset.skip)));
      }
      ui.mute.addEventListener("click", () => { audio.muted = !audio.muted; });
      ui.listBtn.addEventListener("click", () => { ui.playlist.hidden = !ui.playlist.hidden; });
      ui.seek.addEventListener("input", () => { audio.currentTime = Number(ui.seek.value); });
      audio.addEventListener("play", () => { ui.play.textContent = "⏸"; void ui.video.play(); this.frame(); });
      audio.addEventListener("pause", () => { ui.play.textContent = "▶"; ui.video.pause(); cancelAnimationFrame(this.raf); this.save(); });
      audio.addEventListener("loadedmetadata", () => { ui.seek.max = String(audio.duration); ui.duration.textContent = this.fmt(audio.duration); });
      audio.addEventListener("ended", () => this.skip(1));
      audio.addEventListener("timeupdate", () => this.save());
      addEventListener("keydown", (event) => {
        if (event.target instanceof Element && event.target.closest("input, textarea")) return;
        if (event.code === "Space") { event.preventDefault(); ui.play.click(); }
        if (event.key === "ArrowRight") audio.currentTime += 5;
        if (event.key === "ArrowLeft") audio.currentTime -= 5;
      });
      if ("mediaSession" in navigator) {
        navigator.mediaSession.setActionHandler("play", () => audio.play());
        navigator.mediaSession.setActionHandler("pause", () => audio.pause());
        navigator.mediaSession.setActionHandler("nexttrack", () => this.skip(1));
        navigator.mediaSession.setActionHandler("previoustrack", () => this.skip(-1));
      }
    }

    async load(index = this.index, autoplay = false) {
      const track = this.tracks[index];
      if (!track) return;
      this.index = index;
      this.audio.src = track.audio;
      this.ui.title.textContent = track.title ?? "";
      this.ui.artist.textContent = track.artist ?? "";
      if (track.cover) { this.ui.cover.src = track.cover; this.ui.cover.hidden = false; } else this.ui.cover.hidden = true;
      this.ui.video.src = track.video ?? "";
      this.lines = [];
      this.built = null;
      this.ui.lyrics.replaceChildren();
      try {
        const res = await fetch(track.lyrics ?? "", { cache: "force-cache" });
        if (res.ok) {
          this.lines = parseLrc(await res.text());
          this.build();
        }
      } catch { /* no lyrics file: the player just shows the note */ }
      this.ui.none.hidden = this.lines.length > 0;
      this.renderPlaylist();
      if ("mediaSession" in navigator && track.title) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artist ?? "", artwork: track.cover ? [{ src: track.cover }] : [] });
      }
      if (autoplay) void this.audio.play();
    }

    build() {
      const { ui } = this;
      this.built = this.lines.map((line) => {
        const li = document.createElement("li");
        for (const word of planWords(line)) {
          const span = document.createElement("span");
          span.className = "w";
          span.textContent = word.part;
          li.append(span);
        }
        li.addEventListener("click", () => { this.audio.currentTime = line.time + 0.05; });
        ui.lyrics.append(li);
        return { line, li, words: [...li.children] };
      });
    }

    frame() {
      this.raf = requestAnimationFrame(() => this.frame());
      const t = this.audio.currentTime;
      this.ui.seek.value = String(t);
      this.ui.seek.style.setProperty("--p", `${this.audio.duration ? (t / this.audio.duration) * 100 : 0}%`);
      this.ui.time.textContent = this.fmt(t);
      if (!this.built) return;
      let active = -1;
      for (let i = 0; i < this.built.length; i += 1) if (this.built[i].line.time <= t) active = i;
      for (let i = 0; i < this.built.length; i += 1) {
        const row = this.built[i];
        row.li.classList.toggle("is-active", i === active);
        row.li.classList.toggle("is-near", i >= active - 1 && i <= active + 2 && i !== active);
        for (let w = 0; w < row.words.length; w += 1) {
          const word = row.words[w];
          row.line.words && word.classList.toggle("is-sung", i < active || (i === active && t >= (row.line.words[w] ?? Infinity)));
        }
        if (!row.line.words && i < active) for (const word of row.words) word.classList.add("is-sung");
        if (i > active + 2) for (const word of row.words) word.classList.remove("is-sung");
      }
      const current = this.built[active];
      if (current) {
        const box = this.ui.lyrics;
        const target = current.li.offsetTop - box.clientHeight * 0.35;
        box.scrollTo({ top: Math.max(0, target * RAMP + box.scrollTop * (1 - RAMP)), behavior: "instant" });
      }
      // the video follows the audio
      if (this.ui.video.src && Math.abs(this.ui.video.currentTime - t) > 0.3) this.ui.video.currentTime = t;
    }

    renderPlaylist() {
      const { ui } = this;
      ui.listBtn.hidden = this.tracks.length < 2;
      ui.playlist.replaceChildren();
      this.tracks.forEach((track, i) => {
        const li = document.createElement("li");
        const button = document.createElement("button");
        if (i === this.index) button.setAttribute("aria-current", "true");
        if (track.cover) {
          const img = document.createElement("img");
          img.src = track.cover; img.alt = "";
          button.append(img);
        }
        const title = document.createElement("span");
        title.textContent = track.title ?? "";
        button.append(title);
        button.addEventListener("click", () => { ui.playlist.hidden = true; this.load(i, true); });
        li.append(button);
        ui.playlist.append(li);
      });
    }

    skip(delta) {
      const next = (this.index + delta + this.tracks.length) % this.tracks.length;
      this.load(next, !this.audio.paused);
    }

    fmt(seconds) {
      if (!Number.isFinite(seconds)) return "0:00";
      const m = Math.floor(seconds / 60);
      const s = Math.floor(seconds % 60);
      return `${m}:${String(s).padStart(2, "0")}`;
    }

    save() {
      try { localStorage.setItem(STORE, JSON.stringify({ index: this.index, time: this.audio.currentTime })); } catch { /* full or blocked */ }
    }
  }

  customElements.define("lyric-player", LyricPlayer);
})();
