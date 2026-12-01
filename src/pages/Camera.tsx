import { useCallback, useEffect, useRef, useState } from "react";
import { Camera as CameraIcon, CameraOff, ImageUp, RefreshCw, ScanText, Square } from "lucide-react";
import { Notice, PageHeader, Spinner } from "@/components/ui/primitives";
import { Button } from "@/components/ui/Button";
import { Tip } from "@/components/ui/Tooltip";

type Phase = "idle" | "requesting" | "live" | "error";

function describe(err: unknown): string {
  const name = (err as DOMException)?.name;
  if (!window.isSecureContext) return "The camera needs a secure connection (HTTPS or localhost).";
  if (name === "NotAllowedError") return "Camera access was blocked. Allow the camera in your browser’s site settings, then try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera was found on this device. You can still choose an image instead.";
  if (name === "NotReadableError") return "The camera is in use by another app. Close it and try again.";
  return "The camera couldn’t be started.";
}

export default function Camera() {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [image, setImage] = useState<string | null>(null);

  const stop = useCallback(() => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; if (video.current) video.current.srcObject = null; }, []);
  useEffect(() => stop, [stop]);
  useEffect(() => () => { if (image) URL.revokeObjectURL(image); }, [image]);

  const start = async () => {
    setError(null); setPhase("requesting"); setImage(null);
    if (!navigator.mediaDevices?.getUserMedia) { setError(describe(null)); setPhase("error"); return; }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      setPhase("live");
      requestAnimationFrame(() => { if (video.current) { video.current.srcObject = stream.current; void video.current.play(); } });
    } catch (e) { setError(describe(e)); setPhase("error"); }
  };
  const capture = () => {
    const v = video.current; if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => { if (b) { setImage(URL.createObjectURL(b)); stop(); setPhase("idle"); } }, "image/jpeg", 0.92);
  };

  return (
    <div>
      <PageHeader title="Camera & OCR" description="Capture or choose an image. Images are processed on this device and never uploaded." />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="relative grid aspect-[4/3] place-items-center bg-sunken sm:aspect-video">
            {phase === "live" ? <video ref={video} playsInline muted aria-label="Camera preview" className="size-full object-cover" />
              : image ? <img src={image} alt="Captured or chosen image" className="size-full object-contain" />
              : phase === "requesting" ? <div className="flex items-center gap-2 text-sm text-ink-3"><Spinner />Waiting for camera permission…</div>
              : <div className="px-6 text-center text-ink-3"><CameraOff size={28} className="mx-auto" aria-hidden /><p className="mt-3 text-sm">No image yet</p></div>}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-line p-3.5">
            {phase === "live" ? (<><Button variant="primary" onClick={capture}><CameraIcon size={16} aria-hidden />Capture</Button><Button onClick={() => { stop(); setPhase("idle"); }}><Square size={15} aria-hidden />Stop camera</Button></>) : (
              <><Button variant="primary" onClick={start} disabled={phase === "requesting"}>{image ? <RefreshCw size={16} aria-hidden /> : <CameraIcon size={16} aria-hidden />}{image ? "Retake" : "Use camera"}</Button>
                <Button onClick={() => picker.current?.click()}><ImageUp size={16} aria-hidden />Choose image</Button></>)}
            <input ref={picker} type="file" accept="image/*" hidden aria-label="Choose an image" onChange={(e) => { const f = e.target.files?.[0]; if (f) { stop(); setPhase("idle"); setError(null); setImage(URL.createObjectURL(f)); } e.target.value = ""; }} />
            <Tip label="Text recognition isn’t available yet."><span className="ms-auto"><Button disabled><ScanText size={16} aria-hidden />Recognize text</Button></span></Tip>
          </div>
        </div>
        <div className="space-y-3">
          {error ? <Notice tone="danger" title="Camera unavailable">{error}</Notice> : null}
          <Notice tone="neutral" icon={<ScanText size={17} />} title="Text recognition isn’t available yet">Capturing and choosing images works. Reading and translating the text in them is planned for a later update.</Notice>
        </div>
      </div>
    </div>
  );
}
