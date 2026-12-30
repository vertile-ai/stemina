// The click-tracking lint (apps/web/scripts/check-track.mjs) on small fixtures: what it must reject, what it must allow.
import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error plain .mjs script, no types
import { lintSource, trackComponents } from '../../web/scripts/check-track.mjs';

const lint = (code: string, extra = '') => {
  const files = [{ file: 'Fixture.tsx', text: `${extra}\n${code}` }];
  return lintSource(files[0].text, 'Fixture.tsx', trackComponents(files)) as string[];
};
const wrap = (jsx: string) => `export const X = () => (<>${jsx}</>);`;

test('a button needs a data-track; an aria-label, a title or its text is not a name', () => {
  assert.equal(lint(wrap('<button data-track="a.b">x</button>')).length, 0);
  assert.equal(lint(wrap('<button aria-label="Rename Kim">x</button>')).length, 1);
  assert.equal(lint(wrap('<button aria-label={`Send to ${name}`} title="t">Send</button>')).length, 1);
  assert.equal(lint(wrap('<Button onClick={go}>Go</Button>')).length, 1);
  assert.equal(lint(wrap('<Button data-track="a.go" onClick={go}>Go</Button>')).length, 0);
  assert.equal(lint(wrap('<BigButton label="x" />')).length, 1);
});

test('an empty data-track is an error, "off" is a deliberate name', () => {
  assert.match(lint(wrap('<button data-track="">x</button>')).join('\n'), /empty data-track/);
  assert.match(lint(wrap('<button data-track={""}>x</button>')).join('\n'), /empty data-track/);
  assert.equal(lint(wrap('<button data-track="off">x</button>')).length, 0);
});

test('anything with onClick is a control: custom components, divs, table cells, images, svg, <a> without href', () => {
  for (const jsx of ['<Card onClick={f} />', '<div onClick={f} />', '<tr onClick={f} />', '<td onClick={f} />', '<p onClick={f} />', '<img onClick={f} />', '<svg onClick={f} />', '<a onClick={f}>x</a>']) {
    assert.equal(lint(wrap(jsx)).length, 1, jsx);
  }
  for (const h of ['onPointerDown', 'onMouseDown', 'onTouchStart', 'onMouseUp']) assert.equal(lint(wrap(`<div ${h}={f} />`)).length, 1, h);
  assert.equal(lint(wrap('<tr data-track="table.row" onClick={f} />')).length, 0);
  assert.equal(lint(wrap('<a href="/x" onClick={f}>x</a>')).length, 0, 'a link is named by where it goes');
  assert.equal(lint(wrap('<Link to="/x" onClick={f}>x</Link>')).length, 0);
});

test('interactive roles count, including role={expression}; non-interactive roles do not', () => {
  assert.equal(lint(wrap('<div role="radio" />')).length, 1);
  assert.equal(lint(wrap('<div role={kind} />')).length, 1, 'unreadable role value: cannot be proven harmless');
  assert.equal(lint(wrap("<div role={on ? 'tab' : 'img'} />")).length, 1);
  assert.equal(lint(wrap("<div role={tabs ? 'tablist' : 'radiogroup'} />")).length, 0);
  assert.equal(lint(wrap("<span role={label ? 'img' : undefined} />")).length, 0);
});

test('a track prop names a control only on a component that declares it', () => {
  const comp = "export function Pill({ track, label }: { track?: string; label: string }) { return <button data-track={track ?? 'pill'}>{label}</button>; }";
  assert.equal(lint(wrap('<Pill track="a.b" onClick={f} label="x" />'), comp).length, 0);
  assert.match(lint(wrap('<Other track="a.b" onClick={f} />'), comp).join('\n'), /does not declare/);
  assert.equal(lint(wrap('<Other onClick={f} />'), comp).length, 1);
  // a component that declares track must forward it into a data-track
  assert.match(lint('export function Dead({ track, label }: { track?: string; label: string }) { return <button data-track="fixed">{label}</button>; }').join('\n'), /never passes it/);
  assert.equal(lint('export const Ok = ({ track = \'x\' }: { track?: string }) => <button data-track={`${track}:1`} />;').length, 0);
});

test('a spread names a control only when it spreads the component\'s own props onto a DOM element', () => {
  assert.equal(lint('export function B({ className, ...rest }: any) { return <button {...rest} className={className} />; }').length, 0);
  assert.equal(lint('export function B(props: any) { return <button {...props} />; }').length, 0);
  assert.equal(lint('export const Y = () => <button {...{ a: 1 }} />;').length, 1);
  assert.equal(lint('export const Y = ({ p }: any) => <button {...p} />;').length, 1, 'a property of the props is not the props');
  assert.equal(lint('export function B({ ...rest }: any) { return <Button {...rest} />; }').length, 0, 'a button component that forwards its own props: the caller is checked');
  assert.equal(lint('export function B({ ...rest }: any) { return <Card {...rest} />; }').length, 0, 'not a candidate');
  assert.equal(lint('export const B = ({ p }: any) => <Button {...p} />;').length, 1);
});

test('data-track-ignore hides every control inside it, not just itself', () => {
  assert.equal(lint(wrap('<div data-track-ignore><section><button>x</button></section></div>')).length, 0);
  assert.equal(lint(wrap('<div><button>x</button></div><div data-track-ignore /><button>y</button>')).length, 2);
});
