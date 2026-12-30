'use client';
/**
 * Every control on the site. What each one does (keyboard, focus, screen readers, touch) comes from Base UI; how it looks is in app/styles/controls.css.
 * tests/controls.test.ts fails on a raw <button>, <input>, <select> or <details> anywhere, and on a title= that should be a Tip.
 */
import Link from 'next/link';
import { useEffect, useId, useState, type ComponentProps, type ElementType, type ReactNode, type Ref } from 'react';
import { Button as Press } from '@base-ui/react/button';
import { Checkbox } from '@base-ui/react/checkbox';
import { Collapsible } from '@base-ui/react/collapsible';
import { Field } from '@base-ui/react/field';
import { Fieldset } from '@base-ui/react/fieldset';
import { Form } from '@base-ui/react/form';
import { Input } from '@base-ui/react/input';
import { Select } from '@base-ui/react/select';
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Tooltip } from '@base-ui/react/tooltip';

export { Form, Press, Toggle };
const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

/* ---------- Buttons ---------- */
type Kind = 'primary' | 'ghost';
export const Button = ({ kind, className, ...rest }: { kind?: Kind; className?: string } & Omit<ComponentProps<typeof Press>, 'className'>) => <Press className={cx('btn', kind, className)} {...rest} />;

/** One of a few, all in view. It always has an answer: pressing the chosen one again changes nothing. */
export function Choose<T extends string>({ label, value, onChange, options, className = 'seg' }: { label: string; value: T | null; onChange: (v: T) => void; options: readonly (readonly [T, ReactNode])[]; className?: string }) {
  return (
    <ToggleGroup className={className} aria-label={label} value={value === null ? [] : [value]} onValueChange={v => { if (v[0]) onChange(v[0] as T); }}>
      {options.map(([v, l]) => <Toggle key={v} value={v}>{l}</Toggle>)}
    </ToggleGroup>
  );
}

/* ---------- Fields ---------- */
/** One of many, in a list that opens. An empty value means "all" and shows the label; a long list can be searched. */
export function Pick({ label, value, onChange, options, className }: { label: string; value: string; onChange: (v: string) => void; options: (string | [string, string])[]; className?: string }) {
  const items = [{ value: null as string | null, label }, ...options.map(o => (Array.isArray(o) ? { value: o[0] as string | null, label: o[1] } : { value: o as string | null, label: o }))], long = items.length > 14;
  const list = (
    <Select.Root items={items} value={value || null} onValueChange={v => onChange(v ?? '')}>
      <Select.Trigger className={cx('inp pick-of', className)} aria-label={label}><Select.Value /><Select.Icon className="pick-i"><svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></Select.Icon></Select.Trigger>
      <Select.Portal><Select.Positioner className="pick-at" sideOffset={4} alignItemWithTrigger={false}><Select.Popup className="pick-list">
        {long && <><Select.Input className="inp" aria-label={`Search: ${label}`} placeholder="Type to search" /><Select.Empty><p>No match.</p></Select.Empty></>}
        <Select.List className="pick-scroll">{items.map(x => <Select.Item key={x.value ?? ''} value={x.value} className="pick-one"><Select.ItemText>{x.label}</Select.ItemText></Select.Item>)}</Select.List>
      </Select.Popup></Select.Positioner></Select.Portal>
    </Select.Root>
  );
  return long ? <Select.FilterProvider>{list}</Select.FilterProvider> : list;
}

const place = new Intl.DisplayNames('en', { type: 'region' });
/** Country codes as names to pick from, in order of name. */
export const byCountry = (codes: string[]) => codes.map(c => [c, /^[A-Z]{2}$/.test(c) ? place.of(c) ?? c : c] as [string, string]).sort((a, b) => a[1].localeCompare(b[1]));

export const Search = ({ value, set, hint }: { value: string; set: (v: string) => void; hint: string }) => <Input type="search" className="inp" placeholder={hint} aria-label={hint} value={value} onValueChange={set} />;

export function Check({ on, set, children }: { on: boolean; set: (on: boolean) => void; children: ReactNode }) {
  const id = useId();
  return <span className="check"><Checkbox.Root id={id} className="box" checked={on} onCheckedChange={set}><Checkbox.Indicator className="box-on" /></Checkbox.Root><label htmlFor={id}>{children}</label></span>;
}

export const Group = ({ title, children }: { title: string; children: ReactNode }) => <Fieldset.Root className="group"><Fieldset.Legend className="group-h">{title}</Fieldset.Legend>{children}</Fieldset.Root>;

/** The site password. Whoever shows it decides what a right one opens. */
export function Password({ label, note, send }: { label: ReactNode; note?: string; send: (password: string) => Promise<void> }) {
  const [pw, setPw] = useState(''), [bad, setBad] = useState<string | null>(null), [busy, setBusy] = useState(false);
  return (
    <Form className="cells" onSubmit={async e => { e.preventDefault(); setBusy(true); setBad(null); try { await send(pw); } catch (x) { setBad((x as Error).message); } setBusy(false); }}>
      <Field.Root className="cell" invalid={!!bad}>
        <Field.Label>{label}</Field.Label>{note && <Field.Description className="muted small">{note}</Field.Description>}
        <div className="filters"><Field.Control className="inp" type="password" autoComplete="current-password" value={pw} onValueChange={setPw} /><Button type="submit" kind="primary" disabled={busy || !pw}>Sign in</Button></div>
        <Field.Error className="small err" match={!!bad}>{bad}</Field.Error>
      </Field.Root>
    </Form>
  );
}

/** A box for a few sentences. Cmd or Ctrl with Enter sends it. */
export const Area = ({ label, value, set, box, ...rest }: { label: string; value: string; set: (v: string) => void; box?: Ref<HTMLTextAreaElement> } & Pick2) => (
  <Field.Root className="area"><Field.Label className="sr">{label}</Field.Label>
    <Field.Control className="note-box" value={value} onValueChange={set} render={<textarea ref={box} {...rest} onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.form!.requestSubmit(); }} />} />
  </Field.Root>
);
type Pick2 = { rows?: number; maxLength?: number; placeholder?: string };

/** Picks one file from the reader's machine. The same file can be picked twice in a row. */
export const FileButton = ({ accept, disabled, onFile, children }: { accept: string; disabled?: boolean; onFile: (f: File) => void; children: ReactNode }) => (
  <label className={cx('btn primary file', disabled && 'off')}><input type="file" className="sr" accept={accept} disabled={disabled} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />{children}</label>
);

/* ---------- Things that open ---------- */
/** A heading that opens what is under it. Closed text stays findable with the browser's own search. */
export function Reveal({ head, children, open = false, className, id, lazy }: { head: ReactNode; children: ReactNode; open?: boolean; className?: string; id?: string; /** Leave it out of the page until it is opened. */ lazy?: boolean }) {
  const [on, set] = useState(open);
  // a link to #id opens the one it names
  useEffect(() => {
    const look = () => { if (id && decodeURIComponent(location.hash.slice(1)) === id) { set(true); document.getElementById(id)?.scrollIntoView(); } };
    look(); window.addEventListener('hashchange', look);
    return () => window.removeEventListener('hashchange', look);
  }, [id]);
  return (
    <Collapsible.Root className={cx('reveal', className)} open={on} onOpenChange={set} id={id}>
      <Collapsible.Trigger className="reveal-h"><svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>{head}</Collapsible.Trigger>
      <Collapsible.Panel className="reveal-b" hiddenUntilFound={!lazy}>{children}</Collapsible.Panel>
    </Collapsible.Root>
  );
}

/** A long table that starts short. Each section keeps its first dozen rows in view (see .fold in app/styles/tables.css). */
export function Fold({ total, children }: { total: number; children: ReactNode }) {
  const [open, set] = useState(false);
  return <div className={open ? undefined : 'fold'}>{children}{!open && <Button className="fold-b" onClick={() => set(true)}>Show all {total}</Button>}</div>;
}

/* ---------- Tips ---------- */
const tips = Tooltip.createHandle<ReactNode>();
/** Hover or focus shows `text`. With `href` or `link` it is a link; `as` picks the element otherwise. One popup serves the whole page. */
export function Tip({ text, as: As = 'span', href, link, ...rest }: { text: ReactNode; as?: ElementType; href?: string; /** An address on another site. */ link?: string } & Record<string, unknown> & { children?: ReactNode }) {
  return <Tooltip.Trigger handle={tips} payload={text} delay={250} closeOnClick={false} render={href ? <Link href={href} prefetch={false} /> : link ? <a href={link} target="_blank" rel="noopener noreferrer" /> : <As />} {...rest} />;
}
export const TipPopup = () => (
  <Tooltip.Root handle={tips} disableHoverablePopup>{({ payload }) => <Tooltip.Portal><Tooltip.Positioner className="tip-at" sideOffset={6} collisionPadding={8}><Tooltip.Popup className="tip">{payload as ReactNode}</Tooltip.Popup></Tooltip.Positioner></Tooltip.Portal>}</Tooltip.Root>
);
