import { useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { usePlainWords } from '../context/PlainWordsContext';
import { PLAIN_WORDS_GLOSSARY } from '../lib/glossary';

export function PlainWord({
  termKey,
  label,
}: {
  termKey: keyof typeof PLAIN_WORDS_GLOSSARY | string;
  label?: string;
}) {
  const { plainWords } = usePlainWords();
  const [showDetail, setShowDetail] = useState(false);
  const entry = PLAIN_WORDS_GLOSSARY[termKey];

  if (!entry) {
    return <span>{label || termKey}</span>;
  }

  return (
    <span className="inline-flex flex-col gap-0.5">
      <span className="inline-flex items-center gap-1.5 font-medium">
        <span>{label || entry.term}</span>
        <button
          type="button"
          onClick={() => setShowDetail((v) => !v)}
          aria-expanded={showDetail}
          aria-label={`Explain ${entry.term}`}
          className="rounded-full p-0.5 text-tealaccent hover:bg-tealaccent/10 focus:outline-none focus:ring-2 focus:ring-tealaccent/50"
        >
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </span>
      {plainWords && (
        <span className="text-xs font-normal text-ink-muted dark:text-[#9CA3AF]">
          {entry.plain}
        </span>
      )}
      {showDetail && (
        <span className="mt-1 rounded-[8px] border border-warm-border bg-warm-surface px-2.5 py-1.5 text-xs text-ink-muted dark:border-night-border dark:bg-night-bg dark:text-[#9CA3AF]">
          {entry.detail}
        </span>
      )}
    </span>
  );
}
