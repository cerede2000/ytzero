import type { InstanceCapabilities } from "./api-instance";

type Text = () => string;

export type PrivacyFact = { label: Text; items: Text[]; quiet?: boolean };

type PrivacyCode = { text: Text; href: string };

export type PrivacyBlock = {
  id: string;
  title: Text;
  facts: PrivacyFact[];
  code: PrivacyCode[];
  activeOn?: (instance: InstanceCapabilities) => boolean;
};
