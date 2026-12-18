"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  UserCheck,
  X,
} from "lucide-react";
import type { CondominiumRow } from "@/src/services/condominium.service";
import type { AssemblyRow } from "@/src/services/operations.service";
import { saveAssemblySindicoFlowAction } from "@/app/(dashboard)/operations-actions";
import { calculateMandateEnd } from "@/src/schemas/operations.schema";
import { formatDateBR } from "@/src/lib/format";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";

interface AssemblySindicoModalProps {
  assembly: AssemblyRow;
  condominium?: CondominiumRow;
  onClose: () => void;
  onSaved: (result: {
    assemblyId: string;
    mandateMonths: number;
    mandateStart: string;
    mandateEnd: string;
    minutesPath?: string | null;
    minutesShareUrl?: string | null;
  }) => void;
}

export function AssemblySindicoModal({
  assembly,
  condominium,
  onClose,
  onSaved,
}: AssemblySindicoModalProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [reelected, setReelected] = useState(true);
  const defaultMonths = assembly.mandate_months ?? 12;
  const defaultStart = assembly.mandate_start ?? assembly.assembly_date;
  const [mandateMonths, setMandateMonths] = useState(String(defaultMonths));
  const [mandateStart, setMandateStart] = useState(defaultStart);
  const [mandateEnd, setMandateEnd] = useState(
    assembly.mandate_end ?? calculateMandateEnd(defaultStart, defaultMonths),
  );

  // Novo síndico
  const [fullName, setFullName] = useState("");
  const [docType, setDocType] = useState<"RG" | "CNH">("RG");
  const [docNumber, setDocNumber] = useState("");
  const [cpf, setCpf] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // Anexos
  const [rgCnhFile, setRgCnhFile] = useState<File | null>(null);
  const [ataFile, setAtaFile] = useState<File | null>(null);

  const hasExistingAta = Boolean(
    assembly.minutes_path || assembly.minutes_share_url,
  );

  function handleSelectMonths(months: number) {
    setMandateMonths(String(months));
    if (/^\d{4}-\d{2}-\d{2}$/.test(mandateStart)) {
      setMandateEnd(calculateMandateEnd(mandateStart, months));
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    const parsedMonths = Number(mandateMonths);
    if (!Number.isInteger(parsedMonths) || parsedMonths <= 0) {
      setErrorMsg("Informe uma duração de mandato válida em meses.");
      return;
    }

    startTransition(async () => {
      let uploadedMinutesPath = assembly.minutes_path;
      let uploadedMinutesUrl = assembly.minutes_share_url;

      // 1) Se não houver ata vinculada e o usuário selecionou uma, envia antes via Nextcloud
      if (!hasExistingAta && ataFile) {
        const fdAta = new FormData();
        fdAta.set("assembly_id", assembly.id);
        fdAta.set("doc_kind", "minutes");
        fdAta.set("file", ataFile);
        const ataRes = await fetch("/api/nextcloud/assembly", {
          method: "POST",
          body: fdAta,
        });
        const ataJson = (await ataRes.json()) as {
          ok: boolean;
          path?: string | null;
          shareUrl?: string | null;
          error?: string;
        };
        if (!ataRes.ok || !ataJson.ok) {
          setErrorMsg(
            ataJson.error ?? "Não foi possível enviar a ata da AGO ao Nextcloud.",
          );
          return;
        }
        uploadedMinutesPath = ataJson.path ?? null;
        uploadedMinutesUrl = ataJson.shareUrl ?? null;
      }

      // 2) Salva o fluxo de síndico + mandato (+ certificado pendente se novo síndico)
      const res = await saveAssemblySindicoFlowAction({
        assembly_id: assembly.id,
        condominium_id: assembly.condominium_id,
        reelected,
        mandate_months: parsedMonths,
        mandate_start: mandateStart,
        mandate_end: mandateEnd || null,
        full_name: reelected ? null : fullName,
        doc_type: reelected ? null : docType,
        doc_number: reelected ? null : docNumber,
        cpf: reelected ? null : cpf,
        email: reelected ? null : email,
        phone: reelected ? null : phone,
      });

      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? "Não foi possível salvar os dados do síndico.");
        return;
      }

      // 3) Se novo síndico e houver arquivo de RG/CNH, envia para o certificado criado
      if (!reelected && res.data.certificateId && rgCnhFile) {
        const fdDoc = new FormData();
        fdDoc.set("certificate_id", res.data.certificateId);
        fdDoc.set("kind", "rg_cnh");
        fdDoc.set("file", rgCnhFile);
        const docRes = await fetch("/api/nextcloud/certificate", {
          method: "POST",
          body: fdDoc,
        });
        if (!docRes.ok) {
          const docJson = (await docRes.json().catch(() => ({}))) as {
            error?: string;
          };
          setErrorMsg(
            docJson.error ??
              "Síndico salvo, mas houve erro ao enviar o RG/CNH. Você pode anexá-lo na tela de Certificados.",
          );
        }
      }

      onSaved({
        assemblyId: assembly.id,
        mandateMonths: res.data.mandateMonths,
        mandateStart: res.data.mandateStart,
        mandateEnd: res.data.mandateEnd,
        minutesPath: uploadedMinutesPath,
        minutesShareUrl: uploadedMinutesUrl,
      });

      if (res.data.redirectToCertificados && res.data.certificateId) {
        router.push(`/certificados?certificateId=${res.data.certificateId}`);
      } else {
        onClose();
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#fff4ed] text-[#ea4c00]">
              <UserCheck className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Síndico & Mandato — {assembly.condominium_name}
              </h3>
              <p className="text-[11px] text-slate-500">
                AGO realizada em {formatDateBR(`${assembly.assembly_date}T12:00:00Z`)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Toggle Reeleito vs Novo Síndico */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200/80 bg-orange-50/40 p-3">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Síndico reeleito (mandato renovado)
              </p>
              <p className="text-[11px] text-slate-500">
                {reelected
                  ? "Mantém o síndico atual e renova apenas o período do mandato."
                  : "Cadastra o novo síndico e abre o Certificado Digital pendente."}
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setReelected(true)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  reelected
                    ? "bg-[#ea4c00] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Sim (Reeleito)
              </button>
              <button
                type="button"
                onClick={() => setReelected(false)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  !reelected
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Novo síndico
              </button>
            </div>
          </div>

          {reelected ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Síndico atual: </span>
              {condominium?.sindico_name || "Não informado no cadastro do condomínio"}
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
              <p className="text-xs font-semibold text-slate-900">
                Dados do novo síndico (responsável legal)
              </p>
              <div className="space-y-1">
                <Label htmlFor="ns-name" className="text-xs">
                  Nome completo *
                </Label>
                <Input
                  id="ns-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nome completo do síndico"
                  required={!reelected}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="ns-doc-type" className="text-xs">
                    Documento *
                  </Label>
                  <select
                    id="ns-doc-type"
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as "RG" | "CNH")}
                    className="flex h-10 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-sm text-slate-800"
                  >
                    <option value="RG">RG</option>
                    <option value="CNH">CNH</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ns-doc-num" className="text-xs">
                    Número do {docType} *
                  </Label>
                  <Input
                    id="ns-doc-num"
                    value={docNumber}
                    onChange={(e) => setDocNumber(e.target.value)}
                    placeholder="Número do documento"
                    required={!reelected}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ns-cpf" className="text-xs">
                    CPF *
                  </Label>
                  <Input
                    id="ns-cpf"
                    value={cpf}
                    onChange={(e) => setCpf(e.target.value)}
                    placeholder="000.000.000-00"
                    required={!reelected}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="ns-email" className="text-xs">
                    E-mail (recomendado)
                  </Label>
                  <Input
                    id="ns-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="sindico@email.com"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ns-phone" className="text-xs">
                    Telefone / Celular (recomendado)
                  </Label>
                  <Input
                    id="ns-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="ns-rg-file" className="text-xs">
                  Cópia do RG ou CNH (anexo Nextcloud)
                </Label>
                <input
                  id="ns-rg-file"
                  type="file"
                  accept=".pdf,.docx,image/png,image/jpeg"
                  onChange={(e) => setRgCnhFile(e.target.files?.[0] ?? null)}
                  className="block w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 file:mr-2 file:rounded file:border-0 file:bg-orange-50 file:px-2 py-0.5 file:text-xs file:font-medium file:text-orange-700"
                />
              </div>
            </div>
          )}

          {/* Período do mandato */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-[#ea4c00]" />
                <span className="text-xs font-semibold text-slate-900">
                  Período do mandato
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {[12, 24, 36].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleSelectMonths(m)}
                    className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      Number(mandateMonths) === m
                        ? "border-[#ea4c00] bg-[#ea4c00] text-white"
                        : "border-orange-300 bg-white text-orange-700 hover:bg-orange-50"
                    }`}
                  >
                    {m} meses
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="sm-months" className="text-xs">
                  Duração (meses) *
                </Label>
                <Input
                  id="sm-months"
                  type="number"
                  min={1}
                  max={120}
                  value={mandateMonths}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMandateMonths(val);
                    const num = Number(val);
                    if (
                      Number.isInteger(num) &&
                      num > 0 &&
                      /^\d{4}-\d{2}-\d{2}$/.test(mandateStart)
                    ) {
                      setMandateEnd(calculateMandateEnd(mandateStart, num));
                    }
                  }}
                  required
                  className="bg-white"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sm-start" className="text-xs">
                  Início *
                </Label>
                <Input
                  id="sm-start"
                  type="date"
                  value={mandateStart}
                  onChange={(e) => {
                    const next = e.target.value;
                    setMandateStart(next);
                    const num = Number(mandateMonths);
                    if (
                      Number.isInteger(num) &&
                      num > 0 &&
                      /^\d{4}-\d{2}-\d{2}$/.test(next)
                    ) {
                      setMandateEnd(calculateMandateEnd(next, num));
                    }
                  }}
                  required
                  className="bg-white"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sm-end" className="text-xs">
                  Fim (editável) *
                </Label>
                <Input
                  id="sm-end"
                  type="date"
                  value={mandateEnd}
                  onChange={(e) => setMandateEnd(e.target.value)}
                  required
                  className="bg-white"
                />
              </div>
            </div>
          </div>

          {/* Ata de eleição da AGO (reaproveita da aba Atas se já existir) */}
          <div className="space-y-1.5 rounded-xl border border-slate-200 p-3.5">
            <Label htmlFor="sm-ata-file" className="flex items-center gap-1.5 text-xs">
              <FileText className="h-3.5 w-3.5 text-emerald-600" />
              Ata de eleição da AGO
            </Label>
            {hasExistingAta ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Ata já anexada na aba Atas (será reaproveitada)
                </span>
                {assembly.minutes_share_url && (
                  <a
                    href={assembly.minutes_share_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold hover:underline"
                  >
                    Abrir
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ) : (
              <input
                id="sm-ata-file"
                type="file"
                accept=".pdf,.docx,image/png,image/jpeg"
                onChange={(e) => setAtaFile(e.target.files?.[0] ?? null)}
                className="block w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 file:mr-2 file:rounded file:border-0 file:bg-emerald-50 file:px-2 py-0.5 file:text-xs file:font-medium file:text-emerald-700"
              />
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Salvando..."
                : reelected
                  ? "Salvar renovação"
                  : "Salvar e ir para Certificados"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
