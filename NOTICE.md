# Third-party notices

## MVTec AD

The three images in `demo/examples/` (also displayed in `docs/demo.png`) are unmodified copies from the **MVTec AD
metal_nut** dataset by MVTec Software GmbH. Source:
https://www.mvtec.com/research-teaching/datasets/mvtec-ad

The dataset is licensed under **Creative Commons Attribution–NonCommercial–ShareAlike
4.0 International (CC BY-NC-SA 4.0)**:
https://creativecommons.org/licenses/by-nc-sa/4.0/

| Demo file | Original dataset path | Processed test filename |
| --- | --- | --- |
| color.png | metal_nut/test/color/000.png | color_000.png |
| scratch.png | metal_nut/test/scratch/011.png | scratch_011.png |
| good.png | metal_nut/test/good/021.png | good_test_021.png |

These examples, masks and visualizations derived from them are not covered by the
MIT code license. Keep attribution and comply with the dataset's non-commercial
and share-alike conditions when reusing them. The model was trained on this
dataset and is distributed here for non-commercial research demonstration.

Reference: Paul Bergmann, Michael Fauser, David Sattlegger, Carsten Steger,
“MVTec AD — A Comprehensive Real-World Dataset for Unsupervised Anomaly Detection,”
CVPR 2019.

## Interface dependencies

React, Vite, Lucide and other packages retain their upstream licenses. The
interface optionally loads DM Sans and Space Grotesk from Google Fonts; both
are distributed under the SIL Open Font License. System sans-serif is the fallback.
The original scaffold's attribution is retained in `frontend/src/Attributions.md`.
