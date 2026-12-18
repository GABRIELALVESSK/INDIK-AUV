"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Flashlight,
  Keyboard,
  ScanBarcode,
  X,
} from "lucide-react";
import { parseBoleto, type ParsedBoleto } from "@/src/lib/boleto";
import { checkDuplicateBarcodeAction } from "@/app/(dashboard)/triagem/actions";
import type { DuplicateBarcodeMatch } from "@/src/services/triage.service";
import { formatCurrencyBRL, formatDateBR } from "@/src/lib/format";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

interface BoletoScannerModalProps {
  onClose: () => void;
  onApply: (parsed: ParsedBoleto) => void;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: {
      new (options?: { formats?: string[] }): BarcodeDetectorLike;
      getSupportedFormats?: () => Promise<string[]>;
    };
  }
}

export function BoletoScannerModal({
  onClose,
  onApply,
}: BoletoScannerModalProps) {
  const [mode, setMode] = useState<"camera" | "manual">("camera");
  const [manualInput, setManualInput] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [parsedResult, setParsedResult] = useState<ParsedBoleto | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [duplicateMatch, setDuplicateMatch] =
    useState<DuplicateBarcodeMatch | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const stopZxingRef = useRef<(() => void) | null>(null);
  const timerRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (stopZxingRef.current) {
      try {
        stopZxingRef.current();
      } catch {
        // Ignora erro ao encerrar leitor
      }
      stopZxingRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const handleDetectedCode = useCallback(
    (rawCode: string) => {
      const parsed = parseBoleto(rawCode);
      if (!parsed.valid) {
        setParseError(
          parsed.error ?? "Código de barras inválido. Tente enquadrar novamente.",
        );
        return;
      }
      stopCamera();
      setParseError(null);
      setParsedResult(parsed);

      if (parsed.barcode) {
        void checkDuplicateBarcodeAction(parsed.barcode).then((res) => {
          if (res.ok && res.data) {
            setDuplicateMatch(res.data);
          } else {
            setDuplicateMatch(null);
          }
        });
      }
    },
    [stopCamera],
  );

  useEffect(() => {
    if (mode !== "camera" || parsedResult) {
      stopCamera();
      return;
    }

    let cancelled = false;

    async function startCamera() {
      setCameraError(null);
      setParseError(null);

      if (typeof window !== "undefined" && !window.isSecureContext) {
        setCameraError(
          "A câmera exige conexão segura (HTTPS) ou localhost. Use a opção manual abaixo.",
        );
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          "Câmera indisponível neste navegador. Digite a linha digitável manualmente.",
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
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
        const videoEl = videoRef.current;
        if (!videoEl) return;
        videoEl.srcObject = stream;
        await videoEl.play();

        const [track] = stream.getVideoTracks();
        const caps = track?.getCapabilities?.() as
          | (MediaTrackCapabilities & { torch?: boolean })
          | undefined;
        setTorchSupported(Boolean(caps?.torch));

        // 1) Tenta BarcodeDetector nativo (Chrome/Android) com formato ITF
        if (window.BarcodeDetector) {
          let supportsItf = true;
          if (window.BarcodeDetector.getSupportedFormats) {
            const formats = await window.BarcodeDetector.getSupportedFormats();
            supportsItf = formats.includes("itf");
          }
          if (supportsItf) {
            const detector = new window.BarcodeDetector({ formats: ["itf"] });
            timerRef.current = window.setInterval(async () => {
              if (cancelled || !videoRef.current || videoRef.current.readyState < 2) {
                return;
              }
              try {
                const codes = await detector.detect(videoRef.current);
                const first = codes.find((c) => c.rawValue)?.rawValue;
                if (first) {
                  handleDetectedCode(first);
                }
              } catch {
                // Ignora frame sem leitura
              }
            }, 220);
            return;
          }
        }

        // 2) Fallback sob demanda (@zxing/browser) para Safari/iOS e outros
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (cancelled || !videoRef.current) return;
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromStream(
          stream,
          videoRef.current,
          (result) => {
            if (cancelled || !result) return;
            const text = result.getText();
            if (text) {
              handleDetectedCode(text);
            }
          },
        );
        stopZxingRef.current = () => controls.stop();
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCameraError(
            "Permissão de câmera negada. Autorize o acesso nas configurações do navegador ou digite o código.",
          );
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setCameraError(
            "Nenhuma câmera disponível neste dispositivo. Use a digitação manual.",
          );
        } else {
          setCameraError(
            "Não foi possível iniciar a câmera. Use a opção de digitar a linha digitável.",
          );
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [mode, parsedResult, handleDetectedCode, stopCamera]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setParseError(null);
    setDuplicateMatch(null);
    handleDetectedCode(manualInput);
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 sm:items-center sm:justify-center sm:p-4">
      <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[92vh] sm:max-w-lg sm:rounded-2xl sm:border sm:border-slate-200 sm:shadow-2xl">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FFF7ED] text-[#C2410C]">
              <ScanBarcode className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Ler Boleto</h3>
              <p className="text-[11px] text-slate-500">
                Leitura local no dispositivo (código de barras ou linha digitável)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Alternador Câmera vs Digitar */}
        {!parsedResult && (
          <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2.5">
            <button
              type="button"
              onClick={() => setMode("camera")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                mode === "camera"
                  ? "bg-[#C2410C] text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              Câmera
            </button>
            <button
              type="button"
              onClick={() => setMode("manual")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                mode === "manual"
                  ? "bg-[#C2410C] text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" />
              Digitar linha digitável
            </button>
          </div>
        )}

        {/* Corpo */}
        <div className="flex-1 overflow-y-auto p-4">
          {parsedResult ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Boleto validado com sucesso! Confira os dados antes de aplicar:
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-3">
                <div>
                  <span className="text-[11px] font-semibold uppercase text-slate-400">
                    Banco / Tipo
                  </span>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {parsedResult.bankName ?? "Boleto"}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase text-slate-400">
                    Valor
                  </span>
                  <p className="mt-0.5 text-sm font-bold text-[#C2410C] tabular-nums">
                    {parsedResult.amountCents !== null
                      ? formatCurrencyBRL(parsedResult.amountCents / 100)
                      : "Valor em aberto"}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase text-slate-400">
                    Vencimento
                  </span>
                  <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                    {parsedResult.dueDate
                      ? formatDateBR(`${parsedResult.dueDate}T12:00:00Z`)
                      : "Não informado"}
                  </p>
                </div>
              </div>

              {parsedResult.warnings.length > 0 && (
                <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                  {parsedResult.warnings.map((w) => (
                    <p key={w} className="flex items-center gap-1.5 font-medium">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      {w}
                    </p>
                  ))}
                </div>
              )}

              {duplicateMatch && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  <p className="font-semibold">
                    Possível duplicidade detectada!
                  </p>
                  <p className="mt-0.5">
                    Este boleto já foi lançado em{" "}
                    <strong>
                      {formatDateBR(`${duplicateMatch.received_on}T12:00:00Z`)}
                    </strong>{" "}
                    para <strong>{duplicateMatch.condominium_name}</strong> (
                    {formatCurrencyBRL(duplicateMatch.amount)}).
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setParsedResult(null);
                    setDuplicateMatch(null);
                    setParseError(null);
                  }}
                >
                  Ler outro
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    onApply(parsedResult);
                    onClose();
                  }}
                >
                  Aplicar ao lançamento
                </Button>
              </div>
            </div>
          ) : mode === "camera" ? (
            <div className="space-y-3">
              {cameraError ? (
                <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  <p className="font-medium">{cameraError}</p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setMode("manual")}
                  >
                    <Keyboard className="h-3.5 w-3.5" />
                    Digitar linha digitável
                  </Button>
                </div>
              ) : (
                <div className="relative overflow-hidden rounded-xl bg-black">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="h-64 w-full object-cover sm:h-72"
                  />
                  {/* Guia de enquadramento */}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                    <div className="h-24 w-full max-w-sm rounded-lg border-2 border-[#F97316] shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
                  </div>
                  {torchSupported && (
                    <button
                      type="button"
                      onClick={toggleTorch}
                      className={`absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                        torchOn
                          ? "bg-[#F97316] text-white"
                          : "bg-black/60 text-white hover:bg-black/80"
                      }`}
                    >
                      <Flashlight className="h-3.5 w-3.5" />
                      {torchOn ? "Desligar luz" : "Lanterna"}
                    </button>
                  )}
                </div>
              )}

              <p className="text-center text-xs text-slate-500">
                Alinhe o código de barras do boleto dentro da faixa laranja.
              </p>

              {parseError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {parseError}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleManualSubmit} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="manual-boleto" className="text-xs font-semibold">
                  Linha digitável (47 ou 48 dígitos) ou código de barras (44 dígitos)
                </Label>
                <Input
                  id="manual-boleto"
                  inputMode="numeric"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="Ex.: 23793.38128 60000.000003 00000.000400 1 84340000010000"
                  autoFocus
                  required
                />
              </div>

              {parseError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {parseError}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit">Validar código</Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
