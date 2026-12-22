# lyric-player

a fully self-built music player with synced lyrics and music video — as one custom element. no framework, no player library, no third-party calls from the visitor's browser. built for [41asus.xyz-style sites](https://github.com/41asus): dark, glass, lowercase.

![preview](preview.png)

## what it does

- **one `<lyric-player>` element** with your tracks as json
- **word-synced lyrics**: standard `.lrc`, enhanced lrc with per-word times (`<mm:ss.xx>`) lights up word by word; plain lrc spreads the words over the line
- **the song's own music video** as background, in sync with the audio; you give a source ladder (av1 / vp9 / h264) and the browser picks what it can play
- click a lyric line to seek there
- playlist, volume, keyboard (space, arrows), position saved in localstorage
- media session: lock-screen controls on phones

## use it

```html
<script type="module" src="lyric-player.js"></script>

<lyric-player
  tracks='[
    {
      "title": "demo",
      "artist": "lyric-player",
      "audio": "demo/demo.m4a",
      "video": "demo/demo.mp4",
      "lyrics": "demo/demo.lrc",
      "cover": ""
    }
  ]'
></lyric-player>
```

track fields:

| field | what |
| --- | --- |
| `title`, `artist` | shown in the player |
| `audio` | the song (m4a/mp3; `-14 lufs` keeps them level) |
| `video` | the music video, played muted behind everything, synced to the audio |
| `lyrics` | an `.lrc` file, plain or word-timed |
| `cover` | optional cover image |

open `demo/index.html` for a running example (self-made tone + colour video, no rights attached).

## the style is yours

the player inherits your page: it renders in `currentColor` and a few css variables —

```css
lyric-player {
  --lp-bg: rgba(255, 255, 255, .02);      /* the glass card */
  --lp-line: rgba(255, 255, 255, .12);    /* borders */
  --lp-radius: 28px;
  --lp-font: "Inter", system-ui, sans-serif;
}
```

no css file to include, nothing to override with `!important`.

## getting word-timed lyrics

lrc files from the usual databases are line-synced. if your song's video has captions, tools can move the lines onto the video and time every word — see the site this player was built for. without word times the player interpolates: each line's words light up spread over its duration, which already reads well.

## license

mit — use it, ship it, sell it. keep the note in the file if you like, drop it if you don't.

## source of this player

built as the player of a personal site, extracted unchanged in spirit: vanilla typescript turned into this single file, no dependencies.
