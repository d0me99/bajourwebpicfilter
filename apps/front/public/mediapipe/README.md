# Person segmentation («Personen freistellen»)

- `selfie_segmenter.tflite` — MediaPipe Selfie Segmenter (float16), Apache License 2.0,
  from `https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite`.
  Runs in the browser on the CPU; nothing is sent anywhere.
- `efficientdet_lite0.tflite` — MediaPipe EfficientDet-Lite0 object detector (int8), Apache
  License 2.0, from `https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/latest/efficientdet_lite0.tflite`.
  Only its class «person» is used: it confirms there is a person before the outline counts.
- `wasm/` — the MediaPipe Tasks runtime, copied from `node_modules/@mediapipe/tasks-vision`
  by `scripts/copy-mediapipe.mts` before `dev` and `build`. Not committed.
