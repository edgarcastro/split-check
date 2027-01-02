import {useTranslation} from 'react-i18next';
import {useCheckSplit} from '../../context/CheckSplitContext';
import {CheckItemCard} from './CheckItemCard';
import {formatCurrencyLocale} from '../../utils/formatters';
import {EmptyState} from '../shared/EmptyState';
import {AnimatePresence} from 'motion/react';
import {QueueListIcon} from '@heroicons/react/24/outline';

export function CheckItemsList() {
  const {t, i18n} = useTranslation();
  const {state, removeItem} = useCheckSplit();

  if (state.items.length === 0) {
    return (
      <EmptyState
        icon={
          <QueueListIcon className="size-16 text-gray-400 dark:text-grey-300" />
        }
        title={t('checkInput.noItems')}
        description={t('checkInput.noItemsDescription')}
      />
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
        Items ({state.items.length})
      </h3>
      {state.ocrSummary && !state.ocrSummary.reconciled && (
        <p
          role="status"
          className="text-sm text-amber-800 bg-amber-50 rounded px-3 py-2 dark:bg-amber-900/40 dark:text-amber-100"
        >
          {state.ocrSummary.total !== null
            ? t('checkInput.scanMismatch', {
                total: formatCurrencyLocale(
                  state.ocrSummary.total,
                  i18n.language,
                ),
              })
            : t('checkInput.scanNoTotal')}
        </p>
      )}
      <AnimatePresence mode="popLayout">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {state.items.map((item) => (
            <CheckItemCard key={item.id} item={item} onRemove={removeItem} />
          ))}
        </div>
      </AnimatePresence>
    </div>
  );
}
