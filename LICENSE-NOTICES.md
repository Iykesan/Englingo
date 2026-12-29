# Third-party parts

| Part | Files | Source | Licence |
|---|---|---|---|
| Speech model | `model/` | [Peacockery/hubert-base-phoneme-en](https://huggingface.co/Peacockery/hubert-base-phoneme-en). Changed: exported to ONNX, reduced to 8 bit and split into parts. | Apache 2.0 |
| Model runtime | `ort.wasm.min.js`, `ort-wasm-simd.wasm` | [ONNX Runtime Web 1.17.3](https://github.com/microsoft/onnxruntime) | MIT |
| Pronunciations | `data/dict.json` | [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict). Changed: converted to JSON. | BSD 2-Clause |
| Melody examples | `data/melody/` | Made with the [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) v0.19 voice. Changed: pitch reshaped in three clips. | Apache 2.0 |
| Font | loaded from Google Fonts | [Andika](https://fonts.google.com/specimen/Andika) | SIL Open Font Licence |
