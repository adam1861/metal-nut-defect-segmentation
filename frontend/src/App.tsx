import { useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Check,
  Github,
  Layers,
  LoaderCircle,
  ScanLine,
  Upload,
  X,
} from "lucide-react";
import "./portfolio.css";

export interface PredictionResult {
  is_defective: boolean;
  defect_ratio: number;
  quality_decision?: "ACCEPT" | "REJECT";
  reject_threshold_on_nut?: number;
  class_pixel_percentages: { color: number; scratch: number };
  dominant_defect?: string;
  mask_encoded?: string;
  overlay_image_encoded?: string;
  image?: { width: number; height: number };
  [key: string]: unknown;
}
const REPO = "https://github.com/adam1861/metal-nut-defect-segmentation";
const BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const examples = [
  { file: "color", label: "Color anomaly", id: "color_000.png" },
  { file: "scratch", label: "Surface scratch", id: "scratch_011.png" },
  { file: "good", label: "Normal surface", id: "good_test_021.png" },
];
const percent = (n: number) => `${(n * 100).toFixed(2)}%`;

export default function App() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingExample, setLoadingExample] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<"original" | "overlay" | "mask">("overlay");
  const [health, setHealth] = useState("Connecting");
  const [elapsed, setElapsed] = useState(0);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${BASE}/health`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) =>
        setHealth(d.model_loaded ? "Model online" : "Model unavailable"),
      )
      .catch(() => setHealth("Service waking up"));
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function selectFile(next: File) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(next.type)) {
      setError("Choose a PNG, JPEG or WebP image.");
      return;
    }
    if (next.size > 8 * 1024 * 1024) {
      setError("Choose an image smaller than 8 MB.");
      return;
    }
    setFile(next);
    setResult(null);
    setError("");
  }
  async function loadExample(example: (typeof examples)[number]) {
    setLoadingExample(true);
    setError("");
    try {
      const r = await fetch(`${BASE}/examples/${example.file}.png`);
      if (!r.ok) throw new Error("Could not load the example. Please retry.");
      selectFile(new File([await r.blob()], example.id, { type: "image/png" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load sample.");
    } finally {
      setLoadingExample(false);
    }
  }
  async function analyze() {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    setResult(null);
    const start = performance.now();
    try {
      const body = new FormData();
      body.append("image", file);
      const response = await fetch(`${BASE}/predict`, {
        method: "POST",
        body,
        signal: AbortSignal.timeout(120000),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "Inspection failed. Please retry.");
      setResult(data);
      setView("overlay");
      setElapsed((performance.now() - start) / 1000);
      setHealth("Model online");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not reach the inspection service.",
      );
    } finally {
      setBusy(false);
    }
  }
  function downloadReport() {
    if (!result) return;
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              filename: file?.name,
              timestamp: new Date().toISOString(),
              model: "U-Net color/scratch",
              note: "Research prototype; coverage is not confidence. The 30% rejection rule is illustrative.",
              ...result,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "metalscope-inspection.json";
    a.click();
    URL.revokeObjectURL(url);
  }
  const display = result
    ? view === "overlay"
      ? result.overlay_image_encoded
      : view === "mask"
        ? result.mask_encoded
        : preview
    : preview;

  return (
    <div className="ms-app">
      <header className="ms-nav">
        <a href="#" className="ms-brand">
          <span className="ms-logo">
            <ScanLine size={23} />
          </span>
          metal<span>scope</span>
          <span className="ms-beta">RESEARCH DEMO</span>
        </a>
        <nav>
          <a href="#workbench">Workbench</a>
          <a href="#method">The approach</a>
          <a href={REPO} target="_blank" rel="noreferrer">
            <Github size={16} /> Source <ArrowUpRight size={13} />
          </a>
        </nav>
      </header>
      <main>
        <section className="ms-hero">
          <div>
            <div className="ms-eyebrow">
              <span /> COMPUTER VISION / INDUSTRIAL INSPECTION
            </div>
            <h1>
              Small defects.
              <br />
              <span>Clearer decisions.</span>
            </h1>
            <p>
              A closer look at metal quality. A U-Net maps color anomalies and
              scratches, turning an image into a pixel-level inspection.
            </p>
            <a className="ms-hero-link" href="#workbench">
              Try an inspection <ArrowRight size={17} />
            </a>
          </div>
          <div className="ms-hero-art">
            <div className="ms-art-caption">
              <span className="ms-cross">+</span> SPECIMEN / METAL NUT{" "}
              <span>01</span>
            </div>
            <img
              src={`${BASE}/examples/scratch.png`}
              alt="Metal nut with a visible surface scratch, from MVTec AD"
            />
            <div className="ms-scanline" />
            <span className="ms-art-label">
              <span /> SURFACE ANALYSIS
            </span>
            <div className="ms-art-bottom">
              256 × 256 <span>U-NET SEGMENTATION</span>
            </div>
          </div>
        </section>
        <section className="ms-workbench" id="workbench">
          <div className="ms-section-heading">
            <div>
              <span className="ms-eyebrow">01 / LIVE WORKBENCH</span>
              <h2>Inspect the surface.</h2>
            </div>
            <span className="ms-status">
              <span
                className={health === "Model online" ? "online" : "pending"}
              />
              {health}
            </span>
          </div>
          <div className="ms-workspace">
            <aside className="ms-input-panel">
              <div className="ms-panel-heading">
                <span className="ms-number">01</span> Select an image
              </div>
              <input
                ref={input}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                disabled={busy || loadingExample}
                onChange={(e) => {
                  if (e.target.files?.[0]) selectFile(e.target.files[0]);
                  e.target.value = "";
                }}
              />
              <button
                className={`ms-drop ${dragging ? "dragging" : ""}`}
                disabled={busy || loadingExample}
                onClick={() => input.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  if (!busy && !loadingExample && e.dataTransfer.files[0])
                    selectFile(e.dataTransfer.files[0]);
                }}
              >
                <Upload size={24} />
                <strong>{file ? "Replace image" : "Drop an image here"}</strong>
                <span>or click to browse your files</span>
                <small>PNG, JPG, WEBP · 8 MB / 1 MP max</small>
              </button>
              <div className="ms-or">OR TRY A HELD-OUT SAMPLE</div>
              <div className="ms-samples">
                {examples.map((example) => (
                  <button
                    key={example.file}
                    disabled={busy || loadingExample}
                    className={file?.name === example.id ? "selected" : ""}
                    onClick={() => loadExample(example)}
                  >
                    <img src={`${BASE}/examples/${example.file}.png`} alt="" />
                    <span>{example.label}</span>
                    <ArrowUpRight size={14} />
                  </button>
                ))}
              </div>
              <button
                className="ms-analyze"
                disabled={!file || busy || loadingExample}
                onClick={analyze}
              >
                {busy ? (
                  <LoaderCircle className="ms-spin" size={18} />
                ) : (
                  <ScanLine size={18} />
                )}{" "}
                {busy ? "Inspecting surface…" : "Run inspection"}
                <ArrowRight size={16} />
              </button>
              <p className="ms-privacy">
                Images are processed in memory and are not saved by this app.
                Public demo — use non-sensitive images.
              </p>
            </aside>
            <div className="ms-view-panel">
              <div className="ms-view-header">
                <div className="ms-panel-heading">
                  <span className="ms-number">02</span> Inspection view
                </div>
                <div className="ms-tabs" aria-label="Inspection image view">
                  {(["original", "overlay", "mask"] as const).map((tab) => (
                    <button
                      key={tab}
                      disabled={tab !== "original" && !result}
                      aria-pressed={view === tab}
                      onClick={() => setView(tab)}
                      className={view === tab ? "active" : ""}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ms-canvas">
                {display ? (
                  <img
                    src={display}
                    alt={`${view} inspection of ${file?.name}`}
                  />
                ) : (
                  <div className="ms-empty">
                    <Layers size={43} strokeWidth={1} />
                    <h3>Your next inspection starts here</h3>
                    <p>
                      Choose a sample or upload a metal nut image
                      <br />
                      to explore the model’s predictions.
                    </p>
                    <span>ORIGINAL → SEGMENTATION → INSIGHT</span>
                  </div>
                )}
                {busy && (
                  <div className="ms-analyzing">
                    <LoaderCircle size={32} className="ms-spin" />
                    <span>Running U-Net inference</span>
                  </div>
                )}
              </div>
              <div className="ms-view-footer">
                <span>{file ? file.name : "NO IMAGE SELECTED"}</span>
                <span>
                  <i className="ms-color-dot" /> Color anomaly{" "}
                  <i className="ms-scratch-dot" /> Scratch
                </span>
              </div>
            </div>
          </div>
          {error && (
            <div className="ms-error" role="alert">
              <X size={17} />
              {error}
            </div>
          )}
          <div aria-live="polite">
            {result && (
              <section className="ms-results">
                <div className="ms-results-title">
                  <span>
                    <Check size={17} /> Inspection complete{" "}
                    <small>
                      {elapsed.toFixed(2)}s · {result.image?.width} ×{" "}
                      {result.image?.height} px
                    </small>
                  </span>
                  <button onClick={downloadReport}>
                    <ArrowDownToLine size={15} /> Export JSON
                  </button>
                </div>
                <div className="ms-result-grid">
                  <div>
                    <label>Predicted defect coverage</label>
                    <strong>{percent(result.defect_ratio)}</strong>
                    <p>of estimated nut surface</p>
                  </div>
                  <div>
                    <label>Color anomaly</label>
                    <strong className="ms-green">
                      {percent(result.class_pixel_percentages.color)}
                    </strong>
                    <p>of estimated nut surface</p>
                  </div>
                  <div>
                    <label>Scratch</label>
                    <strong className="ms-yellow">
                      {percent(result.class_pixel_percentages.scratch)}
                    </strong>
                    <p>of estimated nut surface</p>
                  </div>
                  <div>
                    <label>Illustrative quality rule</label>
                    <strong>{result.quality_decision}</strong>
                    <p>reject when coverage exceeds 30%</p>
                  </div>
                </div>
                <p className="ms-caution">
                  Coverage measures predicted area, not model confidence. A
                  result marked ACCEPT may still contain defects. The quality
                  rule is uncalibrated and is not a production safety decision.
                </p>
              </section>
            )}
          </div>
        </section>
        <section className="ms-method" id="method">
          <div>
            <span className="ms-eyebrow">02 / BEHIND THE PREDICTION</span>
            <h2>
              From pixels
              <br />
              to a practical prototype.
            </h2>
            <p>
              A complete data science workflow: label preparation, supervised
              learning, evaluation, an inference API, and this interactive demo.
            </p>
            <a
              href={`${REPO}/blob/main/docs/MODEL_CARD.md`}
              target="_blank"
              rel="noreferrer"
            >
              Read the model card <ArrowUpRight size={16} />
            </a>
          </div>
          <div className="ms-method-steps">
            {[
              {
                n: "01",
                title: "Prepare & partition",
                text: "MVTec AD metal_nut images, with annotated color and scratch defects redistributed into a custom train / validation / test split.",
              },
              {
                n: "02",
                title: "Learn the defect boundaries",
                text: "A lightweight U-Net predicts three classes at 256 × 256 resolution: background, color anomaly, and scratch.",
              },
              {
                n: "03",
                title: "Measure & visualize",
                text: "Masks are mapped to the original image. Otsu thresholding estimates the nut surface for coverage calculations.",
              },
            ].map((step) => (
              <div key={step.n}>
                <span>{step.n}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="ms-evidence">
          <div className="ms-evidence-intro">
            <span className="ms-eyebrow">03 / THE EVIDENCE</span>
            <h2>Results, with context.</h2>
            <p>Saved test evaluation · color/scratch checkpoint · all pixels</p>
          </div>
          <div className="ms-evidence-stats">
            <div>
              <strong>0.509</strong>
              <span>Defect mean IoU</span>
            </div>
            <div>
              <strong>0.673</strong>
              <span>Defect macro F1</span>
            </div>
            <div>
              <strong>16</strong>
              <span>Held-out images</span>
            </div>
          </div>
          <p className="ms-evidence-note">
            This is a supervised experiment, using labels from the original
            MVTec test partition. It is not the standard unsupervised benchmark.
            The small test set and false positives limit generalization; inspect
            the{" "}
            <a
              href={`${REPO}/blob/main/metrics/metal_nut_test_metrics_colorscratch.json`}
            >
              full metrics
            </a>{" "}
            and <a href={`${REPO}/blob/main/docs/MODEL_CARD.md`}>limitations</a>
            .
          </p>
        </section>
      </main>
      <footer className="ms-footer">
        <div>
          <span className="ms-brand">
            metal<span>scope</span>
          </span>
          <p>
            A computer vision project by{" "}
            <a href="https://github.com/adam1861">Adam Lachkar</a>.
          </p>
        </div>
        <div>
          <a href={REPO}>
            <Github size={16} /> View repository <ArrowUpRight size={13} />
          </a>
          <small>
            Code: MIT · MVTec AD images: CC BY-NC-SA 4.0
            <br />
            Non-commercial research demonstration.
          </small>
        </div>
      </footer>
    </div>
  );
}
