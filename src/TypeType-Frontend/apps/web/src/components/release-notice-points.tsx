import type { NoticeApp, NoticeSubject } from "../lib/release-notice-news";

type Props = { news: NoticeApp[]; shown: NoticeSubject };

/** Every list shares one place, as tall as the longest: changing tabs does not move the window. */
export function ReleaseNoticePoints({ news, shown }: Props) {
  return (
    <div className="grid px-5 pt-3 pb-3.5 max-sm:px-3.5">
      {news.flatMap((app) =>
        app.subjects.map((subject) => (
          <ul
            key={`${app.id}-${subject.id}`}
            className={`col-start-1 row-start-1 flex list-disc flex-col gap-1.5 pl-4 text-fg text-sm marker:text-fg-soft ${
              subject === shown ? "" : "invisible"
            }`}
          >
            {subject.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        )),
      )}
    </div>
  );
}
