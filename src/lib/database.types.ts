export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AppRole =
  | "admin"
  | "gestor"
  | "operador"
  | "seguros"
  | "entregador";

export type DocumentType =
  | "balancete"
  | "cota"
  | "boleto"
  | "nota"
  | "boleto_nota"
  | "recibo"
  | "seguro"
  | "outro";

export type TriageBatchStatus = "aberto" | "fechado";
export type DocumentStatus = "recebido" | "em_expedicao" | "entregue" | "arquivado";
export type PayableStatus = "pendente" | "aprovado" | "pago" | "cancelado";
export type AttachmentStatus = "sem_anexo" | "pendente_anexo" | "ok";
export type NotificationEventType =
  | "insurance_due"
  | "quota_overdue"
  | "assembly_notice"
  | "sindico_mandate"
  | "ago_expected"
  | "digital_certificate"
  | "certificate_expiring";
export type DigitalCertificateStatus =
  | "pendente"
  | "emitido"
  | "a_vencer"
  | "vencido"
  | "em_renovacao";
export type CertificateMedia = "virtual" | "cartao" | "token";
export type CertificateDocumentKind =
  | "rg_cnh"
  | "ata_registrada"
  | "pgr"
  | "pcmso"
  | "ltcat";
export type CertificateTransmissionStatus =
  | "nao_enviado"
  | "enviado"
  | "confirmado"
  | "rejeitado";
export type NotificationQueueStatus = "pending" | "sent" | "logged_test" | "failed" | "skipped";
export type QuotaStatus = "pendente" | "parcial" | "completo";
export type BalanceSheetStatus = "pendente" | "recebido" | "enviado" | "atrasado";
export type AssemblyType = "AGO" | "AGE";
export type AssemblyStatus = "agendada" | "convocada" | "realizada" | "cancelada";
export type ShipmentStatus = "pendente" | "em_rota" | "entregue";
export type ShipmentOperationType = "entrega" | "retirada";

type GenericTable<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "12";
  };
  public: {
    Tables: {
      organizations: GenericTable<
        {
          id: string;
          name: string;
          slug: string;
          cnpj: string | null;
          active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          name: string;
          slug: string;
          cnpj?: string | null;
          active?: boolean;
          created_by?: string | null;
          deleted_at?: string | null;
        },
        {
          name?: string;
          slug?: string;
          cnpj?: string | null;
          active?: boolean;
          deleted_at?: string | null;
        }
      >;
      profiles: GenericTable<
        {
          id: string;
          organization_id: string;
          full_name: string;
          email: string;
          role: AppRole;
          active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id: string;
          organization_id: string;
          full_name: string;
          email: string;
          role: AppRole;
          active?: boolean;
          created_by?: string | null;
          deleted_at?: string | null;
        },
        {
          full_name?: string;
          email?: string;
          role?: AppRole;
          active?: boolean;
          deleted_at?: string | null;
        }
      >;
      condominiums: GenericTable<
        {
          id: string;
          organization_id: string;
          name: string;
          cnpj: string | null;
          manager_name: string | null;
          manager_email: string | null;
          address: string;
          external_code: string | null;
          units_count: number | null;
          default_visit_time: string | null;
          sindico_name: string | null;
          sindico_cpf: string | null;
          sindico_email: string | null;
          sindico_phone: string | null;
          sindico_term_start: string | null;
          sindico_term_end: string | null;
          sindico_is_professional: boolean;
          notice_days: number;
          notice_days_confirmed: boolean;
          active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          name: string;
          cnpj?: string | null;
          manager_name?: string | null;
          manager_email?: string | null;
          address: string;
          external_code?: string | null;
          units_count?: number | null;
          default_visit_time?: string | null;
          sindico_name?: string | null;
          sindico_cpf?: string | null;
          sindico_email?: string | null;
          sindico_phone?: string | null;
          sindico_term_start?: string | null;
          sindico_term_end?: string | null;
          sindico_is_professional?: boolean;
          notice_days?: number;
          notice_days_confirmed?: boolean;
          active?: boolean;
          created_by?: string | null;
          deleted_at?: string | null;
        },
        {
          name?: string;
          cnpj?: string | null;
          manager_name?: string | null;
          manager_email?: string | null;
          address?: string;
          external_code?: string | null;
          units_count?: number | null;
          default_visit_time?: string | null;
          sindico_name?: string | null;
          sindico_cpf?: string | null;
          sindico_email?: string | null;
          sindico_phone?: string | null;
          sindico_term_start?: string | null;
          sindico_term_end?: string | null;
          sindico_is_professional?: boolean;
          notice_days?: number;
          notice_days_confirmed?: boolean;
          active?: boolean;
          deleted_at?: string | null;
        }
      >;
      condominium_council_members: GenericTable<
        {
          id: string;
          organization_id: string;
          condominium_id: string;
          name: string;
          role: string;
          cpf: string | null;
          email: string | null;
          phone: string | null;
          term_start: string | null;
          term_end: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          condominium_id: string;
          name: string;
          role: string;
          cpf?: string | null;
          email?: string | null;
          phone?: string | null;
          term_start?: string | null;
          term_end?: string | null;
          notes?: string | null;
          created_by?: string | null;
          deleted_at?: string | null;
        },
        {
          name?: string;
          role?: string;
          cpf?: string | null;
          email?: string | null;
          phone?: string | null;
          term_start?: string | null;
          term_end?: string | null;
          notes?: string | null;
          deleted_at?: string | null;
        }
      >;
      triage_batches: GenericTable<
        {
          id: string;
          organization_id: string;
          batch_date: string;
          status: TriageBatchStatus;
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          batch_date?: string;
          status?: TriageBatchStatus;
          closed_at?: string | null;
          closed_by?: string | null;
          created_by?: string | null;
          deleted_at?: string | null;
        },
        {
          status?: TriageBatchStatus;
          closed_at?: string | null;
          closed_by?: string | null;
          deleted_at?: string | null;
        }
      >;
      documents: GenericTable<
        {
          id: string;
          organization_id: string;
          triage_batch_id: string;
          condominium_id: string;
          type: DocumentType;
          reference_month: string | null;
          received_on: string;
          due_date: string;
          amount: number;
          status: DocumentStatus;
          sent_on: string | null;
          notes: string | null;
          barcode: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          triage_batch_id: string;
          condominium_id: string;
          type: DocumentType;
          reference_month?: string | null;
          received_on?: string;
          due_date: string;
          amount?: number;
          status?: DocumentStatus;
          sent_on?: string | null;
          notes?: string | null;
          barcode?: string | null;
          created_by?: string | null;
          deleted_at?: string | null;
        },
        {
          condominium_id?: string;
          type?: DocumentType;
          reference_month?: string | null;
          due_date?: string;
          amount?: number;
          status?: DocumentStatus;
          sent_on?: string | null;
          notes?: string | null;
          barcode?: string | null;
          deleted_at?: string | null;
        }
      >;
      payables: GenericTable<
        {
          id: string;
          organization_id: string;
          document_id: string | null;
          route_id: string | null;
          condominium_id: string;
          amount: number;
          due_date: string;
          status: PayableStatus;
          paid_on: string | null;
          approved_by: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          document_id?: string | null;
          route_id?: string | null;
          condominium_id: string;
          amount: number;
          due_date: string;
          status?: PayableStatus;
          paid_on?: string | null;
          approved_by?: string | null;
          created_by?: string | null;
          deleted_at?: string | null;
        },
        {
          amount?: number;
          due_date?: string;
          status?: PayableStatus;
          paid_on?: string | null;
          approved_by?: string | null;
          deleted_at?: string | null;
        }
      >;
      report_recipients: GenericTable<
        {
          id: string;
          organization_id: string;
          name: string;
          email: string;
          topics: string[];
          active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          name: string;
          email: string;
          topics?: string[];
          active?: boolean;
          created_by?: string | null;
          deleted_at?: string | null;
        },
        {
          name?: string;
          email?: string;
          topics?: string[];
          active?: boolean;
          deleted_at?: string | null;
        }
      >;
      report_runs: GenericTable<
        {
          id: string;
          organization_id: string;
          report_date: string;
          report_type: string;
          recipients: string[];
          total_items: number;
          total_amount: number;
          triggered_by: string;
          status: string;
          error_message: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
        },
        {
          id?: string;
          organization_id: string;
          report_date: string;
          report_type?: string;
          recipients?: string[];
          total_items?: number;
          total_amount?: number;
          triggered_by: string;
          status: string;
          error_message?: string | null;
          created_by?: string | null;
        },
        {
          status?: string;
          error_message?: string | null;
        }
      >;
      insurance_policies: GenericTable<
        {
          id: string;
          organization_id: string;
          condominium_id: string;
          insurer: string;
          policy_number: string;
          start_date: string;
          end_date: string;
          received_on: string | null;
          effective_due_date: string;
          premium: number;
          installments_count: number;
          attachment_path: string | null;
          attachment_share_url: string | null;
          attachment_status: AttachmentStatus;
          notes: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          condominium_id: string;
          insurer: string;
          policy_number: string;
          start_date: string;
          end_date: string;
          received_on?: string | null;
          effective_due_date: string;
          premium?: number;
          installments_count?: number;
          attachment_path?: string | null;
          attachment_share_url?: string | null;
          attachment_status?: AttachmentStatus;
          notes?: string | null;
          created_by?: string | null;
          deleted_at?: string | null;
        },
        {
          condominium_id?: string;
          insurer?: string;
          policy_number?: string;
          start_date?: string;
          end_date?: string;
          received_on?: string | null;
          effective_due_date?: string;
          premium?: number;
          installments_count?: number;
          attachment_path?: string | null;
          attachment_share_url?: string | null;
          attachment_status?: AttachmentStatus;
          notes?: string | null;
          deleted_at?: string | null;
        }
      >;
      policy_installments: GenericTable<
        {
          id: string;
          organization_id: string;
          policy_id: string;
          installment_number: number;
          due_date: string;
          amount: number;
          paid_on: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          policy_id: string;
          installment_number: number;
          due_date: string;
          amount: number;
          paid_on?: string | null;
          created_by?: string | null;
        },
        {
          due_date?: string;
          amount?: number;
          paid_on?: string | null;
          deleted_at?: string | null;
        }
      >;
      notification_rules: GenericTable<
        {
          id: string;
          organization_id: string;
          event_type: NotificationEventType;
          days_before: number[];
          target_role: AppRole;
          active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          event_type: NotificationEventType;
          days_before: number[];
          target_role: AppRole;
          active?: boolean;
          created_by?: string | null;
        },
        {
          days_before?: number[];
          target_role?: AppRole;
          active?: boolean;
          deleted_at?: string | null;
        }
      >;
      alert_dispatches: GenericTable<
        {
          id: string;
          organization_id: string;
          alert_type: string;
          entity_id: string;
          due_date: string;
          dispatch_date: string;
          milestone_days: number;
          recipients: string[];
          fallback_used: boolean;
          status: NotificationQueueStatus;
          error_message: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
        },
        {
          id?: string;
          organization_id: string;
          alert_type: string;
          entity_id: string;
          due_date: string;
          dispatch_date: string;
          milestone_days: number;
          recipients?: string[];
          fallback_used?: boolean;
          status?: NotificationQueueStatus;
          error_message?: string | null;
          created_by?: string | null;
        },
        {
          dispatch_date?: string;
          recipients?: string[];
          fallback_used?: boolean;
          status?: NotificationQueueStatus;
          error_message?: string | null;
        }
      >;
      notification_queue: GenericTable<
        {
          id: string;
          organization_id: string;
          rule_id: string;
          entity_type: string;
          entity_id: string;
          days_before: number;
          target_emails: string[];
          subject: string;
          body_html: string;
          status: NotificationQueueStatus;
          attempts: number;
          next_attempt_at: string;
          last_error: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          organization_id: string;
          rule_id: string;
          entity_type: string;
          entity_id: string;
          days_before: number;
          target_emails: string[];
          subject: string;
          body_html: string;
          status?: NotificationQueueStatus;
        },
        {
          status?: NotificationQueueStatus;
          attempts?: number;
          next_attempt_at?: string;
          last_error?: string | null;
        }
      >;
      notification_log: GenericTable<
        {
          id: string;
          organization_id: string;
          rule_id: string;
          entity_type: string;
          entity_id: string;
          days_before: number;
          recipients: string[];
          status: string;
          sent_at: string;
          created_at: string;
        },
        {
          organization_id: string;
          rule_id: string;
          entity_type: string;
          entity_id: string;
          days_before: number;
          recipients: string[];
          status?: string;
        },
        never
      >;
      quota_controls: GenericTable<
        {
          id: string;
          organization_id: string;
          condominium_id: string;
          reference_month: string;
          expected_qty: number;
          received_qty: number;
          due_date: string;
          status: QuotaStatus;
          notes: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          condominium_id: string;
          reference_month: string;
          expected_qty: number;
          received_qty: number;
          due_date: string;
          status: QuotaStatus;
          notes?: string | null;
          created_by?: string | null;
        },
        {
          expected_qty?: number;
          received_qty?: number;
          due_date?: string;
          status?: QuotaStatus;
          notes?: string | null;
          deleted_at?: string | null;
        }
      >;
      balance_sheets: GenericTable<
        {
          id: string;
          organization_id: string;
          condominium_id: string;
          reference_month: string;
          received_on: string | null;
          due_date: string;
          sent_on: string | null;
          status: BalanceSheetStatus;
          notes: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          condominium_id: string;
          reference_month: string;
          received_on?: string | null;
          due_date: string;
          sent_on?: string | null;
          status?: BalanceSheetStatus;
          notes?: string | null;
          created_by?: string | null;
        },
        {
          received_on?: string | null;
          due_date?: string;
          sent_on?: string | null;
          status?: BalanceSheetStatus;
          notes?: string | null;
          deleted_at?: string | null;
        }
      >;
      assemblies: GenericTable<
        {
          id: string;
          organization_id: string;
          condominium_id: string;
          type: AssemblyType;
          assembly_date: string;
          notice_deadline: string;
          status: AssemblyStatus;
          notes: string | null;
          minutes_text: string | null;
          convocation_path: string | null;
          convocation_share_url: string | null;
          minutes_path: string | null;
          minutes_share_url: string | null;
          meeting_mode: "presencial" | "online";
          meet_url: string | null;
          google_calendar_event_id: string | null;
          google_calendar_event_url: string | null;
          mandate_months: number | null;
          mandate_start: string | null;
          mandate_end: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          condominium_id: string;
          type: AssemblyType;
          assembly_date: string;
          notice_deadline: string;
          status?: AssemblyStatus;
          notes?: string | null;
          minutes_text?: string | null;
          convocation_path?: string | null;
          convocation_share_url?: string | null;
          minutes_path?: string | null;
          minutes_share_url?: string | null;
          meeting_mode?: "presencial" | "online";
          meet_url?: string | null;
          google_calendar_event_id?: string | null;
          google_calendar_event_url?: string | null;
          mandate_months?: number | null;
          mandate_start?: string | null;
          mandate_end?: string | null;
          created_by?: string | null;
        },
        {
          condominium_id?: string;
          type?: AssemblyType;
          assembly_date?: string;
          notice_deadline?: string;
          status?: AssemblyStatus;
          notes?: string | null;
          minutes_text?: string | null;
          convocation_path?: string | null;
          convocation_share_url?: string | null;
          minutes_path?: string | null;
          minutes_share_url?: string | null;
          meeting_mode?: "presencial" | "online";
          meet_url?: string | null;
          google_calendar_event_id?: string | null;
          google_calendar_event_url?: string | null;
          mandate_months?: number | null;
          mandate_start?: string | null;
          mandate_end?: string | null;
          deleted_at?: string | null;
        }
      >;
      delivery_routes: GenericTable<
        {
          id: string;
          organization_id: string;
          name: string;
          default_courier_id: string | null;
          default_courier_name: string | null;
          active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          name: string;
          default_courier_id?: string | null;
          default_courier_name?: string | null;
          active?: boolean;
          created_by?: string | null;
        },
        {
          name?: string;
          default_courier_id?: string | null;
          default_courier_name?: string | null;
          active?: boolean;
          deleted_at?: string | null;
        }
      >;
      delivery_route_stops: GenericTable<
        {
          id: string;
          organization_id: string;
          route_id: string;
          condominium_id: string;
          stop_order: number;
          scheduled_time: string;
          active: boolean;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          route_id: string;
          condominium_id: string;
          stop_order: number;
          scheduled_time: string;
          active?: boolean;
          created_by?: string | null;
        },
        {
          stop_order?: number;
          scheduled_time?: string;
          active?: boolean;
          deleted_at?: string | null;
        }
      >;
      shipments: GenericTable<
        {
          id: string;
          organization_id: string;
          document_id: string | null;
          route_id: string | null;
          condominium_id: string;
          operation_type: ShipmentOperationType;
          description: string;
          notes: string | null;
          sent_on: string;
          scheduled_time: string | null;
          assigned_to: string | null;
          delivered_at: string | null;
          delivered_by: string | null;
          receiver_name: string | null;
          status: ShipmentStatus;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          document_id?: string | null;
          route_id?: string | null;
          condominium_id: string;
          operation_type?: ShipmentOperationType;
          description: string;
          notes?: string | null;
          sent_on?: string;
          scheduled_time?: string | null;
          assigned_to?: string | null;
          status?: ShipmentStatus;
          created_by?: string | null;
        },
        {
          condominium_id?: string;
          operation_type?: ShipmentOperationType;
          description?: string;
          notes?: string | null;
          sent_on?: string;
          scheduled_time?: string | null;
          assigned_to?: string | null;
          delivered_at?: string | null;
          delivered_by?: string | null;
          receiver_name?: string | null;
          status?: ShipmentStatus;
          deleted_at?: string | null;
        }
      >;
      organization_settings: GenericTable<
        {
          id: string;
          organization_id: string;
          daily_email_limit: number;
          daily_report_time: string;
          plan: string;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          organization_id: string;
          daily_email_limit?: number;
          daily_report_time?: string;
          plan?: string;
          created_by?: string | null;
        },
        {
          daily_email_limit?: number;
          daily_report_time?: string;
          plan?: string;
          deleted_at?: string | null;
        }
      >;
      audit_log: GenericTable<
        {
          id: string;
          organization_id: string;
          table_name: string;
          record_id: string;
          action: string;
          old_data: Json | null;
          new_data: Json | null;
          performed_by: string | null;
          created_at: string;
        },
        {
          organization_id: string;
          table_name: string;
          record_id: string;
          action: string;
          old_data?: Json | null;
          new_data?: Json | null;
          performed_by?: string | null;
        },
        never
      >;
      sindico_history: GenericTable<
        {
          id: string;
          organization_id: string;
          condominium_id: string;
          assembly_id: string | null;
          full_name: string;
          doc_type: "RG" | "CNH" | null;
          doc_number: string | null;
          cpf: string | null;
          email: string | null;
          phone: string | null;
          is_professional: boolean;
          term_start: string | null;
          term_end: string | null;
          is_current: boolean;
          ended_at: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          condominium_id: string;
          assembly_id?: string | null;
          full_name: string;
          doc_type?: "RG" | "CNH" | null;
          doc_number?: string | null;
          cpf?: string | null;
          email?: string | null;
          phone?: string | null;
          is_professional?: boolean;
          term_start?: string | null;
          term_end?: string | null;
          is_current?: boolean;
          ended_at?: string | null;
          created_by?: string | null;
        },
        {
          assembly_id?: string | null;
          full_name?: string;
          doc_type?: "RG" | "CNH" | null;
          doc_number?: string | null;
          cpf?: string | null;
          email?: string | null;
          phone?: string | null;
          is_professional?: boolean;
          term_start?: string | null;
          term_end?: string | null;
          is_current?: boolean;
          ended_at?: string | null;
          deleted_at?: string | null;
        }
      >;
      digital_certificates: GenericTable<
        {
          id: string;
          organization_id: string;
          condominium_id: string;
          assembly_id: string | null;
          sindico_id: string | null;
          sindico_name: string;
          sindico_doc_type: "RG" | "CNH" | null;
          sindico_doc_number: string | null;
          sindico_cpf: string | null;
          sindico_email: string | null;
          sindico_phone: string | null;
          mandate_start: string | null;
          mandate_end: string | null;
          issued_at: string | null;
          expires_at: string | null;
          status: DigitalCertificateStatus;
          media: CertificateMedia;
          validity_years: number;
          portfolio_owner: string | null;
          legacy_status_note: string | null;
          handled_by_sindico: boolean;
          scheduling_pending: boolean;
          fee_service: number | null;
          fee_certifier: number | null;
          fee_billing: number | null;
          legacy_source: string | null;
          legacy_row: number | null;
          notes: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
          created_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          condominium_id: string;
          assembly_id?: string | null;
          sindico_id?: string | null;
          sindico_name: string;
          sindico_doc_type?: "RG" | "CNH" | null;
          sindico_doc_number?: string | null;
          sindico_cpf?: string | null;
          sindico_email?: string | null;
          sindico_phone?: string | null;
          mandate_start?: string | null;
          mandate_end?: string | null;
          issued_at?: string | null;
          expires_at?: string | null;
          status?: DigitalCertificateStatus;
          media?: CertificateMedia;
          validity_years?: number;
          portfolio_owner?: string | null;
          legacy_status_note?: string | null;
          handled_by_sindico?: boolean;
          scheduling_pending?: boolean;
          fee_service?: number | null;
          fee_certifier?: number | null;
          fee_billing?: number | null;
          legacy_source?: string | null;
          legacy_row?: number | null;
          notes?: string | null;
          updated_by?: string | null;
          created_by?: string | null;
        },
        {
          assembly_id?: string | null;
          sindico_id?: string | null;
          sindico_name?: string;
          sindico_doc_type?: "RG" | "CNH" | null;
          sindico_doc_number?: string | null;
          sindico_cpf?: string | null;
          sindico_email?: string | null;
          sindico_phone?: string | null;
          mandate_start?: string | null;
          mandate_end?: string | null;
          issued_at?: string | null;
          expires_at?: string | null;
          status?: DigitalCertificateStatus;
          media?: CertificateMedia;
          validity_years?: number;
          portfolio_owner?: string | null;
          legacy_status_note?: string | null;
          handled_by_sindico?: boolean;
          scheduling_pending?: boolean;
          fee_service?: number | null;
          fee_certifier?: number | null;
          fee_billing?: number | null;
          legacy_source?: string | null;
          legacy_row?: number | null;
          notes?: string | null;
          updated_by?: string | null;
          deleted_at?: string | null;
        }
      >;
      certificate_documents: GenericTable<
        {
          id: string;
          organization_id: string;
          certificate_id: string;
          kind: CertificateDocumentKind;
          assembly_id: string | null;
          nextcloud_path: string | null;
          share_url: string | null;
          file_name: string;
          valid_until: string | null;
          uploaded_at: string;
          uploaded_by: string | null;
          deleted_at: string | null;
        },
        {
          id?: string;
          organization_id: string;
          certificate_id: string;
          kind: CertificateDocumentKind;
          assembly_id?: string | null;
          nextcloud_path?: string | null;
          share_url?: string | null;
          file_name: string;
          valid_until?: string | null;
          uploaded_by?: string | null;
        },
        {
          assembly_id?: string | null;
          nextcloud_path?: string | null;
          share_url?: string | null;
          file_name?: string;
          valid_until?: string | null;
          uploaded_at?: string;
          uploaded_by?: string | null;
          deleted_at?: string | null;
        }
      >;
      certificate_transmissions: GenericTable<
        {
          id: string;
          organization_id: string;
          certificate_id: string;
          status: CertificateTransmissionStatus;
          transmitted_at: string | null;
          protocol_number: string | null;
          responsible_user_id: string | null;
          notes: string | null;
          created_at: string;
        },
        {
          id?: string;
          organization_id: string;
          certificate_id: string;
          status?: CertificateTransmissionStatus;
          transmitted_at?: string | null;
          protocol_number?: string | null;
          responsible_user_id?: string | null;
          notes?: string | null;
        },
        never
      >;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      current_org_id: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      current_role: {
        Args: Record<PropertyKey, never>;
        Returns: AppRole;
      };
      enqueue_due_notifications: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      reserve_alert_dispatch: {
        Args: {
          p_organization_id: string;
          p_alert_type: string;
          p_entity_id: string;
          p_due_date: string;
          p_dispatch_date: string;
          p_milestone_days: number;
          p_recipients: string[];
          p_fallback_used: boolean;
        };
        Returns: string | null;
      };
    };
    Enums: {
      app_role: AppRole;
      document_type: DocumentType;
      triage_batch_status: TriageBatchStatus;
      document_status: DocumentStatus;
      payable_status: PayableStatus;
      attachment_status: AttachmentStatus;
      notification_event_type: NotificationEventType;
      notification_queue_status: NotificationQueueStatus;
      quota_status: QuotaStatus;
      balance_sheet_status: BalanceSheetStatus;
      assembly_type: AssemblyType;
      assembly_status: AssemblyStatus;
      shipment_status: ShipmentStatus;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
