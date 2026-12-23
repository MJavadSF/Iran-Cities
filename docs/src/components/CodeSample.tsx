import { useState } from 'react';
import type { Lang } from '../lib/format';

const TEXT = {
  en: { copy: 'Copy code', copied: 'Copied', failed: 'Select and copy it' },
  fa: { copy: 'کپی کد', copied: 'کپی شد', failed: 'متن را انتخاب و کپی کنید' },
};

export function CopyButton({ text, label, lang }: { text: () => string; label?: string; lang: Lang }) {
  const [state, setState] = useState<'copy' | 'copied' | 'failed'>('copy');
  const t = TEXT[lang];

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text());
      setState('copied');
    } catch {
      setState('failed');
    }
    setTimeout(() => setState('copy'), 2000);
  }

  return (
    <button type="button" className="button button-quiet" onClick={copy} aria-live="polite">
      {state === 'copy' ? (label ?? t.copy) : t[state]}
    </button>
  );
}

const TOKEN = /('[^'\n]*'|"[^"\n]*"|\/\/[^\n]*|\b(?:import|from|const|true|false|null|undefined)\b)/;

export default function CodeSample({ code, lang }: { code: string; lang: Lang }) {
  return (
    <div className="code-sample" dir="ltr">
      <pre tabIndex={0}>
        <code>
          {code.split(TOKEN).map((part, i) => {
            if (i % 2 === 0) return part;
            const kind = part.startsWith('//') ? 'comment' : /^['"]/.test(part) ? 'string' : 'keyword';
            return (
              <span key={i} data-token={kind}>
                {part}
              </span>
            );
          })}
        </code>
      </pre>
      <CopyButton text={() => code} lang={lang} />
    </div>
  );
}
