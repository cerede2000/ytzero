import type { InstanceCapabilities } from "../lib/api-instance";
import type { PrivacyBlock, PrivacyFact } from "../lib/privacy-blocks";
import { m } from "../paraglide/messages.js";

type Props = {
  blocks: PrivacyBlock[];
  numbered?: boolean;
  instance?: InstanceCapabilities;
};

const MARKER =
  "absolute left-0 top-0 grid h-8 w-8 place-items-center rounded-full border-2 border-border-strong bg-app text-sm font-semibold tabular-nums text-fg";

function FactRow({ fact }: { fact: PrivacyFact }) {
  return (
    <>
      <dt className="pt-3 text-sm text-fg-soft sm:border-b sm:border-border sm:pb-3 sm:pt-[0.85rem]">
        {fact.label()}
      </dt>
      <dd
        className={`border-b border-border pt-1 pb-3 sm:py-3 ${fact.quiet ? "text-fg-muted" : "text-fg"}`}
      >
        {fact.items.length === 1 ? (
          fact.items[0]?.()
        ) : (
          <ul className="list-disc space-y-1 pl-[1.1rem]">
            {fact.items.map((item) => {
              const text = item();
              return <li key={text}>{text}</li>;
            })}
          </ul>
        )}
      </dd>
    </>
  );
}

function InstanceState({ active }: { active: boolean }) {
  return (
    <>
      <dt className="pt-3 text-sm text-fg-soft sm:border-b sm:border-border sm:pb-3 sm:pt-[0.85rem]">
        {m.privacy_fact_on_this_instance()}
      </dt>
      <dd className="border-b border-border pt-1 pb-3 sm:py-3 font-medium text-fg">
        {active ? m.privacy_state_on() : m.privacy_state_off()}
      </dd>
    </>
  );
}

export function PrivacyThread({ blocks, numbered = false, instance }: Props) {
  return (
    <ol className="relative before:absolute before:top-2 before:bottom-2 before:left-[15px] before:w-0.5 before:bg-border-strong before:content-['']">
      {blocks.map((block, index) => (
        <li key={block.id} id={`privacy-${block.id}`} className="relative pb-11 pl-13 last:pb-0">
          <span aria-hidden="true" className={MARKER}>
            {numbered ? index + 1 : <span className="h-2 w-2 rounded-full bg-fg-soft" />}
          </span>
          <h3 className="mt-0.5 mb-3.5 text-xl font-semibold text-fg">{block.title()}</h3>
          <dl className="grid grid-cols-1 border-t border-border sm:grid-cols-[8.5rem_1fr]">
            {block.activeOn && instance && <InstanceState active={block.activeOn(instance)} />}
            {block.facts.map((fact) => (
              <FactRow key={fact.label()} fact={fact} />
            ))}
            <dt className="pt-3 text-sm text-fg-soft sm:border-b sm:border-border sm:pb-3 sm:pt-[0.85rem]">
              {m.privacy_fact_code()}
            </dt>
            <dd className="space-y-1 border-b border-border pt-1 pb-3 sm:py-3 text-[0.9375rem]">
              {block.code.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="block text-accent hover:underline"
                >
                  {link.text()}
                </a>
              ))}
            </dd>
          </dl>
        </li>
      ))}
    </ol>
  );
}
