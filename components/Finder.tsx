'use client';
/** A picker you can type in, for lists too long to scroll. Keyboard, screen reader and touch behaviour come from Base UI; the look is ours. */
import { Combobox } from '@base-ui/react/combobox';
import { Icon } from './ui';

export interface Choice { value: string; label: string; note?: string }

export function Finder({ label, items, value, onChange, onClear, empty = 'Nobody by that name here.' }: { label: string; items: Choice[]; value: string; onChange: (value: string) => void; onClear?: () => void; empty?: string }) {
  return (
    <Combobox.Root items={items} value={items.find(x => x.value === value) ?? null} onValueChange={x => { if (x) onChange(x.value); else onClear?.(); }} autoHighlight limit={80}>
      <Combobox.InputGroup className="pick-in">
        <Icon name="search" />
        <Combobox.Input className="inp" aria-label={label} placeholder={label} onFocus={e => e.currentTarget.select()} />
        <Combobox.Trigger className="pick-go" aria-label="Show the list"><Icon name="more" /></Combobox.Trigger>
      </Combobox.InputGroup>
      <Combobox.Portal><Combobox.Positioner className="pick-at" sideOffset={4}><Combobox.Popup className="pick-list">
        <Combobox.Empty><p>{empty}</p></Combobox.Empty>
        <Combobox.List className="pick-scroll">{(x: Choice) => <Combobox.Item key={x.value} value={x} className="pick-one"><span>{x.label}</span>{x.note && <span className="num muted">{x.note}</span>}</Combobox.Item>}</Combobox.List>
      </Combobox.Popup></Combobox.Positioner></Combobox.Portal>
    </Combobox.Root>
  );
}
