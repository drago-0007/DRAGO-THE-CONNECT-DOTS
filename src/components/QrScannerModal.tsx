import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, ImageUp, X, AlertCircle, RefreshCw } from 'lucide-react';
import { soundEngine } from '../utils/sound.ts';

interface QrScannerModalProps {
  open: boolean;
  title: string;
  hint: string;
  onScan: (decodedText: string) => void;
  onClose: () => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  open,
  title,
  hint,
  onScan,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const handledRef = useRef(false);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [decodingImage, setDecodingImage] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    handledRef.current = false;
    setCameraError(null);
    let cancelled = false;

    const startCamera = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Live camera scanning is unavailable in this browser/WebView. Use "Upload QR Image" below or paste the code directly.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          stopCamera();
          return;
        }

        video.srcObject = stream;
        video.setAttribute('playsinline', 'true');
        await video.play();
        if (cancelled) {
          stopCamera();
          return;
        }

        setCameraActive(true);

        let lastScanAt = 0;
        const scanFrame = (ts: number) => {
          if (cancelled || handledRef.current) return;
          if (ts - lastScanAt >= 95) {
            lastScanAt = ts;
            const v = videoRef.current;
            const canvas = canvasRef.current;
            if (v && canvas && v.readyState >= v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
              const maxScanDim = 640;
              const scale = Math.min(1, maxScanDim / Math.max(v.videoWidth, v.videoHeight));
              canvas.width = Math.max(1, Math.round(v.videoWidth * scale));
              canvas.height = Math.max(1, Math.round(v.videoHeight * scale));
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
                  inversionAttempts: 'attemptBoth',
                });
                if (decoded?.data) {
                  handledRef.current = true;
                  soundEngine.playSuccess();
                  stopCamera();
                  onScanRef.current(decoded.data.trim());
                  return;
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      } catch (err) {
        stopCamera();
        if (cancelled) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            'Camera permission was denied. Allow camera access in Android/browser settings, or upload a QR screenshot below.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError(
            'No camera device found. Upload a QR screenshot below or paste the text code.'
          );
        } else {
          setCameraError(
            'Could not open camera stream. Upload a QR screenshot below or paste the text code.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, retryToken]);

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setDecodingImage(true);
    setCameraError(null);
    let objectUrl: string | null = null;
    try {
      objectUrl = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not read image file.'));
        img.src = objectUrl!;
      });

      const canvas = document.createElement('canvas');
      // Downscale huge photos slightly so jsQR remains fast on mobile
      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });

      if (!decoded?.data) {
        soundEngine.playError();
        setCameraError(
          'No QR code was detected in that image. Make sure the entire QR code is clear and uncropped, or paste the code text.'
        );
        return;
      }

      handledRef.current = true;
      soundEngine.playSuccess();
      stopCamera();
      onScanRef.current(decoded.data.trim());
    } catch {
      soundEngine.playError();
      setCameraError('Could not decode that image. Try a clearer screenshot or paste the code.');
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setDecodingImage(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-[6px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-white/15 bg-[#0B1220]/[0.97] p-4 text-slate-100 shadow-[0_24px_70px_rgba(2,6,23,0.9)] sm:p-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/45 to-transparent"
        />
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-950/90 text-sky-300">
              <Camera className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-lg font-bold text-white">{title}</h3>
              <p className="text-xs text-slate-300">{hint}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playBackNav();
              stopCamera();
              onClose();
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-[#1B2742] text-slate-100 transition hover:bg-[#26375A] cursor-pointer"
            aria-label="Close scanner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative mb-3.5 aspect-square w-full overflow-hidden rounded-2xl border border-white/20 bg-[#050811]">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`h-full w-full object-cover ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
          />
          <canvas ref={canvasRef} className="hidden" />

          {cameraActive && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-56 w-56 rounded-2xl border-2 border-cyan-300/95 shadow-[0_0_0_999px_rgba(2,6,23,0.45)]" />
            </div>
          )}

          {!cameraActive && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-slate-100">
              <RefreshCw className="h-6 w-6 animate-spin text-cyan-300" />
              <span className="text-xs font-medium">Opening camera…</span>
            </div>
          )}

          {cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center">
              <AlertCircle className="h-8 w-8 text-amber-300" />
              <p className="text-xs leading-relaxed text-slate-100">{cameraError}</p>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setRetryToken((n) => n + 1);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/25 bg-[#1B2742] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#27385C] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Camera
              </button>
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleImageUpload}
        />

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            disabled={decodingImage}
            onClick={() => {
              soundEngine.playUiClick();
              fileInputRef.current?.click();
            }}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-sky-400/50 bg-gradient-to-r from-[#2563EB] to-[#6D28D9] px-4 py-2.5 text-sm font-bold text-white shadow-md transition hover:from-[#3B82F6] hover:to-[#7C3AED] disabled:opacity-60 cursor-pointer"
          >
            <ImageUp className="h-4 w-4" />
            {decodingImage ? 'Decoding Image…' : 'Upload QR Image'}
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playBackNav();
              stopCamera();
              onClose();
            }}
            className="min-h-[44px] rounded-xl border border-white/20 bg-[#1B2742] px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:bg-[#27385C] cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
