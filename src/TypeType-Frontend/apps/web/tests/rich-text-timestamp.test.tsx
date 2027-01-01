import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { RichText } from "../src/components/rich-text";

test("a timestamp shows the same pointer as a link", () => {
  const html = renderToStaticMarkup(
    <RichText text="1:35 The butterfly" onSeekTimestamp={() => {}} />,
  );
  expect(html).toMatch(/<button[^>]*class="[^"]*\bcursor-pointer\b[^>]*>1:35<\/button>/);
});
