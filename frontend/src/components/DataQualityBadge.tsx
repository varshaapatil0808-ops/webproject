import { DataQualityLabel } from '../types/api';

const STYLES: Record<DataQualityLabel, { text: string; cls: string }> = {
  entered: {
    text: 'Entered by you',
    cls: 'bg-tealaccent/15 text-tealaccent-dark dark:bg-tealaccent/20 dark:text-tealaccent-bright',
  },
  imported: {
    text: 'Imported CSV',
    cls: 'bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200',
  },
  measured: {
    text: 'Measured',
    cls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200',
  },
  estimated: {
    text: 'Estimated',
    cls: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  },
  sample_data: {
    text: 'Sample data',
    cls: 'bg-purple-100 text-purple-900 dark:bg-purple-900/40 dark:text-purple-200',
  },
};

export function DataQualityBadge({ label }: { label: DataQualityLabel | string }) {
  const cfg = STYLES[(label as DataQualityLabel) || 'entered'] || STYLES.entered;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}>
      {cfg.text}
    </span>
  );
}
