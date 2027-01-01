import { m } from "../paraglide/messages.js";
import type { PrivacyBlock, PrivacyFact } from "./privacy-blocks";
import {
  aiLabelsServerCode,
  dislikesServerCode,
  downloaderCode,
  liveCode,
  musicServerCode,
  newServerCode,
  newWebCode,
  pluginsServerCode,
  schema,
  serverCode,
  serverTvCode,
  shortsServerCode,
} from "./privacy-links";
import { RETURN_YOUTUBE_DISLIKE } from "./return-youtube-dislike";

const nothing: PrivacyFact = {
  label: m.privacy_fact_sent,
  items: [m.privacy_nothing],
  quiet: true,
};

export const OPTIONAL_FEATURES: PrivacyBlock[] = [
  {
    id: "sponsorblock",
    title: m.privacy_sponsorblock_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_sponsorblock_on] },
      { label: m.privacy_fact_stored, items: [m.privacy_sponsorblock_stored] },
      { label: m.privacy_fact_sent, items: [m.privacy_sponsorblock_sent] },
    ],
    code: [
      {
        text: m.privacy_code_sponsorblock_id,
        href: newServerCode("internal/api/sponsorblock_account.go#L135-L147"),
      },
      {
        text: m.privacy_code_sponsorblock_direct,
        href: newWebCode("apps/web/src/lib/sponsorblock-direct.ts"),
      },
    ],
  },
  {
    id: "youtube-dislikes",
    title: m.privacy_youtube_dislikes_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_youtube_dislikes_on] },
      { label: m.privacy_fact_stored, items: [m.privacy_youtube_dislikes_stored] },
      { label: m.privacy_fact_sent, items: [m.privacy_youtube_dislikes_sent] },
    ],
    code: [
      {
        text: m.privacy_code_youtube_dislikes,
        href: dislikesServerCode("internal/api/return_youtube_dislike.go#L112-L113"),
      },
      { text: () => RETURN_YOUTUBE_DISLIKE.name, href: RETURN_YOUTUBE_DISLIKE.url },
    ],
    activeOn: (instance) => instance.returnYoutubeDislike.enabled,
  },
  {
    id: "ai-labels",
    title: m.privacy_ai_labels_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_ai_labels_on] },
      { label: m.privacy_fact_stored, items: [m.privacy_ai_labels_stored] },
      nothing,
    ],
    code: [
      {
        text: m.privacy_code_ai_labels_kept,
        href: aiLabelsServerCode("internal/api/ai_labels.go#L89-L114"),
      },
      {
        text: m.privacy_code_ai_labels_deleted,
        href: aiLabelsServerCode("internal/api/ai_labels.go#L116-L121"),
      },
    ],
    activeOn: (instance) => instance.aiLabels.enabled,
  },
  {
    id: "twitch",
    title: m.privacy_twitch_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_twitch_on] },
      {
        label: m.privacy_fact_stored,
        items: [m.privacy_twitch_stored_none, m.privacy_twitch_stored_link],
      },
      {
        label: m.privacy_fact_sent,
        items: [
          m.privacy_twitch_sent_chat,
          m.privacy_twitch_sent_token,
          m.privacy_twitch_sent_revoke,
        ],
      },
    ],
    code: [
      { text: m.privacy_code_live_service, href: liveCode("README.md") },
      { text: m.privacy_code_twitch_tokens, href: serverCode("internal/api/twitch.go#L129-L136") },
      {
        text: m.privacy_code_twitch_revoke,
        href: serverCode("internal/api/twitch_account.go#L101-L106"),
      },
      { text: m.privacy_code_twitch_table, href: schema(420) },
    ],
    activeOn: (instance) => instance.twitch.enabled,
  },
  {
    id: "recommender",
    title: m.privacy_recommender_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_recommender_on] },
      {
        label: m.privacy_fact_stored,
        items: [
          m.privacy_recommender_stored,
          m.privacy_recommender_stored_shorts,
          m.privacy_recommender_stored_summary,
        ],
      },
      {
        label: m.privacy_fact_sent,
        items: [
          m.privacy_recommender_sent,
          m.privacy_recommender_sent_shorts,
          m.privacy_recommender_sent_pictures,
          m.privacy_recommender_sent_search,
          m.privacy_recommender_sent_music,
          m.privacy_recommender_sent_catalogue,
          m.privacy_recommender_sent_none,
        ],
      },
    ],
    code: [
      {
        text: m.privacy_code_recommender_config,
        href: serverCode("internal/recommender/config.go#L42"),
      },
      {
        text: m.privacy_code_recommender_history,
        href: serverCode("internal/recommender/history.go#L173-L196"),
      },
      {
        text: m.privacy_code_recommender_catalogue,
        href: musicServerCode("internal/recommender/catalogue.go#L42-L53"),
      },
      {
        text: m.privacy_code_recommender_snapshot,
        href: serverCode("internal/recommender/snapshot.go#L79-L113"),
      },
      {
        text: m.privacy_code_recommender_shorts,
        href: shortsServerCode("internal/recommend/shorts_taste.go#L41-L64"),
      },
    ],
    activeOn: (instance) => instance.recommender.enabled,
  },
  {
    id: "downloads",
    title: m.privacy_downloads_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_downloads_on] },
      { label: m.privacy_fact_stored, items: [m.privacy_downloads_stored] },
      { label: m.privacy_fact_sent, items: [m.privacy_downloads_sent] },
    ],
    code: [
      {
        text: m.privacy_code_downloads_cleanup,
        href: downloaderCode("internal/cleanup/cleaner.go#L15"),
      },
    ],
  },
  {
    id: "sessions",
    title: m.privacy_sessions_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_sessions_on] },
      {
        label: m.privacy_fact_stored,
        items: [m.privacy_sessions_stored, m.privacy_sessions_shown],
      },
      nothing,
    ],
    code: [
      { text: m.privacy_code_sessions_kept, href: serverCode("internal/api/sessions.go#L19-L50") },
      {
        text: m.privacy_code_sessions_switch,
        href: serverCode("internal/api/sessions.go#L123-L126"),
      },
    ],
    activeOn: (instance) => instance.activeSessions.enabled,
  },
  {
    id: "push",
    title: m.privacy_push_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_push_on] },
      { label: m.privacy_fact_stored, items: [m.privacy_push_stored] },
      { label: m.privacy_fact_sent, items: [m.privacy_push_sent] },
    ],
    code: [
      { text: m.privacy_code_push_table, href: schema(467) },
      { text: m.privacy_code_push_encryption, href: serverCode("internal/api/webpush.go#L34") },
    ],
  },
  {
    id: "presence",
    title: m.privacy_presence_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_presence_on] },
      {
        label: m.privacy_fact_stored,
        items: [m.privacy_presence_stored_hash, m.privacy_presence_stored_playing],
      },
      { label: m.privacy_fact_sent, items: [m.privacy_presence_sent] },
    ],
    code: [{ text: m.privacy_code_presence, href: serverCode("internal/api/presence.go#L15-L16") }],
  },
  {
    id: "plugins",
    title: m.privacy_plugins_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_plugins_on] },
      {
        label: m.privacy_fact_stored,
        items: [m.privacy_plugins_stored_fields, m.privacy_plugins_stored_removed],
      },
      {
        label: m.privacy_fact_sent,
        items: [m.privacy_plugins_sent_plugin, m.privacy_plugins_sent_hosts],
      },
    ],
    code: [
      {
        text: m.privacy_code_plugins_table,
        href: serverCode("internal/db/migrations.sql#L724-L733"),
      },
      {
        text: m.privacy_code_plugins_accepted,
        href: pluginsServerCode("internal/db/migrations.sql#L815"),
      },
      {
        text: m.privacy_code_plugins_history,
        href: pluginsServerCode("internal/plugins/history.go#L57-L91"),
      },
      {
        text: m.privacy_code_plugins_sealed,
        href: serverCode("internal/plugins/vault.go#L37-L53"),
      },
      { text: m.privacy_code_plugins_id, href: serverCode("internal/plugins/vault.go#L75-L77") },
      {
        text: m.privacy_code_plugins_logs,
        href: serverCode("internal/plugins/account_call.go#L17-L18"),
      },
      {
        text: m.privacy_code_plugins_removed,
        href: serverCode("internal/plugins/accounts.go#L189-L199"),
      },
    ],
  },
  {
    id: "rss",
    title: m.privacy_rss_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_rss_on] },
      { label: m.privacy_fact_stored, items: [m.privacy_rss_stored] },
      { label: m.privacy_fact_sent, items: [m.privacy_rss_sent] },
    ],
    code: [
      { text: m.privacy_code_rss_create, href: serverCode("internal/api/rss_routes.go#L72") },
      { text: m.privacy_code_rss_table, href: schema(607) },
    ],
    activeOn: (instance) => instance.rss.enabled,
  },
  {
    id: "profiles",
    title: m.privacy_profiles_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_profiles_on] },
      {
        label: m.privacy_fact_stored,
        items: [m.privacy_profiles_stored, m.privacy_profiles_stored_images],
      },
      nothing,
    ],
    code: [
      { text: m.privacy_code_profiles_table, href: schema(22) },
      { text: m.privacy_code_avatars_table, href: schema(46) },
      { text: m.privacy_code_upload_checks, href: serverCode("internal/api/uploads.go#L16-L17") },
    ],
  },
  {
    id: "focus",
    title: m.privacy_focus_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_focus_on] },
      {
        label: m.privacy_fact_stored,
        items: [m.privacy_focus_stored, m.privacy_focus_stored_lists],
      },
      nothing,
    ],
    code: [
      { text: m.privacy_code_focus_table, href: schema(146) },
      { text: m.privacy_code_allow_lists, href: schema(301) },
    ],
  },
  {
    id: "tv",
    title: m.privacy_tv_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_tv_on] },
      { label: m.privacy_fact_stored, items: [m.privacy_tv_stored] },
      nothing,
    ],
    code: [
      { text: m.privacy_code_device_signin, href: serverCode("internal/api/device_auth.go#L23") },
    ],
  },
  {
    id: "tv-play",
    title: m.privacy_tv_play_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_tv_play_on] },
      {
        label: m.privacy_fact_stored,
        items: [m.privacy_tv_play_stored, m.privacy_tv_play_closed],
      },
      nothing,
    ],
    code: [{ text: m.privacy_code_tv_play, href: serverTvCode("internal/api/remote.go#L12-L39") }],
  },
  {
    id: "sso",
    title: m.privacy_sso_title,
    facts: [
      { label: m.privacy_fact_turned_on_by, items: [m.privacy_sso_on] },
      { label: m.privacy_fact_stored, items: [m.privacy_sso_stored] },
      { label: m.privacy_fact_sent, items: [m.privacy_sso_sent] },
    ],
    code: [{ text: m.privacy_code_oidc, href: serverCode("internal/api/oidc.go#L29") }],
    activeOn: (instance) => instance.oidcEnabled,
  },
];

export const ADMIN_VIEW: PrivacyBlock = {
  id: "admin",
  title: m.privacy_admin_console_title,
  facts: [
    {
      label: m.privacy_fact_can_see,
      items: [
        m.privacy_admin_sees_accounts,
        m.privacy_admin_sees_reports,
        m.privacy_admin_sees_sessions,
        m.privacy_admin_sees_feeds,
      ],
    },
    {
      label: m.privacy_fact_can_do,
      items: [
        m.privacy_admin_does_suspend,
        m.privacy_admin_does_reset,
        m.privacy_admin_does_delete,
        m.privacy_admin_does_notice,
      ],
    },
    {
      label: m.privacy_fact_cannot,
      items: [m.privacy_admin_cannot_password, m.privacy_admin_cannot_history],
    },
    { label: m.privacy_fact_but, items: [m.privacy_admin_database] },
  ],
  code: [
    { text: m.privacy_code_admin_routes, href: serverCode("internal/api/catalog_gen.go") },
    { text: m.privacy_code_admin_accounts, href: serverCode("internal/api/admin.go#L38") },
  ],
};
