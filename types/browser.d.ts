// What the browser's own types do not know, or are stricter about than this code: one element is as good as another here.
interface Window { __shoot?: any; __screen?: any; webkitAudioContext?: typeof AudioContext; loadGame?: any }
interface Navigator { standalone?: boolean }
interface EventTarget { closest?: any }
interface Element { hidden: any; onclick: any; dataset: any; style: any; content: any }
interface HTMLElement { value: any; checked: any; disabled: any; options: any }
