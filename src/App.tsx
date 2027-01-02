import {useState, useEffect} from 'react';
import {AnimatePresence} from 'motion/react';
import {ScanReceipt, WorkflowStep} from './types';
import {Header} from './components/layout/Header';
import {Footer} from './components/layout/Footer';
import {ResetButton} from './components/layout/ResetButton';
import {Stepper} from './components/layout/Stepper';
import {CheckInputView} from './views/CheckInputView';
import {PeopleView} from './views/PeopleView';
import {AssignmentView} from './views/AssignmentView';
import {SummaryView} from './views/SummaryView';

interface AppProps {
  scanReceipt: ScanReceipt | null;
  embedded?: boolean; // Inside another app, which has its own header and footer
}

function App({scanReceipt, embedded = false}: AppProps) {
  const [currentStep, setCurrentStep] = useState<WorkflowStep>(
    WorkflowStep.INPUT,
  );

  // Scroll to top when navigating between steps
  useEffect(() => {
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, [currentStep]);

  const renderStep = () => {
    switch (currentStep) {
      case WorkflowStep.INPUT:
        return (
          <CheckInputView
            key="input"
            scanReceipt={scanReceipt}
            onNext={() => setCurrentStep(WorkflowStep.PEOPLE)}
          />
        );
      case WorkflowStep.PEOPLE:
        return (
          <PeopleView
            key="people"
            onNext={() => setCurrentStep(WorkflowStep.ASSIGN)}
            onBack={() => setCurrentStep(WorkflowStep.INPUT)}
          />
        );
      case WorkflowStep.ASSIGN:
        return (
          <AssignmentView
            key="assign"
            onNext={() => setCurrentStep(WorkflowStep.SUMMARY)}
            onBack={() => setCurrentStep(WorkflowStep.PEOPLE)}
          />
        );
      case WorkflowStep.SUMMARY:
        return (
          <SummaryView
            key="summary"
            onBack={() => setCurrentStep(WorkflowStep.ASSIGN)}
          />
        );
    }
  };

  const handleReset = () => setCurrentStep(WorkflowStep.INPUT);

  const content = (
    <>
      <Stepper currentStep={currentStep} onStepClick={setCurrentStep} />

      <main className="flex-1">
        <AnimatePresence mode="wait">{renderStep()}</AnimatePresence>
      </main>
    </>
  );

  if (embedded) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        {content}
        <div className="flex justify-center px-4 pb-8">
          <ResetButton onReset={handleReset} />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-violet-50 to-purple-100 dark:from-gray-950 dark:to-gray-900 flex flex-col transition-colors">
      <Header onReset={handleReset} />
      {content}
      <Footer />
    </div>
  );
}

export default App;
