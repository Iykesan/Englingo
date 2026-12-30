# Third-party parts

| Part | Files | Source | Licence |
|---|---|---|---|
| Speech model | `model/` | [Peacockery/hubert-base-phoneme-en](https://huggingface.co/Peacockery/hubert-base-phoneme-en). Changed: exported to ONNX, reduced to 8 bit and split into parts. | [Apache 2.0](licenses/Apache-2.0.txt) |
| Accent guess | `model/accent.json`, `model/accent.bin` | Made for this project, see below | Non-commercial, see below |
| Model runtime | `ort.wasm.min.js`, `ort-wasm-simd.wasm` | [ONNX Runtime Web 1.17.3](https://github.com/microsoft/onnxruntime) | [MIT](licenses/onnxruntime-MIT.txt) |
| Pronunciations | `data/dict.json` | [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict). Changed: converted to JSON. | [BSD 2-Clause](licenses/cmudict-BSD.txt) |
| Melody examples | `data/melody/` | Made with the [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) v0.19 voice. Changed: pitch reshaped in three clips. | [Apache 2.0](licenses/Apache-2.0.txt) |
| Font | loaded from Google Fonts | [Andika](https://fonts.google.com/specimen/Andika) | SIL Open Font Licence |

## Data used for tuning, not included here

The accent guess (`model/accent.json`) was trained on numbers computed from these recordings. No recordings from them are in this repository.

- [Speech Accent Archive](https://accent.gmu.edu), Steven Weinberger, George Mason University, CC BY-NC-SA 2.0 (non-commercial)
- [GLOBE](https://huggingface.co/datasets/MushanW/GLOBE), CC0
- [EdAcc](https://groups.inf.ed.ac.uk/edacc/), University of Edinburgh, CC BY-SA 4.0

Because of the first one, treat `model/accent.json` as non-commercial. For commercial use, train it again without that archive.

The word stress weights in `melody.js` were fitted on StressPresso, a set of recordings licensed CC BY-NC 4.0 (non-commercial). No recordings from it are in this repository. If you plan commercial use, check that licence or fit the weights again on other data.
