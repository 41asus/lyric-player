# lyric-player

the music player of [41asus.pages.dev](https://41asus.pages.dev) as one custom element: synced lyrics, the song's own music video, no framework, no player library, no third-party calls from the visitor's browser.

![preview](preview.png)

## what it does

- **one `<lyric-player>` element** with your tracks as json
- **word-synced lyrics**: enhanced lrc with per-word times (`<mm:ss.xx>`) lights up word by word; plain lrc spreads the words over the line
- **the song's own music video**, blurred inside the card, behind the lyrics, and in sync with the audio
- **fullscreen lyrics**: one line at a time, huge, over the sharp video
- click a lyric line to seek there
- playlist, mute, a link to the current song (`?track=id`), song and position saved in localstorage
- a song without lyrics shows its cover instead
- media session: lock-screen controls on phones

## use it

```html
<link rel="stylesheet" href="fonts/fonts.css">
<script type="module" src="lyric-player.js"></script>

<lyric-player
  tracks='[
    {
      "title": "demo",
      "artist": "lyric-player",
      "audio": "demo/demo.m4a",
      "video": "demo/demo.mp4",
      "lyrics": "demo/demo.lrc",
      "cover": "demo/demo.webp"
    }
  ]'
></lyric-player>
```

`fonts/fonts.css` brings the two fonts of the site (inter, plus jakarta sans), self-hosted. leave it out and the player uses the visitor's system font.

track fields, only `audio` is required:

| field | what |
| --- | --- |
| `title`, `artist` | shown in the player |
| `audio` | the song (m4a/mp3; `-14 lufs` keeps them level) |
| `video` | the music video, played muted and synced to the audio. one file, or a ladder: `[{ "src": "a.mp4", "type": "video/mp4; codecs=\"av01.0.08M.08\"" }, { "src": "h264.mp4" }]`, the browser takes the first one it can play |
| `poster` | image to see until the video starts |
| `lyrics` | an `.lrc` file, plain or word-timed |
| `cover` | cover image |
| `duration` | seconds, for the playlist; without it the player reads the file |
| `id` | name in the song link; without it the title is used |

add `credit="off"` to the element to hide the github pill.

running example with self-made tone and video: `npx serve .` in this folder, then open `/demo/`. (opening the file directly does not work, browsers block modules there.)

## keys

| key | what |
| --- | --- |
| space | play, pause |
| left, right | 5 seconds back, forward |
| `l` | fullscreen lyrics |
| `m` | mute |
| esc | closes fullscreen and playlist |

nothing happens while somebody types in a field. with several players on a page the last one used has the keys.

## make it yours

the defaults are the values of the site. change them from your css:

```css
lyric-player {
  --lp-bg: rgba(255, 255, 255, .02);      /* the glass card */
  --lp-line: rgba(255, 255, 255, .07);    /* its border */
  --lp-radius: 28px;
  --lp-height: 446px;                     /* least height of the card */
  --lp-font: "Inter", system-ui, sans-serif;
  --lp-font-big: "Plus Jakarta Sans", system-ui, sans-serif;   /* fullscreen lyrics */
  max-width: 1024px;
}
```

below 760px of its own width the player switches to the phone layout.

## coming from 1.x

- the text is always white now, on a dark backdrop; it no longer takes the colour of your page
- the card is at least 446px high (`--lp-height`), 540px in the phone layout

## getting word-timed lyrics

lrc files from the usual databases are line-synced. without word times the player spreads each line's words over its duration, which already reads well.

## license

mit — use it, ship it, sell it. keep the note in the file if you like, drop it if you don't.

fonts: sil open font license. icons: lucide (isc) and simple icons (cc0). the texts are in `fonts/`.
