"use client";

import React from "react";
import { Camera, RefreshCw, SwitchCamera, ZoomIn } from "lucide-react";
import { t, useComponentsI18n } from "../i18n";
import { SgSlider } from "./SgSlider";
import { joinCameraSlot, type CameraSlot } from "./cameraSlot";
import {
  CAMERA_MAX_ZOOM,
  CAMERA_MIN_ZOOM,
  CAMERA_ZOOM_STEP,
  clampZoom,
  classifyCameraError,
  guideBox,
  nextFacing,
  resolutionSize,
  zoomCrop,
  type CameraErrorCode,
  type CameraFacing,
  type CameraGuide,
  type CameraResolution
} from "./cameraLogic";

export type SgCameraCaptureProps = {
  id: string;
  label?: string;
  labelText?: string;
  /** Câmera inicial: `user` (frontal) ou `environment` (traseira). Padrão `user`. */
  facing?: CameraFacing;
  /** Guia de enquadramento sobre a pré-visualização: `none` (padrão), `oval` ou `rect`. */
  guide?: CameraGuide;
  /** Resolução pedida: `low` (640x480), `medium` (1280x720) ou `high` (1920x1080). Padrão `medium`; `high` com `zoomable`. */
  resolution?: CameraResolution;
  /** Zoom digital de 1x a 4x antes de capturar (controle deslizante e pinça no toque). A foto sai com o zoom aplicado. Padrão `false`. */
  zoomable?: boolean;
  /** Disparado ao capturar, com a imagem JPEG. O envio ao servidor e do host. */
  onCapture?: (image: Blob) => void;
  /** Disparado quando a câmera não abre: `permission`, `noCamera` ou `failed`. `message` já vem traduzida. */
  onError?: (code: CameraErrorCode, message: string) => void;
  /** Mostra o botão de alternar entre frontal e traseira (padrão `true`). */
  allowSwitch?: boolean;
  /** Altura da pré-visualização em px (padrão 320). */
  previewHeight?: number;
  hintText?: string;
  enabled?: boolean;
  className?: string;
};

type Status = "starting" | "ready" | CameraErrorCode;

export function SgCameraCapture(props: SgCameraCaptureProps) {
  const i18n = useComponentsI18n();
  const {
    id,
    label,
    labelText,
    facing: initialFacing = "user",
    guide = "none",
    zoomable = false,
    resolution = zoomable ? "high" : "medium",
    onCapture,
    onError,
    allowSwitch = true,
    previewHeight = 320,
    hintText,
    enabled = true,
    className
  } = props;
  const [facing, setFacing] = React.useState<CameraFacing>(initialFacing);
  const [status, setStatus] = React.useState<Status>("starting");
  const [attempt, setAttempt] = React.useState(0);
  // Quantas fotos ja foram tiradas desde que a camera abriu (0 = nenhuma): alimenta o anuncio "Foto tirada".
  const [captureCount, setCaptureCount] = React.useState(0);
  const [box, setBox] = React.useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [zoomValue, setZoomValue] = React.useState(CAMERA_MIN_ZOOM);
  const zoom = zoomable ? zoomValue : CAMERA_MIN_ZOOM;
  const pointersRef = React.useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = React.useRef<{ distance: number; zoom: number } | null>(null);
  // `null` = ainda sem decidir; `false` = outra camera da pagina esta ligada.
  const [live, setLive] = React.useState<boolean | null>(null);
  const slotRef = React.useRef<CameraSlot | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const frameRef = React.useRef<HTMLDivElement | null>(null);
  const onErrorRef = React.useRef(onError);
  onErrorRef.current = onError;
  // `useComponentsI18n()` devolve um objeto NOVO a cada render quando ha i18n em tempo de execucao: como dependencia do
  // efeito de abrir a camera, ela fechava e reabria a cada render (a camera "piscava"). Por isso vai por referencia.
  const i18nRef = React.useRef(i18n);
  i18nRef.current = i18n;
  const text = label ?? labelText ?? "";

  React.useEffect(() => setFacing(initialFacing), [initialFacing]);

  React.useEffect(() => {
    const el = frameRef.current;
    if (!el) return undefined;
    const update = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    update();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // So uma camera fica ligada por vez (ver cameraSlot.ts); desabilitada nao entra na fila.
  React.useEffect(() => {
    if (!enabled) {
      setLive(null);
      return undefined;
    }
    const slot = joinCameraSlot(setLive);
    slotRef.current = slot;
    return () => {
      slotRef.current = null;
      slot.leave();
    };
  }, [enabled]);

  // Abre a camera e libera a trilha ao trocar de camera/resolucao, ceder a vez ou desmontar.
  React.useEffect(() => {
    if (!enabled || !live) {
      setStatus("starting");
      return undefined;
    }
    let cancelled = false;
    let stream: MediaStream | null = null;
    setStatus("starting");
    setCaptureCount(0);
    setZoomValue(CAMERA_MIN_ZOOM);
    const fail = (name: string) => {
      if (cancelled) return;
      const code = classifyCameraError(name);
      setStatus(code);
      onErrorRef.current?.(code, t(i18nRef.current, `components.inputs.camera.${code}`));
    };
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      fail("NotFoundError");
      return undefined;
    }
    const size = resolutionSize(resolution);
    navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: { facingMode: { ideal: facing }, width: { ideal: size.width }, height: { ideal: size.height } }
      })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = s;
        const video = videoRef.current;
        if (video) {
          video.srcObject = s;
          void video.play?.().catch(() => undefined);
        }
        setStatus("ready");
      })
      .catch((error: unknown) => fail(error instanceof Error ? error.name : String(error)));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [enabled, live, facing, resolution, attempt]);

  const capture = () => {
    const video = videoRef.current;
    if (!video || status !== "ready") return;
    const width = video.videoWidth || resolutionSize(resolution).width;
    const height = video.videoHeight || resolutionSize(resolution).height;
    // Com zoomable, a foto e exatamente o que aparece na previa (sem ampliar de volta: nao criaria detalhe).
    const frame = zoomable ? frameRef.current : null;
    const crop = zoomCrop(width, height, zoom, frame?.clientWidth, frame?.clientHeight);
    const canvas = document.createElement("canvas");
    canvas.width = crop.width;
    canvas.height = crop.height;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      setCaptureCount((n) => n + 1);
      onCapture?.(blob);
    }, "image/jpeg", 0.92);
  };

  // Pinça: atalho no toque. O controle acessivel e o SgSlider abaixo da previa.
  const pinchDistance = () => {
    const [a, b] = [...pointersRef.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const onPointerDown = (event: React.PointerEvent) => {
    if (event.pointerType !== "touch") return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointersRef.current.size === 2) pinchRef.current = { distance: pinchDistance(), zoom };
  };
  const onPointerMove = (event: React.PointerEvent) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const pinch = pinchRef.current;
    if (!pinch || pinch.distance <= 0 || pointersRef.current.size !== 2 || !enabled || status !== "ready") return;
    setZoomValue(clampZoom((pinch.zoom * pinchDistance()) / pinch.distance));
  };
  const onPointerEnd = (event: React.PointerEvent) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
  };
  const pinchHandlers = zoomable
    ? { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, onPointerLeave: onPointerEnd }
    : {};
  // Casa decimal no separador do idioma (2,0x em pt-BR).
  const zoomText = `${new Intl.NumberFormat(i18n.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(zoom)}x`;
  const transform = [facing === "user" ? "scaleX(-1)" : "", zoom > CAMERA_MIN_ZOOM ? `scale(${zoom})` : ""].filter(Boolean).join(" ");

  const g = guideBox(guide, box.w, box.h);
  const failed = status === "permission" || status === "noCamera" || status === "failed";
  const waiting = enabled && live === false;
  // Regiao de status (aria-live polite): "iniciando" -> "pronta" -> "foto tirada". Erro vai no role="alert" abaixo.
  const liveMessage = !enabled || waiting || failed
    ? ""
    : status === "starting"
      ? t(i18n, "components.inputs.camera.starting")
      : captureCount > 0
        ? t(i18n, "components.inputs.camera.captured")
        : t(i18n, "components.inputs.camera.ready");

  return (
    <div className={["w-full", className].filter(Boolean).join(" ")}>
      {text ? <p className="mb-1 text-xs font-medium text-foreground/70">{text}</p> : null}
      <div
        ref={frameRef}
        id={id}
        role="group"
        aria-label={text || t(i18n, "components.inputs.camera.capture")}
        style={{ height: previewHeight, ...(zoomable ? { touchAction: "pan-x pan-y" } : null) }}
        {...pinchHandlers}
        className="relative w-full overflow-hidden rounded-md border border-border bg-black"
      >
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          // Camera frontal: a previa e espelhada (como um espelho, para enquadrar o rosto); a foto capturada NÃO e espelhada.
          style={transform ? { transform } : undefined}
          className={["h-full w-full object-cover", status === "ready" ? "" : "invisible"].join(" ")}
        />
        {status === "ready" && g ? (
          <div
            data-guide={guide}
            aria-hidden="true"
            style={{
              position: "absolute",
              left: g.x,
              top: g.y,
              width: g.width,
              height: g.height,
              borderRadius: guide === "oval" ? "50%" : 8,
              boxShadow: "0 0 0 9999px rgba(0,0,0,0.45)",
              border: "2px solid rgba(255,255,255,0.85)",
              pointerEvents: "none"
            }}
          />
        ) : null}
        {waiting ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <button
              type="button"
              onClick={() => slotRef.current?.take()}
              className="inline-flex items-center gap-2 rounded-md border border-white/60 px-3 py-2 text-sm text-white hover:bg-white/10"
            >
              <Camera className="size-4" aria-hidden="true" />
              {t(i18n, "components.inputs.camera.activate")}
            </button>
          </div>
        ) : null}
        {status === "starting" && enabled && !waiting ? (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-white/80">
            {t(i18n, "components.inputs.camera.starting")}
          </div>
        ) : null}
        {failed ? (
          <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center text-sm text-white">
            <span>{t(i18n, `components.inputs.camera.${status}`)}</span>
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="inline-flex items-center gap-1 rounded border border-white/60 px-2 py-1 text-xs hover:bg-white/10"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              {t(i18n, "components.inputs.camera.retry")}
            </button>
          </div>
        ) : null}
      </div>
      <div role="status" aria-live="polite" className="sr-only">
        <span key={captureCount}>{liveMessage}</span>
      </div>
      {zoomable ? (
        <div className="mt-2 flex items-center gap-2">
          <ZoomIn className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <SgSlider
            id={`${id}-zoom`}
            width="100%"
            minValue={CAMERA_MIN_ZOOM}
            maxValue={CAMERA_MAX_ZOOM}
            step={CAMERA_ZOOM_STEP}
            value={zoom}
            enabled={enabled && status === "ready"}
            ariaLabel={t(i18n, "components.inputs.camera.zoom")}
            onChange={(next) => setZoomValue(clampZoom(next))}
            inputProps={{ "aria-valuetext": zoomText }}
          />
          <span aria-hidden="true" className="w-9 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
            {zoomText}
          </span>
        </div>
      ) : null}
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={capture}
          disabled={!enabled || status !== "ready"}
          aria-label={t(i18n, "components.inputs.camera.capture")}
          className="inline-flex items-center gap-2 rounded-md border border-border bg-[hsl(var(--primary-fill,var(--primary)))] px-3 py-2 text-sm font-medium text-[hsl(var(--primary-fill-foreground,var(--primary-foreground)))] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Camera className="size-4" aria-hidden="true" />
          {t(i18n, "components.inputs.camera.capture")}
        </button>
        {allowSwitch ? (
          <button
            type="button"
            onClick={() => setFacing((f) => nextFacing(f))}
            disabled={!enabled || waiting}
            aria-label={t(i18n, "components.inputs.camera.switch")}
            className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-muted/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <SwitchCamera className="size-4" aria-hidden="true" />
            {t(i18n, "components.inputs.camera.switch")}
          </button>
        ) : null}
      </div>
      {hintText ? <p className="mt-1 text-xs text-muted-foreground">{hintText}</p> : null}
    </div>
  );
}
