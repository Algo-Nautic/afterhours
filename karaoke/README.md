# Files for karaoke

| File | What it is | From |
| --- | --- | --- |
| `vocals.onnx`, `weights.bin` | The network that separates voices from instruments, with its weights stored at half precision by `make.py` | `UVR-MDX-NET-Inst_HQ_4.onnx` (SHA-256 `3c4b5b9b05090fdf238f38ba5046813982d50e2a652e9cb3324ea79720c3c9c8`), [model releases of Ultimate Vocal Remover](https://github.com/TRvlvr/model_repo/releases/tag/all_public_uvr_models) |
| `ort.js`, `ort-wasm.js`, `ort.wasm` | ONNX Runtime Web 1.31.1, unchanged (`ort.webgpu.min.js`, `ort-wasm-simd-threaded.asyncify.*`) | [npm](https://www.npmjs.com/package/onnxruntime-web), MIT: `LICENSE.onnxruntime` |

Vocal separation by [Ultimate Vocal Remover](https://github.com/Anjok07/ultimatevocalremovergui) and its developers, on the MDX-Net design of KUIELab and Woosung Choi. UVR asks apps that use its models to credit it. Its model list names no licence for this model. Afterhours is not made or endorsed by them.

Change `?v=1` in `karaoke-model.js` and the cache name when a file here changes: devices keep them.
