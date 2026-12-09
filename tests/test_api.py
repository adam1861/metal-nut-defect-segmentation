import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from api import main
from training.inference import CLASS_COLOR_MAP, mask_to_color, predict_metal_nut_defects


@pytest.fixture(scope="module")
def client():
    with TestClient(main.app) as client:
        yield client


def test_health_requires_loaded_model(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["model_loaded"] is True


def test_real_checkpoint_prediction_contract(client):
    content = open("demo/examples/scratch.png", "rb").read()
    response = client.post("/predict", files={"image": ("scratch.png", content, "image/png")})
    assert response.status_code == 200
    data = response.json()
    assert set(data["class_pixel_percentages"]) == {"color", "scratch"}
    assert data["nut_pixel_count"] > 0
    assert 0 <= data["defect_ratio"] <= 1
    assert data["defect_pixel_count_on_nut"] <= data["nut_pixel_count"]
    assert data["defect_ratio"] == pytest.approx(sum(data["class_pixel_percentages"].values()))
    assert data["quality_decision"] == ("REJECT" if data["defect_ratio"] > .30 else "ACCEPT")
    for key in ("overlay_image_encoded", "mask_encoded"):
        assert data[key].startswith("data:image/png;base64,")


def test_invalid_upload(client):
    assert client.post("/predict", files={"image": ("bad.png", b"not an image", "image/png")}).status_code == 400


def test_upload_limit(client):
    assert client.post("/predict", files={"image": ("big.png", b"x" * (main.MAX_UPLOAD_BYTES + 1))}).status_code == 413


def test_pixel_limit(client):
    buffer = io.BytesIO()
    Image.new("RGB", (2001, 2000)).save(buffer, format="PNG")
    assert client.post("/predict", files={"image": ("wide.png", buffer.getvalue())}).status_code == 413


def test_unsupported_format(client):
    buffer = io.BytesIO()
    Image.new("RGB", (10, 10)).save(buffer, format="GIF")
    assert client.post("/predict", files={"image": ("image.gif", buffer.getvalue())}).status_code == 415


def test_busy_worker_rejects_extra_request(client):
    with main.INFERENCE_LOCK:
        response = client.post("/predict", files={"image": ("sample.png", open("demo/examples/good.png", "rb").read())})
    assert response.status_code == 429


def test_examples_are_served(client):
    assert client.get("/examples/color.png").headers["content-type"] == "image/png"
    assert client.get("/examples/unknown.png").status_code == 404


def test_predictions_preserve_original_resolution(client):
    mask, original, overlay, counts, ratio = predict_metal_nut_defects(
        main.model, Image.new("RGB", (101, 77)), main.DEVICE
    )
    assert mask.shape == (77, 101)
    assert original.size == overlay.size == (101, 77)
    assert sum(counts.values()) == 101 * 77
    assert set(np.unique(mask)) <= {0, 1, 2}


def test_mask_palette():
    mask = np.array([[0, 1, 2]], dtype=np.uint8)
    assert np.array(mask_to_color(mask, CLASS_COLOR_MAP)).tolist() == [[list(CLASS_COLOR_MAP[i]) for i in range(3)]]
