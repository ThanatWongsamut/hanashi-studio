import { cancelJob, useFeedback } from '../lib/feedback.ts';
import { Modal } from './Modal.tsx';
import { Button } from './ui/button.tsx';

export function Feedback() {
  const { progress, toast } = useFeedback();
  return (
    <>
      <div id="toast" role="status" hidden={!toast}>
        {toast}
      </div>
      {progress && (
        <Modal id="progress" aria-labelledby="jobMessage">
          <div className="spinner" />
          <h2 id="jobMessage" aria-live="polite">
            {progress.message}
          </h2>
          <p id="jobHint">
            {progress.action === 'script'
              ? 'The script will be saved automatically in Scripts.'
              : 'Cancelling stops the preview. A queued render may still finish.'}
          </p>
          <Button
            variant="small"
            id="stop"
            disabled={!progress.id || progress.stopping}
            onClick={cancelJob}
          >
            {progress.stopping ? 'Cancelling…' : 'Cancel'}
          </Button>
        </Modal>
      )}
    </>
  );
}
