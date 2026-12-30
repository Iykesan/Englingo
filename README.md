# Englingo

A speaking app for people whose first language is not English. You say a sentence, and it shows you which sounds came out differently, which ones to fix first, and whether the melody of the sentence was right.

This is the app I wish had existed 8 years ago.

**[Try it here](https://iykesan.github.io/Englingo/)**, in Chrome or Safari with a microphone. No account needed.

## What it does

- **Hears sounds, not just words.** It writes what you said in phonetics, compares it with American English, and marks the sounds and letters that were off.
- **Finds your patterns.** Talk for up to five minutes, and it looks for the mistakes that keep coming back.
- **Guesses your accent.** You read one paragraph the first time, and it guesses which of 26 accents you have. You can tell it if it is wrong.
- **Picks your levels.** The same paragraph shows which sounds you miss, and it suggests the levels that suit you.
- **Feels like a game.** Levels, stars, points, sound effects and a parrot that cheers.
- **Teaches melody too.** One level covers word stress and whether your voice should rise or fall, with your pitch drawn over an example.

The speech model runs in your browser. Your recordings are not uploaded or saved.

## Run it

There is nothing to build. You need a local web server, because the browser blocks the microphone and the model on a page opened as a file.

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000> in Chrome or Safari. The first visit loads a 122 MB model. To use it from another device, serve it over HTTPS, or the browser will not allow the microphone.

The app was first built as a Claude artifact. There, Claude also guesses what you meant to say, looks up words missing from the dictionary, and keeps your progress across devices. Outside Claude, you type what you meant, and progress stays in your browser.

## How well it works

These are early results, so trust a repeated pattern over a single mark.

| Check | Tested on | Result |
|---|---|---|
| Wrong sounds, solid mark | 346 clips from [speechocean762](https://huggingface.co/datasets/mispeech/speechocean762), Mandarin speakers | Caught 54% of the mistakes experts marked, and wrongly marked 4.4% of good sounds |
| Wrong sounds, solid or dotted mark | Same clips | Caught 76%, and wrongly marked 10.7% |
| Stress on the wrong word | 185 recordings from StressPresso | Caught about 93%, and wrongly marked about 5% |
| Sentence that should fall | 129 statements from StressPresso | Read about 5% as rising |
| Accent guess, 26 accents | 1,327 nonnative speakers reading a paragraph ([Speech Accent Archive](https://accent.gmu.edu)), never the people it learned from | First guess right for 63%, one of the top three for 82%. When it says it is sure, 92% right |
| Accent guess, new collection | 60 adult Mandarin speakers from speechocean762, about 30 seconds each | First guess right for 57%, one of the top three for 78% |

The accent guess is weak on some accents (Romanian, Malaysian, Southern African, Italian) and on free conversation, where the first guess was right for about 1 in 3 people in a collection it had not learned from. It uses your voice only, not your location.

Not tested yet: rising questions on real recordings, the melody level with learners, and real phones. The target is American English only.

## Files

| File | What it holds |
|---|---|
| `app.js` | Recording, results, history and phone setup |
| `game.js` | Levels, stars, the parrot and the melody level |
| `score.js` | Matching sounds to the sentence, and finding patterns |
| `accent.js` | The accent guess |
| `melody.js` | Pitch, loudness, word stress and sentence endings |
| `engine.js` | Loads and runs the speech model |
| `content.js` | Sentences, tips and the first paragraph |

## Licence

The code is under the [MIT licence](LICENSE). The accent guess data (`model/accent.json`) is for non-commercial use, because of the recordings it learned from. The speech model, runtime, dictionary and example voice come from other projects and keep their own licences, listed in [LICENSE-NOTICES.md](LICENSE-NOTICES.md).
