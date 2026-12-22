#!/usr/bin/env bash
# Makes the judge's model file (VD-221): Marqo/nsfw-image-detection-384, Apache-2.0, at one fixed
# revision. The project publishes weights only, so they are exported to ONNX here, with pinned
# tools in a throw-away folder. Both files are checked by SHA-256; the worker refuses any other
# model (apps/worker/src/media/onnx.ts).
#   bash scripts/drama/fetch-judge-model.sh <target file>     then set JUDGE_MODEL_PATH to it
set -euo pipefail
target=${1:?usage: fetch-judge-model.sh <target file>}
revision=0c26ec22111b83f106d72a55f611ec35962bcb65
weights="https://huggingface.co/Marqo/nsfw-image-detection-384/resolve/$revision"
weights+=/model.safetensors
weights_sha=6bf2e0f64a1d20169736c2836e3a787b12379fdc08ba87f7d94a7a3d58eeefce
model_sha=8bf63da70c5df74b7074c9112e446107c3a282f86efdc75778c4adff30bd0681

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
curl -fsSL --retry 3 -o "$work/model.safetensors" "$weights"
echo "$weights_sha  $work/model.safetensors" | sha256sum -c --quiet
python3 -m venv "$work/venv"
"$work/venv/bin/pip" install -q --disable-pip-version-check \
  --index-url https://download.pytorch.org/whl/cpu --extra-index-url https://pypi.org/simple \
  torch==2.16.0+cpu torchvision==0.29.2+cpu timm==1.0.32 safetensors==0.8.0 onnx==1.24.0 \
  numpy==2.5.5
(
  cd "$work"
  venv/bin/python -W ignore - <<'PY'
import timm
import torch
from safetensors.torch import load_file

model = timm.create_model("vit_tiny_patch16_384", num_classes=2)
model.load_state_dict(load_file("model.safetensors"))
model.eval()
torch.onnx.export(model, (torch.zeros(1, 3, 384, 384),), "model.onnx",
                  input_names=["x"], output_names=["y"], dynamo=False)
PY
)
echo "$model_sha  $work/model.onnx" | sha256sum -c --quiet
mv "$work/model.onnx" "$target"
echo "$target"
