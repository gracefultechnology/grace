import { escapeHtml } from "../webarena-sites/shared.ts";

export type Listing = {
  id: string;
  title: string;
  linkLabel?: string;
  detail: string;
  keywords?: string;
  art?: string;
};

export type Observation = { url: string; text: string };

export type Task = {
  id: string;
  goal: string;
  query: string;
  target: string;
  checks(): Record<string, boolean>;
  verify?(path: string, text: string): Record<string, boolean>;
};

export type Service = {
  name: string;
  accent: string;
  heading: string;
  searchLabel: string;
  listings: readonly Listing[];
  tasks: readonly Task[];
  nav?: readonly { label: string; href: string }[];
  guestCatalog?: {
    heading?: string;
    script?: string;
    placeholder?: string;
    results?(items: readonly Listing[], query: string, params: URLSearchParams): string;
    detail(id: string, query: string, params: URLSearchParams): string;
    resume(id: string, form: URLSearchParams): URLSearchParams | undefined;
  };
  home?(): string;
  searchFilters?(items: readonly Listing[], query: string, params: URLSearchParams): { controls: string; matches: readonly Listing[] };
  results?(items: readonly Listing[], query: string): string;
  tripSearch?(query: string, params: URLSearchParams): string;
  detail(id: string, params: URLSearchParams, search?: URLSearchParams): string;
  visit?(path: string, fromPath: string | undefined): void;
  section?(path: string): string | undefined;
  submit(path: string, form: URLSearchParams): string | undefined;
  css?: string;
  script?: string;
};

export function action(path: string, label: string, fields = ""): string {
  return `<form method="post" action="${escapeHtml(path)}">${fields}<button type="submit">${escapeHtml(label)}</button></form>`;
}

export function itemLink(id: string, label: string): string {
  return `<a href="/item/${encodeURIComponent(id)}">${escapeHtml(label)}</a>`;
}
