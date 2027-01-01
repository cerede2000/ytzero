import {
  CirclePlay,
  House,
  ListVideo,
  MonitorUp,
  Palette,
  RotateCcw,
  Search,
  Sparkles,
  Tablet,
  TvMinimalPlay,
  Users,
} from "lucide-react";
import { siAndroid, siApple, siGoogletv, siHtml5, siTwitch, siYoutubeshorts } from "simple-icons";
import androidDesign from "../assets/release-notice/android-design.mp4";
import androidLibrary from "../assets/release-notice/android-library.mp4";
import androidShorts from "../assets/release-notice/android-shorts.mp4";
import androidTwitch from "../assets/release-notice/android-twitch.webp";
import appleCast from "../assets/release-notice/apple-cast.webp";
import appleIpad from "../assets/release-notice/apple-ipad.webp";
import appleLibrary from "../assets/release-notice/apple-library.webp";
import applePlayer from "../assets/release-notice/apple-player.webp";
import appleTwitch from "../assets/release-notice/apple-twitch.webp";
import appletvFirst from "../assets/release-notice/appletv-first.webp";
import appletvQueue from "../assets/release-notice/appletv-queue.webp";
import appletvResume from "../assets/release-notice/appletv-resume.webp";
import appletvSearch from "../assets/release-notice/appletv-search.webp";
import tvOpen from "../assets/release-notice/tv-open.mp4";
import tvPicture from "../assets/release-notice/tv-picture.mp4";
import tvProfiles from "../assets/release-notice/tv-profiles.mp4";
import webHome from "../assets/release-notice/web-home.mp4";
import webPlayer from "../assets/release-notice/web-player.mp4";
import webShorts from "../assets/release-notice/web-shorts.mp4";
import webTv from "../assets/release-notice/web-tv.mp4";
import type { NoticeIconSource } from "../components/release-notice-icon";
import { m } from "../paraglide/messages.js";

export type NoticeSubject = {
  id: string;
  icon: NoticeIconSource;
  name: string;
  media: string;
  points: string[];
};

export type NoticeApp = {
  id: string;
  icon: NoticeIconSource;
  name: string;
  subjects: [NoticeSubject, ...NoticeSubject[]];
};

/** What the release brings, app by app. */
export function releaseNews(): [NoticeApp, ...NoticeApp[]] {
  return [
    { id: "web", icon: siHtml5, name: "Web", subjects: webNews() },
    { id: "android", icon: siAndroid, name: "Android", subjects: androidNews() },
    { id: "apple", icon: siApple, name: m.release_notice_app_apple(), subjects: appleNews() },
    { id: "tv", icon: siGoogletv, name: "Android TV", subjects: tvNews() },
    { id: "appletv", icon: siApple, name: "Apple TV", subjects: appletvNews() },
  ];
}

function webNews(): NoticeApp["subjects"] {
  return [
    {
      id: "shorts",
      icon: siYoutubeshorts,
      name: m.nav_shorts(),
      media: webShorts,
      points: [
        m.release_notice_web_shorts_next(),
        m.release_notice_web_shorts_shape(),
        m.release_notice_web_shorts_taste(),
        m.release_notice_web_shorts_comments(),
      ],
    },
    {
      id: "tv",
      icon: TvMinimalPlay,
      name: m.tv_play(),
      media: webTv,
      points: [
        m.release_notice_web_tv_choose(),
        m.release_notice_web_tv_remote(),
        m.release_notice_web_tv_back({ action: m.tv_play_here() }),
      ],
    },
    {
      id: "home",
      icon: House,
      name: m.release_notice_web_home(),
      media: webHome,
      points: [
        m.release_notice_web_home_never(),
        m.release_notice_web_home_history(),
        m.release_notice_web_home_music(),
        m.release_notice_web_home_older(),
      ],
    },
    {
      id: "player",
      icon: CirclePlay,
      name: m.release_notice_web_player(),
      media: webPlayer,
      points: [
        m.release_notice_web_player_captions(),
        m.release_notice_web_player_next(),
        m.release_notice_web_player_quality(),
        m.release_notice_web_player_chat(),
      ],
    },
  ];
}

function androidNews(): NoticeApp["subjects"] {
  return [
    {
      id: "design",
      icon: Palette,
      name: m.release_notice_android_design(),
      media: androidDesign,
      points: [
        m.release_notice_android_design_light(),
        m.release_notice_android_design_shape(),
        m.release_notice_android_design_sizes(),
        m.release_notice_android_design_search(),
      ],
    },
    {
      id: "shorts",
      icon: siYoutubeshorts,
      name: m.nav_shorts(),
      media: androidShorts,
      points: [
        m.release_notice_android_shorts_gestures(),
        m.release_notice_android_shorts_comments(),
        m.release_notice_android_shorts_repeat(),
      ],
    },
    {
      id: "library",
      icon: ListVideo,
      name: m.release_notice_android_library(),
      media: androidLibrary,
      points: [
        m.release_notice_android_library_days(),
        m.release_notice_android_library_resume(),
        m.release_notice_android_library_playlists(),
      ],
    },
    {
      id: "twitch",
      icon: siTwitch,
      name: m.release_notice_android_twitch(),
      media: androidTwitch,
      points: [
        m.release_notice_android_twitch_chat(),
        m.release_notice_android_twitch_search(),
        m.release_notice_android_twitch_links(),
      ],
    },
  ];
}

function appleNews(): NoticeApp["subjects"] {
  return [
    {
      id: "player",
      icon: CirclePlay,
      name: m.release_notice_apple_player(),
      media: applePlayer,
      points: [
        m.release_notice_apple_player_shrink(),
        m.release_notice_apple_player_colors(),
        m.release_notice_apple_player_scenes(),
        m.release_notice_apple_player_comments(),
      ],
    },
    {
      id: "tv",
      icon: TvMinimalPlay,
      name: m.tv_play(),
      media: appleCast,
      points: [
        m.release_notice_web_tv_choose(),
        m.release_notice_apple_tv_remote(),
        m.release_notice_apple_tv_back({ action: m.tv_play_here() }),
      ],
    },
    {
      id: "library",
      icon: siYoutubeshorts,
      name: m.release_notice_apple_library(),
      media: appleLibrary,
      points: [
        m.release_notice_apple_library_shorts(),
        m.release_notice_apple_library_playlists(),
        m.release_notice_apple_library_plugins(),
        m.release_notice_apple_library_translate(),
      ],
    },
    {
      id: "twitch",
      icon: siTwitch,
      name: "Twitch",
      media: appleTwitch,
      points: [
        m.release_notice_apple_twitch_chat(),
        m.release_notice_apple_twitch_emotes(),
        m.release_notice_apple_twitch_replays(),
      ],
    },
    {
      id: "ipad",
      icon: Tablet,
      name: "iPad",
      media: appleIpad,
      points: [
        m.release_notice_apple_ipad_next(),
        m.release_notice_apple_ipad_sidebar(),
        m.release_notice_apple_ipad_keys(),
      ],
    },
  ];
}

function tvNews(): NoticeApp["subjects"] {
  return [
    {
      id: "profiles",
      icon: Users,
      name: m.release_notice_tv_profiles(),
      media: tvProfiles,
      points: [
        m.release_notice_tv_profiles_own(),
        m.release_notice_tv_profiles_add(),
        m.release_notice_tv_profiles_off(),
      ],
    },
    {
      id: "open",
      icon: TvMinimalPlay,
      name: m.release_notice_tv_open(),
      media: tvOpen,
      points: [
        m.release_notice_tv_open_closed(),
        m.release_notice_tv_open_moment(),
        m.release_notice_tv_open_setting(),
      ],
    },
    {
      id: "picture",
      icon: MonitorUp,
      name: m.release_notice_tv_picture(),
      media: tvPicture,
      points: [
        m.release_notice_tv_picture_4k(),
        m.release_notice_tv_picture_fast(),
        m.release_notice_tv_picture_session(),
      ],
    },
  ];
}

function appletvNews(): NoticeApp["subjects"] {
  return [
    {
      id: "first",
      icon: Sparkles,
      name: m.release_notice_appletv_first(),
      media: appletvFirst,
      points: [
        m.release_notice_appletv_first_likes(),
        m.release_notice_appletv_first_services(),
        m.release_notice_appletv_first_reason(),
      ],
    },
    {
      id: "resume",
      icon: RotateCcw,
      name: m.release_notice_appletv_resume(),
      media: appletvResume,
      points: [m.release_notice_appletv_resume_chapter(), m.release_notice_appletv_resume_remove()],
    },
    {
      id: "queue",
      icon: ListVideo,
      name: m.release_notice_appletv_queue(),
      media: appletvQueue,
      points: [m.release_notice_appletv_queue_create(), m.release_notice_appletv_queue_iphone()],
    },
    {
      id: "search",
      icon: Search,
      name: m.release_notice_appletv_search(),
      media: appletvSearch,
      points: [
        m.release_notice_appletv_search_keyboard(),
        m.release_notice_appletv_search_trending(),
      ],
    },
  ];
}
