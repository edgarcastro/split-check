import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ArrowPathIcon} from '@heroicons/react/24/outline';
import {Button} from '@/components/ui/button';
import {useCheckSplit} from '../../context/CheckSplitContext';

interface ResetButtonProps {
  onReset: () => void;
}

/**
 * Clears the check after a second click. It doesn't use window.confirm because
 * browsers can block it inside a cross-origin iframe.
 */
export function ResetButton({onReset}: ResetButtonProps) {
  const {t} = useTranslation();
  const {resetCheck, state} = useCheckSplit();
  const [isConfirming, setIsConfirming] = useState(false);

  if (state.items.length === 0 && state.people.length === 0) return null;

  const handleClick = () => {
    if (!isConfirming) {
      setIsConfirming(true);
      return;
    }
    setIsConfirming(false);
    onReset();
    resetCheck();
  };

  return (
    <Button
      variant={isConfirming ? 'destructive' : 'outline'}
      onClick={handleClick}
      onBlur={() => setIsConfirming(false)}
    >
      <ArrowPathIcon className="size-4" />
      <span aria-live="polite">
        {t(isConfirming ? 'confirmations.startOver' : 'common.startOver')}
      </span>
    </Button>
  );
}
