import { m } from "../paraglide/messages.js";
import type { PrivacyBlock } from "./privacy-blocks";
import { musicServerCode, newServerCode, schema, serverCode, webCode } from "./privacy-links";

const nothing = { label: m.privacy_fact_sent, items: [m.privacy_nothing], quiet: true };

export const VISIT_STEPS: PrivacyBlock[] = [
  {
    id: "open",
    title: m.privacy_open_title,
    facts: [
      {
        label: m.privacy_fact_stored,
        items: [m.privacy_open_stored_web, m.privacy_open_stored_server],
      },
      nothing,
    ],
    code: [
      { text: m.privacy_code_web_config, href: webCode("nginx.conf#L23") },
      { text: m.privacy_code_call_log, href: serverCode("internal/httpx/middleware.go#L78-L83") },
    ],
  },
  {
    id: "guest",
    title: m.privacy_guest_title,
    facts: [
      {
        label: m.privacy_fact_stored,
        items: [
          m.privacy_guest_stored_id,
          m.privacy_guest_stored_no_history,
          m.privacy_guest_stored_kept,
        ],
      },
      nothing,
    ],
    code: [
      { text: m.privacy_code_guest_id, href: serverCode("internal/auth/service.go#L210-L212") },
      { text: m.privacy_code_guest_lifetime, href: serverCode("internal/auth/service.go#L20") },
      {
        text: m.privacy_code_guest_no_history,
        href: serverCode("internal/api/guest_traces.go#L15-L23"),
      },
    ],
  },
  {
    id: "account",
    title: m.privacy_account_title,
    facts: [
      {
        label: m.privacy_fact_stored,
        items: [
          m.privacy_account_stored_profile,
          m.privacy_account_stored_password,
          m.privacy_account_stored_sessions,
        ],
      },
      { label: m.privacy_fact_sent, items: [m.privacy_account_sent] },
    ],
    code: [
      { text: m.privacy_code_account_table, href: schema(1) },
      { text: m.privacy_code_password_hash, href: serverCode("internal/auth/password.go#L39-L46") },
      { text: m.privacy_code_sessions_table, href: schema(62) },
      { text: m.privacy_code_password_resets, href: schema(349) },
    ],
  },
  {
    id: "search",
    title: m.privacy_search_title,
    facts: [
      { label: m.privacy_fact_stored, items: [m.privacy_search_stored] },
      { label: m.privacy_fact_sent, items: [m.privacy_search_sent] },
    ],
    code: [
      { text: m.privacy_code_search_save, href: serverCode("internal/api/history.go#L71") },
      { text: m.privacy_code_search_table, href: schema(319) },
    ],
  },
  {
    id: "video",
    title: m.privacy_video_title,
    facts: [
      {
        label: m.privacy_fact_stored,
        items: [m.privacy_video_stored, m.privacy_video_stored_last],
      },
      {
        label: m.privacy_fact_sent,
        items: [
          m.privacy_video_sent_proxy,
          m.privacy_video_sent_sponsorblock,
          m.privacy_video_sent_dearrow,
        ],
      },
    ],
    code: [
      { text: m.privacy_code_media_proxy, href: serverCode("internal/api/proxy.go#L128") },
      { text: m.privacy_code_image_proxy, href: webCode("apps/web/src/lib/proxy.ts#L117") },
      {
        text: m.privacy_code_sponsorblock,
        href: serverCode("internal/api/sponsorblock.go#L101-L102"),
      },
      { text: m.privacy_code_dearrow, href: serverCode("internal/api/dearrow.go#L183") },
      {
        text: m.privacy_code_last_video,
        href: newServerCode("internal/api/exit_memory.go#L11-L36"),
      },
      { text: m.privacy_code_viewer_kind, href: serverCode("internal/api/sabr_trace.go#L41-L47") },
    ],
  },
  {
    id: "watch",
    title: m.privacy_watch_title,
    facts: [
      {
        label: m.privacy_fact_stored,
        items: [
          m.privacy_watch_stored_history,
          m.privacy_watch_stored_signals,
          m.privacy_watch_stored_shorts,
          m.privacy_watch_stored_off,
          m.privacy_watch_stored_music,
        ],
      },
      {
        label: m.privacy_fact_sent,
        items: [m.privacy_watch_sent, m.privacy_recommender_sent_search],
      },
    ],
    code: [
      { text: m.privacy_code_history_save, href: serverCode("internal/api/history.go#L213-L254") },
      {
        text: m.privacy_code_progress_save,
        href: serverCode("internal/api/collections.go#L364-L372"),
      },
      { text: m.privacy_code_signals, href: schema(540) },
      {
        text: m.privacy_code_history_off,
        href: serverCode("internal/api/recommender_user_routes.go#L219-L222"),
      },
      {
        text: m.privacy_code_music_kept,
        href: musicServerCode("internal/api/music_facts.go#L15-L31"),
      },
    ],
  },
  {
    id: "organize",
    title: m.privacy_organize_title,
    facts: [{ label: m.privacy_fact_stored, items: [m.privacy_organize_stored] }, nothing],
    code: [
      { text: m.privacy_code_blocked_table, href: schema(326) },
      { text: m.privacy_code_all_tables, href: serverCode("internal/db/schema.sql") },
    ],
  },
  {
    id: "report",
    title: m.privacy_report_title,
    facts: [
      {
        label: m.privacy_fact_stored,
        items: [m.privacy_report_stored_bug, m.privacy_report_stored_takeout],
      },
      { label: m.privacy_fact_sent, items: [m.privacy_report_sent] },
    ],
    code: [
      { text: m.privacy_code_bug_context, href: serverCode("internal/api/bugreports.go#L34-L50") },
      {
        text: m.privacy_code_issue_draft,
        href: serverCode("internal/api/bugreports.go#L294-L319"),
      },
      {
        text: m.privacy_code_takeout_cleanup,
        href: serverCode("internal/api/takeout_import.go#L144-L157"),
      },
    ],
  },
  {
    id: "gone",
    title: m.privacy_gone_title,
    facts: [
      {
        label: m.privacy_fact_in_settings,
        items: [
          m.privacy_gone_history_off,
          m.privacy_gone_clear,
          m.privacy_gone_shorts,
          m.privacy_gone_unsubscribe,
          m.privacy_gone_export,
          m.privacy_gone_delete,
        ],
      },
    ],
    code: [
      {
        text: m.privacy_code_privacy_settings,
        href: webCode("apps/web/src/settings/settings-privacy.tsx#L15"),
      },
      { text: m.privacy_code_history_clear, href: serverCode("internal/api/history.go#L46-L52") },
      { text: m.privacy_code_export, href: serverCode("internal/api/backup.go#L235") },
      {
        text: m.privacy_code_account_delete,
        href: serverCode("internal/auth/account_delete.go#L56-L109"),
      },
    ],
  },
];
